import { apiRequest } from '@/services/apiClient';
import type { Product } from '@/types';

export type ProductInput = Omit<Product, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>;

function path(businessId: string, id?: string): string {
  return `/api/businesses/${businessId}/products${id ? `/${id}` : ''}`;
}

export async function fetchProducts(token: string, businessId: string): Promise<Product[]> {
  return apiRequest<Product[]>(path(businessId), { token });
}

export async function createProductOnApi(token: string, businessId: string, input: ProductInput): Promise<Product> {
  return apiRequest<Product>(path(businessId), { method: 'POST', token, body: input });
}

export async function updateProductOnApi(
  token: string,
  businessId: string,
  id: string,
  input: ProductInput,
): Promise<Product> {
  return apiRequest<Product>(path(businessId, id), { method: 'PUT', token, body: input });
}

export async function deleteProductOnApi(token: string, businessId: string, id: string): Promise<void> {
  await apiRequest<void>(path(businessId, id), { method: 'DELETE', token });
}
