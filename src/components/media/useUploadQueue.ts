import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/services/apiClient';
import { UploadCancelledError, uploadMedia } from '@/services/mediaLibraryApi';
import type { MediaAsset, MediaStatus } from '@/services/mediaLibraryApi';

export type UploadState = 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';

export interface UploadItem {
  key: string;
  file: File;
  state: UploadState;
  progress: number;
  error: string | null;
  duplicate: boolean;
  asset: MediaAsset | null;
}

const CONCURRENCY = 2;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const AUDIO_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/ogg', 'audio/flac', 'audio/x-flac'];
const AUDIO_EXTENSIONS = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;

/** A quick check in the browser so obviously wrong files fail at once. The server checks the bytes again. */
export function precheck(file: File, status: MediaStatus | null): string | null {
  const isImage = IMAGE_TYPES.includes(file.type);
  const isVideo = VIDEO_TYPES.includes(file.type);
  const isAudio = AUDIO_TYPES.includes(file.type) || (!file.type && AUDIO_EXTENSIONS.test(file.name));
  if (!isImage && !isVideo && !isAudio) return 'Only JPG, PNG, WebP, MP4, MOV, WebM, MP3, WAV, M4A, AAC, OGG and FLAC files can be uploaded.';
  if (status) {
    const maxMb = isImage ? status.maxImageMb : isVideo ? status.maxVideoMb : status.maxAudioMb ?? 25;
    if (file.size > maxMb * 1024 * 1024) return `${isImage ? 'Images' : isVideo ? 'Videos' : 'Audio files'} can be at most ${maxMb} MB.`;
  }
  return null;
}

/**
 * Uploads files one request each (two at a time), so every file has its own progress, can be cancelled
 * and can be retried without sending the others again.
 */
export function useUploadQueue(options: { businessId: string | null; status: MediaStatus | null; onUploaded: (asset: MediaAsset) => void }) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const controllers = useRef(new Map<string, AbortController>());
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const patch = useCallback((key: string, changes: Partial<UploadItem>) => {
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...changes } : item)));
  }, []);

  const start = useCallback(async (item: UploadItem) => {
    if (controllers.current.has(item.key)) return; // already running
    const controller = new AbortController();
    controllers.current.set(item.key, controller);
    patch(item.key, { state: 'uploading', progress: 0, error: null });
    try {
      const result = await uploadMedia(item.file, item.file.name, {
        businessId: optionsRef.current.businessId,
        signal: controller.signal,
        onProgress: (progress) => patch(item.key, { progress }),
      });
      patch(item.key, { state: 'done', progress: 1, asset: result.asset, duplicate: result.duplicate });
      optionsRef.current.onUploaded(result.asset);
    } catch (error) {
      if (error instanceof UploadCancelledError) patch(item.key, { state: 'cancelled', error: null });
      else patch(item.key, { state: 'error', error: error instanceof ApiError || error instanceof Error ? error.message : 'The upload failed.' });
    } finally {
      controllers.current.delete(item.key);
    }
  }, [patch]);

  // Start queued uploads while fewer than CONCURRENCY are running.
  useEffect(() => {
    const running = items.filter((item) => item.state === 'uploading').length;
    const next = items.filter((item) => item.state === 'queued').slice(0, Math.max(0, CONCURRENCY - running));
    next.forEach((item) => void start(item));
  }, [items, start]);

  useEffect(() => () => controllers.current.forEach((controller) => controller.abort()), []);

  const add = useCallback((files: FileList | File[]) => {
    const added = Array.from(files).map((file): UploadItem => {
      const problem = precheck(file, optionsRef.current.status);
      return {
        key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        state: problem ? 'error' : 'queued',
        progress: 0,
        error: problem,
        duplicate: false,
        asset: null,
      };
    });
    setItems((list) => [...list, ...added]);
  }, []);

  const cancel = useCallback((key: string) => {
    const controller = controllers.current.get(key);
    if (controller) controller.abort();
    else patch(key, { state: 'cancelled' });
  }, [patch]);

  const retry = useCallback((key: string) => {
    setItems((list) => list.map((item) => {
      if (item.key !== key) return item;
      const problem = precheck(item.file, optionsRef.current.status);
      return problem ? { ...item, state: 'error', error: problem } : { ...item, state: 'queued', error: null, progress: 0 };
    }));
  }, []);

  const clearFinished = useCallback(() => {
    setItems((list) => list.filter((item) => item.state === 'queued' || item.state === 'uploading'));
  }, []);

  return { items, add, cancel, retry, clearFinished };
}
