import { apiRequest } from '@/lib/apiClient';
import {
  CreatePromoCodeRequest,
  PromoCode,
  UpdatePromoCodeRequest,
} from '@/types';

class PromoCodeService {
  async getPromoCodes(): Promise<PromoCode[]> {
    return apiRequest<PromoCode[]>('/api/promo');
  }

  async createPromoCode(
    promoCodeData: CreatePromoCodeRequest
  ): Promise<PromoCode> {
    return apiRequest<PromoCode>('/api/promo', {
      method: 'POST',
      body: JSON.stringify(promoCodeData),
    });
  }

  async updatePromoCode(
    id: string,
    promoCodeData: UpdatePromoCodeRequest
  ): Promise<PromoCode> {
    return apiRequest<PromoCode>(`/api/promo/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(promoCodeData),
    });
  }

  async deletePromoCode(id: string): Promise<void> {
    return apiRequest<void>(`/api/promo/${id}`, {
      method: 'DELETE',
    });
  }

  async togglePromoCodeStatus(id: string): Promise<PromoCode> {
    return apiRequest<PromoCode>(`/api/promo/${id}/toggle`, {
      method: 'PATCH',
    });
  }
}

export const promoCodeService = new PromoCodeService();
