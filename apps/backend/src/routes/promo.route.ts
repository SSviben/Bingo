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
import { requireUserRole } from '../middleware/permissionHandler';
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
  requireUserRole([Role.ADMIN]),
  requestValidator.body(generatePromoSchema),
  generatePromoCode
);
router.post(
  '/validate',
  authMiddleware,
  requireUserRole([Role.USER]),
  requestValidator.body(validatePromoSchema),
  validatePromoCodeController
);
router.post(
  '/pay',
  authMiddleware,
  requireUserRole([Role.USER]),
  requestValidator.body(payWithPromoSchema),
  payWithPromoCode
);
router.patch(
  '/:id/toggle',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  togglePromoStatus
);
router.patch(
  '/:id',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  requestValidator.body(updatePromoSchema),
  updatePromo
);
router.get('/', authMiddleware, requireUserRole([Role.ADMIN]), getPromos);
router.delete(
  '/:id',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  deletePromo
);

export default router;
