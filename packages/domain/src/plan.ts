import { CategoryPlan } from './challenge';

export const APPLE_PRODUCT_IDS: Partial<Record<CategoryPlan, string>> = {
  [CategoryPlan.PREMIUM]: 'com.healthbingo.app.challenge.premium',
  [CategoryPlan.PRO]: 'com.healthbingo.app.challenge.pro',
};

export const APPLE_UPGRADE_PRODUCT_ID = 'com.healthbingo.app.challenge.upgrade_pro';

export const APPLE_DISCOUNTED_PRODUCT_IDS: Partial<Record<CategoryPlan, string>> = {
  [CategoryPlan.PREMIUM]: 'com.healthbingo.app.challenge.premium_discounted',
  [CategoryPlan.PRO]: 'com.healthbingo.app.challenge.pro_discounted',
};

export const APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID =
  'com.healthbingo.app.challenge.upgrade_pro_discounted';

export const DISCOUNTED_PLAN_PRICES: Partial<Record<CategoryPlan, number>> = {
  [CategoryPlan.PREMIUM]: 1299,
  [CategoryPlan.PRO]: 1799,
};

export interface PaymentPlan {
  id: CategoryPlan;
  name: string;
  description: string;
  price: number;
  currency: string;
  maxWeek: number;
  maxParticipants: number;
  features: string[];
}

export const PaymentPlans: PaymentPlan[] = [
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
