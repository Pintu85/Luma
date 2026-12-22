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

export interface RemoveBackgroundResult {
  url: string;
  /** The cut-out saved in the Media Library as an AI-generated image, when that worked. */
  assetId: string | null;
  /** Why the cut-out was not saved to the library (the background was still removed). */
  libraryMessage: string | null;
}

/** Removes the background and also keeps the result in the Media Library. */
export async function removeBackgroundToLibrary(file: File, businessId?: string | null): Promise<RemoveBackgroundResult> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  const form = new FormData();
  form.append('file', file);
  const query = new URLSearchParams({ saveToLibrary: 'true' });
  if (businessId) query.set('businessId', businessId);
  const result = await apiRequest<{ url: string; assetId?: string | null; libraryMessage?: string | null }>(
    `/api/images/remove-background?${query.toString()}`,
    { method: 'POST', token: session.token, body: form },
  );
  return { url: result.url, assetId: result.assetId ?? null, libraryMessage: result.libraryMessage ?? null };
}
