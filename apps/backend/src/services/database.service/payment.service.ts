import { Op, UniqueConstraintError } from 'sequelize';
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

// Any recorded payment carrying this provider transaction id, regardless of
// type. Used to detect an Apple receipt being replayed against a second
// challenge — see docs/features/challenge-payments.md.
export const getPaymentByStripePaymentId = async (
  stripe_payment_id: string
) => {
  const payment = await Payment.findOne({ where: { stripe_payment_id } });

  return payment;
};

export const getSucceededPaymentByPaymentIntentId = async (
  payment_intent_id: string
) => {
  const payment = await Payment.findOne({
    where: { payment_intent: payment_intent_id, type: 'charge.succeeded' },
  });

  return payment;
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
      'challenge_id',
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

  // Attribution goes through challenge_id, which both Stripe and Apple rows now
  // carry. The old payment_intent join only ever resolved Stripe payments.
  const challengeIds = paymentData
    .map(p => p.challenge_id)
    .filter((id): id is string => !!id);

  let challengesMap: Record<string, unknown> = {};

  if (challengeIds.length > 0) {
    const challenges = await Challenge.findAll({
      where: {
        id: {
          [Op.in]: challengeIds,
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
      acc[challengeData.id] = challengeData;
      return acc;
    }, {} as Record<string, unknown>);
  }

  return paymentData.map(payment => ({
    ...payment,
    challenge: payment.challenge_id
      ? challengesMap[payment.challenge_id] || null
      : null,
  }));
};
