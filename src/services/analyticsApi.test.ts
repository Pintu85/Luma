import { describe, expect, it } from 'vitest';
import { analyticsQueryString, formatMetric } from '@/services/analyticsApi';

describe('formatMetric', () => {
  it('never turns a missing value into zero', () => {
    expect(formatMetric(null)).toBe('—');
    expect(formatMetric(undefined)).toBe('—');
    expect(formatMetric(Number.NaN)).toBe('—');
    expect(formatMetric(null, 'percent')).toBe('—');
  });

  it('formats counts and percentages', () => {
    expect(formatMetric(0)).toBe('0');
    expect(formatMetric(1234)).toBe('1,234');
    expect(formatMetric(15000)).toBe('15K');
    expect(formatMetric(12, 'percent')).toBe('12.0%');
    expect(formatMetric(3.456, 'percent')).toBe('3.46%');
  });
});

describe('analyticsQueryString', () => {
  it('sends presets without dates', () => {
    const qs = new URLSearchParams(analyticsQueryString({ platform: 'all', range: '30d', from: '2026-01-01', to: '2026-01-31' }));
    expect(qs.get('range')).toBe('30d');
    expect(qs.get('platform')).toBe('all');
    expect(qs.has('from')).toBe(false);
    expect(qs.has('businessId')).toBe(false);
  });

  it('sends custom dates, filters and refresh', () => {
    const qs = new URLSearchParams(analyticsQueryString({
      businessId: 'b1', platform: 'instagram', range: 'custom', from: '2026-01-01', to: '2026-01-31',
      refresh: true, type: 'reel', search: '  latte ', sort: 'engagement', dir: 'asc', page: 2, pageSize: 10,
    }));
    expect(qs.get('businessId')).toBe('b1');
    expect(qs.get('from')).toBe('2026-01-01');
    expect(qs.get('to')).toBe('2026-01-31');
    expect(qs.get('refresh')).toBe('true');
    expect(qs.get('type')).toBe('reel');
    expect(qs.get('search')).toBe('latte');
    expect(qs.get('sort')).toBe('engagement');
    expect(qs.get('dir')).toBe('asc');
    expect(qs.get('page')).toBe('2');
  });

  it('leaves out the "all" type and the first page', () => {
    const qs = new URLSearchParams(analyticsQueryString({ platform: 'facebook', range: '7d', type: 'all', page: 1 }));
    expect(qs.has('type')).toBe(false);
    expect(qs.has('page')).toBe(false);
    expect(qs.has('refresh')).toBe(false);
  });
});
