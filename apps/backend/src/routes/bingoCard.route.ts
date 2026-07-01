import { Router } from 'express';
import {
  createBingoCard,
  getBingoCards,
  deleteBingoCardById
} from '../controllers/bingoCard.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserRole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import { createBingoCardSchema } from '../schemas/bingoCard.schema';

const router = Router();

router.get('/', authMiddleware, getBingoCards);
router.post(
  '/',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  requestValidator.body(createBingoCardSchema),
  createBingoCard
);
router.delete('/:id', authMiddleware, requireUserRole([Role.ADMIN]), deleteBingoCardById);

export default router;
