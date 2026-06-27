import { apiRequest } from '@/lib/apiClient';
import {
  BingoCard,
  CreateBingoCardRequest,
  ChallengeCategory,
} from '@/types';

class BingoCardService {
  async getBingoCards(
    categoryId?: string,
    pageNumber?: number,
    pageSize?: number,
    searchTerm?: string
  ): Promise<{
    bingoCards: BingoCard[];
    pagination: {
      total: number;
      pageNumber: number;
      pageSize: number;
      totalPages: number;
    };
  }> {
    const params = new URLSearchParams();
    if (categoryId) {
      params.append('category_id', categoryId);
    }
    if (pageNumber) {
      params.append('pageNumber', pageNumber.toString());
    }
    if (pageSize) {
      params.append('pageSize', pageSize.toString());
    }
    if (searchTerm) {
      params.append('searchTerm', searchTerm);
    }
    const query = params.toString() ? `?${params.toString()}` : '';
    const response = await apiRequest<{
      bingoCards: BingoCard[];
      pagination: {
        total: number;
        pageNumber: number;
        pageSize: number;
        totalPages: number;
      };
    }>(`/api/bingo-card${query}`);
    return {
      bingoCards: response.bingoCards || [],
      pagination: response.pagination || {
        total: 0,
        pageNumber: 1,
        pageSize: 50,
        totalPages: 0,
      },
    };
  }

  async createBingoCard(
    bingoCardData: CreateBingoCardRequest
  ): Promise<BingoCard> {
    return apiRequest<BingoCard>('/api/bingo-card', {
      method: 'POST',
      body: JSON.stringify(bingoCardData),
    });
  }

  async deleteBingoCard(id: string): Promise<void> {
    return apiRequest<void>(`/api/bingo-card/${id}`, {
      method: 'DELETE',
    });
  }

  async getChallengeCategories(): Promise<ChallengeCategory[]> {
    return apiRequest<ChallengeCategory[]>('/api/challenge-category');
  }
}

export const bingoCardService = new BingoCardService();

