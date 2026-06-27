function formatCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function formatObjectList(items: Record<string, unknown>[]): string {
  return items
    .map(item => {
      const parts = Object.entries(item).map(
        ([key, value]) => `${key}: ${formatCell(value)}`
      );
      return `- ${parts.join(' | ')}`;
    })
    .join('\n');
}

function formatParsedValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '(empty list)';
    }
    if (
      value.every(
        item => typeof item === 'object' && item !== null && !Array.isArray(item)
      )
    ) {
      return formatObjectList(value as Record<string, unknown>[]);
    }
    return value.map(item => `- ${formatParsedValue(item)}`).join('\n');
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, nested]) => `**${key}**: ${formatParsedValue(nested)}`)
      .join('\n');
  }
  return String(value);
}

export function formatAdminChatAnswer(content: string): string {
  const trimmed = content.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return content;
  }

  try {
    return formatParsedValue(JSON.parse(trimmed) as unknown);
  } catch {
    return content;
  }
}
