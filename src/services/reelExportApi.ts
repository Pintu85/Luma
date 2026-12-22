import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export interface ReelExportSceneInput {
  label: string;
  duration: number;
  onScreenText: string;
  voiceover: string;
  imageUrl?: string | null;
  preRendered?: boolean;
  overlayUrl?: string | null;
  /** A clip uploaded with uploadVideo (only the user's own uploads are accepted). Its audio is not used. */
  videoUrl?: string | null;
}

export interface ReelExportResult {
  url: string;
  fileName: string;
  sizeBytes: number;
}

export async function exportReelMp4(
  scenes: ReelExportSceneInput[],
  title: string,
  duration: number,
): Promise<ReelExportResult> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<ReelExportResult>('/api/reels/export', {
    method: 'POST',
    token: session.token,
    body: { title, duration, scenes },
  });
}
