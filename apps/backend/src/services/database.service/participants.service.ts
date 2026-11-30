import { Challenge, Participant, User } from '../../database/models';
import {
  ParticipantCreationAttributes,
  ParticipantStatus,
  ParticipantUpdateAttributes,
} from '../../interfaces';

export const getParticipantByUserIdAndChallengeId = async (
  userId: string,
  challengeId: string
) => {
  const participant = await Participant.findOne({
    where: { user_id: userId, challenge_id: challengeId },
  });

  return participant;
};

export const getParticipantByEmailAndChallengeId = async (
  email: string,
  challengeId: string
) => {
  const participant = await Participant.findOne({
    where: { email, challenge_id: challengeId },
  });

  return participant;
};

export const getParticipants = async (
  userId?: string,
  challengeId?: string,
  status?: ParticipantStatus,
  includePushToken: boolean = false
) => {
  const whereClause: Record<string, string | number> = {};

  if (userId) {
    whereClause['user_id'] = userId;
  }

  if (challengeId) {
    whereClause['challenge_id'] = challengeId;
  }

  if (status) {
    whereClause['status'] = status;
  }

  const participants = await Participant.findAll({
    where: whereClause,
    include: [
      {
        model: Challenge,
        as: 'challenge',
        include: [{ association: 'category' }],
      },
      {
        model: User,
        as: 'user',
        attributes: {
          exclude: includePushToken ? ['password'] : ['password', 'fcm_token'],
        },
      },
    ],
    raw: true,
    nest: true,
  });

  return participants;
};

export const getParticipantById = async (id: string) => {
  const participant = await Participant.findByPk(id);
  return participant;
};

export const updateParticipant = async (
  id: string,
  participant: ParticipantUpdateAttributes
) => {
  const updatedParticipant = await Participant.update(participant, {
    where: { id },
    returning: true,
  });

  return updatedParticipant[1][0];
};

export const createParticipants = async (
  participants: ParticipantCreationAttributes[]
) => {
  const newParticipants = await Participant.bulkCreate(participants, {
    returning: true,
  });

  return newParticipants.map(participant => participant.get());
};

export const removeParticipantById = async (id: string) => {
  const deletedParticipant = await Participant.destroy({ where: { id } });

  return deletedParticipant;
};
