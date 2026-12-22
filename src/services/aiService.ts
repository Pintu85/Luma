import { ApiError } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';
import * as aiApi from '@/services/aiApi';
import { mockAI } from '@/services/mockAIService';
import { useAppStore } from '@/store/useAppStore';
import type { AIProvider } from '@/types';

/**
 * AI service used by the pages.
 * - API mode: calls the Luma API (/api/ai/*). The server uses Gemini or Groq and spends
 *   one credit from the server ledger after a successful answer.
 * - Local demo mode (API offline): uses the local template mock, clearly marked in the UI.
 * If no provider is configured on the server, the API returns a clear error. We never
 * fake a successful AI answer in API mode.
 */

const apiAI: AIProvider = {
  async generatePostCopy(brief) {
    const result = await aiApi.generatePostCopyApi(tokenOrThrow(), brief);
    useAppStore.getState().setAiCredits(result.credits);
    return result.data;
  },

  async generateReel(brief) {
    const result = await aiApi.generateReelApi(tokenOrThrow(), brief);
    useAppStore.getState().setAiCredits(result.credits);
    return result.data;
  },

  async chat(message, context) {
    const result = await aiApi.chatWithAiApi(tokenOrThrow(), message, context);
    useAppStore.getState().setAiCredits(result.credits);
    return result.reply;
  },
};

function tokenOrThrow(): string {
  const session = readApiSession();
  if (!session) throw new ApiError('Your session has ended. Sign in again.', 401);
  return session.token;
}

function isApiAi(): boolean {
  const state = useAppStore.getState();
  return state.authMode === 'api' && state.dataMode === 'real';
}

export const ai: AIProvider = {
  generatePostCopy: (brief) => (isApiAi() ? apiAI : mockAI).generatePostCopy(brief),
  generateReel: (brief) => (isApiAi() ? apiAI : mockAI).generateReel(brief),
  chat: (message, context) => (isApiAi() ? apiAI : mockAI).chat(message, context),
};
