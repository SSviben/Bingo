import { CategoryPlan } from '../interfaces';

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
