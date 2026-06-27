import { ChallengeAttributes } from './challenge.interface';

export enum ParticipantStatus {
  JOINED = 'joined',
  LEFT = 'left',
  REJECTED = 'rejected',
  PENDING = 'pending',
  BANNED = 'banned',
  FINISHED = 'finished',
}

export enum ParticipantRole {
  ORGANIZER = 'organizer',
  PARTICIPANT = 'participant',
}

export interface ParticipantAttributes {
  id: string;
  user_id?: string;
  email: string;
  challenge_id: string;
  joined_at?: Date;
  is_organizer: boolean;
  status: ParticipantStatus;
  locked: boolean;
  points: number;
  wild_cards: number;
  created_at?: Date;
  updated_at?: Date;
  challenge?: ChallengeAttributes;
}

export interface ParticipantCreationAttributes
  extends Omit<ParticipantAttributes, 'id' | 'created_at' | 'updated_at'> {}

export interface ParticipantUpdateAttributes
  extends Partial<
    Omit<ParticipantAttributes, 'id' | 'created_at' | 'updated_at'>
  > {}

export interface ParticipantResponse extends ParticipantAttributes {}
