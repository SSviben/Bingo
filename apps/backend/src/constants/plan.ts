import { CategoryPlan } from '../interfaces';

// Apple In-App Purchase product IDs (iOS only). Must match the consumable
// products configured in App Store Connect. Android continues to use Stripe.
export const APPLE_PRODUCT_IDS: Partial<Record<CategoryPlan, string>> = {
  [CategoryPlan.PREMIUM]:
    process.env['APPLE_IAP_PREMIUM_ID'] || 'com.healthbingo.app.challenge.premium',
  [CategoryPlan.PRO]:
    process.env['APPLE_IAP_PRO_ID'] || 'com.healthbingo.app.challenge.pro',
};

// Product purchased to upgrade an existing Premium challenge to Pro.
export const APPLE_UPGRADE_PRODUCT_ID =
  process.env['APPLE_IAP_UPGRADE_ID'] || 'com.healthbingo.app.challenge.upgrade_pro';

export const PaymentPlans = [
  {
    id: CategoryPlan.FREE,
    name: 'Free',
    description: 'Light, fun and ready to go',
    price: 0,
    currency: 'USD',
    maxWeek: 2,
    maxParticipants: 3,
    features: [
      'Up to 3 players, 2-week max',
      'Default bingo cards',
      'Standard challenges',
    ],
  },
  {
    id: CategoryPlan.PREMIUM,
    name: 'Premium',
    description: 'More players, more ways to play',
    price: 2499,
    currency: 'USD',
    maxWeek: 12,
    maxParticipants: 10,
    features: [
      'Up to 10 players, 12-week max',
      'Group chat',
      'Custom bingo cards',
      'Leaderboard',
    ],
  },
  {
    id: CategoryPlan.PRO,
    name: 'Pro',
    description: 'For bigger challenges and more features',
    price: 3499,
    currency: 'USD',
    maxWeek: 16,
    maxParticipants: 20,
    features: [
      'Up to 20 players, 16-week max',
      'Group chat',
      'Custom bingo cards',
      'Leaderboard',
      'Weight tracking & progress',
      'Weight loss badges',
    ],
  },
];
