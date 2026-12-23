import { PaymentPlans } from '../constants/plan';
import { CategoryPlan, ChallengeStatus, Currency, PricingTier } from '../interfaces';
import { AppError } from '../utils/error';
import { mintPaymentIntent } from './paymentIntent.service';
import { getPlanPrice, resolvePricingTier } from './pricingTier.service';
import { stripeService } from './stripe.service';

export interface RepricableChallenge {
  id: string;
  organizer_id?: string;
  status?: string;
  plan?: string;
  payment_intent_id?: string | null;
}

export interface PlanChangeResult {
  error?: AppError;
  payment_intent_id?: string;
  pricing_tier?: PricingTier;
}

export const checkPlanDuration = (
  planId: string,
  duration: number
): AppError | null => {
  const plan = PaymentPlans.find(p => p.id === planId);

  if (!plan) {
    return new AppError(new Error('Plan not found'), 404);
  }

  if (duration > plan.maxWeek) {
    return new AppError(
      new Error(
        `The ${plan.name} plan runs for at most ${plan.maxWeek} weeks.`
      ),
      400
    );
  }

  return null;
};

// Counts participant *rows*, not invitations: the organizer always gets one, so
// they occupy a seat. See docs/features/create-challenge.md.
export const checkPlanCapacity = (
  planId: string,
  participantCount: number
): AppError | null => {
  const plan = PaymentPlans.find(p => p.id === planId);

  if (!plan) {
    return new AppError(new Error('Plan not found'), 404);
  }

  if (participantCount > plan.maxParticipants) {
    return new AppError(
      new Error(
        `The ${plan.name} plan allows at most ${plan.maxParticipants} players, including the organizer.`
      ),
      400
    );
  }

  return null;
};

export const repricePlanChange = async (
  challenge: RepricableChallenge,
  requestedPlan: string,
  currency: Currency
): Promise<PlanChangeResult> => {
  if (challenge.status !== ChallengeStatus.UNPAID) {
    return {
      error: new AppError(
        new Error(
          'The plan can only be changed while the challenge is unpaid. Use the upgrade endpoint.'
        ),
        403
      ),
    };
  }

  if (requestedPlan === CategoryPlan.FREE) {
    return {
      error: new AppError(
        new Error(
          'An unpaid challenge cannot be moved to the Free plan. Create a new challenge instead.'
        ),
        400
      ),
    };
  }

  const plan = PaymentPlans.find(p => p.id === requestedPlan);
  if (!plan) {
    return { error: new AppError(new Error('Plan not found'), 404) };
  }

  if (challenge.payment_intent_id) {
    const existing = await stripeService.getClientSecret(
      challenge.payment_intent_id
    );

    if (existing.status === 'succeeded' || existing.status === 'processing') {
      return {
        error: new AppError(
          new Error(
            'A payment for this challenge is already in progress. Wait for it to settle before changing the plan.'
          ),
          409
        ),
      };
    }
  }

  const tier = await resolvePricingTier(challenge.organizer_id || '');
  const amount = getPlanPrice(plan.id, tier, currency);

  if (amount <= 0) {
    return { pricing_tier: tier };
  }

  const paymentIntent = await mintPaymentIntent(
    challenge,
    plan.id,
    amount,
    currency
  );

  return {
    payment_intent_id: paymentIntent.payment_intent_id,
    pricing_tier: tier,
  };
};
