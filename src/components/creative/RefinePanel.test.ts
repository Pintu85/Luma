import { describe, expect, it } from 'vitest';
import { approvedCaptionCount } from '@/components/creative/RefinePanel';
import type { ContentPost } from '@/types';

function post(businessId: string, status: ContentPost['status'], caption: string): ContentPost {
  return { businessId, status, caption } as ContentPost;
}

describe('approvedCaptionCount', () => {
  it('counts unique scheduled or published captions for the business, up to 3', () => {
    const items = [
      post('b1', 'draft', 'A draft caption that is long enough to count'),
      post('b1', 'published', 'Published caption that is long enough to count'),
      post('b1', 'published', 'Published caption that is long enough to count'),
      post('b1', 'scheduled', 'Scheduled caption that is long enough to count'),
      post('b1', 'scheduled', 'Too short'),
      post('b2', 'published', 'Another business caption that is long enough'),
    ];
    expect(approvedCaptionCount('b1', items)).toBe(2);
  });

  it('caps the count at the 3 examples the server uses', () => {
    const items = [1, 2, 3, 4, 5].map((n) => post('b1', 'published', `Published caption number ${n} for the brand voice`));
    expect(approvedCaptionCount('b1', items)).toBe(3);
  });
});
