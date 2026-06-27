import { Router } from 'express';
import {
  createBingoCard,
  getBingoCards,
  deleteBingoCardById
} from '../controllers/bingoCard.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import { createBingoCardSchema } from '../schemas/bingoCard.schema';

const router = Router();

router.get('/', authMiddleware, getBingoCards);
router.post(
  '/',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  requestValidator.body(createBingoCardSchema),
  createBingoCard
);
router.delete('/:id', authMiddleware, requireUserole([Role.ADMIN]), deleteBingoCardById);

export default router;
