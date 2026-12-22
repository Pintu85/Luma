import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';
import type { ExportAudioRequest } from '@/services/reelAudioApi';

export interface ReelExportSceneInput {
  label: string;
  duration: number;
  onScreenText: string;
  voiceover: string;
  imageUrl?: string | null;
  preRendered?: boolean;
  overlayUrl?: string | null;
  /** A clip uploaded with uploadVideo, or "asset:{id}" for a Media Library video (own files only). Its sound is used only with audio.keepClipAudio. */
  videoUrl?: string | null;
}

export interface ReelExportResult {
  url: string;
  fileName: string;
  sizeBytes: number;
  /** Set when the MP4 was also saved to the Media Library. */
  assetId?: string | null;
  /** Why it was not saved to the library (the export itself still worked). */
  libraryMessage?: string | null;
  /** Credit lines the music licence asks to show with the Reel. */
  credits?: string[] | null;
  /** True when the MP4 has a sound track. */
  hasAudio?: boolean;
}

export interface ReelExportOptions {
  saveToLibrary?: boolean;
  businessId?: string | null;
  /** Voiceover, music, clip sound and subtitles. Leave it out for the original silent export. */
  audio?: ExportAudioRequest;
}

export async function exportReelMp4(
  scenes: ReelExportSceneInput[],
  title: string,
  duration: number,
  options: ReelExportOptions = {},
): Promise<ReelExportResult> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<ReelExportResult>('/api/reels/export', {
    method: 'POST',
    token: session.token,
    body: {
      title,
      duration,
      scenes,
      saveToLibrary: options.saveToLibrary ?? false,
      businessId: options.businessId ?? null,
      ...(options.audio ? { audio: options.audio } : {}),
    },
  });
}
