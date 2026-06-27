import { Router } from 'express';
import {
  actionProgress,
  getProgress,
  startProgress,
} from '../../controllers/progress.controller';
import { authMiddleware } from '../../middleware/auth';

const router = Router({ mergeParams: true });

router.post('/', authMiddleware, startProgress);
router.patch('/:card_number/:action', authMiddleware, actionProgress);
router.get('/', authMiddleware, getProgress);

export default router;
