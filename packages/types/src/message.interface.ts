export interface MessageAttributes {
  id: string;
  content: string;
  image_url?: string | null;
  sent_by?: string;
  challenge_id?: string;
  sent_time: Date;
  created_at?: Date;
  updated_at?: Date;
}

export interface MessageCreationAttributes
  extends Omit<MessageAttributes, 'id' | 'created_at' | 'updated_at'> {}

export interface MessageResponse {
  id: string;
  content: string;
  image_url?: string | null;
  sent_by?: string;
  challenge_id?: string;
  sent_time: Date;
  created_at: Date;
  updated_at: Date;
}
