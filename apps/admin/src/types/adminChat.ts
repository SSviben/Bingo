export type AdminChatRole = 'system' | 'user' | 'assistant';

export type AdminChatQuestionType = 'single' | 'multi';

export interface AdminChatFollowUpOption {
  id: string;
  label: string;
}

export interface AdminChatFollowUpQuestion {
  id: string;
  label: string;
  type: AdminChatQuestionType;
  options: AdminChatFollowUpOption[];
}

export interface AdminChatFollowUp {
  message: string;
  questions: AdminChatFollowUpQuestion[];
}

export interface AdminChatMessage {
  role: AdminChatRole;
  content: string;
}

export interface AdminChatResponse {
  answer: string | null;
  requiresFollowUp: boolean;
  followUp: AdminChatFollowUp | null;
}
