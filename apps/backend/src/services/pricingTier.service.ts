import {
  APPLE_DISCOUNTED_PRODUCT_IDS,
  APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID,
  APPLE_PRODUCT_IDS,
  APPLE_UPGRADE_PRODUCT_ID,
} from '../constants/plan';
import {
  CategoryPlan,
  Currency,
  DEFAULT_CURRENCY,
  PLAN_PRICES,
  PricedItem,
  PricingTier,
  TierPricing,
} from '../interfaces';
import { AppleInAppPurchase } from './appleIap.service';
import { getActiveGrants } from './database.service/pricingTierGrant.service';

const PAID_PLANS = [CategoryPlan.PREMIUM, CategoryPlan.PRO];
const PURCHASABLE_TIERS = [PricingTier.STANDARD, PricingTier.DISCOUNTED];

export interface PricingOffer {
  tier: PricingTier;
  promoLabel?: string;
}

export const resolvePricingOffer = async (
  userId: string,
  at: Date = new Date()
): Promise<PricingOffer> => {
  const grants = await getActiveGrants(userId, at);
  const tiers = grants.map(grant => grant.tier);

  if (tiers.includes(PricingTier.COMPLIMENTARY)) {
    return { tier: PricingTier.COMPLIMENTARY };
  }
  if (tiers.includes(PricingTier.DISCOUNTED)) {
    const promoLabel = grants
      .map(grant => grant.note?.trim())
      .find(note => !!note);
    return { tier: PricingTier.DISCOUNTED, ...(promoLabel && { promoLabel }) };
  }
  return { tier: PricingTier.STANDARD };
};

export const resolvePricingTier = async (
  userId: string,
  at: Date = new Date()
): Promise<PricingTier> => (await resolvePricingOffer(userId, at)).tier;

export const getPlanPrice = (
  planId: string,
  tier: PricingTier,
  currency: Currency
): number =>
  tier === PricingTier.COMPLIMENTARY
    ? 0
    : PLAN_PRICES[currency][tier][planId as CategoryPlan] ?? 0;

export const getUpgradePrice = (
  tier: PricingTier,
  currency: Currency
): number =>
  getPlanPrice(CategoryPlan.PRO, tier, currency) -
  getPlanPrice(CategoryPlan.PREMIUM, tier, currency);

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

export const buildTierPricing = (
  tier: PricingTier,
  currency: Currency,
  promoLabel?: string
): TierPricing => {
  const ids = appleProductIds(tier);

  return {
    tier,
    currency,
    plans: Object.fromEntries(
      PAID_PLANS.map(plan => [
        plan,
        priced(getPlanPrice(plan, tier, currency), ids.plans[plan]),
      ])
    ),
    upgrade: priced(getUpgradePrice(tier, currency), ids.upgrade),
    ...(promoLabel && { promo_label: promoLabel }),
  };
};

export interface ApplePurchaseMatch {
  purchase: AppleInAppPurchase;
  isUpgrade: boolean;
  tier: PricingTier;
  amount: number;
}

export const listApplePurchaseMatches = (
  purchases: AppleInAppPurchase[],
  plan: CategoryPlan
): ApplePurchaseMatch[] => {
  const pricings = PURCHASABLE_TIERS.map(tier =>
    buildTierPricing(tier, DEFAULT_CURRENCY)
  );
  const seen = new Set<string>();

  return purchases.flatMap(purchase => {
    if (seen.has(purchase.transaction_id)) {
      return [];
    }

    for (const pricing of pricings) {
      const item = pricing.plans[plan];
      const isUpgrade = purchase.product_id === pricing.upgrade.apple_product_id;
      const isPlan =
        !!item?.apple_product_id && purchase.product_id === item.apple_product_id;

      if (isUpgrade || isPlan) {
        seen.add(purchase.transaction_id);
        return [
          {
            purchase,
            isUpgrade,
            tier: pricing.tier,
            amount: isUpgrade ? pricing.upgrade.price : item?.price ?? 0,
          },
        ];
      }
    }

    return [];
  });
};
