import {
  AdminChatFollowUp,
  AdminChatResponse,
} from '../types/adminChat.types';
import { AppError } from '../utils/error';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseFollowUpQuestionType(value: unknown): 'single' | 'multi' | null {
  if (value === 'single' || value === 'multi') {
    return value;
  }
  return null;
}

export function normalizeFollowUp(raw: unknown): AdminChatFollowUp | null {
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

export function normalizeStructuredResponse(raw: unknown): AdminChatResponse {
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
