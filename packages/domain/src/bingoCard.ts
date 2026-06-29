export enum BingoCardType {
  DEFAULT = 'default',
  CUSTOM = 'custom',
}

export interface BingoCardAttributes {
  id: string;
  name: string;
  color: string;
  type: BingoCardType;
  category_ids: string[];
  created_by: string;
  font_color: string;
  font_name: string;
  created_at?: Date;
  updated_at?: Date;
}

export interface BingoCardCreationAttributes
  extends Omit<BingoCardAttributes, 'id' | 'created_at' | 'updated_at'> {}
