import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '@/store/useAppStore';

describe('spendCredit', () => {
  beforeEach(() => {
    const settings = useAppStore.getState().settings;
    useAppStore.setState({
      settings: { ...settings, ai: { ...settings.ai, credits: 5 } },
    });
  });

  it('decrements credits in local demo mode', () => {
    useAppStore.setState({ authMode: 'demo' });
    expect(useAppStore.getState().spendCredit()).toBe(true);
    expect(useAppStore.getState().settings.ai.credits).toBe(4);
  });

  it('does not decrement credits in API mode because the server handles them', () => {
    useAppStore.setState({ authMode: 'api' });
    expect(useAppStore.getState().spendCredit()).toBe(true);
    expect(useAppStore.getState().settings.ai.credits).toBe(5);
  });
});
