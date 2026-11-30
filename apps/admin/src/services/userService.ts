import { apiRequest } from '@/lib/apiClient';
import { User } from '@/types';

class UserService {
  async getUsers(params?: {
    sort?: string;
    desc?: boolean;
    pageNumber?: number;
    pageSize?: number;
    search?: string;
    role?: 'user' | 'admin';
  }): Promise<{
    users: User[];
    pagination: {
      total: number;
      pageNumber: number;
      pageSize: number;
      totalPages: number;
    };
  }> {
    const queryParams = new URLSearchParams();
    
    if (params?.sort) {
      queryParams.append('sort', params.sort);
    }
    if (params?.desc !== undefined) {
      queryParams.append('desc', params.desc.toString());
    }
    if (params?.pageNumber !== undefined) {
      queryParams.append('pageNumber', params.pageNumber.toString());
    }
    if (params?.pageSize !== undefined) {
      queryParams.append('pageSize', params.pageSize.toString());
    }
    if (params?.search) {
      queryParams.append('search', params.search);
    }
    if (params?.role) {
      queryParams.append('role', params.role);
    }

    const queryString = queryParams.toString();
    const endpoint = `/api/user${queryString ? `?${queryString}` : ''}`;
    
    const response = await apiRequest<{
      users: User[];
      pagination: {
        total: number;
        pageNumber: number;
        pageSize: number;
        totalPages: number;
      };
    }>(endpoint);

    return response;
  }

  async createAdmin(userData: Partial<User>): Promise<User> {
    return apiRequest<User>('/api/user/admin', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  }

  async deleteUser(id: string): Promise<void> {
    return apiRequest<void>(`/api/user/${id}`, {
      method: 'DELETE',
    });
  }
}

export const userService = new UserService();
