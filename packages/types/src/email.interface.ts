export interface EmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  attachments?: Array<{
    filename?: string;
    path?: string;
    cid?: string;
  }>;
}

export interface InvitationEmailData {
  challengeTitle: string;
  organizerName: string;
  invitationCode: string;
}

export interface VerificationEmailData {
  code: string;
  type: 'password_reset' | 'account_activation';
  userName?: string;
}
