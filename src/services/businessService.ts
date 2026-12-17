import businessesSeed from '@/data/businesses.json';
import type { Business } from '@/types';
import { readSeed, readStorage, STORAGE_KEYS, writeStorage } from '@/services/storageService';
import { uid } from '@/lib/utils';

const seed = businessesSeed as Business[];

export function listBusinesses(): Business[] {
  return readSeed<Business[]>(STORAGE_KEYS.businesses, seed);
}

export function getActiveBusinessId(): string {
  const businesses = listBusinesses();
  const stored = readStorage<string | null>(STORAGE_KEYS.activeBusiness, null);
  if (stored && businesses.some((business) => business.id === stored)) return stored;
  return businesses[0]?.id ?? '';
}

export function setActiveBusinessId(id: string): string {
  const businesses = listBusinesses();
  if (!businesses.some((business) => business.id === id)) return getActiveBusinessId();
  writeStorage(STORAGE_KEYS.activeBusiness, id);
  return id;
}

export function saveBusinesses(businesses: Business[]): Business[] {
  writeStorage(STORAGE_KEYS.businesses, businesses);
  return businesses;
}

export function updateBusiness(id: string, patch: Partial<Business>): Business[] {
  const next = listBusinesses().map((business) =>
    business.id === id ? { ...business, ...patch, id: business.id } : business,
  );
  return saveBusinesses(next);
}

export function createBusiness(input: Omit<Business, 'id'>): { business: Business; businesses: Business[] } {
  const business: Business = { ...input, id: uid('biz') };
  const businesses = saveBusinesses([...listBusinesses(), business]);
  return { business, businesses };
}
