import {
  APPLE_DISCOUNTED_PRODUCT_IDS,
  APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID,
  APPLE_PRODUCT_IDS,
  APPLE_UPGRADE_PRODUCT_ID,
  CategoryPlan,
  PaymentPlans,
  PricingTier,
  TierPricing,
} from '@healthbingo/domain';

export {
  APP_ENV,
  API_BASE_URL,
  STRIPE_PUBLISHABLE_KEY,
  GOOGLE_WEB_CLIENT_ID,
  GOOGLE_IOS_CLIENT_ID,
} from './env.generated';

export const STRIPE_MERCHANT_IDENTIFIER = 'merchant.com.healthbingo.app';

export const APPLE_SERVICE_ID = 'com.healthbingo.signin';
export const APPLE_REDIRECT_URI =
  'https://healthbingo.com.au/auth/apple/callback';

const PAID_PLANS = [CategoryPlan.PREMIUM, CategoryPlan.PRO];

const catalogPrice = (plan: CategoryPlan) =>
  PaymentPlans.find(item => item.id === plan)?.price ?? 0;

export const STANDARD_PRICING: TierPricing = {
  tier: PricingTier.STANDARD,
  currency: 'USD',
  plans: Object.fromEntries(
    PAID_PLANS.map(plan => [
      plan,
      { price: catalogPrice(plan), apple_product_id: APPLE_PRODUCT_IDS[plan] },
    ])
  ),
  upgrade: {
    price: catalogPrice(CategoryPlan.PRO) - catalogPrice(CategoryPlan.PREMIUM),
    apple_product_id: APPLE_UPGRADE_PRODUCT_ID,
  },
};

export const APPLE_IAP_PLAN_BY_PRODUCT_ID: Record<string, string> =
  Object.fromEntries(
    [APPLE_PRODUCT_IDS, APPLE_DISCOUNTED_PRODUCT_IDS].flatMap(ids =>
      Object.entries(ids).map(([plan, sku]) => [sku, plan])
    )
  );

export const APPLE_IAP_UPGRADE_PRODUCT_IDS: string[] = [
  APPLE_UPGRADE_PRODUCT_ID,
  APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID,
];

// Default Timezone
export const DEFAULT_TIMEZONE = 'Australia/Sydney';
