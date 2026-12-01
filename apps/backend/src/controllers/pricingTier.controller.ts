import { NextFunction, Response } from 'express';
import { AuthRequest } from '../interfaces';
import {
  countUsersByIds,
  createGrant,
  deleteGrant,
  getGrantById,
  listGrants,
  updateGrant,
} from '../services/database.service/pricingTierGrant.service';
import { AppError } from '../utils/error';

const DAY_MS = 24 * 60 * 60 * 1000;
const START_GRACE_MS = 5 * 60 * 1000;

const fail = (message: string, status: number) =>
  new AppError(new Error(message), status);

const uniqueKnownUserIds = async (userIds: string[]) => {
  const unique = [...new Set(userIds)];
  const known = await countUsersByIds(unique);
  return known === unique.length ? unique : null;
};

export const getPricingTierGrants = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    res.status(200).json({
      message: 'Pricing tier grants fetched successfully',
      data: await listGrants(),
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const createPricingTierGrant = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { applies_to_all, user_ids, tier, starts_at, duration_days, note } = req.body;

    const userIds = applies_to_all ? [] : await uniqueKnownUserIds(user_ids);
    if (!userIds) {
      return next(fail('One or more users were not found', 400));
    }

    const startsAt = starts_at ? new Date(starts_at) : new Date();
    if (startsAt.getTime() < Date.now() - START_GRACE_MS) {
      return next(fail('The start cannot be in the past', 400));
    }
    const endsAt = duration_days
      ? new Date(startsAt.getTime() + duration_days * DAY_MS)
      : null;

    const id = await createGrant(
      {
        applies_to_all: applies_to_all === true,
        tier,
        starts_at: startsAt,
        ends_at: endsAt,
        note: note || null,
        created_by: req.user?.id ?? null,
      },
      userIds
    );

    res.status(201).json({
      message: 'Pricing tier grant created successfully',
      data: await getGrantById(id),
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const updatePricingTierGrant = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = req.params['id'] || '';
    const { ends_at, end_now, note, user_ids } = req.body;

    const grant = await getGrantById(id);
    if (!grant) {
      return next(fail('Pricing tier grant not found', 404));
    }

    if (user_ids && grant.applies_to_all) {
      return next(fail('An all-users grant has no user list to edit', 400));
    }

    const userIds = user_ids ? await uniqueKnownUserIds(user_ids) : undefined;
    if (userIds === null) {
      return next(fail('One or more users were not found', 400));
    }

    if (end_now && grant.starts_at > new Date()) {
      return next(fail('This grant has not started yet. Delete it instead.', 400));
    }

    const endsAt = end_now ? new Date() : ends_at ? new Date(ends_at) : ends_at;
    if (endsAt && endsAt <= grant.starts_at) {
      return next(fail('The end must be after the start', 400));
    }

    await updateGrant(
      id,
      {
        ...(endsAt !== undefined && { ends_at: endsAt }),
        ...(note !== undefined && { note: note || null }),
      },
      userIds
    );

    res.status(200).json({
      message: 'Pricing tier grant updated successfully',
      data: await getGrantById(id),
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const deletePricingTierGrant = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = req.params['id'] || '';

    const grant = await getGrantById(id);
    if (!grant) {
      return next(fail('Pricing tier grant not found', 404));
    }

    if (grant.starts_at <= new Date()) {
      return next(fail('A grant that has started can only be ended, not deleted', 400));
    }

    await deleteGrant(id);

    res.status(200).json({ message: 'Pricing tier grant deleted successfully' });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
