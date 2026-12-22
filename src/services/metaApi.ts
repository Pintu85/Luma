import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export type MetaTokenStatus = 'connected' | 'token_expired' | 'token_invalid';

export interface MetaStatus {
  configured: boolean;
  connected: boolean;
  platform: string | null;
  hasInstagram: boolean;
  /** Anything but "connected" means the user must reconnect Instagram before publishing. */
  tokenStatus?: MetaTokenStatus | null;
  expiresAtUtc?: string | null;
  /** Always false: Luma publishes to Instagram only when the user presses Publish. */
  supportsScheduledPublishing?: boolean;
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

/** Every Instagram call is for one business: each business has its own connection. */
export async function getMetaStatus(businessId: string): Promise<MetaStatus> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaStatus>(`/api/meta/status?businessId=${encodeURIComponent(businessId)}`, { token: session.token });
}

/**
 * Removes this business's Instagram connection and deletes its stored token in Luma.
 * It does not revoke the app inside Meta; the user can do that in their Facebook/Instagram settings.
 */
export async function disconnectInstagram(businessId: string): Promise<void> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  await apiRequest(`/api/meta/connection?businessId=${encodeURIComponent(businessId)}`, { method: 'DELETE', token: session.token });
}

export async function getMetaProfile(businessId: string): Promise<MetaProfileResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaProfileResponse>(`/api/meta/profile?businessId=${encodeURIComponent(businessId)}`, { token: session.token });
}

export async function getMetaMedia(businessId: string, limit = 25): Promise<MetaMediaResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaMediaResponse>(`/api/meta/media?businessId=${encodeURIComponent(businessId)}&limit=${limit}`, { token: session.token });
}

export async function getMetaInsights(businessId: string): Promise<MetaInsightsResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaInsightsResponse>(`/api/meta/insights?businessId=${encodeURIComponent(businessId)}`, { token: session.token });
}

export interface MetaPublishResponse {
  published: boolean;
  mediaId: string | null;
  mediaUrl: string;
}

export async function publishPostToInstagram(businessId: string, caption: string, imageUrl: string): Promise<MetaPublishResponse> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaPublishResponse>('/api/meta/publish', {
    method: 'POST',
    token: session.token,
    body: { businessId, caption, imageUrl },
  });
}

export async function publishReelToInstagram(
  businessId: string,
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
    body: { businessId, caption, videoUrl, coverUrl, shareToFeed },
  });
}

export async function getMetaConnectUrl(businessId: string): Promise<string> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  const result = await apiRequest<{ url: string }>(`/api/meta/connect?businessId=${encodeURIComponent(businessId)}`, { token: session.token });
  return result.url;
}
