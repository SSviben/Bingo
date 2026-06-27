import { Router } from 'express';
import {
  deletePromo,
  generatePromoCode,
  getPromos,
  togglePromoStatus,
  updatePromo,
  payWithPromoCode,
  validatePromoCodeController,
} from '../controllers/promo.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import {
  generatePromoSchema,
  payWithPromoSchema,
  validatePromoSchema,
  updatePromoSchema
} from '../schemas';

const router = Router();

router.post(
  '/',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  requestValidator.body(generatePromoSchema),
  generatePromoCode
);
router.post(
  '/validate',
  authMiddleware,
  requireUserole([Role.USER]),
  requestValidator.body(validatePromoSchema),
  validatePromoCodeController
);
router.post(
  '/pay',
  authMiddleware,
  requireUserole([Role.USER]),
  requestValidator.body(payWithPromoSchema),
  payWithPromoCode
);
router.patch(
  '/:id/toggle',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  togglePromoStatus
);
router.patch(
  '/:id',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  requestValidator.body(updatePromoSchema),
  updatePromo
);
router.get('/', authMiddleware, requireUserole([Role.ADMIN]), getPromos);
router.delete(
  '/:id',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  deletePromo
);

export default router;
