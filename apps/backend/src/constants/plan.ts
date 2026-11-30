import { env } from '../config';
import {
  CategoryPlan,
  APPLE_DISCOUNTED_PRODUCT_IDS as DEFAULT_APPLE_DISCOUNTED_PRODUCT_IDS,
  APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID as DEFAULT_APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID,
  APPLE_PRODUCT_IDS as DEFAULT_APPLE_PRODUCT_IDS,
  APPLE_UPGRADE_PRODUCT_ID as DEFAULT_APPLE_UPGRADE_PRODUCT_ID,
} from '../interfaces';

export { DISCOUNTED_PLAN_PRICES, PaymentPlans } from '../interfaces';

// Apple IAP product IDs (iOS only). Canonical defaults live in @healthbingo/domain;
// the backend layers env overrides on top so deployments can point at different
// App Store Connect products without code changes. Android continues to use Stripe.
export const APPLE_PRODUCT_IDS: Partial<Record<CategoryPlan, string>> = {
  [CategoryPlan.PREMIUM]:
    env.appleIapPremiumId || DEFAULT_APPLE_PRODUCT_IDS[CategoryPlan.PREMIUM]!,
  [CategoryPlan.PRO]:
    env.appleIapProId || DEFAULT_APPLE_PRODUCT_IDS[CategoryPlan.PRO]!,
};

export const APPLE_UPGRADE_PRODUCT_ID =
  env.appleIapUpgradeId || DEFAULT_APPLE_UPGRADE_PRODUCT_ID;

export const APPLE_DISCOUNTED_PRODUCT_IDS: Partial<Record<CategoryPlan, string>> = {
  [CategoryPlan.PREMIUM]:
    env.appleIapPremiumDiscountedId ||
    DEFAULT_APPLE_DISCOUNTED_PRODUCT_IDS[CategoryPlan.PREMIUM]!,
  [CategoryPlan.PRO]:
    env.appleIapProDiscountedId ||
    DEFAULT_APPLE_DISCOUNTED_PRODUCT_IDS[CategoryPlan.PRO]!,
};

export const APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID =
  env.appleIapUpgradeDiscountedId || DEFAULT_APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID;
