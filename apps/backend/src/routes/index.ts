import { Router } from 'express';
import advanceToNextWeek from '../jobs/advanceToNextWeek';
import { sendNotificationForWeighIn } from '../jobs/notification';
import { calculatePoints } from '../jobs/pointCalculator';
import authRoutes from './auth.routes';
import adminChatRoutes from './adminChat.route';
import bingoCardRoutes from './bingoCard.route';
import challengeRoutes from './challenge.route';
import challengeCategoryRoutes from './challengeCategory.route';
import paymentRoutes from './payment.route';
import promoRoutes from './promo.route';
import userRoutes from './user.route';

const router = Router();

// Health check
router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});
router.post('/test/advance-to-next-week', async (_req, res) => {
  await advanceToNextWeek();
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});
router.post('/test/send-notification-for-weigh-in', async (_req, res) => {
  await sendNotificationForWeighIn();
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});
router.post('/test/calculate-points', async (_req, res) => {
  await calculatePoints();
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Auth routes
router.use('/auth', authRoutes);
router.use('/admin-chat', adminChatRoutes);
router.use('/user', userRoutes);
router.use('/promo', promoRoutes);
router.use('/challenge-category', challengeCategoryRoutes);
router.use('/bingo-card', bingoCardRoutes);
router.use('/challenge', challengeRoutes);
router.use('/payment', paymentRoutes);

export default router;
