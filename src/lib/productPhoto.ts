import { API_BASE_URL } from '@/services/apiClient';
import { readApiSession, refreshApiSession } from '@/services/authService';
import { readImageAsDataUrl } from '@/lib/utils';

async function photoBlob(rawUrl: string): Promise<Blob> {
  if (rawUrl.startsWith('data:')) return (await fetch(rawUrl)).blob();
  // Photos kept on the Luma server: try a direct read, then ask the server for them by their own path.
  const ownUpload = rawUrl.startsWith(`${API_BASE_URL}/uploads/`);
  const url = ownUpload ? rawUrl.slice(API_BASE_URL.length) : rawUrl;

  // Many image hosts allow cross-origin reads; try that first.
  try {
    const direct = await fetch(rawUrl, { mode: 'cors' });
    if (direct.ok) return await direct.blob();
  } catch {
    /* fall through to the server */
  }

  // Otherwise the Luma server fetches it (public HTTPS images only) and hands the bytes back.
  const session = readApiSession();
  if (!session) throw new Error('Sign in to use your product photo in the design.');
  const send = (token: string) => fetch(`${API_BASE_URL}/api/media/product-photo`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  let response: Response;
  try {
    response = await send(session.token);
    if (response.status === 401) {
      // Access tokens are short-lived: renew once and retry.
      const renewed = await refreshApiSession(session.token);
      if (renewed) response = await send(renewed);
    }
  } catch {
    throw new Error('The Luma server is not reachable. Check that the API is running.');
  }
  if (!response.ok) throw new Error('That product photo could not be loaded. Upload it from the design step instead.');
  return response.blob();
}

/** Loads a product photo as a resized data URL that is safe to draw on a canvas. */
export async function loadProductPhotoDataUrl(url: string): Promise<string> {
  const blob = await photoBlob(url);
  const file = new File([blob], 'product-photo', { type: blob.type || 'image/jpeg' });
  return readImageAsDataUrl(file, 1200, 0.86);
}

/** "₹1,099" style price, or an empty string when the product has no price. */
export function formatProductPrice(price: number | null | undefined, currency: string | null | undefined): string {
  if (price === null || price === undefined || !Number.isFinite(price) || price <= 0) return '';
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: (currency || 'INR').toUpperCase(),
      maximumFractionDigits: Number.isInteger(price) ? 0 : 2,
    }).format(price);
  } catch {
    return `${currency ?? ''} ${price}`.trim();
  }
}
