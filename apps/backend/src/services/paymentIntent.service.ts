import { AppError } from '../utils/error';
import type { RepricableChallenge } from './challengePlan.service';
import { updateChallenge } from './database.service/challenge.service';
import {
  getPlanPrice,
  PRICING_CURRENCY,
  resolvePricingTier,
} from './pricingTier.service';
import { stripeService } from './stripe.service';

export interface SyncedPaymentIntent {
  error?: AppError;
  client_secret?: string | null;
  payment_intent_id?: string;
  status?: string;
}

export const replacePaymentIntent = async (
  challenge: RepricableChallenge,
  planId: string,
  amount: number
) => {
  const paymentIntent = await stripeService.createPaymentIntent({
    amount,
    currency: PRICING_CURRENCY,
    user_id: challenge.organizer_id || '',
    metadata: { planType: planId },
  });

  if (challenge.payment_intent_id) {
    try {
      await stripeService.cancelPaymentIntent(challenge.payment_intent_id);
    } catch (error) {
      console.error('Failed to cancel the superseded payment intent:', error);
    }
  }

  return paymentIntent;
};

export const syncPaymentIntent = async (
  challenge: RepricableChallenge
): Promise<SyncedPaymentIntent> => {
  const tier = await resolvePricingTier(challenge.organizer_id || '');
  const amount = getPlanPrice(challenge.plan || '', tier);

  if (amount <= 0) {
    return {
      error: new AppError(
        new Error('No payment is required for this challenge'),
        409
      ),
    };
  }

  if (challenge.payment_intent_id) {
    const existing = await stripeService.getClientSecret(
      challenge.payment_intent_id
    );
    const settling =
      existing.status === 'succeeded' || existing.status === 'processing';

    if (settling || existing.amount === amount) {
      return existing;
    }
  }

  const paymentIntent = await replacePaymentIntent(
    challenge,
    challenge.plan || '',
    amount
  );

  await updateChallenge(challenge.id, {
    payment_intent_id: paymentIntent.payment_intent_id,
    pricing_tier: tier,
  });

  return {
    client_secret: paymentIntent.client_secret,
    payment_intent_id: paymentIntent.payment_intent_id,
    status: 'requires_payment_method',
  };
};
