import { NextFunction, Response } from 'express';
import { AuthRequest } from '../interfaces';
import { firebaseService } from '../services/firebase.service';
import { AppError } from '../utils/error';

export const getFirebaseToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      throw new AppError(new Error('Access denied. No user on request.'), 401);
    }

    const token = await firebaseService.createCustomToken(userId);

    res.json({
      message: 'Firebase token issued successfully',
      data: { token },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    next(new AppError(error as Error, 500));
  }
};
