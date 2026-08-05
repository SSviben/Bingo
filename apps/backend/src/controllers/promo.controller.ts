import { NextFunction, Response } from 'express';
import { AuthRequest, ChallengeStatus, PROMO_CODE_LENGTH } from '../interfaces';
import {
  createPromo,
  decrementPromoUsage,
  deletePromo as deletePromoService,
  getChallengeById,
  getPromos as getPromosService,
  togglePromoDeleted as togglePromoDeletedService,
  updateChallenge,
  updatePromo as updatePromoService,
} from '../services/database.service';
import { activateChallengeAfterPayment } from '../services/challengeActivation.service';
import { AppError } from '../utils/error';
import { validatePromoCode } from '../utils/promo';
import { generateCode } from '../utils/random';

export const generatePromoCode = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { expiration_duration, usage_limit } = req.body;
    const expiration_date = new Date(
      Date.now() + expiration_duration * 24 * 60 * 60 * 1000
    );

    const promoCode = generateCode(PROMO_CODE_LENGTH);

    const promo = await createPromo({
      code: promoCode,
      expiration_date,
      usage_limit,
      deleted: false,
    });

    res.status(201).json({
      message: 'Promo generated successfully',
      data: promo,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const validatePromoCodeController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { code } = req.body;
    const validation = await validatePromoCode(code);

    if (!validation.isValid) {
      return next(validation.error);
    }

    res.status(200).json({
      message: 'Promo code validated successfully',
      data: validation.promo,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const getPromos = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const promos = await getPromosService();
    res.status(200).json({
      message: 'Promos fetched successfully',
      data: promos,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const payWithPromoCode = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { challenge_id, code } = req.body;

    // Check if challenge exists, is owned by the caller, and is unpaid. Ownership
    // is checked here rather than by requireParticipantRole because challenge_id
    // arrives in the body, not as a :challenge_id route param.
    const challenge = await getChallengeById(challenge_id);
    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    if (challenge.organizer_id !== req.user?.id) {
      return next(
        new AppError(
          new Error('Only the organizer can redeem a promo code for this challenge'),
          403
        )
      );
    }

    // Validate promo code
    const validation = await validatePromoCode(code);
    if (!validation.isValid) {
      return next(validation.error);
    }

    const promo = validation.promo;

    if (challenge.status !== ChallengeStatus.UNPAID) {
      return next(
        new AppError(new Error('Challenge is not in unpaid status'), 400)
      );
    }

    await updateChallenge(challenge_id, { promo_code: code });

    // Activate through the same path as Stripe and Apple IAP, so a promo-paid
    // challenge starting today goes ACTIVE with its first bingo task running
    // instead of idling in PENDING until the nightly job.
    const activated = await activateChallengeAfterPayment(challenge);

    // Consume the code only after activation succeeds. Decrementing first meant
    // a failure here burnt a use and left the organizer with nothing.
    await decrementPromoUsage(promo.id);

    res.status(200).json({
      message: 'Payment with promo code successful',
      data: {
        challenge_id,
        promo_code: code,
        status: activated?.status ?? ChallengeStatus.PENDING,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const deletePromo = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;
    await deletePromoService(id as string);
    res.status(200).json({
      message: 'Promo expired successfully',
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const togglePromoStatus = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;
    const updatedPromo = await togglePromoDeletedService(id as string);

    if (!updatedPromo) {
      return next(new AppError(new Error('Promo not found'), 404));
    }

    res.status(200).json({
      message: 'Promo status toggled successfully',
      data: updatedPromo,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const updatePromo = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;
    const { expiration_duration, usage_limit } = req.body;
    const updatedPromo = await updatePromoService(id as string, {
      expiration_date: new Date(Date.now() + expiration_duration * 24 * 60 * 60 * 1000),
      usage_limit,
    });
    res.status(200).json({
      message: 'Promo updated successfully',
      data: updatedPromo,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
