import { apiRequest } from '@/lib/apiClient';
import {
  CreateGrantRequest,
  PricingTierGrant,
  UpdateGrantRequest,
} from '@/types';

const BASE = '/api/pricing-tier/grants';

class PricingTierService {
  async getGrants(): Promise<PricingTierGrant[]> {
    return apiRequest<PricingTierGrant[]>(BASE);
  }

  async createGrant(grant: CreateGrantRequest): Promise<PricingTierGrant> {
    return apiRequest<PricingTierGrant>(BASE, {
      method: 'POST',
      body: JSON.stringify(grant),
    });
  }

  async updateGrant(
    id: string,
    changes: UpdateGrantRequest
  ): Promise<PricingTierGrant> {
    return apiRequest<PricingTierGrant>(`${BASE}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    });
  }

  async deleteGrant(id: string): Promise<void> {
    return apiRequest<void>(`${BASE}/${id}`, { method: 'DELETE' });
  }
}

export const pricingTierService = new PricingTierService();
