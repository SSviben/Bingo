import { Router } from 'express';
import {
  confirmPayment,
  getClientSecret,
  getDailyRevenueController,
  getMonthlyRevenueController,
  getPaymentPlans,
  getRevenueByDateRangeController,
  getTotalRevenueController,
  getWeeklyRevenueController,
  paymentWebhook,
  verifyApplePayment,
} from '../controllers/payment.controller';
import {
  activateComplimentary,
  getPricing,
} from '../controllers/pricing.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserRole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import {
  complimentarySchema,
  confirmPaymentSchema,
  getClientSecretSchema,
  verifyApplePaymentSchema,
} from '../schemas';

const router = Router();

router.post(
  '/confirm',
  authMiddleware,
  requestValidator.body(confirmPaymentSchema),
  confirmPayment
);
router.get(
  '/client-secret',
  authMiddleware,
  requestValidator.query(getClientSecretSchema),
  getClientSecret
);
router.get('/plans', authMiddleware, getPaymentPlans);
router.get('/pricing', authMiddleware, getPricing);
router.post(
  '/complimentary',
  authMiddleware,
  requestValidator.body(complimentarySchema),
  activateComplimentary
);
router.post(
  '/apple/verify',
  authMiddleware,
  requestValidator.body(verifyApplePaymentSchema),
  verifyApplePayment
);
router.post('/webhook', paymentWebhook);

router.get(
  '/revenue/total',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  getTotalRevenueController
);
router.get(
  '/revenue/daily',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  getDailyRevenueController
);
router.get(
  '/revenue/weekly',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  getWeeklyRevenueController
);
router.get(
  '/revenue/monthly',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  getMonthlyRevenueController
);
router.get(
  '/revenue/range',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  getRevenueByDateRangeController
);

export default router;
