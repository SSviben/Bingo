export const PROMO_CODE_LENGTH = 12;

export interface PromoAttributes {
  id: string;
  code: string;
  expiration_date?: Date;
  usage_limit: number;
  deleted: boolean;
  created_at?: Date;
  updated_at?: Date;
}

export interface PromoCreationAttributes
  extends Omit<PromoAttributes, 'id' | 'created_at' | 'updated_at'> {}

export interface PromoUpdateAttributes
  extends Partial<Omit<PromoAttributes, 'id' | 'created_at' | 'updated_at'>> {}
