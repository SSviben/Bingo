import { TierPricing } from '@healthbingo/domain';
import { apiFetch } from '../utils/api-fetch';

export interface PaymentConfirmationRequest {
  challenge_id: string;
  payment_intent_id: string;
}

export interface PaymentConfirmationResponse {
  message: string;
  data: {
    challenge_id: string;
    status: string;
    payment_intent_id: string;
  };
}

export const confirmPayment = async (
  challengeId: string,
  paymentIntentId: string
): Promise<{
  success: boolean;
  data?: PaymentConfirmationResponse;
  error?: string;
}> => {
  try {
    const response = await apiFetch('/api/payment/confirm', 'POST', {
      challenge_id: challengeId,
      payment_intent_id: paymentIntentId,
    });

    return {
      success: response?.success !== false,
      data: response,
      error: response?.error || undefined,
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to confirm payment',
    };
  }
};

export interface ChallengePaymentIntent {
  client_secret: string;
  payment_intent_id: string;
  currency: string;
}

export const getClientSecret = async (
  challengeId: string
): Promise<ChallengePaymentIntent | undefined> => {
  try {
    const response = await apiFetch(
      `/api/payment/client-secret?challenge_id=${encodeURIComponent(
        challengeId
      )}`,
      'GET',
      {}
    );
    return response?.client_secret ? response : undefined;
  } catch (error: any) {
    console.log('error', error);
    return undefined;
  }
};

export const getPricing = async (): Promise<TierPricing | undefined> => {
  try {
    const response = await apiFetch('/api/payment/pricing', 'GET', {});
    return response?.plans ? response : undefined;
  } catch {
    return undefined;
  }
};

export const activateComplimentary = async (
  challengeId: string,
  action: 'purchase' | 'upgrade'
): Promise<{ success: boolean; error?: string }> => {
  try {
    await apiFetch('/api/payment/complimentary', 'POST', {
      challenge_id: challengeId,
      action,
    });
    return { success: true };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to activate the challenge',
    };
  }
};

export const verifyApplePayment = async (
  challengeId: string,
  receipt: string
): Promise<{ success: boolean; data?: any; error?: string }> => {
  try {
    const response = await apiFetch('/api/payment/apple/verify', 'POST', {
      challenge_id: challengeId,
      receipt,
    });
    return { success: true, data: response };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to verify Apple payment',
    };
  }
};

export const getPaymentPlans = async (): Promise<{
  success: boolean;
  data?: any;
  error?: string;
}> => {
  try {
    const response = await apiFetch('/api/payment/plans', 'GET', {});
    return {
      success: true,
      data: response,
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to get payment plans',
    };
  }
};
