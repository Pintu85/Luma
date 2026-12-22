import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export type ImageRatio = '1:1' | '4:5' | '9:16' | '16:9';

export interface ImageOption {
  id: string;
  label: string;
}

export interface ImageQuality {
  id: string;
  label: string;
  credits: number;
}

export interface ImageStudioStatus {
  configured: boolean;
  featureIncluded: boolean;
  storageAvailable: boolean;
  provider: string;
  model: string;
  /** Set by the server. The client never sends a price. */
  creditsPerImage: number;
  credits: number;
  supportsReferenceImages: boolean;
  supportsVariations: boolean;
  supportsEditing: boolean;
  maxReferenceImages: number;
  maxPromptLength: number;
  creativeTypes: ImageOption[];
  styles: ImageOption[];
  aspectRatios: ImageRatio[];
  qualities: ImageQuality[];
  notice: string;
}

export interface GeneratedImage {
  id: string;
  kind: 'generate' | 'variation' | 'edit';
  status: 'pending' | 'succeeded' | 'failed';
  prompt: string;
  creativeType: string;
  style: string;
  aspectRatio: ImageRatio;
  quality: string;
  textInImage: string | null;
  width: number | null;
  height: number | null;
  provider: string;
  model: string;
  creditsCharged: number;
  businessId: string | null;
  productId: string | null;
  parentId: string | null;
  assetId: string | null;
  /** False when the Media Library file was deleted. */
  fileAvailable: boolean;
  previewUrl: string | null;
  downloadUrl: string | null;
  urlExpiresAtUtc: string | null;
  createdAtUtc: string;
}

export interface ImageGenerationResult {
  image: GeneratedImage;
  credits: number;
  /** True when the same request id was sent again and the earlier image came back (no new charge). */
  replayed: boolean;
  notice: string;
}

export interface ImageHistoryPage {
  items: GeneratedImage[];
  total: number;
  page: number;
  pageSize: number;
}

export interface GenerateImageInput {
  prompt: string;
  creativeType: string;
  style: string;
  aspectRatio: ImageRatio;
  quality: string;
  businessId?: string | null;
  productId?: string | null;
  useProductImage?: boolean;
  referenceAssetIds?: string[];
  textInImage?: string | null;
}

const token = () => readApiSession()?.token ?? null;

/** A fresh id per click: sending the same id twice returns the first result instead of charging again. */
export function newRequestId(): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  return random.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
}

export const getImageStudioStatus = () => apiRequest<ImageStudioStatus>('/api/ai/images/status', { token: token() });

export const generateImage = (input: GenerateImageInput, requestId = newRequestId()) =>
  apiRequest<ImageGenerationResult>('/api/ai/images/generate', {
    method: 'POST',
    token: token(),
    body: {
      requestId,
      prompt: input.prompt.trim(),
      creativeType: input.creativeType,
      style: input.style,
      aspectRatio: input.aspectRatio,
      quality: input.quality,
      businessId: input.businessId || null,
      productId: input.productId || null,
      useProductImage: Boolean(input.productId && input.useProductImage),
      referenceAssetIds: input.referenceAssetIds ?? [],
      textInImage: input.textInImage?.trim() || null,
    },
  });

export const generateVariation = (sourceId: string, requestId = newRequestId()) =>
  apiRequest<ImageGenerationResult>('/api/ai/images/variation', { method: 'POST', token: token(), body: { requestId, sourceId } });

export const editImage = (sourceId: string, instruction: string, textInImage?: string | null, requestId = newRequestId()) =>
  apiRequest<ImageGenerationResult>('/api/ai/images/edit', {
    method: 'POST',
    token: token(),
    body: { requestId, sourceId, instruction: instruction.trim(), textInImage: textInImage?.trim() || null },
  });

export const listImageHistory = (page = 1, pageSize = 24, businessId?: string | null) => {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (businessId) params.set('businessId', businessId);
  return apiRequest<ImageHistoryPage>(`/api/ai/images/history?${params.toString()}`, { token: token() });
};

export const getGeneratedImage = (id: string) => apiRequest<GeneratedImage>(`/api/ai/images/${id}`, { token: token() });

export const deleteGeneratedImage = (id: string) => apiRequest<void>(`/api/ai/images/${id}`, { method: 'DELETE', token: token() });

/** Creative Studio formats that match a ratio (16:9 has none, so the studio keeps its default). */
const STUDIO_FORMATS: Partial<Record<ImageRatio, string>> = { '1:1': 'square', '4:5': 'portrait', '9:16': 'story' };

/** A link that opens the image in Creative Studio, with optional overlay text (drawn by the studio, not by the AI). */
export function creativeStudioLink(image: Pick<GeneratedImage, 'assetId' | 'aspectRatio'>, overlay: { headline?: string; subline?: string; cta?: string } = {}): string | null {
  if (!image.assetId) return null;
  const params = new URLSearchParams({ asset: image.assetId });
  const format = STUDIO_FORMATS[image.aspectRatio];
  if (format) params.set('format', format);
  if (overlay.headline?.trim()) params.set('headline', overlay.headline.trim().slice(0, 60));
  if (overlay.subline?.trim()) params.set('subline', overlay.subline.trim().slice(0, 90));
  if (overlay.cta?.trim()) params.set('cta', overlay.cta.trim().slice(0, 30));
  return `/creatives?${params.toString()}`;
}

/** CSS aspect-ratio value for a preview box. */
export const ratioCss = (ratio: string) => ratio.replace(':', ' / ');
