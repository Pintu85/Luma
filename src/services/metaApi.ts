import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export interface MetaStatus {
  configured: boolean;
  connected: boolean;
  platform: string | null;
  hasInstagram: boolean;
}

export interface MetaInstagramProfile {
  id: string;
  username: string;
  name: string | null;
  biography: string | null;
  followersCount: number;
  followsCount: number;
  mediaCount: number;
  profilePictureUrl: string | null;
}

export interface MetaProfileResponse {
  connected: boolean;
  hasInstagram: boolean;
  profile: MetaInstagramProfile | null;
}

export interface MetaInstagramMedia {
  id: string;
  caption: string;
  mediaType: string;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  permalink: string | null;
  timestamp: string | null;
  likeCount: number;
  commentsCount: number;
}

export interface MetaMediaResponse {
  connected: boolean;
  hasInstagram: boolean;
  items: MetaInstagramMedia[];
}

export interface MetaInsightPoint {
  day: string;
  reach: number;
}

export interface MetaInsightsResponse {
  available: boolean;
  message: string | null;
  reach: number;
  profileViews: number;
  websiteClicks: number;
  accountsEngaged: number;
  daily: MetaInsightPoint[];
}

export async function getMetaStatus(): Promise<MetaStatus> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaStatus>('/api/meta/status', { token: session.token });
}

export async function getMetaProfile(): Promise<MetaProfileResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaProfileResponse>('/api/meta/profile', { token: session.token });
}

export async function getMetaMedia(limit = 25): Promise<MetaMediaResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaMediaResponse>(`/api/meta/media?limit=${limit}`, { token: session.token });
}

export async function getMetaInsights(): Promise<MetaInsightsResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaInsightsResponse>('/api/meta/insights', { token: session.token });
}

export interface MetaPublishResponse {
  published: boolean;
  mediaId: string | null;
  mediaUrl: string;
}

export async function publishPostToInstagram(caption: string, imageUrl: string): Promise<MetaPublishResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaPublishResponse>('/api/meta/publish', {
    method: 'POST',
    token: session.token,
    body: { caption, imageUrl },
  });
}

export async function publishReelToInstagram(
  caption: string,
  videoUrl: string,
  coverUrl?: string,
  shareToFeed = true,
): Promise<MetaPublishResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaPublishResponse>('/api/meta/publish-reel', {
    method: 'POST',
    token: session.token,
    body: { caption, videoUrl, coverUrl, shareToFeed },
  });
}

export async function getMetaConnectUrl(): Promise<string> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  const result = await apiRequest<{ url: string }>('/api/meta/connect', { token: session.token });
  return result.url;
}
