import { Router } from 'express';
import {
  addBingoTask,
  showBingoTask,
} from '../../controllers/bingoTask.controller';
import { ParticipantRole } from '../../interfaces';
import { authMiddleware } from '../../middleware/auth';
import { requireParticipantRole } from '../../middleware/permissionHandler';
import requestValidator from '../../middleware/requestValidator';
import { createBingoTaskSchema } from '../../schemas';

const router = Router({ mergeParams: true });

router.post(
  '/:week_number',
  authMiddleware,
  requireParticipantRole([ParticipantRole.ORGANIZER]),
  requestValidator.body(createBingoTaskSchema),
  addBingoTask
);
router.get('/:week_number', authMiddleware, showBingoTask);

export default router;
