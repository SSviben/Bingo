import { Router } from 'express';
import {
  createChallengeCategory,
  getChallengeCategories,
} from '../controllers/challengeCategory.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserRole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import { createChallengeCategorySchema } from '../schemas/challengeCategory.schema';

const router = Router();

router.get('/', authMiddleware, getChallengeCategories);
router.post(
  '/',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  requestValidator.body(createChallengeCategorySchema),
  createChallengeCategory
);

export default router;
