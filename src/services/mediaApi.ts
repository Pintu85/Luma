import { apiRequest } from '@/services/apiClient';

interface MediaUploadResponse {
  url: string;
  fileName: string;
  size: number;
  contentType: string;
}

/** Uploads an image to the API. The server stores it in wwwroot/uploads and returns a public URL. */
export async function uploadImage(token: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const result = await apiRequest<MediaUploadResponse>('/api/media', { method: 'POST', token, body: form });
  return result.url;
}
