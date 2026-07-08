export interface PromoCode {
  id: string;
  code: string;
  expiration_date: string;
  usage_limit: number;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePromoCodeRequest {
  expiration_duration: number;
  usage_limit: number;
}

export interface UpdatePromoCodeRequest {
  expiration_duration?: number;
  usage_limit?: number;
}
