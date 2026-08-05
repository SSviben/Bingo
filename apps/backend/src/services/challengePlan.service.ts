import { PaymentPlans } from '../constants/plan';
import { CategoryPlan, ChallengeStatus } from '../interfaces';
import { AppError } from '../utils/error';
import { stripeService } from './stripe.service';

interface RepricableChallenge {
  id: string;
  organizer_id?: string;
  status?: string;
  plan?: string;
  payment_intent_id?: string | null;
}

export interface PlanChangeResult {
  error?: AppError;
  payment_intent_id?: string;
}

export const repricePlanChange = async (
  challenge: RepricableChallenge,
  requestedPlan: string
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

  const paymentIntent = await stripeService.createPaymentIntent({
    amount: plan.price,
    currency: plan.currency,
    user_id: challenge.organizer_id || '',
    metadata: { planType: plan.id },
  });

  if (challenge.payment_intent_id) {
    try {
      await stripeService.cancelPaymentIntent(challenge.payment_intent_id);
    } catch (error) {
      console.error('Failed to cancel the superseded payment intent:', error);
    }
  }

  return { payment_intent_id: paymentIntent.payment_intent_id };
};
