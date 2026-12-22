import templates from '@/data/aiTemplates.json';
import type {
  AIProvider,
  Business,
  ChatContext,
  GeneratedPostCopy,
  GeneratedReel,
  Objective,
  PostBrief,
  ReelBrief,
  ReelScene,
  ReelStyle,
  Tone,
} from '@/types';
import { instagramHandle, lowerFirst, sleep, stripEmoji, truncate, uid } from '@/lib/utils';

/**
 * Mock AI service.
 * All output is built locally from JSON templates and the active business context.
 * No network calls are made. To plug in a real provider, implement AIProvider
 * (for example OpenAIProvider) and pass it to the UI instead of mockAI.
 */

const T = templates as unknown as Record<string, any>;

const TONE_EMOJI: Record<Tone, string> = {
  Professional: '',
  Friendly: '✨',
  Luxury: '🤍',
  Funny: '😄',
  Promotional: '🔥',
};

const STYLE_TONE: Record<ReelStyle, Tone> = {
  Promotional: 'Promotional',
  Educational: 'Professional',
  Cinematic: 'Luxury',
  Trending: 'Friendly',
};

function upperFirst(value: string): string {
  if (!value) return value;
  return value[0].toUpperCase() + value.slice(1);
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function pickMany<T>(items: T[], count: number): T[] {
  if (items.length === 0) return [];
  const pool = shuffle(items);
  const output: T[] = [];
  for (let i = 0; i < count; i += 1) output.push(pool[i % pool.length]);
  return output;
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match);
}

function baseVars(business: Business, topic: string, category: string, audience?: string): Record<string, string> {
  const cleanTopic = topic.trim().replace(/[.!]+$/, '') || `something new from ${business.name}`;
  const location = business.location || 'your city';
  const city = location.split(',').pop()?.trim() || location;
  const targetAudience = audience || business.targetAudience || 'your community';
  const handle = business.instagram || business.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  return {
    business: business.name,
    topic: cleanTopic,
    topicLower: lowerFirst(cleanTopic),
    shortTopic: upperFirst(truncate(cleanTopic, 42)),
    audience: targetAudience,
    audienceLower: lowerFirst(targetAudience),
    location,
    city,
    category,
    categoryLower: lowerFirst(category || 'your craft'),
    instagram: `@${instagramHandle(handle)}`,
    brandTone: business.brandTone,
  };
}

function withEmoji(text: string, emojiUsage: boolean, emoji: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!emojiUsage) return stripEmoji(clean);
  return emoji ? `${clean} ${emoji}` : clean;
}

function buildHashtags(business: Business, category: string, vars: Record<string, string>, count: number): string[] {
  const groups = (T.hashtagGroups[category] ?? []) as string[];
  const businessTags = (T.businessHashtags[business.category] ?? T.businessHashtags.Other) as string[];
  const general = T.generalHashtags as string[];
  const brandTag = `#${business.name.replace(/[^a-zA-Z0-9]/g, '')}`;
  const cityTag = `#${vars.city.replace(/[^a-zA-Z0-9]/g, '')}`;
  const base = [brandTag, ...pickMany(businessTags, 4), ...pickMany(groups, 4), cityTag, ...pickMany(general, 3)];
  const extra = shuffle([...businessTags, ...groups, ...general]);
  const seen = new Set<string>();
  const output: string[] = [];

  for (const raw of [...base, ...extra, ...base, ...extra]) {
    const clean = `#${String(raw).replace(/^#/, '').replace(/[^a-zA-Z0-9_]/g, '')}`;
    if (clean.length < 3) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(clean);
    if (output.length >= count) break;
  }
  return output;
}

/** Notes may be empty when a product or format was picked; the product name is the next best topic. */
function topicFor(brief: { topic: string; offering?: { name: string } | null }): string {
  return brief.topic.trim() || brief.offering?.name || '';
}

function buildPostCopySync(brief: PostBrief): GeneratedPostCopy {
  const vars = baseVars(brief.business, topicFor(brief), brief.category, brief.audience);
  const openerPool = (T.captionOpeners[brief.tone] ?? T.captionOpeners.Friendly) as string[];
  const bodyPool = T.captionBodies as string[];
  const closerPool = (T.captionClosers[brief.objective] ?? T.captionClosers.Engagement) as string[];
  const openers = shuffle(openerPool).map((item) => fill(item, vars));
  const bodies = shuffle(bodyPool).map((item) => fill(item, vars));
  const closers = shuffle(closerPool).map((item) => fill(item, vars));
  const emoji = TONE_EMOJI[brief.tone] ?? '';
  const emojiUsage = brief.emojiUsage ?? true;
  const hashtagCount = Math.min(30, Math.max(5, brief.hashtagCount ?? 15));

  const captions = [0, 1, 2].map((index) =>
    withEmoji(
      `${openers[index % openers.length]} ${bodies[index % bodies.length]} ${closers[index % closers.length]}`,
      emojiUsage,
      emoji,
    ),
  );

  const headlinePool = [
    ...((T.headlinePools[brief.category] ?? []) as string[]),
    ...(T.headlinePools.default as string[]),
  ];
  const headlines = pickMany(headlinePool, 4).map((item) => fill(item, vars));
  const ctas = pickMany((T.ctas[brief.objective] ?? T.ctas.Engagement) as string[], 4).map((item) => fill(item, vars));
  const ideas = pickMany(T.ideas as string[], 4).map((item) => fill(item, vars));
  const hashtags = buildHashtags(brief.business, brief.category, vars, hashtagCount);

  return { captions, hashtags, ideas, headlines, ctas, badges: ['NEW ARRIVAL', 'JUST LANDED', 'NOW IN STORE'] };
}

function buildReelSync(brief: ReelBrief): GeneratedReel {
  const vars = {
    ...baseVars(brief.business, topicFor(brief), brief.category, brief.business.targetAudience),
    duration: String(brief.duration),
    style: brief.style,
    styleLower: brief.style.toLowerCase(),
  };
  const flavor = T.styleFlavor[brief.style] ?? T.styleFlavor.Promotional;
  const hookTemplates = (T.reelHooks[brief.style] ?? T.reelHooks.Trending) as string[];
  const hookOptions = Array.from(new Set(shuffle(hookTemplates).map((item) => fill(item, vars)))).slice(0, 4);
  const hook = hookOptions[0] ?? 'Watch this.';
  const plan = (T.scenePlans[String(brief.duration)] ?? T.scenePlans['30']) as Array<{
    label: string;
    seconds: number;
    visual: string;
    onScreen: string;
    voiceover: string;
  }>;
  const shots = flavor.shots as string[];

  const scenes: ReelScene[] = plan.map((beat, index) => ({
    id: uid('scene'),
    label: beat.label,
    duration: beat.seconds,
    onScreenText: index === 0 ? upperFirst(hook.replace(/[.!]+$/, '')) : fill(beat.onScreen, vars),
    voiceover: fill(beat.voiceover, vars),
    visual: `${shots[index % shots.length]} — ${fill(beat.visual, vars)}`,
  }));

  const title = fill(pick(T.reelTitles as string[]), vars);
  const voiceover = scenes.map((scene) => scene.voiceover).join(' ');
  const tone = STYLE_TONE[brief.style] ?? 'Friendly';
  const emoji = TONE_EMOJI[tone] ?? '';
  const emojiUsage = brief.emojiUsage ?? true;
  const opener = fill(pick((T.captionOpeners[tone] ?? T.captionOpeners.Friendly) as string[]), vars);
  const closer = fill(pick(flavor.captionCloser as string[]), vars);
  const body = fill(pick(T.captionBodies as string[]), vars);
  const caption = withEmoji(`${opener} ${closer} ${body}`, emojiUsage, emoji);
  const hashtagCount = Math.min(30, Math.max(5, brief.hashtagCount ?? 15));

  return {
    title,
    hook: upperFirst(hook),
    hookOptions: hookOptions.map((item) => upperFirst(item)),
    scenes,
    voiceover,
    caption,
    hashtags: buildHashtags(brief.business, brief.category, vars, hashtagCount),
    music: pick(flavor.music as string[]),
    cta: fill(pick(flavor.cta as string[]), vars),
  };
}

function defaultTopicFor(business: Business): string {
  switch (business.category) {
    case 'Florist':
      return 'our seasonal bouquets';
    case 'Cafe':
      return 'our small-batch coffee and slow mornings';
    case 'Fitness Studio':
      return 'our coach-led strength classes';
    case 'Beauty & Wellness':
      return 'our feel-good self-care rituals';
    default:
      return `what makes ${business.name} worth talking about`;
  }
}

function assistantVars(business: Business, context: ChatContext): Record<string, string> {
  return baseVars(business, defaultTopicFor(business), 'your craft', business.targetAudience);
}

function replyWithIdeas(business: Business, vars: Record<string, string>): string {
  const ideas = pickMany(T.ideas as string[], 10).map((item: string) => fill(item, vars));
  const list = ideas.map((idea, index) => `${index + 1}. ${idea}`).join('\n');
  return [
    `Here are 10 Instagram post ideas for ${business.name}.`,
    `They are written for ${vars.audienceLower} in ${vars.city} and match your "${business.brandTone}" brand tone.`,
    '',
    list,
    '',
    'Want to build one? Open AI Post Creator, paste an idea as your topic, and generate the full post.',
  ].join('\n');
}

function replyWithTrending(business: Business, vars: Record<string, string>): string {
  const ideas = (T.assistant.trending as string[]).map((item) => fill(item, vars));
  const list = ideas.map((idea, index) => `${index + 1}. ${idea}`).join('\n');
  return [
    `Six content angles that are working well right now, tailored for ${business.name}:`,
    '',
    list,
    '',
    'Pick one and post it this week. Keep the first three seconds direct, and add a clear next step at the end.',
  ].join('\n');
}

function replyWithPlan(business: Business, vars: Record<string, string>): string {
  const ideas = T.ideas as string[];
  const lines = [
    `Day 1 · Monday — Behind the scenes (Reel)\n${fill(ideas[0], vars)}`,
    `Day 2 · Tuesday — Save-worthy carousel\n${fill(ideas[3], vars)}`,
    `Day 3 · Wednesday — Customer story (Post)\n${fill(ideas[2], vars)}`,
    `Day 4 · Thursday — Quick Q&A (Reel)\n${fill(ideas[7], vars)}`,
    `Day 5 · Friday — Gentle weekend offer (Post)\n${fill(ideas[11], vars)}`,
    `Day 6 · Saturday — Local guide (Post or Story)\n${fill(ideas[9], vars)}`,
    `Day 7 · Sunday — Founder note (Post)\n${fill(ideas[4], vars)}`,
  ].join('\n\n');
  return [
    `Here is a 7-day Instagram plan for ${business.name}.`,
    'It mixes Reels, posts and Stories so the feed stays varied without feeling busy.',
    '',
    lines,
    '',
    'Best posting window: 9:00 to 10:30 am or 6:30 to 8:00 pm. Reply to comments in the first hour to boost reach.',
  ].join('\n');
}

function replyWithFestival(business: Business, vars: Record<string, string>): string {
  const campaignNames = ['The Gift of a Small Pause', 'Wrap the Everyday in Joy', 'A Season of Little Rituals'];
  const name = pick(campaignNames);
  const phases = (T.assistant.festivalPhases as Array<{ phase: string; template: string }>).map(
    (phase) => `${phase.phase}\n${fill(phase.template, vars)}`,
  );
  return [
    `Festival campaign idea for ${business.name}: "${name}"`,
    `The idea: help ${vars.audienceLower} slow down and enjoy the season with something thoughtful from ${business.name}.`,
    '',
    phases.join('\n\n'),
    '',
    `Hashtags to pair: #${business.name.replace(/[^a-zA-Z0-9]/g, '')} ${vars.city ? `#${vars.city.replace(/[^a-zA-Z0-9]/g, '')}` : ''} #FestiveSeason #GiveThoughtfully`,
    '',
    'Measure success by saves, shares and link clicks, not likes alone.',
  ].join('\n');
}

function buildChatReply(rawMessage: string, context: ChatContext): string {
  const business = context.business;
  const message = rawMessage.trim();
  const lower = message.toLowerCase();
  const vars = assistantVars(business, context);

  if (/hashtag|#\w/.test(lower)) {
    const tags = buildHashtags(business, 'Product Launch', vars, 20);
    return [
      `Here is a ready-to-use hashtag set for ${business.name}.`,
      'It mixes branded, niche, local and discovery tags so your reach is not limited to one pool.',
      '',
      tags.join(' '),
      '',
      'Tip: rotate 5 to 8 of these per post instead of pasting all 20 every time. Keep the brand tag on every post.',
    ].join('\n');
  }

  if (/\b7[- ]day\b|\bweek\b|\bplan\b|\bcalendar\b|\bschedule\b/.test(lower)) {
    return replyWithPlan(business, vars);
  }

  if (/trend/.test(lower)) {
    return replyWithTrending(business, vars);
  }

  if (/festival|festive|diwali|christmas|holiday|new year|eid|navratri|rakhi|season/.test(lower)) {
    return replyWithFestival(business, vars);
  }

  if (/caption|promo|caption|launch|new product|offer|sale|announcement|write/.test(lower)) {
    const hashtagCount = context.hashtagCount ?? 15;
    const emojiUsage = context.emojiUsage ?? true;
    const baseBrief = {
      business,
      category: 'Product Launch',
      topic: `the new product or offer from ${business.name}`,
      audience: business.targetAudience,
      objective: 'Sales' as Objective,
      hashtagCount,
      emojiUsage,
    };
    const bold = buildPostCopySync({ ...baseBrief, tone: 'Promotional' });
    const warm = buildPostCopySync({ ...baseBrief, tone: 'Friendly' });
    const premium = buildPostCopySync({ ...baseBrief, tone: 'Luxury' });
    return [
      `Here are three promotional caption options for ${business.name}:`,
      '',
      'Option 1 · Bold and offer-led',
      bold.captions[0],
      '',
      'Option 2 · Warm and friendly',
      warm.captions[0],
      '',
      'Option 3 · Premium and understated',
      premium.captions[0],
      '',
      `Suggested CTA: ${bold.ctas[0]}`,
      `Hashtags: ${bold.hashtags.slice(0, 10).join(' ')}`,
      '',
      'Open AI Post Creator to pair your favourite caption with a designed post.',
    ].join('\n');
  }

  if (/idea|what should i post|what can i post|content|inspiration|post about/.test(lower)) {
    return replyWithIdeas(business, vars);
  }

  const starterIdeas = pickMany(T.ideas as string[], 3).map((item: string) => fill(item, vars));
  return [
    `I am your AI content assistant for ${business.name}.`,
    `I can see your brand tone ("${business.brandTone}"), your audience (${vars.audienceLower}) and your location (${business.location}).`,
    '',
    'Ask me for:',
    '• 10 Instagram post ideas',
    '• A promotional caption for a new product',
    '• Trending content ideas for this week',
    '• A 7-day Instagram content plan',
    '• Hashtags for your business',
    '• A festival marketing campaign',
    '',
    'While you think, here are three ideas that fit your brand:',
    ...starterIdeas.map((idea, index) => `${index + 1}. ${idea}`),
  ].join('\n');
}

function simulatedDelay(min: number, max: number): Promise<void> {
  return sleep(min + Math.random() * (max - min));
}

export const mockAI: AIProvider = {
  async generatePostCopy(brief) {
    await simulatedDelay(900, 1400);
    return buildPostCopySync(brief);
  },

  async generateReel(brief) {
    await simulatedDelay(1100, 1700);
    return buildReelSync(brief);
  },

  async chat(message, context) {
    await simulatedDelay(750, 1250);
    return buildChatReply(message, context);
  },
};
