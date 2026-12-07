export enum AuthProvider {
  EMAIL = 'email',
  GOOGLE = 'google',
  APPLE = 'apple',
  FACEBOOK = 'facebook',
}

export enum Role {
  ADMIN = 'admin',
  USER = 'user',
}

export interface UserAttributes {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  display_name?: string;
  country?: string;
  timezone?: string;
  push_reminders: boolean;
  auth_provider: AuthProvider;
  image?: string;
  password?: string;
  role: Role;
  fcm_token?: string;
  activated: boolean;
  marketing_consent?: boolean;
  marketing_consent_at?: Date | null;
  created_at?: Date;
  updated_at?: Date;
}

export interface UserCreationAttributes
  extends Omit<UserAttributes, 'id' | 'created_at' | 'updated_at'> { }

export interface UserResponse {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  display_name?: string;
  country?: string;
  timezone?: string;
  push_reminders: boolean;
  auth_provider: AuthProvider;
  image?: string;
  role: Role;
  activated: boolean;
  marketing_consent?: boolean;
  marketing_consent_at?: Date | null;
  created_at: Date;
  updated_at: Date;
}
