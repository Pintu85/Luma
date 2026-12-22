import { apiRequest } from '@/services/apiClient';

interface MediaUploadResponse {
  url: string;
  fileName: string;
  size: number;
  contentType: string;
}

/** Longest side kept for stored photos. Plenty for a feed post, much smaller than a phone original. */
const STORED_MAX_SIDE = 1600;
const WEBP_QUALITY = 0.82;

/**
 * Re-encodes a JPEG or PNG as WebP, which is typically 25 to 60 percent smaller, so storage and downloads cost less.
 * Transparency is kept. Returns the original file if conversion is not possible or would not make it smaller
 * (animated GIFs, files that are already WebP, browsers without WebP encoding).
 */
export async function toWebp(file: File, maxSide = STORED_MAX_SIDE, quality = WEBP_QUALITY): Promise<File> {
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') return file;
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('This image could not be loaded.'));
      element.src = objectUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    // A browser that cannot encode WebP silently returns PNG, so check the type as well as the size.
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp', lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Uploads an image to the API as WebP. The server stores it (R2 when configured) and returns a public URL. */
export async function uploadImage(token: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', await toWebp(file));
  const result = await apiRequest<MediaUploadResponse>('/api/media', { method: 'POST', token, body: form });
  return result.url;
}

/** Largest clip the API accepts (it checks too). */
export const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024;

/**
 * Uploads an MP4, MOV or WebM clip for Reel export. The server checks the file really is a video and
 * stores it under the signed-in user's uploads. Returns the clip's URL.
 */
export async function uploadVideo(token: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const result = await apiRequest<MediaUploadResponse>('/api/media/video', { method: 'POST', token, body: form });
  return result.url;
}
