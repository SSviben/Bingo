import { Router } from 'express';
import {
  deleteChallengeAdmin,
  getAllChallengesAdmin,
  startNextWeek,
  updateChallengeStatus,
} from '../../controllers/adminChallenge.controller';
import requestValidator from '../../middleware/requestValidator';
import { updateChallengeStatusSchema } from '../../schemas/challenge.schema';

const router = Router();

router.get(
  '/',
  getAllChallengesAdmin
);

router.post(
  '/:challenge_id/start-next-week',
  startNextWeek
);

router.delete(
  '/:challenge_id',
  deleteChallengeAdmin
);

router.patch(
  '/:challenge_id/status',
  requestValidator.body(updateChallengeStatusSchema),
  updateChallengeStatus
);

export default router;

