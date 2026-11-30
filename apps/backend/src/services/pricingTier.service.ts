import {
  APPLE_DISCOUNTED_PRODUCT_IDS,
  APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID,
  APPLE_PRODUCT_IDS,
  APPLE_UPGRADE_PRODUCT_ID,
  DISCOUNTED_PLAN_PRICES,
  PaymentPlans,
} from '../constants/plan';
import { CategoryPlan, PricedItem, PricingTier, TierPricing } from '../interfaces';
import { AppleInAppPurchase } from './appleIap.service';
import { getActiveGrantTiers } from './database.service/pricingTierGrant.service';

const PAID_PLANS = [CategoryPlan.PREMIUM, CategoryPlan.PRO];
const PURCHASABLE_TIERS = [PricingTier.STANDARD, PricingTier.DISCOUNTED];

export const PRICING_CURRENCY = 'USD';

export const resolvePricingTier = async (
  userId: string,
  at: Date = new Date()
): Promise<PricingTier> => {
  const tiers = await getActiveGrantTiers(userId, at);

  if (tiers.includes(PricingTier.COMPLIMENTARY)) {
    return PricingTier.COMPLIMENTARY;
  }
  if (tiers.includes(PricingTier.DISCOUNTED)) {
    return PricingTier.DISCOUNTED;
  }
  return PricingTier.STANDARD;
};

export const getPlanPrice = (planId: string, tier: PricingTier): number => {
  const plan = PaymentPlans.find(p => p.id === planId);

  if (!plan || tier === PricingTier.COMPLIMENTARY) {
    return 0;
  }
  if (tier === PricingTier.DISCOUNTED) {
    return DISCOUNTED_PLAN_PRICES[plan.id] ?? plan.price;
  }
  return plan.price;
};

export const getUpgradePrice = (tier: PricingTier): number =>
  getPlanPrice(CategoryPlan.PRO, tier) -
  getPlanPrice(CategoryPlan.PREMIUM, tier);

const appleProductIds = (tier: PricingTier) => {
  if (tier === PricingTier.STANDARD) {
    return { plans: APPLE_PRODUCT_IDS, upgrade: APPLE_UPGRADE_PRODUCT_ID };
  }
  if (tier === PricingTier.DISCOUNTED) {
    return {
      plans: APPLE_DISCOUNTED_PRODUCT_IDS,
      upgrade: APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID,
    };
  }
  return { plans: {} as Partial<Record<CategoryPlan, string>>, upgrade: undefined };
};

const priced = (price: number, appleProductId?: string): PricedItem => ({
  price,
  ...(appleProductId && { apple_product_id: appleProductId }),
});

export const buildTierPricing = (tier: PricingTier): TierPricing => {
  const ids = appleProductIds(tier);

  return {
    tier,
    currency: PRICING_CURRENCY,
    plans: Object.fromEntries(
      PAID_PLANS.map(plan => [
        plan,
        priced(getPlanPrice(plan, tier), ids.plans[plan]),
      ])
    ),
    upgrade: priced(getUpgradePrice(tier), ids.upgrade),
  };
};

export interface ApplePurchaseMatch {
  purchase: AppleInAppPurchase;
  isUpgrade: boolean;
  tier: PricingTier;
  amount: number;
}

export const matchApplePurchase = (
  purchases: AppleInAppPurchase[],
  plan: CategoryPlan
): ApplePurchaseMatch | undefined => {
  const pricings = PURCHASABLE_TIERS.map(buildTierPricing);

  for (const pricing of pricings) {
    const purchase = purchases.find(
      p => p.product_id === pricing.upgrade.apple_product_id
    );
    if (purchase) {
      return {
        purchase,
        isUpgrade: true,
        tier: pricing.tier,
        amount: pricing.upgrade.price,
      };
    }
  }

  for (const pricing of pricings) {
    const item = pricing.plans[plan];
    const purchase = item?.apple_product_id
      ? purchases.find(p => p.product_id === item.apple_product_id)
      : undefined;
    if (purchase && item) {
      return {
        purchase,
        isUpgrade: false,
        tier: pricing.tier,
        amount: item.price,
      };
    }
  }

  return undefined;
};
