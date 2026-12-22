import { API_BASE_URL, ApiError, apiRequest, refreshToken } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';
import { newRequestId } from '@/services/imageStudioApi';

export interface AudioOption {
  id: string;
  label: string;
}

export interface VoiceOption {
  id: string;
  description: string;
}

export interface ReelAudioStatus {
  featureIncluded: boolean;
  storageAvailable: boolean;
  voiceoverConfigured: boolean;
  transcriptionConfigured: boolean;
  ffmpegAvailable: boolean;
  voiceProvider: string;
  voiceModel: string;
  transcriptionProvider: string;
  transcriptionModel: string;
  /** Set by the server. The client never sends a price. */
  creditsPerVoiceover: number;
  creditsPerTranscription: number;
  credits: number;
  maxScriptLength: number;
  maxTranscriptionSeconds: number;
  maxAudioMb: number;
  voices: VoiceOption[];
  styles: AudioOption[];
  languages: AudioOption[];
  subtitleFonts: string[];
  subtitleBackgrounds: string[];
  subtitlePositions: string[];
  subtitleSizes: string[];
  notice: string;
}

/** An audio file that can go on the timeline. ref is what export understands ("asset:{id}" or "music:{id}"). */
export interface AudioItem {
  ref: string;
  source: 'upload' | 'voiceover' | 'music';
  id: string;
  title: string;
  artist: string | null;
  mood: string | null;
  durationSeconds: number | null;
  sizeBytes: number;
  previewUrl: string | null;
  /** True when the link is this API and needs the sign-in token (local storage mode). */
  previewNeedsAuth: boolean;
  previewExpiresAtUtc: string | null;
  provider: string | null;
  licenseName: string | null;
  licenseUrl: string | null;
  attribution: string | null;
  createdAtUtc: string;
}

export interface AudioLibrary {
  uploads: AudioItem[];
  voiceovers: AudioItem[];
  music: AudioItem[];
  storageAvailable: boolean;
}

export interface VoiceoverResult {
  id: string;
  audio: AudioItem;
  voice: string;
  style: string;
  language: string;
  creditsCharged: number;
  credits: number;
  replayed: boolean;
  notice: string;
}

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

export interface SubtitleStyle {
  font: string;
  color: string;
  background: string;
  position: string;
  size: string;
}

export interface SubtitleTrack {
  id: string;
  source: 'script' | 'transcription';
  sourceAssetId: string | null;
  language: string | null;
  /** True for script subtitles: their timing is estimated from the text, not from the speech. */
  timingEstimated: boolean;
  cues: SubtitleCue[];
  style: SubtitleStyle;
  updatedAtUtc: string;
}

export interface SubtitleResult {
  track: SubtitleTrack;
  creditsCharged: number;
  credits: number;
  replayed: boolean;
}

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = { font: 'sans-bold', color: '#FFFFFF', background: 'box', position: 'bottom', size: 'medium' };

// ------------------------------------------------------------------ timeline settings (kept in the Reel editor)

export interface AudioTrackSettings {
  item: AudioItem | null;
  enabled: boolean;
  /** Seconds into the Reel where the track starts. */
  offset: number;
  trimStart: number;
  trimEnd: number | null;
  /** 0 to 2; 1 = unchanged. */
  volume: number;
  loop: boolean;
  fadeIn: number;
  fadeOut: number;
}

export interface SubtitleSettings {
  enabled: boolean;
  track: SubtitleTrack | null;
  cues: SubtitleCue[];
  style: SubtitleStyle;
}

export interface ReelAudioSettings {
  voiceover: AudioTrackSettings;
  music: AudioTrackSettings;
  /** Keep the sound of video clips. Off = clip audio muted. */
  keepClipAudio: boolean;
  clipVolume: number;
  subtitles: SubtitleSettings;
}

export const emptyTrack = (volume = 1): AudioTrackSettings => ({
  item: null, enabled: true, offset: 0, trimStart: 0, trimEnd: null, volume, loop: false, fadeIn: 0, fadeOut: 0,
});

export const defaultReelAudio = (): ReelAudioSettings => ({
  voiceover: emptyTrack(1),
  music: { ...emptyTrack(0.25), loop: true, fadeIn: 0.5, fadeOut: 1.5 },
  keepClipAudio: false,
  clipVolume: 1,
  subtitles: { enabled: false, track: null, cues: [], style: { ...DEFAULT_SUBTITLE_STYLE } },
});

export interface ExportAudioTrack {
  ref: string;
  enabled: boolean;
  offset: number;
  trimStart: number;
  trimEnd: number | null;
  volume: number;
  loop: boolean;
  fadeIn: number;
  fadeOut: number;
}

export interface ExportAudioRequest {
  voiceover: ExportAudioTrack | null;
  music: ExportAudioTrack | null;
  keepClipAudio: boolean;
  clipVolume: number;
  subtitles: { cues: SubtitleCue[]; style: SubtitleStyle; enabled: boolean } | null;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const round3 = (value: number) => Math.round(value * 1000) / 1000;

function exportTrack(track: AudioTrackSettings, reelSeconds: number, isMusic: boolean): ExportAudioTrack | null {
  if (!track.enabled || !track.item) return null;
  const trimStart = round3(clamp(track.trimStart, 0, 600));
  const trimEnd = track.trimEnd != null && track.trimEnd > trimStart + 0.2 ? round3(clamp(track.trimEnd, trimStart + 0.2, 600)) : null;
  return {
    ref: track.item.ref,
    enabled: true,
    offset: round3(clamp(track.offset, 0, Math.max(0, reelSeconds - 0.1))),
    trimStart,
    trimEnd,
    volume: round3(clamp(track.volume, 0, 2)),
    loop: isMusic && track.loop,
    fadeIn: round3(clamp(track.fadeIn, 0, 10)),
    fadeOut: round3(clamp(track.fadeOut, 0, 10)),
  };
}

/**
 * The audio block for Reel export, or undefined when nothing is switched on, so the export stays the
 * original silent one. Values are clamped to the ranges the server accepts; the server checks them again.
 */
export function buildExportAudio(settings: ReelAudioSettings, reelSeconds: number, hasClips: boolean): ExportAudioRequest | undefined {
  const voiceover = exportTrack(settings.voiceover, reelSeconds, false);
  const music = exportTrack(settings.music, reelSeconds, true);
  const keepClipAudio = hasClips && settings.keepClipAudio;
  const cues = settings.subtitles.enabled ? settings.subtitles.cues.filter((c) => c.text.trim() && c.end > c.start && c.start < reelSeconds) : [];
  const subtitles = cues.length > 0 ? { cues, style: settings.subtitles.style, enabled: true } : null;
  if (!voiceover && !music && !keepClipAudio && !subtitles) return undefined;
  return { voiceover, music, keepClipAudio, clipVolume: round3(clamp(settings.clipVolume, 0, 2)), subtitles };
}

/** How long a track plays on the timeline (for the timeline bars and the sound preview). */
export function playLength(track: AudioTrackSettings, reelSeconds: number): number {
  if (!track.item) return 0;
  const window = Math.max(0, reelSeconds - track.offset);
  const fileEnd = track.trimEnd ?? track.item.durationSeconds ?? window + track.trimStart;
  const segment = Math.max(0, fileEnd - track.trimStart);
  return track.loop ? window : Math.min(window, segment);
}

/** The scene voiceover lines joined into one script. */
export const scriptFromScenes = (scenes: { voiceover: string }[]) =>
  scenes.map((s) => s.voiceover.trim()).filter(Boolean).join(' ');

export const formatSeconds = (seconds: number) => {
  const s = Math.max(0, seconds);
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};

// ------------------------------------------------------------------ API calls

const token = () => readApiSession()?.token ?? null;

export const getReelAudioStatus = () => apiRequest<ReelAudioStatus>('/api/reels/audio/status', { token: token() });

export const listReelAudio = (businessId?: string | null) =>
  apiRequest<AudioLibrary>(`/api/reels/audio/library${businessId ? `?businessId=${encodeURIComponent(businessId)}` : ''}`, { token: token() });

export const generateVoiceover = (
  input: { text: string; voice: string; style: string; language: string; businessId?: string | null },
  requestId = newRequestId(),
) =>
  apiRequest<VoiceoverResult>('/api/reels/voiceover/generate', {
    method: 'POST',
    token: token(),
    body: { requestId, text: input.text.trim(), voice: input.voice, style: input.style, language: input.language, businessId: input.businessId || null },
  });

export const generateScriptSubtitles = (input: { script: string; durationSeconds: number; offset?: number; businessId?: string | null; style?: SubtitleStyle }) =>
  apiRequest<SubtitleResult>('/api/reels/subtitles/generate', {
    method: 'POST',
    token: token(),
    body: { source: 'script', script: input.script, durationSeconds: input.durationSeconds, offset: input.offset ?? 0, businessId: input.businessId || null, style: input.style },
  });

export const transcribeSubtitles = (input: { assetId: string; language?: string; businessId?: string | null; style?: SubtitleStyle }, requestId = newRequestId()) =>
  apiRequest<SubtitleResult>('/api/reels/subtitles/generate', {
    method: 'POST',
    token: token(),
    body: { source: 'transcription', requestId, assetId: input.assetId, language: input.language ?? 'auto', businessId: input.businessId || null, style: input.style },
  });

export const updateSubtitles = (id: string, changes: { cues?: SubtitleCue[]; style?: SubtitleStyle }) =>
  apiRequest<SubtitleTrack>(`/api/reels/subtitles/${id}`, { method: 'PUT', token: token(), body: changes });

/** GET or POST through the API with the sign-in token, returning the body as a Blob. */
async function authedBlob(path: string, init: { method?: string; body?: unknown } = {}): Promise<Blob> {
  const first = token();
  if (!first) throw new ApiError('Your session has ended. Sign in again.', 401);
  const send = (t: string) => fetch(path.startsWith('http') ? path : `${API_BASE_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: { Authorization: `Bearer ${t}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  let response: Response;
  try {
    response = await send(first);
    if (response.status === 401) {
      const fresh = await refreshToken(first);
      if (fresh) response = await send(fresh);
    }
  } catch {
    throw new ApiError('The Luma server is not reachable. Check that the API is running.', 0);
  }
  if (!response.ok) {
    let message = `The server returned an error (${response.status}).`;
    try {
      const data = (await response.json()) as { message?: string };
      if (data?.message) message = data.message;
    } catch { /* not JSON */ }
    throw new ApiError(message, response.status);
  }
  return response.blob();
}

/** A free short sample of a voice (the server caches one per voice). */
export const previewVoice = (voice: string) => authedBlob('/api/reels/voiceover/preview', { method: 'POST', body: { voice } });

/** The SRT file for a saved subtitle track. */
export const downloadSrt = (id: string) => authedBlob(`/api/reels/subtitles/${id}/srt`);

/** A URL the browser can play: signed links as they are, API links fetched with the token into a blob URL. */
export async function playableUrl(item: AudioItem): Promise<string | null> {
  if (!item.previewUrl) return null;
  if (!item.previewNeedsAuth) return item.previewUrl;
  if (!item.previewUrl.startsWith(API_BASE_URL)) return null;
  return URL.createObjectURL(await authedBlob(item.previewUrl));
}
