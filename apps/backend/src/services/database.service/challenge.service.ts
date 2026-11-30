import { FindOptions, Op, WhereOptions } from 'sequelize';
import { Challenge, ChallengeCategory, User } from '../../database/models';
import { PRIVATE_USER_FIELDS } from '../../database/models/User';
import {
  ChallengeCreationAttributes,
  ChallengeStatus,
  ChallengeUpdateAttributes,
  PricingTier,
} from '../../interfaces';

export const getChallengeById = async (id: string) => {
  const challenge = await Challenge.findByPk(id, {
    include: [
      {
        model: User,
        as: 'organizer',
        attributes: { exclude: PRIVATE_USER_FIELDS },
      },
    ],
  });

  return challenge;
};

export const getChallengeByInvitationCode = async (
  invitation_code: string,
  options?: FindOptions
) => {
  const challenge = await Challenge.findOne({
    where: { invitation_code },
    ...options,
  });

  return challenge?.dataValues;
};

export const getChallengesByStatuses = async (statuses: ChallengeStatus[]) => {
  const challenges = await Challenge.findAll({
    where: { status: { [Op.in]: statuses } },
  });
  return challenges;
};

// Counts the challenges a user organizes that are still "live" — i.e. ones
// other participants may have joined and are actively relying on. UNPAID (never
// paid) and FINISH (completed) are excluded; FINISHING is also excluded — it is
// a transient, effectively-over state that the cron (`moveFinishingChallenges`)
// auto-promotes to FINISH, and the UI already treats it as finished (so the
// organizer cannot act on it). Including it would deadlock account deletion.
export const countLiveChallengesByOrganizer = async (organizerId: string) => {
  const count = await Challenge.count({
    where: {
      organizer_id: organizerId,
      status: {
        [Op.in]: [
          ChallengeStatus.ACTIVE,
          ChallengeStatus.PENDING,
          ChallengeStatus.INACTIVE,
        ],
      },
    },
  });
  return count;
};

export const getAllChallenges = async (
  page: number = 1,
  limit: number = 10,
  status?: ChallengeStatus,
  search?: string
) => {
  const offset = (page - 1) * limit;
  const whereClause: WhereOptions = {};

  if (status) {
    whereClause['status'] = status;
  }

  if (search) {
    (whereClause as any)[Op.or] = [
      { title: { [Op.iLike]: `%${search}%` } },
      { invitation_code: { [Op.iLike]: `%${search}%` } },
    ];
  }

  const { count, rows } = await Challenge.findAndCountAll({
    where: whereClause,
    include: [
      {
        model: User,
        as: 'organizer',
        attributes: ['id', 'first_name', 'last_name', 'email'],
      },
      {
        model: ChallengeCategory,
        as: 'category',
        attributes: ['id', 'name', 'description'],
      },
    ],
    order: [['created_at', 'DESC']],
    limit,
    offset,
  });

  return {
    challenges: rows,
    pagination: {
      total: count,
      page,
      limit,
      totalPages: Math.ceil(count / limit),
    },
  };
};

export const deleteChallenge = async (id: string) => {
  const deletedCount = await Challenge.destroy({
    where: { id },
  });

  return deletedCount > 0;
};

export const createChallenge = async (
  challenge: ChallengeCreationAttributes
) => {
  const newChallenge = await Challenge.create(challenge);

  return newChallenge.get();
};

export const updateChallenge = async (
  id: string,
  challenge: ChallengeUpdateAttributes
) => {
  const updatedChallenge = await Challenge.update(challenge, {
    where: { id },
    returning: true,
  });

  return updatedChallenge[1][0];
};

export const activateUnpaidChallenge = async (
  id: string,
  status: ChallengeStatus
) => {
  const [, rows] = await Challenge.update(
    { status, activated_at: new Date() },
    { where: { id, status: ChallengeStatus.UNPAID }, returning: true }
  );

  return rows[0];
};

export const addIdleWeek = async (id: string) =>
  Challenge.increment('idle_weeks', { where: { id } });

export const swapChallengePaymentIntent = async (
  id: string,
  previousIntentId: string | null,
  nextIntentId: string,
  pricingTier: PricingTier
) => {
  const [count] = await Challenge.update(
    { payment_intent_id: nextIntentId, pricing_tier: pricingTier },
    { where: { id, payment_intent_id: previousIntentId } as never }
  );

  return count > 0;
};

export const getChallengeByPaymentIntentId = async (
  paymentIntentId: string
) => {
  const challenge = await Challenge.findOne({
    where: { payment_intent_id: paymentIntentId },
  });

  return challenge?.dataValues;
};
