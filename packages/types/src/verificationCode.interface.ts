export enum VerificationCodeType {
  PASSWORD_RESET = 'password_reset',
  ACCOUNT_ACTIVATION = 'account_activation',
}

export interface VerificationCodeAttributes {
  id: string;
  user_id?: string;
  email: string;
  code: string;
  type: VerificationCodeType;
  expires_at: Date;
  used: boolean;
  created_at?: Date;
  updated_at?: Date;
}

export interface VerificationCodeCreationAttributes
  extends Omit<
    VerificationCodeAttributes,
    'id' | 'created_at' | 'updated_at'
  > {}

export interface VerificationCodeResponse extends VerificationCodeAttributes {}
