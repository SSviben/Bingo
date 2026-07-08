export const DEFAULT_MODEL = 'gpt-4o-mini';
export const MAX_TOOL_ITERATIONS = 6;
export const MAX_TOOL_OUTPUT_LENGTH = 4000;

const CHALLENGE_STATUSES =
  'active, inactive, finish, finishing, pending, unpaid';

export const SYSTEM_PROMPT = [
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

export const STRUCTURED_RESPONSE_FORMAT = {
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
