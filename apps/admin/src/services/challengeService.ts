import { apiRequest, apiRequestRaw } from '@/lib/apiClient';
import {
  Challenge,
  ChallengeStatus,
  GetChallengesResponse,
  StartNextWeekResponse,
} from '@/types';

class ChallengeService {
  async getChallenges(params?: {
    page?: number;
    limit?: number;
    status?: ChallengeStatus;
    search?: string;
  }): Promise<GetChallengesResponse> {
    const queryParams = new URLSearchParams();
    if (params?.page) {
      queryParams.append('page', params.page.toString());
    }
    if (params?.limit) {
      queryParams.append('limit', params.limit.toString());
    }
    if (params?.status) {
      queryParams.append('status', params.status);
    }
    if (params?.search) {
      queryParams.append('search', params.search);
    }

    const query = queryParams.toString() ? `?${queryParams.toString()}` : '';

    // This endpoint returns `data` alongside a top-level `pagination`, so read
    // the raw body rather than unwrapping just `data`.
    const jsonResponse = await apiRequestRaw<{
      data?: GetChallengesResponse['data'];
      pagination?: GetChallengesResponse['pagination'];
    }>(`/api/challenge/admin${query}`);

    return {
      data: jsonResponse.data || [],
      pagination: jsonResponse.pagination || {
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      },
    };
  }

  async startNextWeek(challengeId: string): Promise<StartNextWeekResponse> {
    return apiRequest<StartNextWeekResponse>(
      `/api/challenge/admin/${challengeId}/start-next-week`,
      {
        method: 'POST',
      }
    );
  }

  async deleteChallenge(challengeId: string): Promise<void> {
    return apiRequest<void>(`/api/challenge/admin/${challengeId}`, {
      method: 'DELETE',
    });
  }

  async updateChallengeStatus(
    challengeId: string,
    status: ChallengeStatus
  ): Promise<Challenge> {
    return apiRequest<Challenge>(`/api/challenge/admin/${challengeId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }
}

export const challengeService = new ChallengeService();

