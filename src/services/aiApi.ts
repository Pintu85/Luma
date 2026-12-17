import { apiRequest } from '@/services/apiClient';
import { uid } from '@/lib/utils';
import type {
  AiStatus,
  ChatContext,
  GeneratedPostCopy,
  GeneratedReel,
  PostBrief,
  ReelBrief,
  ReelScene,
} from '@/types';

export interface AiResult<T> {
  data: T;
  credits: number;
  provider: string;
  model: string;
}

interface ApiScene {
  label?: string;
  duration?: number;
  onScreenText?: string;
  voiceover?: string;
  visual?: string;
}

interface ApiReel {
  title?: string;
  hook?: string;
  hookOptions?: string[];
  scenes?: ApiScene[];
  voiceover?: string;
  caption?: string;
  hashtags?: string[];
  music?: string;
  cta?: string;
}

function emptyCopy(): GeneratedPostCopy {
  return { captions: [], hashtags: [], ideas: [], headlines: [], ctas: [] };
}

export function fetchAiStatus(token: string): Promise<AiStatus> {
  return apiRequest<AiStatus>('/api/ai/status', { token });
}

export async function generatePostCopyApi(token: string, brief: PostBrief): Promise<AiResult<GeneratedPostCopy>> {
  const res = await apiRequest<{ data: Partial<GeneratedPostCopy> | null; credits: number; provider: string; model: string }>(
    '/api/ai/post-copy',
    {
      method: 'POST',
      token,
      body: {
        businessId: brief.business.id,
        category: brief.category,
        topic: brief.topic,
        audience: brief.audience,
        tone: brief.tone,
        objective: brief.objective,
        hashtagCount: brief.hashtagCount,
        emojiUsage: brief.emojiUsage,
      },
    },
  );
  const fallback = emptyCopy();
  return {
    data: {
      captions: res.data?.captions ?? fallback.captions,
      hashtags: res.data?.hashtags ?? fallback.hashtags,
      ideas: res.data?.ideas ?? fallback.ideas,
      headlines: res.data?.headlines ?? fallback.headlines,
      ctas: res.data?.ctas ?? fallback.ctas,
    },
    credits: res.credits,
    provider: res.provider,
    model: res.model,
  };
}

export async function generateReelApi(token: string, brief: ReelBrief): Promise<AiResult<GeneratedReel>> {
  const res = await apiRequest<{ data: ApiReel | null; credits: number; provider: string; model: string }>(
    '/api/ai/reel',
    {
      method: 'POST',
      token,
      body: {
        businessId: brief.business.id,
        topic: brief.topic,
        category: brief.category,
        duration: brief.duration,
        style: brief.style,
        hashtagCount: brief.hashtagCount,
        emojiUsage: brief.emojiUsage,
      },
    },
  );
  const data = res.data ?? {};
  const scenes: ReelScene[] = (data.scenes ?? []).map((scene) => ({
    id: uid('scene'),
    label: scene.label ?? '',
    duration: Number(scene.duration) || 5,
    onScreenText: scene.onScreenText ?? '',
    voiceover: scene.voiceover ?? '',
    visual: scene.visual ?? '',
  }));
  return {
    data: {
      title: data.title ?? '',
      hook: data.hook ?? '',
      hookOptions: data.hookOptions ?? [],
      scenes,
      voiceover: data.voiceover ?? '',
      caption: data.caption ?? '',
      hashtags: data.hashtags ?? [],
      music: data.music ?? '',
      cta: data.cta ?? '',
    },
    credits: res.credits,
    provider: res.provider,
    model: res.model,
  };
}

export function chatWithAiApi(
  token: string,
  message: string,
  context: ChatContext,
): Promise<{ reply: string; credits: number; provider: string; model: string }> {
  return apiRequest('/api/ai/chat', {
    method: 'POST',
    token,
    body: {
      businessId: context.business.id,
      message,
      history: context.history.slice(-10).map((item) => ({ role: item.role, content: item.content })),
      hashtagCount: context.hashtagCount,
      emojiUsage: context.emojiUsage,
    },
  });
}
