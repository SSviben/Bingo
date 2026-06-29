import {
  CategoryPlan,
  APPLE_PRODUCT_IDS as DEFAULT_APPLE_PRODUCT_IDS,
  APPLE_UPGRADE_PRODUCT_ID as DEFAULT_APPLE_UPGRADE_PRODUCT_ID,
} from '../interfaces';

export { PaymentPlans } from '../interfaces';

// Apple IAP product IDs (iOS only). Canonical defaults live in @healthbingo/domain;
// the backend layers env overrides on top so deployments can point at different
// App Store Connect products without code changes. Android continues to use Stripe.
export const APPLE_PRODUCT_IDS: Partial<Record<CategoryPlan, string>> = {
  [CategoryPlan.PREMIUM]:
    process.env['APPLE_IAP_PREMIUM_ID'] || DEFAULT_APPLE_PRODUCT_IDS[CategoryPlan.PREMIUM]!,
  [CategoryPlan.PRO]:
    process.env['APPLE_IAP_PRO_ID'] || DEFAULT_APPLE_PRODUCT_IDS[CategoryPlan.PRO]!,
};

export const APPLE_UPGRADE_PRODUCT_ID =
  process.env['APPLE_IAP_UPGRADE_ID'] || DEFAULT_APPLE_UPGRADE_PRODUCT_ID;
