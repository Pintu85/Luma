import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export interface EmailStatus {
  configured: boolean;
}

export async function getEmailStatus(): Promise<EmailStatus> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<EmailStatus>('/api/email/status', { token: session.token });
}

export async function sendTestEmail(to?: string): Promise<{ sent: boolean; id: string; to: string }> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<{ sent: boolean; id: string; to: string }>('/api/email/test', {
    method: 'POST',
    token: session.token,
    body: { to },
  });
}