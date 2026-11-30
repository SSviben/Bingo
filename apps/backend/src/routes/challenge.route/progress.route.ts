import { Router } from 'express';
import {
  actionProgress,
  getProgress,
  startProgress,
} from '../../controllers/progress.controller';
import { authMiddleware } from '../../middleware/auth';
import { requireMember } from '../../middleware/permissionHandler';

const router = Router({ mergeParams: true });

router.post('/', authMiddleware, requireMember, startProgress);
router.patch(
  '/:card_number/:action',
  authMiddleware,
  requireMember,
  actionProgress
);
router.get('/', authMiddleware, requireMember, getProgress);

export default router;
