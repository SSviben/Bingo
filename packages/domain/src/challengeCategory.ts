export interface ChallengeCategoryAttributes {
  id: string;
  name: string;
  description: string;
  is_premium: boolean;
  tracks_weight: boolean;
  image?: string;
  color?: string;
  created_at?: Date;
  updated_at?: Date;
}

export interface ChallengeCategoryCreationAttributes
  extends Omit<
    ChallengeCategoryAttributes,
    'id' | 'created_at' | 'updated_at'
  > {}
