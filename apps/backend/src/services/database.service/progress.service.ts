import { Progress, User } from '../../database/models';
import { PRIVATE_USER_FIELDS } from '../../database/models/User';
import {
  ProgressCreationAttributes,
  ProgressUpdateAttributes
} from '../../interfaces';

export const getProgress = async (user_id: string, bingo_task_id: string) => {
  try {
    const progress = await Progress.findOne({
      where: { user_id, bingo_task_id },
      raw: true,
      nest: true,
    });
    return progress;
  } catch (error) {
    console.error('Error fetching progress:', error);
    throw error;
  }
};

export const getMyProgress = async (challenge_id: string, user_id: string) => {
  const progresses = await Progress.findAll<Progress>({
    where: { user_id },
    include: [
      {
        model: User,
        as: 'user',
        attributes: { exclude: PRIVATE_USER_FIELDS },
      },
      {
        association: 'bingo_task',
        where: { challenge_id },
        required: true,
      },
    ],
  });
  return progresses;
};

export const getProgressesByBingoTask = async (bingo_task_id: string) => {
  return await Progress.findAll<Progress>({
    where: { bingo_task_id },
    include: [{ model: User, as: 'user', attributes: { exclude: PRIVATE_USER_FIELDS } }],
  });
};

export const createProgress = async (progress: ProgressCreationAttributes) => {
  const newProgress = await Progress.create(progress);
  return newProgress.get();
};

export const updateProgress = async (
  id: string,
  progress: ProgressUpdateAttributes
) => {
  const updatedProgress = await Progress.update(progress, {
    where: { id },
    returning: true,
  });
  return updatedProgress[1]?.[0]?.get();
};
