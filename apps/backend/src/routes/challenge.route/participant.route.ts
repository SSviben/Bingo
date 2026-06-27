import { Router } from 'express';
import {
  createParticipants,
  getParticipants,
  removeParticipant,
} from '../../controllers/participant.controller';
import { ParticipantRole } from '../../interfaces';
import { authMiddleware } from '../../middleware/auth';
import { requireParticipantRole } from '../../middleware/permissionHandler';
import requestValidator from '../../middleware/requestValidator';
import { createParticipantSchema } from '../../schemas';

const router = Router({ mergeParams: true });

router.get(
  '/',
  authMiddleware,
  requireParticipantRole([ParticipantRole.ORGANIZER]),
  getParticipants
);

router.post(
  '/',
  authMiddleware,
  requireParticipantRole([ParticipantRole.ORGANIZER]),
  requestValidator.body(createParticipantSchema),
  createParticipants
);

router.delete(
  '/:id',
  authMiddleware,
  requireParticipantRole([ParticipantRole.ORGANIZER]),
  removeParticipant
)

export default router;
