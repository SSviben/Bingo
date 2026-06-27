import { NextFunction, Response } from 'express';
import { AuthRequest } from '../interfaces';
import {
  createChallengeCategory as createChallengeCategoryService,
  getAllChallengeCategories,
} from '../services/database.service/challengeCategory.service';
import { AppError } from '../utils/error';

// Get all challenge categories
export const getChallengeCategories = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeCategories = await getAllChallengeCategories();
    res.status(200).json({
      message: 'Challenge categories fetched successfully',
      data: challengeCategories,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Create a challenge category
export const createChallengeCategory = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeCategory = await createChallengeCategoryService(req.body);
    res.status(200).json({
      message: 'Challenge category created successfully',
      data: challengeCategory,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
