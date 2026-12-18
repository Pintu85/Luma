import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

interface MetaStatus {
  configured: boolean;
  connected: boolean;
  platform: string | null;
  hasInstagram: boolean;
}

export async function getMetaStatus(): Promise<MetaStatus> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<MetaStatus>('/api/meta/status', { token: session.token });
}

export async function getMetaConnectUrl(): Promise<string> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  const result = await apiRequest<{ url: string }>('/api/meta/connect', { token: session.token });
  return result.url;
}
