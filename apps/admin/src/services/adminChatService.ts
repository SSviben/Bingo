import { apiRequest } from '@/lib/apiClient';
import { AdminChatMessage, AdminChatResponse } from '@/types';

class AdminChatService {
  async send(messages: AdminChatMessage[]): Promise<AdminChatResponse> {
    const apiMessages = messages.map(({ role, content }) => ({ role, content }));

    return apiRequest<AdminChatResponse>('/api/admin-chat', {
      method: 'POST',
      body: JSON.stringify({ messages: apiMessages }),
    });
  }
}

export const adminChatService = new AdminChatService();
