import { apiRequest } from '@/services/apiClient';
import type { ContentItem, ContentPost, Reel } from '@/types';

interface ContentResponse {
  posts: ContentPost[];
  reels: Reel[];
}

export async function fetchContent(token: string): Promise<ContentResponse> {
  const result = await apiRequest<ContentResponse>('/api/content', { token });
  return { posts: result.posts ?? [], reels: result.reels ?? [] };
}

export async function upsertContent(token: string, item: ContentItem): Promise<void> {
  const type = item.type === 'reel' ? 'reel' : 'post';
  await apiRequest<void>(`/api/content/${type}/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    token,
    body: item,
  });
}

export async function deleteContent(token: string, type: 'post' | 'reel', id: string): Promise<void> {
  await apiRequest<void>(`/api/content/${type}/${encodeURIComponent(id)}`, { method: 'DELETE', token });
}
