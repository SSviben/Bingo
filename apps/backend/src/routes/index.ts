import { Router } from 'express';
import '../config';
import authRoutes from './auth.route';
import bingoCardRoutes from './bingoCard.route';
import blogRoutes from './blog.route';
import challengeRoutes from './challenge.route';
import challengeCategoryRoutes from './challengeCategory.route';
import paymentRoutes from './payment.route';
import pricingTierRoutes from './pricingTier.route';
import testRoutes from './test.route';
import userRoutes from './user.route';

const router = Router();

// Allowlist over the raw value: an unset or unrecognised NODE_ENV must mount nothing.
const testRoutesEnabled = ['development', 'stage'].includes(process.env['NODE_ENV'] ?? '');

// Health check
router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

if (testRoutesEnabled) {
  router.use('/test', testRoutes);
}

// Auth routes
router.use('/auth', authRoutes);
router.use('/user', userRoutes);
router.use('/pricing-tier', pricingTierRoutes);
router.use('/challenge-category', challengeCategoryRoutes);
router.use('/bingo-card', bingoCardRoutes);
router.use('/challenge', challengeRoutes);
router.use('/payment', paymentRoutes);
router.use('/blog', blogRoutes);

export default router;
