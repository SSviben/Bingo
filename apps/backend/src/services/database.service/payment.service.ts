import { Op, Sequelize, UniqueConstraintError } from 'sequelize';
import { REVENUE_PAYMENT_TYPES } from '../../constants/payment';
import { Challenge, Payment, User } from '../../database/models';
import { PaymentCreationAttributes } from '../../interfaces';

export const createPayment = async (payment: PaymentCreationAttributes) => {
  try {
    const newPayment = await Payment.create(payment);

    return newPayment.get();
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) {
      throw error;
    }

    const existing = await Payment.findOne({
      where: {
        stripe_payment_id: payment.stripe_payment_id,
        type: payment.type,
      },
    });

    if (!existing) {
      throw error;
    }

    return existing.get();
  }
};

export const getSucceededPaymentByPaymentIntentId = async (
  payment_intent_id: string
) => {
  const payment = await Payment.findOne({
    where: { payment_intent: payment_intent_id, type: 'charge.succeeded' },
  });

  return payment;
};

export const getTotalRevenue = async (): Promise<number> => {
  const result = await Payment.sum('amount', {
    where: {
      status: 'succeeded',
      type: { [Op.in]: REVENUE_PAYMENT_TYPES },
    },
  });

  return result || 0;
};

export const getDailyRevenue = async (): Promise<
  Array<{ date: string; revenue: number }>
> => {
  const results = await Payment.findAll({
    attributes: [
      [Sequelize.fn('DATE', Sequelize.col('created_at')), 'date'],
      [Sequelize.fn('SUM', Sequelize.col('amount')), 'revenue'],
    ],
    where: {
      status: 'succeeded',
      type: { [Op.in]: REVENUE_PAYMENT_TYPES },
    },
    group: [Sequelize.fn('DATE', Sequelize.col('created_at'))],
    order: [[Sequelize.fn('DATE', Sequelize.col('created_at')), 'ASC']],
    raw: true,
  });

  return results
    .map((result: unknown) => {
      const r = result as { date: Date | null; revenue: string | null };
      if (!r.date || !r.revenue) {
        return null;
      }
      return {
        date: new Date(r.date).toISOString().split('T')[0],
        revenue: parseInt(r.revenue, 10) || 0,
      };
    })
    .filter(
      (item): item is { date: string; revenue: number } => item !== null
    );
};

export const getWeeklyRevenue = async (): Promise<
  Array<{ week: string; revenue: number }>
> => {
  const results = await Payment.findAll({
    attributes: [
      [
        Sequelize.literal(
          "DATE_TRUNC('week', created_at)::date"
        ),
        'week',
      ],
      [Sequelize.fn('SUM', Sequelize.col('amount')), 'revenue'],
    ],
    where: {
      status: 'succeeded',
      type: { [Op.in]: REVENUE_PAYMENT_TYPES },
    },
    group: [Sequelize.literal("DATE_TRUNC('week', created_at)") as never],
    order: [['week', 'ASC']],
    raw: true,
  });

  return results
    .map((result: unknown) => {
      const r = result as { week: Date | null; revenue: string | null };
      if (!r.week || !r.revenue) {
        return null;
      }
      return {
        week: new Date(r.week).toISOString().split('T')[0],
        revenue: parseInt(r.revenue, 10) || 0,
      };
    })
    .filter(
      (item): item is { week: string; revenue: number } => item !== null
    );
};

export const getMonthlyRevenue = async (): Promise<
  Array<{ month: string; revenue: number }>
> => {
  const results = await Payment.findAll({
    attributes: [
      [
        Sequelize.literal(
          "DATE_TRUNC('month', created_at)::date"
        ),
        'month',
      ],
      [Sequelize.fn('SUM', Sequelize.col('amount')), 'revenue'],
    ],
    where: {
      status: 'succeeded',
      type: { [Op.in]: REVENUE_PAYMENT_TYPES },
    },
    group: [Sequelize.literal("DATE_TRUNC('month', created_at)") as never],
    order: [['month', 'ASC']],
    raw: true,
  });

  return results
    .map((result: unknown) => {
      const r = result as { month: Date | null; revenue: string | null };
      if (!r.month || !r.revenue) {
        return null;
      }
      return {
        month: new Date(r.month).toISOString().split('T')[0],
        revenue: parseInt(r.revenue, 10) || 0,
      };
    })
    .filter(
      (item): item is { month: string; revenue: number } => item !== null
    );
};

export const getRevenueByDateRange = async (
  startDate: Date,
  endDate: Date
): Promise<number> => {
  const result = await Payment.sum('amount', {
    where: {
      status: 'succeeded',
      type: { [Op.in]: REVENUE_PAYMENT_TYPES },
      created_at: {
        [Op.between]: [startDate, endDate],
      },
    },
  });

  return result || 0;
};

export const getPaymentsByDateRange = async (
  startDate: Date,
  endDate: Date
) => {
  const payments = await Payment.findAll({
    where: {
      status: 'succeeded',
      type: { [Op.in]: REVENUE_PAYMENT_TYPES },
      created_at: {
        [Op.between]: [startDate, endDate],
      },
    },
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'first_name', 'last_name', 'email'],
      },
    ],
    order: [['created_at', 'DESC']],
    attributes: [
      'id',
      'user_id',
      'stripe_payment_id',
      'amount',
      'currency',
      'status',
      'payment_intent',
      'type',
      'created_at',
      'updated_at',
    ],
  });

  const paymentData = payments.map(payment => payment.get());

  const paymentIntentIds = paymentData
    .map(p => p.payment_intent)
    .filter((id): id is string => !!id);

  let challengesMap: Record<string, unknown> = {};

  if (paymentIntentIds.length > 0) {
    const challenges = await Challenge.findAll({
      where: {
        payment_intent_id: {
          [Op.in]: paymentIntentIds,
        },
      },
      attributes: [
        'id',
        'organizer_id',
        'title',
        'plan',
        'duration',
        'card_size',
        'status',
        'image',
        'category_id',
        'invitation_code',
        'payment_intent_id',
        'created_at',
        'updated_at',
      ],
    });

    challengesMap = challenges.reduce((acc, challenge) => {
      const challengeData = challenge.get();
      if (challengeData.payment_intent_id) {
        acc[challengeData.payment_intent_id] = challengeData;
      }
      return acc;
    }, {} as Record<string, unknown>);
  }

  return paymentData.map(payment => ({
    ...payment,
    challenge: payment.payment_intent
      ? challengesMap[payment.payment_intent] || null
      : null,
  }));
};
