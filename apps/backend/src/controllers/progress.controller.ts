import { NextFunction, Response } from 'express';
import { AuthRequest } from '../interfaces';
import { MessageCreationAttributes } from '../interfaces/message.interface';
import {
  createProgress,
  getBingoCardsByIds,
  getBingoTask,
  getCurrentBingoTask,
  getProgress as getProgressService,
  updateProgress,
} from '../services/database.service';
import { createMessage } from '../services/database.service/message.service';
import { firebaseService } from '../services/firebase.service';
import { sendMessageNotification } from '../services/notification.service';
import { AppError } from '../utils/error';

// Start progress
export const startProgress = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challenge_id = req.params['challenge_id'] || '';
    const userId = req.user?.id || '';

    const bingoTask = await getCurrentBingoTask(challenge_id || '');

    if (!bingoTask) {
      return next(new AppError(new Error('Bingo task not found'), 404));
    }

    const initialProgress = {
      user_id: userId,
      bingo_task_id: bingoTask?.id,
      current_progress: Array(bingoTask?.card_ids.length).fill('unmark'),
      points_earned: 0,
      awards: [],
    };

    const progress = await createProgress(initialProgress);

    res.status(201).json({
      message: 'Progress created successfully',
      data: progress,
    });
  } catch (error) {
    return next(new AppError(error as Error, 500));
  }
};

// Update progress
export const actionProgress = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { challenge_id, card_number, action } = req.params;
    const user = req.user;

    const currentWeekBingoTask = await getCurrentBingoTask(challenge_id || '');

    const cardIdx = Number(card_number);
    if (!currentWeekBingoTask?.week_number || isNaN(cardIdx) || cardIdx < 0) {
      return next(new AppError(new Error('please provide a valid card'), 400));
    }

    const progress = await getProgressService(
      user?.id || '',
      currentWeekBingoTask.id
    );

    if (!progress) {
      return next(new AppError(new Error('Progress not found'), 404));
    }

    if (
      !Array.isArray(progress.current_progress) ||
      cardIdx >= progress.current_progress.length
    ) {
      return next(new AppError(new Error('Invalid card index'), 400));
    }

    if (progress.completion_date) {
      return next(new AppError(new Error('Bingo already completed'), 400));
    }

    if (action === 'unmark' || action === 'mark') {
      progress.current_progress[cardIdx] = action;
    } else if (action === 'check') {
      progress.current_progress[cardIdx] = new Date().toISOString();
    } else {
      return next(new AppError(new Error('Invalid action'), 400));
    }

    if (
      progress.current_progress.every(
        item => item !== 'mark' && item !== 'unmark'
      )
    ) {
      progress.completion_date = new Date();

      try {
        const userName = user
          ? `${user.first_name} ${user.last_name}`.trim()
          : 'Someone';
        const messageContent = `${userName} completed Bingo! 🎉`;

        const messageData: MessageCreationAttributes = {
          content: messageContent,
          challenge_id: challenge_id || '',
          sent_time: new Date(),
        };

        const message = await createMessage(messageData);

        firebaseService.writeMessageNotification(
          challenge_id || '',
          message.id,
          {
            id: message.id,
            challenge_id: challenge_id || '',
            sent_by: 'System',
            sent_time: message.sent_time?.toISOString() || new Date().toISOString(),
          }
        );

        sendMessageNotification(
          challenge_id || '',
          message.id,
          'System',
          messageContent
        );
      } catch (error) {
        console.error('Failed to send bingo completion notification:', error);
      }
    } else {
      progress.completion_date = null;
    }

    const updatedProgress = await updateProgress(progress.id, progress);

    res.status(200).json({
      message: 'Progress updated successfully',
      data: updatedProgress,
    });
  } catch (error) {
    return next(new AppError(error as Error, 500));
  }
};

// Get progress
export const getProgress = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challenge_id = req.params['challenge_id'] || '';
    const user_id = req.user?.id || '';
    const week = req.query['week'] || '';

    let bingoTask = null;
    if (week) {
      bingoTask = await getBingoTask(challenge_id, Number(week));
    } else {
      bingoTask = await getCurrentBingoTask(challenge_id);
    }

    const progress = await getProgressService(user_id, bingoTask?.id || '');

    const bingoCards = await getBingoCardsByIds(bingoTask?.card_ids || []);

    res.json({
      message: 'Progress fetched successfully',
      data: {
        ...progress,
        card_ids: bingoTask?.card_ids || [],
        bingoCards,
      },
    });
  } catch (error) {
    return next(new AppError(error as Error, 500));
  }
};
