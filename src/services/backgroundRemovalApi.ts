import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

interface RemoveBackgroundResponse {
  url: string;
}

export async function removeBackground(file: File): Promise<string> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  const form = new FormData();
  form.append('file', file);
  const result = await apiRequest<RemoveBackgroundResponse>('/api/images/remove-background', {
    method: 'POST',
    token: session.token,
    body: form,
  });
  return result.url;
}

/** Remove the background from an already uploaded image URL by re-uploading? Not supported; upload the original file instead. */
export async function removeBackgroundFromUrl(_url: string): Promise<string> {
  throw new Error('Background removal needs the original image file.');
}
