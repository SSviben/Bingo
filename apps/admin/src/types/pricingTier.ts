export type GrantTier = 'discounted' | 'complimentary';

export type GrantStatus = 'scheduled' | 'active' | 'ended';

export interface GrantUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
}

export interface PricingTierGrant {
  id: string;
  applies_to_all: boolean;
  tier: GrantTier;
  starts_at: string;
  ends_at: string | null;
  note: string | null;
  users: GrantUser[];
}

export interface CreateGrantRequest {
  applies_to_all?: boolean;
  user_ids?: string[];
  tier: GrantTier;
  starts_at?: string;
  duration_days?: number;
  note?: string;
}

export interface UpdateGrantRequest {
  ends_at?: string | null;
  end_now?: true;
  note?: string;
  user_ids?: string[];
}
