import { NextFunction, Request, Response } from 'express';
import { PAYMENT_EVENT_TYPES } from '../constants/payment';
import { PaymentPlans } from '../constants/plan';
import { AuthRequest, BingoTaskStatus, CategoryPlan, ChallengeStatus, MessageCreationAttributes } from '../interfaces';
import { getBingoTask, updateBingoTask } from '../services/database.service';
import { getChallengeByPaymentIntentId, updateChallenge } from '../services/database.service/challenge.service';
import { createMessage } from '../services/database.service/message.service';
import {
  createPayment,
  getDailyRevenue,
  getMonthlyRevenue,
  getPaymentsByDateRange,
  getRevenueByDateRange,
  getTotalRevenue,
  getWeeklyRevenue,
} from '../services/database.service/payment.service';
import { firebaseService } from '../services/firebase.service';
import { sendMessageNotification } from '../services/notification.service';
import { stripeService } from '../services/stripe.service';
import { getTodayDayOfWeek } from '../utils/date';
import { AppError } from '../utils/error';

export const getClientSecret = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { payment_intent_id } = req.query;

    if (!payment_intent_id || typeof payment_intent_id !== 'string') {
      return next(
        new AppError(new Error('Payment intent ID is required'), 400)
      );
    }

    const result = await stripeService.getClientSecret(payment_intent_id);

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

export const paymentWebhook = async (req: Request, res: Response) => {
  try {
    const { body } = req;

    if (PAYMENT_EVENT_TYPES.has(body.type)) {
      let user_id: string | undefined = body.data.object.metadata?.user_id;
      let challenge = null;
      if (body.data.object.payment_intent) {
        challenge = await getChallengeByPaymentIntentId(body.data.object.payment_intent);
        if (!user_id) {
          user_id = challenge?.organizer_id;
        }
      }

      if (user_id) {
        await createPayment({
          user_id,
          stripe_payment_id: body.data.object.id,
          object: body.data.object.object,
          amount: body.data.object.amount,
          currency: body.data.object.currency,
          status: body.data.object.status,
          payment_intent: body.data.object.payment_intent || null,
          metadata: body.data.object,
          type: body.type,
        });
      }
    }

    if (body.type === 'charge.succeeded') {
      const challenge = body.data.object.payment_intent
        ? await getChallengeByPaymentIntentId(body.data.object.payment_intent)
        : null;

      const todayDayOfWeek = getTodayDayOfWeek();
      const isStartingDayToday = challenge?.starting_day_of_week === todayDayOfWeek;

      const updatedChallenge = await updateChallenge(challenge?.id || '', {
        status: isStartingDayToday ? ChallengeStatus.ACTIVE : ChallengeStatus.PENDING,
      });

      try {
        await firebaseService.writeChallengeUpdateNotification(challenge?.id || '');
      } catch (error) {
        // Continue even if Firebase notification fails
      }

      if (updatedChallenge?.status === ChallengeStatus.ACTIVE) {
        const firstBingoTask = await getBingoTask(updatedChallenge.id, 1)
        if (firstBingoTask && firstBingoTask.status === BingoTaskStatus.Ready) {
          await updateBingoTask(firstBingoTask.id, { status: BingoTaskStatus.InProgress });
        }

        if (
          updatedChallenge?.category_id === 'a35c47e9-dd89-4c39-80e8-88226471070e' &&
          updatedChallenge?.plan === CategoryPlan.PRO
        ) {
          const messageData: MessageCreationAttributes = {
            content: 'Time to log your weight.\n\nTap the bathroom scales icon in the top-right corner.',
            challenge_id: challenge?.id || '',
            sent_time: new Date(),
          };

          const message = await createMessage(messageData);

          firebaseService.writeMessageNotification(
            challenge?.id || '',
            message.id,
            {
              id: message.id,
              challenge_id: challenge?.id || '',
              sent_by: 'System',
              sent_time: message.sent_time?.toISOString() || new Date().toISOString(),
            }
          );

          sendMessageNotification(
            challenge?.id || '',
            message.id,
            'System',
            'Time to log your weight.\n\nTap the bathroom scales icon in the top-right corner.'
          );
        }
      }
    }

    res.status(200).json({
      message: 'Payment webhook received',
    });
  } catch (error) {
    console.log('error: ', error);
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
