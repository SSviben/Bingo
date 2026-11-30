import { UserAttributes } from '.';
import type { PricingTier } from './pricingTier';

export enum CategoryPlan {
  FREE = 'free',
  PREMIUM = 'premium',
  PRO = 'pro',
}

export enum CardSize {
  SMALL = 16,
  MEDIUM = 20,
  LARGE = 24,
}

export enum ChallengeStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FINISH = 'finish',
  FINISHING = 'finishing',
  PENDING = 'pending',
  UNPAID = 'unpaid',
}

export enum DayOfWeek {
  MONDAY = 'monday',
  TUESDAY = 'tuesday',
  WEDNESDAY = 'wednesday',
  THURSDAY = 'thursday',
  FRIDAY = 'friday',
  SATURDAY = 'saturday',
  SUNDAY = 'sunday',
}

export interface ChallengeAttributes {
  id: string;
  organizer_id: string;
  organizer?: UserAttributes;
  title: string;
  plan: CategoryPlan;
  is_organizer_participant: boolean;
  duration: number;
  card_size: CardSize;
  status: ChallengeStatus;
  image?: string;
  category_id: string;
  invitation_code?: string;
  payment_intent_id?: string;
  promo_code?: string;
  pricing_tier?: PricingTier | null;
  activated_at?: Date | null;
  idle_weeks?: number;
  starting_day_of_week: DayOfWeek;
  created_at?: Date;
  updated_at?: Date;
}

export interface ChallengeCreationAttributes
  extends Omit<ChallengeAttributes, 'id' | 'created_at' | 'updated_at'> { }

export interface ChallengeUpdateAttributes
  extends Partial<
    Omit<ChallengeAttributes, 'id' | 'created_at' | 'updated_at'>
  > { }

export interface ChallengeResponse {
  id: string;
  organizer_id: string;
  title: string;
  plan: CategoryPlan;
  is_organizer_participant: boolean;
  duration: number;
  card_size: CardSize;
  status: ChallengeStatus;
  image?: string;
  category_id: string;
  invitation_code?: string;
  starting_day_of_week: DayOfWeek;
  created_at: Date;
  updated_at: Date;
  organizer?: {
    id: string;
    first_name: string;
    last_name: string;
  };
  category?: {
    id: string;
    name: string;
    description: string;
  };
}
