import { apiRequest } from '@/services/apiClient';

export interface StockMediaItem {
  id: string;
  source: 'pexels' | 'pixabay' | string;
  url: string;
  thumbnailUrl: string;
  photographer: string;
  alt: string;
}

export interface StockSearchResponse {
  query: string;
  source: string;
  page: number;
  perPage: number;
  total: number;
  items: StockMediaItem[];
}

export async function searchStockMedia(
  token: string,
  query: string,
  source: 'all' | 'pexels' | 'pixabay' = 'all',
  page = 1,
  perPage = 12,
): Promise<StockSearchResponse> {
  const params = new URLSearchParams({
    q: query,
    source,
    page: String(page),
    perPage: String(perPage),
  });
  return apiRequest<StockSearchResponse>(`/api/stock/search?${params.toString()}`, { token });
}
