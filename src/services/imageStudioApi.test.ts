import { afterEach, describe, expect, it, vi } from 'vitest';
import { creativeStudioLink, generateImage, newRequestId, ratioCss } from '@/services/imageStudioApi';

describe('newRequestId', () => {
  it('makes ids the API accepts, different every time', () => {
    const a = newRequestId();
    const b = newRequestId();
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(a).not.toBe(b);
  });
});

describe('creativeStudioLink', () => {
  it('needs a saved file', () => {
    expect(creativeStudioLink({ assetId: null, aspectRatio: '1:1' })).toBeNull();
  });

  it('passes the asset, a matching format and trimmed overlay text', () => {
    const link = creativeStudioLink({ assetId: 'a1', aspectRatio: '4:5' }, { headline: '  Fresh brew  ', cta: 'Order now' });
    const qs = new URLSearchParams(link!.split('?')[1]);
    expect(link!.startsWith('/creatives?')).toBe(true);
    expect(qs.get('asset')).toBe('a1');
    expect(qs.get('format')).toBe('portrait');
    expect(qs.get('headline')).toBe('Fresh brew');
    expect(qs.get('cta')).toBe('Order now');
    expect(qs.has('subline')).toBe(false);
  });

  it('keeps the default format for 16:9', () => {
    const qs = new URLSearchParams(creativeStudioLink({ assetId: 'a1', aspectRatio: '16:9' })!.split('?')[1]);
    expect(qs.has('format')).toBe(false);
  });
});

describe('ratioCss', () => {
  it('turns a ratio into a CSS aspect-ratio', () => {
    expect(ratioCss('9:16')).toBe('9 / 16');
  });
});

describe('generateImage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('never sends a price and only uses the product photo when a product is chosen', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ image: {}, credits: 10, replayed: false, notice: '' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await generateImage({ prompt: '  chai  ', creativeType: 'social_post', style: 'minimal', aspectRatio: '1:1', quality: '1K', useProductImage: true }, 'req-12345678');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/api/ai/images/generate');
    const body = JSON.parse(String(init.body));
    expect(body.requestId).toBe('req-12345678');
    expect(body.prompt).toBe('chai');
    expect(body.useProductImage).toBe(false);
    expect(body.textInImage).toBeNull();
    expect(Object.keys(body).some((k) => /credit|price|cost/i.test(k))).toBe(false);
  });
});
