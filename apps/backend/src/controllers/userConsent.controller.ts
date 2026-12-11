import { NextFunction, Response } from 'express';
import { AuthRequest } from '../interfaces';
import { withdrawMarketingConsent } from '../services/database.service';
import { AppError } from '../utils/error';

export const optOutUserOfMarketing = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = req.params['id'] || '';
    const withdrawnAt = await withdrawMarketingConsent(id);

    if (!withdrawnAt) {
      return next(
        new AppError(new Error('This user is not opted in to marketing'), 409)
      );
    }

    res.status(200).json({
      message: 'User opted out of marketing successfully',
      data: { id, marketing_consent: false, marketing_consent_at: withdrawnAt },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
