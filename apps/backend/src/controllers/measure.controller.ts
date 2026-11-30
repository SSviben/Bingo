import { NextFunction, Response } from 'express';
import { AuthRequest } from '../interfaces';
import {
  createMeasure,
  getCurrentBingoTask,
  getMeasures,
  getMeasuresByWeekNumber,
} from '../services/database.service';
import { AppError } from '../utils/error';

export const measurement = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { type, value } = req.body;
    const challenge_id = req.params['challenge_id'] || '';
    const user_id = req.user?.id || '';

    const currentBingoTask = await getCurrentBingoTask(challenge_id || '');
    const week_number = currentBingoTask?.week_number;

    if (!week_number) {
      return next(
        new AppError(new Error('There is no bingo task in this week'), 404)
      );
    }

    const measure = await createMeasure({
      user_id,
      challenge_id,
      week_number,
      type,
      value,
    });

    res
      .status(201)
      .json({ message: 'Measure created successfully', data: measure });
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    return next(new AppError(error as Error, 500));
  }
};

export const getCurrentWeekMeasures = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challenge_id = req.params['challenge_id'] || '';
    const user_id = req.user?.id || '';

    const currentBingoTask = await getCurrentBingoTask(challenge_id || '');
    const currentWeekNumber = currentBingoTask?.week_number;

    if (!currentWeekNumber) {
      return next(
        new AppError(new Error('There is no bingo task in this week'), 404)
      );
    }

    const measures = await getMeasuresByWeekNumber(
      challenge_id,
      currentWeekNumber,
      user_id
    );

    res.json({
      message: 'Measures fetched successfully',
      data: measures,
    });
  } catch (error) {
    return next(new AppError(error as Error, 500));
  }
};

export const getHistory = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challenge_id = req.params['challenge_id'] || '';
    const user_id = req.user?.id || '';

    const measures = await getMeasures(user_id, challenge_id);

    res.json({
      message: 'Measures fetched successfully',
      data: measures,
    });
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    return next(new AppError(error as Error, 500));
  }
};
