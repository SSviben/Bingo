export interface ChallengeCategory {
  id: string;
  name: string;
  created_at?: string;
  updated_at?: string;
}

export type ChallengeStatus =
  | 'active'
  | 'inactive'
  | 'finishing'
  | 'finish'
  | 'pending'
  | 'unpaid';

export type ChallengePlan = 'premium' | 'pro' | 'free' | 'basic';

export interface ChallengeOrganizer {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
}

export interface Challenge {
  id: string;
  organizer_id: string;
  title: string;
  plan: ChallengePlan;
  is_organizer_participant: boolean;
  duration: number;
  card_size: number;
  status: ChallengeStatus;
  image: string | null;
  category_id: string;
  invitation_code: string;
  payment_intent_id: string | null;
  promo_code: string | null;
  pricing_tier: string | null;
  starting_day_of_week?: string;
  current_week?: number | null;
  total_invitations?: number;
  joined_count?: number;
  createdAt: string;
  updatedAt: string;
  organizer?: ChallengeOrganizer;
  category?: ChallengeCategory;
}

export interface ChallengePagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface GetChallengesResponse {
  data: Challenge[];
  pagination: ChallengePagination;
}

export interface UpdateChallengeStatusRequest {
  status: ChallengeStatus;
}

export interface StartNextWeekResponse {
  challenge_id: string;
  week_number: number;
}
