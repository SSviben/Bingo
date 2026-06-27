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
import { Role } from '../interfaces/user.interface';
import { authMiddleware } from '../middleware/auth';
import { requireUserole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import {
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
  requireUserole([Role.ADMIN]),
  getTotalRevenueController
);
router.get(
  '/revenue/daily',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  getDailyRevenueController
);
router.get(
  '/revenue/weekly',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  getWeeklyRevenueController
);
router.get(
  '/revenue/monthly',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  getMonthlyRevenueController
);
router.get(
  '/revenue/range',
  authMiddleware,
  requireUserole([Role.ADMIN]),
  getRevenueByDateRangeController
);

export default router;
