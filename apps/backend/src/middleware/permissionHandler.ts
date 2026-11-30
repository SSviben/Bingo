import { NextFunction, Response } from 'express';
import {
  AuthRequest,
  ParticipantRole,
  ParticipantStatus,
  Role,
} from '../interfaces';
import { getParticipantByUserIdAndChallengeId } from '../services/database.service';
import { AppError } from '../utils/error';

export function requireUserRole(roles: Role[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(
        new AppError(new Error('Access denied. Authentication required.'), 401)
      );
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        new AppError(new Error('Access denied. Insufficient permissions.'), 403)
      );
      return;
    }

    next();
  };
}

const MEMBER_STATUSES: string[] = [
  ParticipantStatus.JOINED,
  ParticipantStatus.FINISHED,
];

const deny = (message: string, status: number) =>
  new AppError(new Error(message), status);

const loadParticipant = async (req: AuthRequest) => {
  const userId = req.user?.id;
  const challengeId = req.params['challenge_id'];

  if (!userId) {
    throw deny('Access denied. Authentication required.', 401);
  }

  if (!challengeId) {
    throw deny('Challenge ID is required.', 400);
  }

  const participant = await getParticipantByUserIdAndChallengeId(
    userId,
    challengeId
  );

  if (!participant) {
    throw deny('Access denied. You are not a participant of this challenge.', 403);
  }

  return participant;
};

const toAppError = (error: unknown) =>
  error instanceof AppError ? error : new AppError(error as Error, 400);

export function requireParticipantRole(roles: ParticipantRole[]) {
  return async (
    req: AuthRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const participant = await loadParticipant(req);

      const participantRoles: ParticipantRole[] = [ParticipantRole.PARTICIPANT];
      if (participant.is_organizer) {
        participantRoles.push(ParticipantRole.ORGANIZER);
      }

      if (!roles.some(role => participantRoles.includes(role))) {
        return next(
          deny(
            `Access denied. You are not a ${roles.join(' or ')} of this challenge.`,
            403
          )
        );
      }

      next();
    } catch (error) {
      next(toAppError(error));
    }
  };
}

export const requireMember = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const participant = await loadParticipant(req);

    if (!MEMBER_STATUSES.includes(participant.status)) {
      return next(deny('Access denied. You have not joined this challenge.', 403));
    }

    next();
  } catch (error) {
    next(toAppError(error));
  }
};
