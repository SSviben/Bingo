import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { getProduct, initIapConnection } from '../services';

const RETRY_DELAYS_MS = [1500, 4000];
const PENDING_PRICE_LABEL = '…';

export interface ApplePrices {
  prices: Record<string, string>;
  failed: boolean;
}

const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

const fetchLocalizedPrices = async (skus: string[]) => {
  await initIapConnection();
  const entries = await Promise.all(
    skus.map(async sku => {
      const product = await getProduct(sku);
      const label = product?.localizedPrice
        ? [product.localizedPrice, product.currency].filter(Boolean).join(' ')
        : undefined;
      return [sku, label] as const;
    })
  );
  return Object.fromEntries(
    entries.filter((entry): entry is readonly [string, string] => !!entry[1])
  );
};

// See docs/features/challenge-payments.md § "Displayed price on iOS".
export const useApplePrices = (skus: string[]): ApplePrices => {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const key = skus.join(',');

  useEffect(() => {
    if (Platform.OS !== 'ios' || !key) {
      return;
    }

    let cancelled = false;
    const wanted = key.split(',');

    (async () => {
      let found: Record<string, string> = {};

      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        try {
          const missing = wanted.filter(sku => !found[sku]);
          found = { ...found, ...(await fetchLocalizedPrices(missing)) };
        } catch {
          // StoreKit unreachable; retried below, then reported as failed.
        }
        if (cancelled) {
          return;
        }
        if (Object.keys(found).length) {
          setPrices(prev => ({ ...prev, ...found }));
        }
        if (wanted.every(sku => found[sku])) {
          return;
        }
        if (attempt < RETRY_DELAYS_MS.length) {
          await wait(RETRY_DELAYS_MS[attempt]);
        }
      }

      if (!cancelled) {
        setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [key]);

  return { prices, failed };
};

// "$9.99 USD" -> ["$9.99", "USD"], for layouts that style the two apart.
export const splitPriceLabel = (label: string): [string, string] => {
  const cut = label.lastIndexOf(' ');
  return cut > 0 ? [label.slice(0, cut), label.slice(cut + 1)] : [label, ''];
};

// undefined means "use the caller's USD catalogue string": always on Android,
// and on iOS only once StoreKit has definitively failed.
export const applePriceLabel = (
  applePrice: string | undefined,
  failed: boolean
): string | undefined => {
  if (Platform.OS !== 'ios' || failed) {
    return applePrice;
  }
  return applePrice ?? PENDING_PRICE_LABEL;
};
