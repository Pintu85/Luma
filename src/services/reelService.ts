import reelsSeed from '@/data/reels.json';
import type { Reel } from '@/types';
import { readSeed, STORAGE_KEYS, writeStorage } from '@/services/storageService';
import { uid } from '@/lib/utils';

const seed = reelsSeed as unknown as Reel[];

export function listReels(): Reel[] {
  return readSeed<Reel[]>(STORAGE_KEYS.reels, seed);
}

export function getReel(id: string): Reel | null {
  return listReels().find((reel) => reel.id === id) ?? null;
}

export function saveReels(reels: Reel[]): Reel[] {
  writeStorage(STORAGE_KEYS.reels, reels);
  return reels;
}

export function upsertReel(reel: Reel): Reel[] {
  const reels = listReels();
  const exists = reels.some((item) => item.id === reel.id);
  return saveReels(exists ? reels.map((item) => (item.id === reel.id ? reel : item)) : [reel, ...reels]);
}

export function deleteReel(id: string): Reel[] {
  return saveReels(listReels().filter((reel) => reel.id !== id));
}

export function duplicateReel(id: string): { copy: Reel; reels: Reel[] } | null {
  const original = getReel(id);
  if (!original) return null;
  const now = new Date().toISOString();
  const copy: Reel = {
    ...original,
    id: uid('reel'),
    title: `${original.title} (copy)`,
    hashtags: [...original.hashtags],
    scenes: original.scenes.map((scene) => ({ ...scene, id: uid('scene') })),
    media: original.media.map((item) => ({ ...item, id: uid('media') })),
    status: 'draft',
    scheduledAt: null,
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  return { copy, reels: saveReels([copy, ...listReels()]) };
}
