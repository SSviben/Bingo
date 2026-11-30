import { NextFunction, Request, Response } from 'express';
import type { Stripe } from 'stripe';
import { env } from '../config';
import { PAYMENT_EVENT_TYPES } from '../constants/payment';
import { PaymentPlans } from '../constants/plan';
import { AuthRequest, CategoryPlan, ChallengeStatus, IBase } from '../interfaces';
import { getReceiptPurchases, verifyAppleReceipt } from '../services/appleIap.service';
import { activateChallengeAfterPayment } from '../services/challengeActivation.service';
import { syncPaymentIntent } from '../services/paymentIntent.service';
import {
  getChallengeById,
  getChallengeByPaymentIntentId,
  updateChallenge,
} from '../services/database.service/challenge.service';
import {
  createPayment,
  getPaymentByStripePaymentId,
  getDailyRevenue,
  getMonthlyRevenue,
  getPaymentsByDateRange,
  getRevenueByDateRange,
  getTotalRevenue,
  getWeeklyRevenue,
} from '../services/database.service/payment.service';
import { matchApplePurchase, PRICING_CURRENCY } from '../services/pricingTier.service';
import { stripeService } from '../services/stripe.service';
import { AppError } from '../utils/error';

export const getClientSecret = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const paymentIntentId = req.query['payment_intent_id'] as string | undefined;
    const challengeId = req.query['challenge_id'] as string | undefined;

    const challenge = challengeId
      ? await getChallengeById(challengeId)
      : await getChallengeByPaymentIntentId(paymentIntentId || '');

    if (challengeId && !challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    const payable =
      challenge?.status === ChallengeStatus.UNPAID &&
      challenge.organizer_id === req.user?.id
        ? challenge
        : undefined;

    if (!payable && !paymentIntentId) {
      return next(
        new AppError(new Error('This challenge is not awaiting your payment'), 403)
      );
    }

    const result = payable
      ? await syncPaymentIntent(payable)
      : await stripeService.getClientSecret(paymentIntentId || '');

    if ('error' in result && result.error) {
      return next(result.error);
    }

    res.status(200).json({
      message: 'Client secret fetched successfully',
      data: result,
    });
  } catch (error) {
    next(new AppError(error as Error, 400));
  }
};

export const getPaymentPlans = async (_req: AuthRequest, res: Response) => {
  res.status(200).json({
    message: 'Payment plans fetched successfully',
    data: PaymentPlans,
  });
};

export const confirmPayment = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { payment_intent_id, challenge_id } = req.body;

    if (!payment_intent_id) {
      return next(
        new AppError(new Error('Payment intent ID is required'), 400)
      );
    }

    const paymentIntent = await stripeService.confirmPayment(payment_intent_id);

    let success = false;
    let error = null;

    switch (paymentIntent.status) {
      case 'requires_payment_method':
        error = 'Payment method required';
        break;
      case 'requires_action':
        error = 'Additional authentication required';
        break;
      case 'succeeded':
        success = true;
        break;
      case 'canceled':
        error = 'Payment was canceled';
        break;
      default:
        success = true;
    }

    res.status(200).json({
      message: success
        ? 'Payment confirmed successfully'
        : 'Payment confirmation failed',
      success,
      error,
      data: {
        challenge_id,
        status: paymentIntent.status,
        payment_intent_id: paymentIntent.id,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        client_secret: paymentIntent.client_secret,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 400));
  }
};

// iOS In-App Purchase verification. The app sends the StoreKit receipt after a
// purchase; we verify it with Apple, record the payment, and either activate the
// challenge (Premium/Pro create) or upgrade it to Pro (upgrade product).
export const verifyApplePayment = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { challenge_id, receipt } = req.body;

    const challenge = await getChallengeById(challenge_id);
    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    if (challenge.organizer_id !== req.user?.id) {
      return next(
        new AppError(
          new Error('Only the organizer can pay for this challenge'),
          403
        )
      );
    }

    const verified = await verifyAppleReceipt(receipt);
    const purchases = getReceiptPurchases(verified);

    const matched = matchApplePurchase(purchases, challenge.plan);
    if (!matched) {
      return next(
        new AppError(
          new Error('No matching purchase found in the receipt'),
          400
        )
      );
    }

    const match = matched.purchase;
    const upgradeMatch = matched.isUpgrade;

    // One receipt activates one challenge. createPayment is idempotent, so a
    // replayed transaction would otherwise record nothing new yet still fall
    // through to activation and unlock a second challenge for free.
    const priorPayment = await getPaymentByStripePaymentId(match.transaction_id);
    if (priorPayment && priorPayment.challenge_id !== challenge_id) {
      return next(
        new AppError(
          new Error('This purchase has already been used for another challenge'),
          409
        )
      );
    }

    await createPayment({
      user_id: challenge.organizer_id,
      challenge_id: challenge.id,
      stripe_payment_id: match.transaction_id,
      object: 'apple_iap',
      amount: matched.amount,
      currency: PRICING_CURRENCY.toLowerCase(),
      status: 'succeeded',
      metadata: match as unknown as IBase,
      type: upgradeMatch ? 'apple_iap.upgrade' : 'apple_iap.purchase',
    });

    if (upgradeMatch) {
      await updateChallenge(challenge_id, { plan: CategoryPlan.PRO });
    } else {
      await updateChallenge(challenge_id, { pricing_tier: matched.tier });
      await activateChallengeAfterPayment(challenge);
    }

    res.status(200).json({
      message: 'Apple payment verified successfully',
      success: true,
      data: {
        challenge_id,
        type: upgradeMatch ? 'upgrade' : 'purchase',
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 400));
  }
};

export const paymentWebhook = async (req: Request, res: Response) => {
  try {
    // Only Stripe can produce a valid signature over the raw payload. Without
    // this, a forged charge.succeeded activates any challenge for free.
    const signature = req.header('stripe-signature');
    const secret = env.stripeWebhookSecret;

    if (!secret) {
      console.error('STRIPE_WEBHOOK_SECRET is not configured; rejecting webhook');
      return res.status(500).json({ message: 'Webhook secret not configured' });
    }

    if (!signature) {
      return res.status(400).json({ message: 'Missing stripe-signature header' });
    }

    let event: Stripe.Event;
    try {
      event = stripeService.constructWebhookEvent(
        req.body as Buffer,
        signature,
        secret
      );
    } catch (error) {
      console.error('Stripe webhook signature verification failed:', error);
      return res.status(400).json({ message: 'Invalid webhook signature' });
    }

    const object = event.data.object as unknown as {
      id: string;
      object: string;
      amount: number;
      currency: string;
      status: string;
      payment_intent?: string;
      metadata?: { user_id?: string };
    };

    if (PAYMENT_EVENT_TYPES.has(event.type)) {
      let user_id: string | undefined = object.metadata?.user_id;
      let challenge = null;
      if (object.payment_intent) {
        challenge = await getChallengeByPaymentIntentId(object.payment_intent);
        if (!user_id) {
          user_id = challenge?.organizer_id;
        }
      }

      if (user_id) {
        await createPayment({
          user_id,
          ...(challenge?.id && { challenge_id: challenge.id }),
          stripe_payment_id: object.id,
          object: object.object,
          amount: object.amount,
          currency: object.currency,
          status: object.status,
          ...(object.payment_intent && {
            payment_intent: object.payment_intent,
          }),
          metadata: object as unknown as IBase,
          type: event.type,
        });
      }
    }

    if (event.type === 'charge.succeeded') {
      const challenge = object.payment_intent
        ? await getChallengeByPaymentIntentId(object.payment_intent)
        : null;

      if (challenge) {
        await activateChallengeAfterPayment(challenge);
      }
    }

    return res.status(200).json({
      message: 'Payment webhook received',
    });
  } catch (error) {
    console.error('Payment webhook processing failed:', error);

    // Always answer: returning nothing leaves Stripe waiting for its timeout and
    // retrying for the wrong reason.
    if (!res.headersSent) {
      return res
        .status(500)
        .json({ message: 'Payment webhook processing failed' });
    }

    return undefined;
  }
};

export const getTotalRevenueController = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const totalRevenue = await getTotalRevenue();

    res.status(200).json({
      message: 'Total revenue fetched successfully',
      data: {
        totalRevenue,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const getDailyRevenueController = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const dailyRevenue = await getDailyRevenue();

    res.status(200).json({
      message: 'Daily revenue fetched successfully',
      data: {
        dailyRevenue,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const getWeeklyRevenueController = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const weeklyRevenue = await getWeeklyRevenue();

    res.status(200).json({
      message: 'Weekly revenue fetched successfully',
      data: {
        weeklyRevenue,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const getMonthlyRevenueController = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const monthlyRevenue = await getMonthlyRevenue();

    res.status(200).json({
      message: 'Monthly revenue fetched successfully',
      data: {
        monthlyRevenue,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const getRevenueByDateRangeController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return next(
        new AppError(
          new Error('Start date and end date are required'),
          400
        )
      );
    }

    const start = new Date(startDate as string);
    const end = new Date(endDate as string);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return next(
        new AppError(new Error('Invalid date format'), 400)
      );
    }

    if (start > end) {
      return next(
        new AppError(
          new Error('Start date must be before end date'),
          400
        )
      );
    }

    const [revenue, paymentHistory] = await Promise.all([
      getRevenueByDateRange(start, end),
      getPaymentsByDateRange(start, end),
    ]);

    res.status(200).json({
      message: 'Revenue by date range fetched successfully',
      data: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
        revenue,
        paymentHistory,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
