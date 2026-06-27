import { NextFunction, Response } from 'express';
import { Participant } from '../database/models';
import { BingoTaskStatus, CategoryPlan, ChallengeStatus, MessageCreationAttributes, ParticipantStatus } from '../interfaces';
import { AuthRequest } from '../interfaces/common.interface';
import { calculatePointsForBingoTask } from '../jobs/pointCalculator';
import {
  createBingoTask,
  getBingoTask,
  getCurrentBingoTask,
  getLatestBingoTask,
  updateBingoTask,
} from '../services/database.service/bingoTask.service';
import {
  deleteChallenge,
  getAllChallenges,
  getChallengeById,
  updateChallenge,
} from '../services/database.service/challenge.service';
import { createMessage } from '../services/database.service/message.service';
import { firebaseService } from '../services/firebase.service';
import { sendMessageNotification } from '../services/notification.service';
import { AppError } from '../utils/error';

export const getAllChallengesAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const page = Number(req.query['page']) || 1;
    const limit = Number(req.query['limit']) || 10;
    const status = req.query['status'] as ChallengeStatus | undefined;
    const search = req.query['search'] as string | undefined;

    const result = await getAllChallenges(page, limit, status, search);

    const challengesWithCurrentWeek = await Promise.all(
      result.challenges.map(async (challenge) => {
        const [currentBingoTask, totalInvitations, joinedCount] = await Promise.all([
          getCurrentBingoTask(challenge.id),
          Participant.count({
            where: { challenge_id: challenge.id },
          }),
          Participant.count({
            where: {
              challenge_id: challenge.id,
              status: ParticipantStatus.JOINED,
            },
          }),
        ]);

        const challengeData = challenge.toJSON ? challenge.toJSON() : challenge;
        return {
          ...challengeData,
          current_week: currentBingoTask?.week_number ?? null,
          total_invitations: totalInvitations,
          joined_count: joinedCount,
        };
      })
    );

    res.status(200).json({
      message: 'Challenges fetched successfully',
      data: challengesWithCurrentWeek,
      pagination: result.pagination,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const startNextWeek = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeId = req.params['challenge_id'] || '';

    const challenge = await getChallengeById(challengeId);

    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    if (challenge.status === ChallengeStatus.INACTIVE) {
      const latestBingoTask = await getLatestBingoTask(challenge.id);
      const nextWeekNumber = (latestBingoTask?.week_number ?? 0) + 1;
      const nextBingoTask = await getBingoTask(challenge.id, nextWeekNumber);

      if (nextBingoTask && nextBingoTask.status === BingoTaskStatus.Ready) {
        await Promise.all([
          updateBingoTask(nextBingoTask.id, {
            status: BingoTaskStatus.InProgress,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.ACTIVE,
          }),
        ]);
      } else if (!nextBingoTask && latestBingoTask?.card_ids?.length) {
        await Promise.all([
          createBingoTask({
            challenge_id: challenge.id,
            week_number: nextWeekNumber,
            card_ids: latestBingoTask.card_ids,
            status: BingoTaskStatus.InProgress,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.ACTIVE,
          }),
        ]);
      } else if (nextBingoTask && latestBingoTask?.card_ids?.length) {
        await Promise.all([
          updateBingoTask(nextBingoTask.id, {
            card_ids: latestBingoTask.card_ids,
            status: BingoTaskStatus.InProgress,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.ACTIVE,
          }),
        ]);
      } else {
        return next(
          new AppError(new Error('No bingo task available to start next week'), 400)
        );
      }

      try {
        await firebaseService.writeChallengeUpdateNotification(challenge.id);
      } catch (error) {
        // Continue even if Firebase notification fails
      }

      if (challenge?.category_id === 'a35c47e9-dd89-4c39-80e8-88226471070e' && challenge?.plan === CategoryPlan.PRO) {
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

      res.status(200).json({
        message: 'Next week started successfully',
        data: {
          challenge_id: challenge.id,
          week_number: nextWeekNumber,
        },
      });
    } else if (challenge.status === ChallengeStatus.ACTIVE) {
      const currentBingoTask = await getCurrentBingoTask(challenge.id);

      if (!currentBingoTask) {
        return next(
          new AppError(new Error('Current bingo task not found'), 404)
        );
      }

      if ((currentBingoTask.week_number ?? 0) === challenge.duration) {
        return next(
          new AppError(
            new Error('Challenge has reached its final week'),
            400
          )
        );
      }

      const nextWeekNumber = (currentBingoTask.week_number ?? 0) + 1;
      const nextBingoTask = await getBingoTask(challenge.id, nextWeekNumber);

      await calculatePointsForBingoTask(currentBingoTask);

      if (nextBingoTask && nextBingoTask.status === BingoTaskStatus.Ready) {
        await Promise.all([
          updateBingoTask(nextBingoTask.id, {
            status: BingoTaskStatus.InProgress,
          }),
          updateBingoTask(currentBingoTask.id, {
            status: BingoTaskStatus.Finished,
          }),
        ]);
      } else if (!nextBingoTask && currentBingoTask?.card_ids?.length) {
        await Promise.all([
          updateBingoTask(currentBingoTask.id, {
            status: BingoTaskStatus.Finished,
          }),
          createBingoTask({
            challenge_id: challenge.id,
            week_number: nextWeekNumber,
            card_ids: currentBingoTask.card_ids,
            status: BingoTaskStatus.InProgress,
          }),
        ]);
      } else if (nextBingoTask && currentBingoTask?.card_ids?.length) {
        await Promise.all([
          updateBingoTask(currentBingoTask.id, {
            status: BingoTaskStatus.Finished,
          }),
          updateBingoTask(nextBingoTask.id, {
            card_ids: currentBingoTask.card_ids,
            status: BingoTaskStatus.InProgress,
          }),
        ]);
      } else {
        return next(
          new AppError(new Error('No bingo task available to start next week'), 400)
        );
      }

      try {
        await firebaseService.writeChallengeUpdateNotification(challenge.id);
      } catch (error) {
        // Continue even if Firebase notification fails
      }

      if (challenge?.category_id === 'a35c47e9-dd89-4c39-80e8-88226471070e' && challenge?.plan === CategoryPlan.PRO) {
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

      res.status(200).json({
        message: 'Next week started successfully',
        data: {
          challenge_id: challenge.id,
          week_number: nextWeekNumber,
        },
      });
    } else if (challenge.status === ChallengeStatus.PENDING) {
      const firstBingoTask = await getBingoTask(challenge.id, 1);

      if (!firstBingoTask) {
        return next(
          new AppError(new Error('First week bingo task not found'), 404)
        );
      }

      if (firstBingoTask.status !== BingoTaskStatus.Ready) {
        return next(
          new AppError(
            new Error('First week bingo task is not ready'),
            400
          )
        );
      }

      await Promise.all([
        updateBingoTask(firstBingoTask.id, {
          status: BingoTaskStatus.InProgress,
        }),
        updateChallenge(challenge.id, {
          status: ChallengeStatus.ACTIVE,
        }),
      ]);

      try {
        await firebaseService.writeChallengeUpdateNotification(challenge.id);
      } catch (error) {
        // Continue even if Firebase notification fails
      }

      if (challenge?.category_id === 'a35c47e9-dd89-4c39-80e8-88226471070e' && challenge?.plan === CategoryPlan.PRO) {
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

      res.status(200).json({
        message: 'Challenge started successfully',
        data: {
          challenge_id: challenge.id,
          week_number: 1,
        },
      });
    } else {
      return next(
        new AppError(
          new Error(
            'Challenge status does not allow starting next week'
          ),
          400
        )
      );
    }
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const deleteChallengeAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeId = req.params['challenge_id'] || '';

    const challenge = await getChallengeById(challengeId);

    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    const deleted = await deleteChallenge(challengeId);

    if (!deleted) {
      return next(
        new AppError(new Error('Failed to delete challenge'), 500)
      );
    }

    res.status(200).json({
      message: 'Challenge deleted successfully',
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const updateChallengeStatus = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeId = req.params['challenge_id'] || '';
    const { status } = req.body;

    if (!status || !Object.values(ChallengeStatus).includes(status)) {
      return next(
        new AppError(new Error('Invalid status value'), 400)
      );
    }

    const challenge = await getChallengeById(challengeId);

    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    const updatedChallenge = await updateChallenge(challengeId, { status });

    try {
      await firebaseService.writeChallengeUpdateNotification(challengeId);
    } catch (error) {
      // Continue even if Firebase notification fails
    }

    res.status(200).json({
      message: 'Challenge status updated successfully',
      data: updatedChallenge,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

