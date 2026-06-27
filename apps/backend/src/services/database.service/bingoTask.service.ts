import { Op } from 'sequelize';
import { BingoTask } from '../../database/models';
import {
  BingoTaskCreationAttributes,
  BingoTaskStatus,
  BingoTaskUpdateAttributes,
} from '../../interfaces';

export const getCurrentBingoTask = async (challenge_id: string) => {
  const bingoTask = await BingoTask.findOne({
    where: { challenge_id, status: BingoTaskStatus.InProgress },
    raw: true,
    nest: true,
  });

  if (!bingoTask) {
    return null;
  }

  return bingoTask;
};

export const getLatestBingoTask = async (challenge_id: string) => {
  const latestBingoTask = await BingoTask.findOne({
    where: {
      challenge_id,
      status: {
        [Op.or]: [BingoTaskStatus.InProgress, BingoTaskStatus.Finished],
      },
    },
    order: [['week_number', 'DESC']],
  });

  return latestBingoTask;
};

export const getBingoTask = async (
  challenge_id: string,
  week_number: number
) => {
  const bingoTask = await BingoTask.findOne({
    where: { challenge_id, week_number },
    raw: true,
    nest: true,
  });
  return bingoTask;
};

export const createBingoTask = async (
  bingoTask: BingoTaskCreationAttributes
) => {
  const newBingoTask = await BingoTask.create(bingoTask, {
    returning: true,
  });
  return newBingoTask.get();
};

export const updateBingoTask = async (
  id: string,
  bingoTask: BingoTaskUpdateAttributes
) => {
  const updatedBingoTask = await BingoTask.update(bingoTask, {
    where: { id },
    returning: true,
  });
  return updatedBingoTask[1]?.[0]?.get();
};
