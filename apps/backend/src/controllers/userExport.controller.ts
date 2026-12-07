import { NextFunction, Request, Response } from 'express';
import { AuthRequest, Role } from '../interfaces';
import { getUserEmailList, UserFilterParams } from '../services/database.service';
import { AppError } from '../utils/error';

export const parseUserFilters = (query: Request['query']): UserFilterParams => {
  const filters: UserFilterParams = {};
  const { search, role, marketing_consent: consent } = query;

  if (typeof search === 'string' && search) filters.search = search;
  if (role === Role.ADMIN || role === Role.USER) filters.role = role;
  if (consent === 'true' || consent === 'false') {
    filters.marketing_consent = consent === 'true';
  }

  return filters;
};

export const exportUserEmails = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const users = await getUserEmailList({
      ...parseUserFilters(req.query),
      role: Role.USER,
    });

    res.status(200).json({
      message: 'User email list fetched successfully',
      data: { users },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
