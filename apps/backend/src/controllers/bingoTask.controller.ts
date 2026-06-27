import { NextFunction, Response } from 'express';
import {
  AuthRequest,
  BingoCardAttributes,
  BingoCardType,
  IBase,
} from '../interfaces';
import {
  BingoTaskAttributes,
  BingoTaskStatus,
} from '../interfaces/bingoTask.interface';
import {
  createBingoCards,
  createBingoTask,
  getBingoCardsByIds,
  getBingoTask,
  updateBingoTask,
} from '../services/database.service';
import { getChallengeById } from '../services/database.service/challenge.service';
import { firebaseService } from '../services/firebase.service';
import { AppError } from '../utils/error';
import { shuffleArray } from '../utils/random';

// Create bingo task
export const addBingoTask = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { default_cards, custom_cards } = req.body;
    const week_number = req.params['week_number'];
    const challenge_id = req.params['challenge_id'];

    const challenge = await getChallengeById(challenge_id || '');

    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    // Create custom bingo cards
    const bingoCards = await createBingoCards(
      (custom_cards || []).map((card: IBase) => ({
        name: card['title'],
        color: card['color'],
        type: BingoCardType.CUSTOM,
        category_ids: [challenge.category_id],
        created_by: req.user?.id,
      }))
    );

    const customCardTasks: string[] = bingoCards.flatMap(
      (card: BingoCardAttributes) => {
        const count = custom_cards.find(
          (c: IBase) => c['title'] === card.name
        )?.count;
        return Array(count).fill(card.id);
      }
    );

    const cardTask: string[] = shuffleArray([
      ...default_cards,
      ...customCardTasks,
    ]);

    const bingoTask = await getBingoTask(
      challenge_id || '',
      Number(week_number)
    );
    let updatedBingoTask: BingoTaskAttributes | undefined = undefined;
    let shouldNotify = false;

    if (!bingoTask) {
      updatedBingoTask = await createBingoTask({
        card_ids: cardTask,
        week_number: Number(week_number),
        challenge_id: challenge_id || '',
        status:
          cardTask.length === challenge.card_size
            ? BingoTaskStatus.Ready
            : BingoTaskStatus.NotReady,
      });
      shouldNotify = updatedBingoTask?.status === BingoTaskStatus.Ready;
    } else {
      const previousStatus = bingoTask.status;
      updatedBingoTask = await updateBingoTask(bingoTask.id, {
        card_ids: cardTask,
        status:
          cardTask.length === challenge.card_size
            ? BingoTaskStatus.Ready
            : BingoTaskStatus.NotReady,
      });
      shouldNotify = previousStatus !== BingoTaskStatus.Ready && updatedBingoTask?.status === BingoTaskStatus.Ready;
    }

    if (shouldNotify) {
      try {
        await firebaseService.writeChallengeUpdateNotification(challenge_id || '');
      } catch (error) {
        // Continue even if Firebase notification fails
      }
    }

    res.status(200).json({
      message: 'Bingo task updated successfully',
      data: updatedBingoTask,
    });
    return;
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Get bingo task by id
export const showBingoTask = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { challenge_id, week_number } = req.params;

    const bingoTask = await getBingoTask(
      challenge_id || '',
      Number(week_number)
    );

    if (!bingoTask) {
      res.status(200).json({
        message: 'Bingo task not found',
        data: [],
      });
      return;
    }

    // Fetch associated bingo cards using the card_ids array
    const bingoCards = await getBingoCardsByIds(bingoTask.card_ids);

    res.status(200).json({
      message: 'Bingo task fetched successfully',
      data: {
        ...bingoTask,
        bingoCards,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
