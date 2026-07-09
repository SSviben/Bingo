import OpenAI from 'openai';
import { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { env } from '../config';
import { AdminChatResponse } from '../types/adminChat.types';
import { AppError } from '../utils/error';
import {
  DEFAULT_MODEL,
  MAX_TOOL_ITERATIONS,
  MAX_TOOL_OUTPUT_LENGTH,
  SYSTEM_PROMPT,
  STRUCTURED_RESPONSE_FORMAT,
} from './adminChat.constants';
import { normalizeStructuredResponse } from './adminChat.normalize';

type AdminChatRole = 'system' | 'user' | 'assistant';

export interface AdminChatMessage {
  role: AdminChatRole;
  content: string;
}

interface ExecuteAdminChatInput {
  messages: AdminChatMessage[];
}

interface ToolboxCallableTool {
  toolName: string;
  description: string;
  (callArguments?: Record<string, unknown>): Promise<string>;
}

function requireEnv(value: string | undefined, name: string): string {
  if (!value) {
    throw new AppError(new Error(`${name} is not configured`), 500);
  }
  return value;
}

function truncateToolOutput(raw: string): string {
  if (raw.length <= MAX_TOOL_OUTPUT_LENGTH) {
    return raw;
  }

  return `${raw.slice(0, MAX_TOOL_OUTPUT_LENGTH)}...[truncated]`;
}

function toOpenAIMessages(
  messages: AdminChatMessage[]
): ChatCompletionMessageParam[] {
  return messages.map(message => ({
    role: message.role,
    content: message.content,
  }));
}

async function finalizeStructuredResponse(
  openai: OpenAI,
  model: string,
  conversation: ChatCompletionMessageParam[]
): Promise<AdminChatResponse> {
  const completion = await openai.chat.completions.create({
    model,
    messages: [
      ...conversation,
      {
        role: 'user',
        content:
          'Return the JSON response envelope for the admin. The answer field must be human-readable markdown (bullet lists or tables) based only on tool results—never raw JSON, never fabricated data. Use requiresFollowUp true with followUp questions when the request is still ambiguous and tools were not run yet. Otherwise requiresFollowUp false with a complete answer.',
      },
    ],
    response_format: STRUCTURED_RESPONSE_FORMAT,
  });

  const content = completion.choices[0]?.message?.content?.trim();
  if (!content) {
    throw new AppError(new Error('Structured response was empty'), 502);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new AppError(new Error('Structured response was invalid JSON'), 502);
  }

  return normalizeStructuredResponse(parsed);
}

export async function executeAdminChat(
  input: ExecuteAdminChatInput
): Promise<AdminChatResponse> {
  const openAiApiKey = requireEnv(env.openaiApiKey, 'OPENAI_API_KEY');
  const toolboxUrl = requireEnv(env.toolboxUrl, 'TOOLBOX_URL');
  const toolboxToolset = requireEnv(env.toolboxToolsetName, 'TOOLBOX_TOOLSET_NAME');
  const model = env.openaiModel || DEFAULT_MODEL;

  const openai = new OpenAI({ apiKey: openAiApiKey });

  // `@toolbox-sdk/core` is an ESM-only package ("type": "module"). The backend
  // compiles to CommonJS, so a static `import` becomes `require()` and throws
  // ERR_REQUIRE_ESM at boot. Load it via a native dynamic import that
  // TypeScript's commonjs output won't down-level back into `require()`.
  const importEsm = new Function(
    'specifier',
    'return import(specifier)'
  ) as (specifier: string) => Promise<typeof import('@toolbox-sdk/core')>;
  const { ToolboxClient } = await importEsm('@toolbox-sdk/core');

  const toolboxClient = new ToolboxClient(toolboxUrl);
  const toolboxTools = await toolboxClient.loadToolset(toolboxToolset);

  const openAiTools = toolboxTools.map((tool: ToolboxCallableTool) => ({
    type: 'function' as const,
    function: {
      name: tool.toolName,
      description: tool.description || `Invoke toolbox tool ${tool.toolName}`,
      parameters: {
        type: 'object' as const,
        additionalProperties: true,
      },
    },
  }));

  const conversation: ChatCompletionMessageParam[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...toOpenAIMessages(input.messages),
  ];

  for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration += 1) {
    const completionInput: {
      model: string;
      messages: ChatCompletionMessageParam[];
      tools: Array<{
        type: 'function';
        function: {
          name: string;
          description: string;
          parameters: {
            type: 'object';
            additionalProperties: boolean;
          };
        };
      }>;
      tool_choice?: 'auto';
    } = {
      model,
      messages: conversation,
      tools: openAiTools,
    };
    if (openAiTools.length > 0) {
      completionInput.tool_choice = 'auto';
    }

    const completion = await openai.chat.completions.create(completionInput);

    const assistantMessage = completion.choices[0]?.message;

    if (!assistantMessage) {
      throw new AppError(new Error('No assistant response received'), 502);
    }

    const assistantMessageForConversation: ChatCompletionMessageParam = {
      role: 'assistant',
      content: assistantMessage.content || '',
    };
    if (assistantMessage.tool_calls) {
      assistantMessageForConversation.tool_calls = assistantMessage.tool_calls;
    }
    conversation.push(assistantMessageForConversation);

    const toolCalls = assistantMessage.tool_calls || [];
    if (toolCalls.length === 0) {
      conversation.pop();
      return finalizeStructuredResponse(openai, model, conversation);
    }

    for (const toolCall of toolCalls) {
      if (toolCall.type !== 'function') {
        conversation.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: 'Unsupported tool call type.',
        });
        continue;
      }

      const toolName = toolCall.function.name;
      const matchingTool = toolboxTools.find(
        (tool: ToolboxCallableTool) => tool.toolName === toolName
      );

      if (!matchingTool) {
        conversation.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: `Tool "${toolName}" is not available.`,
        });
        continue;
      }

      let parsedArguments: Record<string, unknown> = {};
      try {
        parsedArguments = toolCall.function.arguments
          ? (JSON.parse(toolCall.function.arguments) as Record<string, unknown>)
          : {};
      } catch {
        parsedArguments = {};
      }

      try {
        const toolResult = await matchingTool(parsedArguments);
        conversation.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: truncateToolOutput(toolResult),
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown toolbox tool error';
        conversation.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: `Tool "${toolName}" failed: ${message}`,
        });
      }
    }
  }

  throw new AppError(
    new Error('Tool execution limit reached before final response'),
    400
  );
}
