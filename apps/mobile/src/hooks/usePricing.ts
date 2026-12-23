import {
  CategoryPlan,
  DEFAULT_CURRENCY,
  PricedItem,
  PricingTier,
  TierPricing,
} from '@healthbingo/domain';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { getPricing } from '../services/payment.service';
import {
  applePriceLabel,
  PENDING_PRICE_LABEL,
  useApplePrices,
} from './useApplePrices';

const RETRY_DELAYS_MS = [1000, 3000];

const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

export const serverPriceLabel = (cents: number, currency: string) =>
  `$${(cents / 100).toFixed(2)} ${currency}`;

// See docs/features/pricing-tiers.md § "Mobile".
export const usePricing = (enabled: boolean = true) => {
  const [pricing, setPricing] = useState<TierPricing>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => setAttempt(value => value + 1), []);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    setPricing(undefined);
    setFailed(false);

    (async () => {
      for (let tryIndex = 0; tryIndex <= RETRY_DELAYS_MS.length; tryIndex++) {
        const result = await getPricing();
        if (cancelled) {
          return;
        }
        if (result) {
          setPricing(result);
          return;
        }
        if (tryIndex < RETRY_DELAYS_MS.length) {
          await wait(RETRY_DELAYS_MS[tryIndex]);
        }
      }

      if (!cancelled) {
        setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, attempt]);

  return { pricing, failed, reload };
};

const useItemPrice = (
  { pricing, failed, reload }: ReturnType<typeof usePricing>,
  item: PricedItem | undefined,
  catalogPrice: number
) => {
  const sku = Platform.OS === 'ios' ? item?.apple_product_id : undefined;
  const { prices, failed: storeFailed } = useApplePrices(sku ? [sku] : []);

  const isComplimentary = pricing?.tier === PricingTier.COMPLIMENTARY && !!item;
  const storePrice = sku ? applePriceLabel(prices[sku], storeFailed) : undefined;

  let priceLabel: string | undefined;
  if (pricing && !isComplimentary) {
    priceLabel =
      storePrice ??
      (item
        ? serverPriceLabel(item.price, pricing.currency)
        : serverPriceLabel(catalogPrice, DEFAULT_CURRENCY));
  } else if (!pricing && !failed) {
    priceLabel = PENDING_PRICE_LABEL;
  }

  return {
    pricing,
    pricingFailed: failed,
    reloadPricing: reload,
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
  const state = usePricing(enabled);
  return useItemPrice(
    state,
    state.pricing?.plans[planId as CategoryPlan],
    catalogPrice
  );
};

export const useUpgradePrice = (enabled: boolean = true) => {
  const state = usePricing(enabled);
  return useItemPrice(state, state.pricing?.upgrade, 0);
};
