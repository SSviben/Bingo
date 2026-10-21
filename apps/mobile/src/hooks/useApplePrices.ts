import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { getProduct, initIapConnection } from '../services';

// Apple's StoreKit-localized prices for a set of product SKUs, keyed by sku
// (e.g. "$39.99" for an Australian storefront) — iOS only, so the displayed
// price matches what the native purchase sheet shows instead of the app's
// USD catalogue price. Android has no linked IAP module (see
// docs/features/challenge-payments.md), so this always resolves empty there.
export const useApplePrices = (skus: string[]) => {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const key = skus.join(',');

  useEffect(() => {
    if (Platform.OS !== 'ios' || !key) {
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        await initIapConnection();
        const entries = await Promise.all(
          key.split(',').map(async sku => {
            const product = await getProduct(sku);
            return [sku, product?.localizedPrice] as const;
          })
        );
        if (!cancelled) {
          setPrices(prev => ({
            ...prev,
            ...Object.fromEntries(
              entries.filter((entry): entry is [string, string] => !!entry[1])
            ),
          }));
        }
      } catch {
        // StoreKit unreachable (simulator, offline) — callers fall back to
        // the USD catalogue price.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [key]);

  return prices;
};
