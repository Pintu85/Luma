import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAppStore } from '@/store/useAppStore';

vi.mock('@/services/authService', () => ({
  readApiSession: () => ({ token: 'test-token', user: { fullName: 'Test', email: 'test@luma.app', role: 'Owner' } }),
}));

vi.mock('@/services/aiApi', () => ({
  generatePostCopyApi: vi.fn(),
  generateReelApi: vi.fn(),
  chatWithAiApi: vi.fn(),
  fetchAiStatus: vi.fn(),
}));

vi.mock('@/services/mockAIService', () => ({
  mockAI: {
    generatePostCopy: vi.fn().mockResolvedValue({ captions: ['mock'] }),
    generateReel: vi.fn().mockResolvedValue({ title: 'mock reel' }),
    chat: vi.fn().mockResolvedValue('mock reply'),
  },
}));

import { ai } from '@/services/aiService';
import * as aiApi from '@/services/aiApi';
import { mockAI } from '@/services/mockAIService';

describe('ai service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses the local mock in demo mode', async () => {
    useAppStore.setState({ authMode: 'demo' });
    await ai.generatePostCopy({} as any);
    expect(mockAI.generatePostCopy).toHaveBeenCalled();
    expect(aiApi.generatePostCopyApi).not.toHaveBeenCalled();
  });

  it('uses the API in api mode and updates credits', async () => {
    useAppStore.setState({ authMode: 'api', settings: { ...useAppStore.getState().settings, ai: { ...useAppStore.getState().settings.ai, credits: 10 } } });
    vi.mocked(aiApi.generatePostCopyApi).mockResolvedValue({
      data: { captions: ['api'], hashtags: [], ideas: [], headlines: [], ctas: [] },
      credits: 9,
      provider: 'Gemini',
      model: 'gemini-test',
    });

    const result = await ai.generatePostCopy({} as any);

    expect(aiApi.generatePostCopyApi).toHaveBeenCalledWith('test-token', expect.anything());
    expect(result.captions).toEqual(['api']);
    expect(useAppStore.getState().settings.ai.credits).toBe(9);
  });

  it('propagates API errors instead of faking success', async () => {
    useAppStore.setState({ authMode: 'api' });
    vi.mocked(aiApi.generatePostCopyApi).mockRejectedValue(new Error('AI is not configured.'));

    await expect(ai.generatePostCopy({} as any)).rejects.toThrow('AI is not configured.');
  });
});
