import type { CategoryPlan } from './challenge';

export enum PricingTier {
  STANDARD = 'standard',
  DISCOUNTED = 'discounted',
  COMPLIMENTARY = 'complimentary',
}

export const GRANTABLE_PRICING_TIERS = [
  PricingTier.DISCOUNTED,
  PricingTier.COMPLIMENTARY,
];

export interface PricedItem {
  price: number;
  apple_product_id?: string;
}

export interface TierPricing {
  tier: PricingTier;
  currency: string;
  plans: Partial<Record<CategoryPlan, PricedItem>>;
  upgrade: PricedItem;
  promo_label?: string;
}

export interface PricingTierGrantUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
}

export interface PricingTierGrantAttributes {
  id: string;
  applies_to_all: boolean;
  tier: PricingTier;
  starts_at: Date;
  ends_at?: Date | null;
  note?: string | null;
  created_by?: string | null;
  users?: PricingTierGrantUser[];
  created_at?: Date;
  updated_at?: Date;
}

export interface PricingTierGrantCreationAttributes
  extends Omit<
    PricingTierGrantAttributes,
    'id' | 'users' | 'created_at' | 'updated_at'
  > {}

export interface PricingTierGrantUserAttributes {
  grant_id: string;
  user_id: string;
}
