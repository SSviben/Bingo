import { NextFunction, Response } from 'express';
import { AuthRequest } from '../interfaces/common.interface';
import { ParticipantRole } from '../interfaces/participant.interface';
import { Role } from '../interfaces/user.interface';
import { getParticipantByUserIdAndChallengeId } from '../services/database.service';
import { AppError } from '../utils/error';

export function requireUserole(roles: Role[]) {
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

export function requireParticipantRole(roles: ParticipantRole[]) {
  return async (
    req: AuthRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    const userId = req.user?.id;
    const challengeId = req.params['challenge_id'];

    if (!userId) {
      return next(
        new AppError(new Error('Access denied. Authentication required.'), 401)
      );
    }

    if (!challengeId) {
      return next(new AppError(new Error('Challenge ID is required.'), 400));
    }

    const participant = await getParticipantByUserIdAndChallengeId(
      userId,
      challengeId
    );

    if (!participant) {
      return next(
        new AppError(
          new Error(
            'Access denied. You are not a participant of this challenge.'
          ),
          403
        )
      );
    }

    const participantRoles: ParticipantRole[] = [ParticipantRole.PARTICIPANT];
    if (participant.is_organizer) {
      participantRoles.push(ParticipantRole.ORGANIZER);
    }

    if (!roles.some(role => participantRoles.includes(role))) {
      return next(
        new AppError(
          new Error(
            `Access denied. You are not a ${roles.join(
              ' or '
            )} of this challenge.`
          ),
          403
        )
      );
    }

    next();
  };
}
