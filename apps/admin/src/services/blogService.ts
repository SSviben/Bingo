import { API_BASE_URL } from '@/config';
import { apiRequest } from '@/lib/apiClient';
import { BlogPost, BlogPostInput } from '@/types';

const BASE = '/api/blog/admin';
const MEDIA_SRC = /(["'])(\/api\/blog\/media\/)/g;

export const mediaUrl = (path: string | null) =>
  path?.startsWith('/') ? `${API_BASE_URL}${path}` : path;

export const withMediaHost = (html: string) =>
  html.replace(MEDIA_SRC, `$1${API_BASE_URL}$2`);

class BlogService {
  async getPosts(): Promise<BlogPost[]> {
    return apiRequest<BlogPost[]>(`${BASE}/posts`);
  }

  async createPost(post: BlogPostInput): Promise<BlogPost> {
    return apiRequest<BlogPost>(`${BASE}/posts`, {
      method: 'POST',
      body: JSON.stringify(post),
    });
  }

  async updatePost(
    id: string,
    changes: Partial<BlogPostInput>
  ): Promise<BlogPost> {
    return apiRequest<BlogPost>(`${BASE}/posts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    });
  }

  async deletePost(id: string): Promise<void> {
    return apiRequest<void>(`${BASE}/posts/${id}`, { method: 'DELETE' });
  }

  async rebuildWebsite(): Promise<void> {
    return apiRequest<void>(`${BASE}/rebuild`, { method: 'POST' });
  }

  async uploadImage(file: File): Promise<string> {
    const body = new FormData();
    body.append('image', file);
    const { path } = await apiRequest<{ path: string }>(`${BASE}/images`, {
      method: 'POST',
      body,
    });
    return path;
  }
}

export const blogService = new BlogService();
