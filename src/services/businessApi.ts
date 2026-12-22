import { apiRequest } from '@/services/apiClient';
import type { Business } from '@/types';

function requireId(business: Business): string {
  if (!business.id) throw new Error('Business id is missing.');
  return business.id;
}

export async function fetchBusinesses(token: string): Promise<Business[]> {
  const items = await apiRequest<Business[]>('/api/businesses', { token });
  return items.map((item) => ({
    ...item,
    brandColors: item.brandColors ?? [],
    logoUrl: item.logoUrl ?? '',
  }));
}

export async function createBusinessOnApi(token: string, input: Omit<Business, 'id'>): Promise<Business> {
  return apiRequest<Business>('/api/businesses', { method: 'POST', token, body: input });
}

export async function updateBusinessOnApi(token: string, business: Business): Promise<Business> {
  return apiRequest<Business>(`/api/businesses/${requireId(business)}`, {
    method: 'PUT',
    token,
    body: {
      name: business.name,
      category: business.category,
      description: business.description,
      website: business.website,
      instagram: business.instagram,
      logoUrl: business.logoUrl,
      brandColors: business.brandColors,
      brandTone: business.brandTone,
      targetAudience: business.targetAudience,
      location: business.location,
      contactEmail: business.contactEmail ?? '',
      contactPhone: business.contactPhone ?? '',
    },
  });
}
