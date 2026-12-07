export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  country: string | null;
  timezone: string | null;
  push_reminders: boolean;
  auth_provider: string;
  image: string | null;
  role: string;
  activated?: boolean;
  marketing_consent?: boolean;
  marketing_consent_at?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type UserEmailRow = Pick<
  User,
  | 'email'
  | 'first_name'
  | 'last_name'
  | 'activated'
  | 'marketing_consent'
  | 'marketing_consent_at'
>;

export interface AuthResponse {
  message: string;
  data: {
    user: User;
    token: string;
    refreshToken: string;
  };
}

export interface LoginRequest {
  email: string;
  password: string;
  role: string;
}
