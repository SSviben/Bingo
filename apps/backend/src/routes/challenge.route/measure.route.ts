import { Router } from 'express';
import {
  getCurrentWeekMeasures,
  getHistory,
  measurement,
} from '../../controllers/measure.controller';
import { authMiddleware } from '../../middleware/auth';
import { requireMember } from '../../middleware/permissionHandler';
import requestValidator from '../../middleware/requestValidator';
import { createMeasureSchema } from '../../schemas';

const router = Router({ mergeParams: true });

router.post(
  '/',
  authMiddleware,
  requireMember,
  requestValidator.body(createMeasureSchema),
  measurement
);
router.get('/history', authMiddleware, requireMember, getHistory);
router.get('/', authMiddleware, requireMember, getCurrentWeekMeasures);

export default router;
