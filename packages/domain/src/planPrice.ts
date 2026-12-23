import { CategoryPlan } from './challenge';
import { PricingTier } from './pricingTier';

export enum Currency {
  USD = 'USD',
  AUD = 'AUD',
}

export const DEFAULT_CURRENCY = Currency.USD;

export const LOCAL_CURRENCY_HEADER = 'X-Local-Currency';

const COUNTRY_CURRENCIES: Record<string, Currency> = {
  AU: Currency.AUD,
};

export const currencyForCountry = (country?: string | null): Currency =>
  COUNTRY_CURRENCIES[country?.trim().toUpperCase() ?? ''] ?? DEFAULT_CURRENCY;

type PaidTier = Exclude<PricingTier, PricingTier.COMPLIMENTARY>;

export const PLAN_PRICES: Record<
  Currency,
  Record<PaidTier, Record<CategoryPlan, number>>
> = {
  [Currency.USD]: {
    [PricingTier.STANDARD]: {
      [CategoryPlan.FREE]: 0,
      [CategoryPlan.PREMIUM]: 1499,
      [CategoryPlan.PRO]: 2199,
    },
    [PricingTier.DISCOUNTED]: {
      [CategoryPlan.FREE]: 0,
      [CategoryPlan.PREMIUM]: 749,
      [CategoryPlan.PRO]: 1099,
    },
  },
  [Currency.AUD]: {
    [PricingTier.STANDARD]: {
      [CategoryPlan.FREE]: 0,
      [CategoryPlan.PREMIUM]: 2499,
      [CategoryPlan.PRO]: 3499,
    },
    [PricingTier.DISCOUNTED]: {
      [CategoryPlan.FREE]: 0,
      [CategoryPlan.PREMIUM]: 1249,
      [CategoryPlan.PRO]: 1749,
    },
  },
};
