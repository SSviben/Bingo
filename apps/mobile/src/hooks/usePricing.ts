import {
  CategoryPlan,
  PricedItem,
  PricingTier,
  TierPricing,
} from '@healthbingo/domain';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { STANDARD_PRICING } from '../config';
import { getPricing } from '../services/payment.service';
import {
  applePriceLabel,
  PENDING_PRICE_LABEL,
  useApplePrices,
} from './useApplePrices';

export const usdPriceLabel = (cents: number) =>
  `$${(cents / 100).toFixed(2)} USD`;

// See docs/features/pricing-tiers.md § "Mobile".
export const usePricing = (enabled: boolean = true): TierPricing | undefined => {
  const [pricing, setPricing] = useState<TierPricing>();

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    setPricing(undefined);

    getPricing().then(result => {
      if (!cancelled) {
        setPricing(result ?? STANDARD_PRICING);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return pricing;
};

const useItemPrice = (
  pricing: TierPricing | undefined,
  item: PricedItem | undefined,
  catalogPrice: number
) => {
  const sku = Platform.OS === 'ios' ? item?.apple_product_id : undefined;
  const { prices, failed } = useApplePrices(sku ? [sku] : []);

  const isComplimentary = pricing?.tier === PricingTier.COMPLIMENTARY && !!item;
  const storePrice = sku ? applePriceLabel(prices[sku], failed) : undefined;

  let priceLabel: string | undefined;
  if (!pricing) {
    priceLabel = PENDING_PRICE_LABEL;
  } else if (!isComplimentary) {
    priceLabel = storePrice ?? usdPriceLabel(item?.price ?? catalogPrice);
  }

  return {
    pricing,
    isComplimentary,
    sku,
    priceLabel,
    isPricePending: priceLabel === PENDING_PRICE_LABEL,
  };
};

export const usePlanPrice = (
  planId: string | undefined,
  catalogPrice: number = 0,
  enabled: boolean = true
) => {
  const pricing = usePricing(enabled);
  return useItemPrice(
    pricing,
    pricing?.plans[planId as CategoryPlan],
    catalogPrice
  );
};

export const useUpgradePrice = (enabled: boolean = true) => {
  const pricing = usePricing(enabled);
  return useItemPrice(pricing, pricing?.upgrade, 0);
};
