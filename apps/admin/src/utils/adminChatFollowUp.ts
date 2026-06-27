import { AdminChatFollowUp } from '@/types';

export type FollowUpSelections = Record<string, string[]>;

const CHALLENGE_STATUSES = new Set([
  'active',
  'inactive',
  'finish',
  'finishing',
  'pending',
  'unpaid',
]);

function inferDaysFromLabel(label: string): number | null {
  const lastDaysMatch = label.match(/last\s+(\d+)\s+days?/i);
  if (lastDaysMatch) {
    return Number.parseInt(lastDaysMatch[1], 10);
  }
  if (/all\s*time/i.test(label)) {
    return 0;
  }
  if (/today/i.test(label)) {
    return 1;
  }
  return null;
}

function inferStatusFromLabel(label: string): string | null {
  const normalized = label.trim().toLowerCase();
  if (CHALLENGE_STATUSES.has(normalized)) {
    return normalized;
  }
  return null;
}

export function buildFollowUpSummary(
  followUp: AdminChatFollowUp,
  selections: FollowUpSelections
): string {
  const lines = followUp.questions.map(question => {
    const selectedIds = selections[question.id] ?? [];
    const labels = selectedIds.map(
      id => question.options.find(option => option.id === id)?.label ?? id
    );
    return `${question.label}: ${labels.join(', ')}`;
  });

  const toolHints: string[] = [];
  for (const question of followUp.questions) {
    const selectedIds = selections[question.id] ?? [];
    for (const selectedId of selectedIds) {
      const label =
        question.options.find(option => option.id === selectedId)?.label ??
        selectedId;
      const days = inferDaysFromLabel(label);
      if (days !== null) {
        toolHints.push(
          `Pass days=${days} to count_active_challenges and list_recent_challenges.`
        );
      }
      const status = inferStatusFromLabel(label);
      if (status) {
        toolHints.push(`Use lowercase status "${status}" when filtering challenges.`);
      }
    }
  }

  const parts = ['Follow-up selections:', ...lines];
  if (toolHints.length > 0) {
    parts.push('', 'Tool parameters (required):', ...toolHints.map(hint => `- ${hint}`));
  }
  parts.push(
    '',
    'You must call database tools with the parameters above before answering. Do not invent counts or rows.'
  );

  return parts.join('\n');
}
