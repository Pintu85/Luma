import { API_BASE_URL, ApiError, apiRequest, refreshToken } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export type MediaKind = 'image' | 'video' | 'design' | 'reel' | 'audio' | 'voiceover';
export type MediaSource = 'upload' | 'ai_generated' | 'creative_studio' | 'reel_export';
export type MediaSort = 'newest' | 'oldest' | 'largest' | 'smallest' | 'name';

export interface MediaAsset {
  id: string;
  fileName: string;
  originalFileName: string;
  contentType: string;
  fileExtension: string;
  sizeBytes: number;
  mediaType: 'image' | 'video' | 'audio';
  kind: MediaKind;
  source: MediaSource;
  businessId: string | null;
  businessName: string | null;
  tags: string[];
  description: string;
  prompt: string;
  hasDesign: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
  /** A short-lived signed link for showing the file. */
  previewUrl: string | null;
  previewExpiresAtUtc: string | null;
  /** Length of audio and video files, read by the server (null when unknown). */
  durationSeconds?: number | null;
}

export interface MediaUsage {
  kind: 'design' | 'reel_export';
  refId: string;
  refName: string;
}

export interface MediaAssetDetail {
  asset: MediaAsset;
  designJson: string | null;
  usages: MediaUsage[];
}

export interface MediaPage {
  items: MediaAsset[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MediaStatus {
  available: boolean;
  mode: 'r2' | 'local' | 'none';
  problem: string | null;
  maxImageMb: number;
  maxVideoMb: number;
  maxAudioMb?: number;
}

export interface StorageUsage {
  usedBytes: number;
  imageBytes: number;
  videoBytes: number;
  fileCount: number;
  imageCount: number;
  videoCount: number;
  limitBytes: number | null;
  planName: string;
}

export interface MediaQuery {
  search?: string;
  kind?: MediaKind | '';
  source?: MediaSource | '';
  businessId?: string;
  from?: string;
  to?: string;
  tag?: string;
  sort?: MediaSort;
  page?: number;
  pageSize?: number;
}

export const KIND_LABELS: Record<MediaKind, string> = {
  image: 'Image',
  video: 'Video',
  design: 'Design',
  reel: 'Reel',
  audio: 'Audio',
  voiceover: 'Voiceover',
};

export const SOURCE_LABELS: Record<MediaSource, string> = {
  upload: 'Uploaded',
  ai_generated: 'AI generated',
  creative_studio: 'Creative Studio',
  reel_export: 'Reel export',
};

/** Types the server accepts. It checks the bytes again; this only gives a quick answer in the browser. */
export const ACCEPTED_MEDIA =
  'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/flac,.mp3,.wav,.m4a,.aac,.ogg,.flac';

/** A reference Reel export understands: the server resolves it to the user's own library file. */
export const assetRef = (id: string) => `asset:${id}`;

function token(): string {
  const session = readApiSession();
  if (!session) throw new ApiError('Your session has ended. Sign in again.', 401);
  return session.token;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

/** Builds the list query string, leaving out empty filters. */
export function mediaQueryString(query: MediaQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const getMediaStatus = () => apiRequest<MediaStatus>('/api/media/assets/status', { token: token() });
export const getStorageUsage = () => apiRequest<StorageUsage>('/api/media/assets/usage', { token: token() });
export const listMedia = (query: MediaQuery = {}) => apiRequest<MediaPage>(`/api/media/assets${mediaQueryString(query)}`, { token: token() });
export const getMedia = (id: string) => apiRequest<MediaAssetDetail>(`/api/media/assets/${id}`, { token: token() });
export const updateMedia = (id: string, changes: { fileName?: string; description?: string; tags?: string[] }) =>
  apiRequest<MediaAsset>(`/api/media/assets/${id}`, { method: 'PATCH', token: token(), body: changes });
export const deleteMedia = (id: string) => apiRequest<void>(`/api/media/assets/${id}`, { method: 'DELETE', token: token() });
export const getMediaLink = (id: string, download = false) =>
  apiRequest<{ url: string; expiresAtUtc: string }>(`/api/media/assets/${id}/url${download ? '?download=true' : ''}`, { token: token() });

/** The file's bytes through the API (for drawing on a canvas without cross-origin problems). */
export async function fetchMediaBlob(id: string): Promise<Blob> {
  const send = (t: string) => fetch(`${API_BASE_URL}/api/media/assets/${id}/content`, { headers: { Authorization: `Bearer ${t}` } });
  const first = token();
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
  if (!response.ok) throw new ApiError('That file could not be loaded from your Media Library.', response.status);
  return response.blob();
}

/** Opens a download of the file through a fresh signed link. */
export async function downloadMedia(asset: Pick<MediaAsset, 'id'>): Promise<void> {
  const { url } = await getMediaLink(asset.id, true);
  const link = document.createElement('a');
  link.href = url;
  link.rel = 'noopener';
  link.click();
}

export interface UploadOptions {
  businessId?: string | null;
  source?: 'upload' | 'creative_studio';
  designJson?: string;
  photoAssetId?: string;
  tags?: string[];
  description?: string;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

export interface UploadResult {
  asset: MediaAsset;
  duplicate: boolean;
}

export class UploadCancelledError extends Error {
  constructor() {
    super('Upload cancelled.');
    this.name = 'UploadCancelledError';
  }
}

function sendUpload(file: Blob, fileName: string, options: UploadOptions, bearer: string): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('file', file, fileName);
    if (options.businessId) form.append('businessId', options.businessId);
    if (options.source) form.append('source', options.source);
    if (options.designJson) form.append('designJson', options.designJson);
    if (options.photoAssetId) form.append('photoAssetId', options.photoAssetId);
    if (options.tags?.length) form.append('tags', options.tags.join(','));
    if (options.description) form.append('description', options.description);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}/api/media/assets`);
    xhr.setRequestHeader('Authorization', `Bearer ${bearer}`);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        body = null;
      }
      resolve({ status: xhr.status, body });
    };
    xhr.onerror = () => reject(new ApiError('The Luma server is not reachable. Check that the API is running.', 0));
    xhr.onabort = () => reject(new UploadCancelledError());
    if (options.signal) {
      if (options.signal.aborted) {
        reject(new UploadCancelledError());
        return;
      }
      options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    xhr.send(form);
  });
}

/** Uploads one file with progress. Cancel it with the abort signal. */
export async function uploadMedia(file: Blob, fileName: string, options: UploadOptions = {}): Promise<UploadResult> {
  const first = token();
  let result = await sendUpload(file, fileName, options, first);
  if (result.status === 401) {
    const fresh = await refreshToken(first);
    if (fresh) result = await sendUpload(file, fileName, options, fresh);
  }
  if (result.status >= 200 && result.status < 300) return result.body as UploadResult;
  const data = result.body && typeof result.body === 'object' ? (result.body as Record<string, unknown>) : null;
  const message = data && typeof data.message === 'string' ? data.message : `The upload failed (${result.status}).`;
  throw new ApiError(message, result.status, data);
}
