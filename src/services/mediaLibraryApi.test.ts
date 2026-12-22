import { describe, expect, it } from 'vitest';
import { assetRef, formatBytes, mediaQueryString } from '@/services/mediaLibraryApi';
import { precheck } from '@/components/media/useUploadQueue';

const status = { available: true, mode: 'r2' as const, problem: null, maxImageMb: 1, maxVideoMb: 2 };
const file = (name: string, type: string, size: number) => new File([new Uint8Array(size)], name, { type });

describe('mediaQueryString', () => {
  it('leaves out empty filters', () => {
    expect(mediaQueryString({ search: '', kind: '', page: 1 })).toBe('?page=1');
    expect(mediaQueryString({})).toBe('');
  });

  it('encodes values', () => {
    expect(mediaQueryString({ search: 'summer sale', kind: 'video', sort: 'largest' })).toBe('?search=summer+sale&kind=video&sort=largest');
  });
});

describe('formatBytes', () => {
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10 * 1024 * 1024)).toBe('10.0 MB');
    expect(formatBytes(null)).toBe('—');
  });
});

describe('assetRef', () => {
  it('builds the reference Reel export understands', () => {
    expect(assetRef('abc')).toBe('asset:abc');
  });
});

describe('precheck', () => {
  it('accepts supported types within the limits', () => {
    expect(precheck(file('a.jpg', 'image/jpeg', 100), status)).toBeNull();
    expect(precheck(file('a.mp4', 'video/mp4', 1024 * 1024 + 1), status)).toBeNull();
  });

  it('rejects unsupported types and oversized files', () => {
    expect(precheck(file('a.gif', 'image/gif', 100), status)).toMatch(/Only JPG/);
    expect(precheck(file('a.png', 'image/png', 1024 * 1024 + 1), status)).toMatch(/at most 1 MB/);
    expect(precheck(file('a.mov', 'video/quicktime', 3 * 1024 * 1024), status)).toMatch(/at most 2 MB/);
  });
});
