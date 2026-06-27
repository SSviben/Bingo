import OpenAI from 'openai';
import { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import {
  AdminChatFollowUp,
  AdminChatResponse,
} from '../types/adminChat.types';
import { AppError } from '../utils/error';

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

const DEFAULT_MODEL = 'gpt-4o-mini';
const MAX_TOOL_ITERATIONS = 6;
const MAX_TOOL_OUTPUT_LENGTH = 4000;

const CHALLENGE_STATUSES =
  'active, inactive, finish, finishing, pending, unpaid';

const SYSTEM_PROMPT = [
  'You are an admin dashboard assistant for Health Bingo.',
  'Use only the provided read-only database tools; never modify data.',
  'Never invent counts, lists, UUIDs, or dates. Always call the appropriate read tools before answering aggregate or list questions.',
  'When the conversation includes follow-up selections or tool parameters, you MUST call tools with matching parameters before answering.',
  `Challenge status values in the database are lowercase: ${CHALLENGE_STATUSES}. Never use title-case labels like Active or In Progress.`,
  'When follow-up mentions a time window (e.g. Last 7 days), pass days=7 to count_active_challenges and list_recent_challenges; use days=0 for all time.',
  'For active challenge counts, prefer count_active_challenges (status in active, finishing, pending). Use count_challenges_by_status for breakdowns.',
  'Keep final answers concise, factual, and action-oriented.',
  'Never paste raw JSON or tool output to the admin. Present results as markdown bullet lists or markdown tables.',
  'If a tool fails, explain what failed and continue with best effort.',
  'When an admin question is ambiguous (unclear person, time window, activity scope, or filters), do not call tools until clarifications are provided.',
  'After the admin sends follow-up selections, call tools as needed and answer with concrete data from tool results only.',
  'Suggest practical follow-up dimensions such as time window (7/30/90 days), status filters using lowercase DB values, and row limits.',
].join(' ');

const STRUCTURED_RESPONSE_FORMAT = {
  type: 'json_schema' as const,
  json_schema: {
    name: 'admin_chat_response',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        answer: { type: ['string', 'null'] },
        requiresFollowUp: { type: 'boolean' },
        followUp: {
          anyOf: [
            { type: 'null' },
            {
              type: 'object',
              properties: {
                message: { type: 'string' },
                questions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      label: { type: 'string' },
                      type: { type: 'string', enum: ['single', 'multi'] },
                      options: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            label: { type: 'string' },
                          },
                          required: ['id', 'label'],
                          additionalProperties: false,
                        },
                      },
                    },
                    required: ['id', 'label', 'type', 'options'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['message', 'questions'],
              additionalProperties: false,
            },
          ],
        },
      },
      required: ['answer', 'requiresFollowUp', 'followUp'],
      additionalProperties: false,
    },
  },
};

function getEnvOrThrow(name: string): string {
  const value = process.env[name];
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseFollowUpQuestionType(value: unknown): 'single' | 'multi' | null {
  if (value === 'single' || value === 'multi') {
    return value;
  }
  return null;
}

function normalizeFollowUp(raw: unknown): AdminChatFollowUp | null {
  if (!isRecord(raw)) {
    return null;
  }

  const message =
    typeof raw['message'] === 'string' ? raw['message'].trim() : '';
  if (
    !message ||
    !Array.isArray(raw['questions']) ||
    raw['questions'].length === 0
  ) {
    return null;
  }

  const questions = raw['questions']
    .map(question => {
      if (!isRecord(question)) {
        return null;
      }

      const id =
        typeof question['id'] === 'string' ? question['id'].trim() : '';
      const label =
        typeof question['label'] === 'string' ? question['label'].trim() : '';
      const type = parseFollowUpQuestionType(question['type']);
      if (!id || !label || !type || !Array.isArray(question['options'])) {
        return null;
      }

      const options = question['options']
        .map(option => {
          if (!isRecord(option)) {
            return null;
          }
          const optionId =
            typeof option['id'] === 'string' ? option['id'].trim() : '';
          const optionLabel =
            typeof option['label'] === 'string' ? option['label'].trim() : '';
          if (!optionId || !optionLabel) {
            return null;
          }
          return { id: optionId, label: optionLabel };
        })
        .filter((option): option is { id: string; label: string } => !!option);

      if (options.length === 0) {
        return null;
      }

      return { id, label, type, options };
    })
    .filter(
      (
        question
      ): question is AdminChatFollowUp['questions'][number] => !!question
    );

  if (questions.length === 0) {
    return null;
  }

  return { message, questions };
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function humanizeAnswerIfJson(answer: string): string {
  const trimmed = answer.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return answer;
  }

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return '(empty list)';
      }
      if (
        parsed.every(
          item => typeof item === 'object' && item !== null && !Array.isArray(item)
        )
      ) {
        return (parsed as Record<string, unknown>[])
          .map(item => {
            const parts = Object.entries(item).map(
              ([key, value]) => `${key}: ${formatCell(value)}`
            );
            return `- ${parts.join(' | ')}`;
          })
          .join('\n');
      }
    }
    if (typeof parsed === 'object' && parsed !== null) {
      return Object.entries(parsed as Record<string, unknown>)
        .map(([key, value]) => `**${key}**: ${formatCell(value)}`)
        .join('\n');
    }
  } catch {
    return answer;
  }

  return answer;
}

function normalizeStructuredResponse(raw: unknown): AdminChatResponse {
  if (!isRecord(raw)) {
    throw new AppError(new Error('Structured response was not an object'), 502);
  }

  const requiresFollowUp = raw['requiresFollowUp'] === true;
  const followUp = normalizeFollowUp(raw['followUp']);
  const answer =
    typeof raw['answer'] === 'string' && raw['answer'].trim().length > 0
      ? humanizeAnswerIfJson(raw['answer'].trim())
      : null;

  if (requiresFollowUp) {
    if (!followUp) {
      throw new AppError(
        new Error('Follow-up response missing valid questions'),
        502
      );
    }
    return {
      answer,
      requiresFollowUp: true,
      followUp,
    };
  }

  if (!answer) {
    throw new AppError(new Error('Final answer was empty'), 502);
  }

  return {
    answer,
    requiresFollowUp: false,
    followUp: null,
  };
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
  const openAiApiKey = getEnvOrThrow('OPENAI_API_KEY');
  const toolboxUrl = getEnvOrThrow('TOOLBOX_URL');
  const toolboxToolset = getEnvOrThrow('TOOLBOX_TOOLSET_NAME');
  const model = process.env['OPENAI_MODEL'] || DEFAULT_MODEL;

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
