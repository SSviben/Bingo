import { Currency } from '../interfaces';
import { AppError } from '../utils/error';
import type { RepricableChallenge } from './challengePlan.service';
import {
  getChallengeById,
  swapChallengePaymentIntent,
} from './database.service/challenge.service';
import { getPlanPrice, resolvePricingTier } from './pricingTier.service';
import { stripeService } from './stripe.service';

export interface SyncedPaymentIntent {
  error?: AppError;
  client_secret?: string | null;
  payment_intent_id?: string;
  status?: string;
  currency?: string;
}

const SETTLING_STATUSES = ['succeeded', 'processing'];

export const mintPaymentIntent = async (
  challenge: RepricableChallenge,
  planId: string,
  amount: number,
  currency: Currency
) =>
  stripeService.createPaymentIntent({
    amount,
    currency,
    user_id: challenge.organizer_id || '',
    metadata: { planType: planId },
  });

export const cancelPaymentIntentQuietly = async (
  paymentIntentId?: string | null
) => {
  if (!paymentIntentId) {
    return;
  }

  try {
    await stripeService.cancelPaymentIntent(paymentIntentId);
  } catch (error) {
    console.error('Failed to cancel the superseded payment intent:', error);
  }
};

export const syncPaymentIntent = async (
  challenge: RepricableChallenge,
  currency: Currency
): Promise<SyncedPaymentIntent> => {
  const tier = await resolvePricingTier(challenge.organizer_id || '');
  const amount = getPlanPrice(challenge.plan || '', tier, currency);

  if (amount <= 0) {
    return {
      error: new AppError(
        new Error('No payment is required for this challenge'),
        409
      ),
    };
  }

  const previousIntentId = challenge.payment_intent_id || null;

  if (previousIntentId) {
    const existing = await stripeService.getClientSecret(previousIntentId);
    const isUsable =
      existing.status !== 'canceled' &&
      existing.amount === amount &&
      existing.currency === currency.toLowerCase();

    if (SETTLING_STATUSES.includes(existing.status) || isUsable) {
      return existing;
    }
  }

  const paymentIntent = await mintPaymentIntent(
    challenge,
    challenge.plan || '',
    amount,
    currency
  );

  const swapped = await swapChallengePaymentIntent(
    challenge.id,
    previousIntentId,
    paymentIntent.payment_intent_id,
    tier
  );

  if (!swapped) {
    await cancelPaymentIntentQuietly(paymentIntent.payment_intent_id);

    const current = await getChallengeById(challenge.id);
    if (!current?.payment_intent_id) {
      return {
        error: new AppError(
          new Error('Payment could not be prepared. Please try again.'),
          409
        ),
      };
    }
    return stripeService.getClientSecret(current.payment_intent_id);
  }

  await cancelPaymentIntentQuietly(previousIntentId);

  return {
    client_secret: paymentIntent.client_secret,
    payment_intent_id: paymentIntent.payment_intent_id,
    status: 'requires_payment_method',
    currency: paymentIntent.currency,
  };
};
