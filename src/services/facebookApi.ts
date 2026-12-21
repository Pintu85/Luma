import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export type FacebookContentType = 'text' | 'image' | 'multi_image' | 'video' | 'reel';

export interface FacebookAccount {
  id: string;
  businessId: string;
  pageId: string;
  pageName: string;
  pagePictureUrl: string | null;
  status: 'connected' | 'token_expired' | 'revoked' | 'error' | string;
  tokenExpiresAtUtc: string | null;
  connectedAtUtc: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface FacebookPendingPage {
  pageId: string;
  name: string;
  pictureUrl: string | null;
  connected: boolean;
  expiresAtUtc: string | null;
}

export interface FacebookPublishResult {
  accountId: string;
  pageName: string;
  success: boolean;
  postId: string | null;
  errorMessage: string | null;
  errorCode: string | null;
}

export interface FacebookPublishResponse {
  results: FacebookPublishResult[];
  allSucceeded: boolean;
  anySucceeded: boolean;
}

export interface FacebookSchedule {
  id: string;
  businessId: string;
  pageAccountId: string;
  pageName: string;
  contentType: FacebookContentType;
  message: string;
  mediaUrls: string[];
  scheduledAtUtc: string;
  status: 'scheduled' | 'publishing' | 'published' | 'failed' | 'cancelled' | string;
  metaPostId: string | null;
  errorMessage: string | null;
  attempts: number;
  publishedAtUtc: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface FacebookLog {
  id: string;
  businessId: string;
  facebookPageAccountId: string | null;
  operation: string;
  contentType: string;
  status: string;
  metaPostId: string | null;
  errorMessage: string | null;
  createdAtUtc: string;
}

function tokenOrThrow(): string {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return session.token;
}

export async function getFacebookConnectUrl(businessId: string): Promise<string> {
  const result = await apiRequest<{ url: string }>(
    `/api/social/facebook/connect?businessId=${encodeURIComponent(businessId)}`,
    { token: tokenOrThrow() },
  );
  return result.url;
}

export async function getFacebookPendingPages(session: string): Promise<{ businessId: string; pages: FacebookPendingPage[] }> {
  return apiRequest(`/api/social/facebook/pages?session=${encodeURIComponent(session)}`, { token: tokenOrThrow() });
}

export async function connectFacebookPage(businessId: string, session: string, pageId: string): Promise<{ account: FacebookAccount }> {
  return apiRequest('/api/social/facebook/connect-page', {
    method: 'POST',
    token: tokenOrThrow(),
    body: { businessId, session, pageId },
  });
}

export async function listFacebookAccounts(businessId: string): Promise<{ configured: boolean; accounts: FacebookAccount[] }> {
  return apiRequest(`/api/social/facebook/accounts?businessId=${encodeURIComponent(businessId)}`, { token: tokenOrThrow() });
}

export async function disconnectFacebookAccount(id: string): Promise<void> {
  await apiRequest(`/api/social/facebook/accounts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token: tokenOrThrow(),
  });
}

export interface FacebookPublishInput {
  businessId: string;
  accountIds: string[];
  contentType: FacebookContentType;
  message: string;
  mediaUrls?: string[];
  idempotencyKey?: string;
}

export async function publishToFacebook(input: FacebookPublishInput): Promise<FacebookPublishResponse> {
  return apiRequest('/api/social/facebook/publish', {
    method: 'POST',
    token: tokenOrThrow(),
    body: input,
  });
}

export interface FacebookScheduleInput {
  businessId: string;
  accountIds: string[];
  contentType: FacebookContentType;
  message: string;
  mediaUrls?: string[];
  scheduledAtUtc: string;
  idempotencyKey?: string;
}

export async function scheduleFacebookPost(
  input: FacebookScheduleInput,
): Promise<{ schedules: FacebookSchedule[]; errors: string[] }> {
  return apiRequest('/api/social/facebook/schedule', {
    method: 'POST',
    token: tokenOrThrow(),
    body: input,
  });
}

export async function getFacebookPosts(
  businessId: string,
): Promise<{ schedules: FacebookSchedule[]; logs: FacebookLog[] }> {
  return apiRequest(`/api/social/facebook/posts?businessId=${encodeURIComponent(businessId)}`, { token: tokenOrThrow() });
}

export interface FacebookPublishingStatus {
  kind: 'schedule' | 'log';
  id: string;
  status: string;
  metaPostId: string | null;
  errorMessage: string | null;
  contentType: string;
  attempts: number;
  scheduledAtUtc?: string;
  publishedAtUtc?: string;
  createdAtUtc: string;
  updatedAtUtc: string;
  pageName?: string;
}

export async function getFacebookPublishingStatus(id: string): Promise<FacebookPublishingStatus> {
  return apiRequest(`/api/social/facebook/publishing-status/${encodeURIComponent(id)}`, { token: tokenOrThrow() });
}

export async function updateFacebookSchedule(
  id: string,
  input: { scheduledAtUtc: string; message: string; contentType: FacebookContentType; mediaUrls?: string[] },
): Promise<{ schedule: FacebookSchedule }> {
  return apiRequest(`/api/social/facebook/schedules/${encodeURIComponent(id)}`, {
    method: 'PUT',
    token: tokenOrThrow(),
    body: input,
  });
}

export async function cancelFacebookSchedule(id: string): Promise<void> {
  await apiRequest(`/api/social/facebook/schedules/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token: tokenOrThrow(),
  });
}

export async function retryFacebookSchedule(id: string): Promise<{ schedule: FacebookSchedule }> {
  return apiRequest(`/api/social/facebook/schedules/${encodeURIComponent(id)}/retry`, {
    method: 'POST',
    token: tokenOrThrow(),
  });
}
