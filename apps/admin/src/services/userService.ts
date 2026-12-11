import { apiRequest } from '@/lib/apiClient';
import { User, UserEmailRow } from '@/types';

export interface UserFilterParams {
  search?: string;
  role?: 'user' | 'admin';
  marketing_consent?: boolean;
}

export interface GetUsersParams extends UserFilterParams {
  sort?: string;
  desc?: boolean;
  pageNumber?: number;
  pageSize?: number;
}

const toQueryString = (params: GetUsersParams = {}): string => {
  const queryParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      queryParams.append(key, String(value));
    }
  });

  const queryString = queryParams.toString();
  return queryString ? `?${queryString}` : '';
};

class UserService {
  async getUsers(params?: GetUsersParams): Promise<{
    users: User[];
    pagination: {
      total: number;
      pageNumber: number;
      pageSize: number;
      totalPages: number;
    };
  }> {
    return apiRequest(`/api/user${toQueryString(params)}`);
  }

  async getEmailList(params?: UserFilterParams): Promise<UserEmailRow[]> {
    const response = await apiRequest<{ users: UserEmailRow[] }>(
      `/api/user/export${toQueryString(params)}`
    );
    return response.users;
  }

  async createAdmin(userData: Partial<User>): Promise<User> {
    return apiRequest<User>('/api/user/admin', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  }

  async optOutOfMarketing(id: string): Promise<void> {
    return apiRequest<void>(`/api/user/${id}/marketing-opt-out`, {
      method: 'POST',
    });
  }

  async deleteUser(id: string): Promise<void> {
    return apiRequest<void>(`/api/user/${id}`, {
      method: 'DELETE',
    });
  }
}

export const userService = new UserService();
