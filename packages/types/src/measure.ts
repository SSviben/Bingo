export interface MeasureAttributes {
  id: string;
  user_id: string;
  challenge_id: string;
  week_number: number;
  type: string;
  value: number;
  created_at?: Date;
  updated_at?: Date;
  loss?: number;
}

export interface MeasureCreationAttributes
  extends Omit<MeasureAttributes, 'id' | 'created_at' | 'updated_at'> {}
