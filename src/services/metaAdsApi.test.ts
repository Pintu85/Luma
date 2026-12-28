import { describe, expect, it } from 'vitest';
import {
  NOT_AVAILABLE,
  accountProblem,
  formatAdMoney,
  formatCount,
  formatPercent,
  formatRoas,
  objectiveLabel,
  parseCountries,
  statusGroup,
  validateBudget,
  type MetaAdAccount,
} from './metaAdsApi';

const account = (patch: Partial<MetaAdAccount> = {}): MetaAdAccount => ({
  id: 'a1', businessId: 'b1', businessName: 'Shop', adAccountId: '1111', name: 'Main', currency: 'INR',
  timezoneName: 'Asia/Kolkata', accountStatus: 1, accountStatusLabel: 'Active', metaBusinessName: null,
  status: 'connected', canRead: true, canManage: true, lastError: null, tokenExpiresAtUtc: null,
  lastSyncedAtUtc: null, connectedAtUtc: '2026-12-01T00:00:00Z', ...patch,
});

describe('meta ads formatting', () => {
  it('shows unavailable metrics differently from zero', () => {
    expect(formatAdMoney(null, 'INR')).toBe(NOT_AVAILABLE);
    expect(formatAdMoney(undefined, 'INR')).toBe(NOT_AVAILABLE);
    expect(formatAdMoney(0, 'INR')).not.toBe(NOT_AVAILABLE);
    expect(formatAdMoney(0, 'INR')).toMatch(/0/);
    expect(formatCount(null)).toBe(NOT_AVAILABLE);
    expect(formatCount(0)).toBe('0');
    expect(formatPercent(null)).toBe(NOT_AVAILABLE);
    expect(formatPercent(1.234)).toBe('1.23%');
    expect(formatRoas(null)).toBe(NOT_AVAILABLE);
    expect(formatRoas(2.5)).toBe('2.50×');
  });

  it('formats money in the ad account currency', () => {
    expect(formatAdMoney(1234.5, 'USD')).toMatch(/1,?234\.50/);
    expect(formatAdMoney(10, 'NOT_A_CURRENCY')).toBe('10.00 NOT_A_CURRENCY');
  });

  it('groups Meta statuses and labels objectives', () => {
    expect(statusGroup('ACTIVE', 'ACTIVE')).toBe('Active');
    expect(statusGroup('CAMPAIGN_PAUSED', 'ACTIVE')).toBe('Paused');
    expect(statusGroup(null, 'PAUSED')).toBe('Paused');
    expect(statusGroup('PENDING_REVIEW', 'ACTIVE')).toBe('In review');
    expect(statusGroup('DISAPPROVED', 'ACTIVE')).toBe('With issues');
    expect(objectiveLabel('OUTCOME_TRAFFIC')).toBe('Traffic');
    expect(objectiveLabel('LINK_CLICKS')).toBe('Link clicks');
    expect(objectiveLabel(null)).toBe('Unknown');
  });
});

describe('meta ads account problems', () => {
  it('reports expired, missing permission and disabled accounts', () => {
    expect(accountProblem(account())).toBeNull();
    expect(accountProblem(account({ status: 'token_expired' }))).toMatch(/expired/i);
    expect(accountProblem(account({ status: 'permission_missing' }))).toMatch(/permission/i);
    expect(accountProblem(account({ accountStatus: 2, accountStatusLabel: 'Disabled' }))).toMatch(/Disabled/);
  });
});

describe('meta ads budget and audience validation', () => {
  const start = '2027-01-10T10:00:00Z';
  it('rejects missing, tiny or overly precise budgets', () => {
    expect(validateBudget(0, 'daily', start, null, 'INR')).toMatch(/greater than zero/);
    expect(validateBudget(Number.NaN, 'daily', start, null, 'INR')).toMatch(/greater than zero/);
    expect(validateBudget(0.5, 'daily', start, null, 'INR')).toMatch(/at least 1/);
    expect(validateBudget(10.123, 'daily', start, null, 'INR')).toMatch(/two decimal/);
    expect(validateBudget(500, 'daily', start, null, 'INR')).toBeNull();
  });

  it('needs an end date for lifetime budgets and a sensible schedule', () => {
    expect(validateBudget(500, 'lifetime', start, null, 'INR')).toMatch(/end date/);
    expect(validateBudget(500, 'daily', start, '2027-01-10T10:30:00Z', 'INR')).toMatch(/hour/);
    expect(validateBudget(500, 'lifetime', start, '2027-01-10T20:00:00Z', 'INR')).toMatch(/24 hours/);
    expect(validateBudget(500, 'lifetime', start, '2027-01-12T10:00:00Z', 'INR')).toBeNull();
  });

  it('keeps only two-letter country codes, once each', () => {
    expect(parseCountries('in, us;IN  gb xx1 usa')).toEqual(['IN', 'US', 'GB']);
    expect(parseCountries('')).toEqual([]);
  });
});
