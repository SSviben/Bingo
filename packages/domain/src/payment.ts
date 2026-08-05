import { IBase } from '.';

export interface PaymentAttributes {
  id: string;
  user_id: string;
  challenge_id?: string;
  stripe_payment_id?: string;
  object: string;
  amount: number;
  currency: string;
  status: string;
  payment_intent?: string;
  metadata: IBase;
  type: string;
  created_at?: Date;
  updated_at?: Date;
}

export interface PaymentCreationAttributes
  extends Omit<PaymentAttributes, 'id' | 'created_at' | 'updated_at'> {}

export interface PaymentResponse {
  id: string;
  stripe_payment_id?: string;
  user_id: string;
  challenge_id?: string;
  object: string;
  amount: number;
  currency: string;
  status: string;
  payment_intent?: string;
  type: string;
  created_at: Date;
  updated_at: Date;
}

export interface CreatePaymentIntentRequest {
  amount: number;
  currency: string;
  payment_method_id?: string;
  user_id: string;
  metadata?: IBase;
}

export interface CreatePaymentIntentResponse {
  client_secret: string;
  payment_intent_id: string;
  amount: number;
  currency: string;
}
