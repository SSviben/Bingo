import { NextFunction, Response } from 'express';
import { AuthRequest, CategoryPlan, ChallengeStatus, PricingTier } from '../interfaces';
import { activateChallengeAfterPayment } from '../services/challengeActivation.service';
import { getChallengeById, updateChallenge } from '../services/database.service/challenge.service';
import { notifyChallengeUpdated } from '../services/notification.service';
import {
  buildTierPricing,
  resolvePricingOffer,
  resolvePricingTier,
} from '../services/pricingTier.service';
import { requestCurrency } from '../utils/currency';
import { AppError } from '../utils/error';

const fail = (message: string, status: number) =>
  new AppError(new Error(message), status);

export const getPricing = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { tier, promoLabel } = await resolvePricingOffer(req.user?.id || '');

    res.status(200).json({
      message: 'Pricing fetched successfully',
      data: buildTierPricing(tier, requestCurrency(req), promoLabel),
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const activateComplimentary = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { challenge_id, action } = req.body;

    const challenge = await getChallengeById(challenge_id);
    if (!challenge) {
      return next(fail('Challenge not found', 404));
    }

    if (challenge.organizer_id !== req.user?.id) {
      return next(fail('Only the organizer can activate this challenge', 403));
    }

    const tier = await resolvePricingTier(challenge.organizer_id);
    if (tier !== PricingTier.COMPLIMENTARY) {
      return next(fail('This challenge requires a payment', 403));
    }

    if (action === 'upgrade') {
      if (
        challenge.plan !== CategoryPlan.PREMIUM ||
        challenge.status === ChallengeStatus.UNPAID
      ) {
        return next(fail('Only active Premium challenges can be upgraded to Pro', 400));
      }

      await updateChallenge(challenge_id, { plan: CategoryPlan.PRO });
      await notifyChallengeUpdated(challenge_id);
    } else {
      if (challenge.status !== ChallengeStatus.UNPAID) {
        return next(fail('Challenge is not awaiting payment', 400));
      }

      await updateChallenge(challenge_id, { pricing_tier: tier });
      await activateChallengeAfterPayment(challenge);
    }

    res.status(200).json({
      message: 'Challenge updated successfully',
      data: { challenge_id, action },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
