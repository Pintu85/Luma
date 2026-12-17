import postsSeed from '@/data/posts.json';
import type { ContentPost } from '@/types';
import { readSeed, STORAGE_KEYS, writeStorage } from '@/services/storageService';
import { uid } from '@/lib/utils';

const seed = postsSeed as unknown as ContentPost[];

export function listPosts(): ContentPost[] {
  return readSeed<ContentPost[]>(STORAGE_KEYS.posts, seed);
}

export function getPost(id: string): ContentPost | null {
  return listPosts().find((post) => post.id === id) ?? null;
}

export function savePosts(posts: ContentPost[]): ContentPost[] {
  writeStorage(STORAGE_KEYS.posts, posts);
  return posts;
}

export function upsertPost(post: ContentPost): ContentPost[] {
  const posts = listPosts();
  const exists = posts.some((item) => item.id === post.id);
  return savePosts(exists ? posts.map((item) => (item.id === post.id ? post : item)) : [post, ...posts]);
}

export function deletePost(id: string): ContentPost[] {
  return savePosts(listPosts().filter((post) => post.id !== id));
}

export function duplicatePost(id: string): { copy: ContentPost; posts: ContentPost[] } | null {
  const original = getPost(id);
  if (!original) return null;
  const now = new Date().toISOString();
  const copy: ContentPost = {
    ...original,
    id: uid('post'),
    title: `${original.title} (copy)`,
    design: { ...original.design },
    hashtags: [...original.hashtags],
    status: 'draft',
    scheduledAt: null,
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  return { copy, posts: savePosts([copy, ...listPosts()]) };
}
