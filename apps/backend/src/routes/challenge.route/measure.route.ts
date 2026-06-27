import { Router } from 'express';
import {
  getCurrentWeekMeasures,
  getHistory,
  measurement,
} from '../../controllers/measure.controller';
import { authMiddleware } from '../../middleware/auth';
import requestValidator from '../../middleware/requestValidator';
import { createMeasureSchema } from '../../schemas';

const router = Router({ mergeParams: true });

router.post(
  '/',
  authMiddleware,
  requestValidator.body(createMeasureSchema),
  measurement
);
router.get('/history', authMiddleware, getHistory);
router.get('/', authMiddleware, getCurrentWeekMeasures);

export default router;
