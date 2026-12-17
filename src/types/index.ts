export type ID = string;

export type Tone = 'Professional' | 'Friendly' | 'Luxury' | 'Funny' | 'Promotional';
export type Objective = 'Engagement' | 'Awareness' | 'Sales' | 'Promotion';
export type ContentStatus = 'draft' | 'scheduled' | 'published';
export type ContentKind = 'post' | 'reel';
export type AspectRatio = '1:1' | '4:5' | '1.91:1';
export type TextAlign = 'left' | 'center' | 'right';
export type ReelDuration = 15 | 30 | 60;
export type ReelStyle = 'Promotional' | 'Educational' | 'Cinematic' | 'Trending';
export type ThemeMode = 'light' | 'dark' | 'system';
export type PostTemplateId = 'minimal' | 'bold' | 'editorial' | 'frame' | 'split' | 'overlay';
export type DesignFont = 'sans' | 'display' | 'classic';
export type ToastTone = 'success' | 'error' | 'info';

export interface Business {
  id: ID;
  name: string;
  category: string;
  description: string;
  website: string;
  instagram: string;
  logoUrl: string;
  brandColors: string[];
  brandTone: string;
  targetAudience: string;
  location: string;
}

export interface Product {
  id: ID;
  businessId: ID;
  name: string;
  description: string;
  category: string;
  price: number;
  currency: string;
  sku: string;
  imageUrl: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PostDesign {
  templateId: PostTemplateId;
  format: AspectRatio;
  background: string;
  sampleImage: string | null;
  uploadImage: string | null;
  textColor: string;
  font: DesignFont;
  align: TextAlign;
  overlayTitle: string;
  overlayBody: string;
  overlayCta: string;
}

export interface ContentPost {
  id: ID;
  type: 'post';
  businessId: ID;
  title: string;
  topic: string;
  category: string;
  audience: string;
  tone: Tone;
  objective: Objective;
  caption: string;
  hashtags: string[];
  headline: string;
  cta: string;
  design: PostDesign;
  status: ContentStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReelScene {
  id: ID;
  label: string;
  onScreenText: string;
  voiceover: string;
  visual: string;
  duration: number;
}

export interface ReelMedia {
  id: ID;
  name: string;
  kind: 'image' | 'video';
  /** Compressed data URL for uploaded images, or a local sample asset path. */
  src: string | null;
}

export interface Reel {
  id: ID;
  type: 'reel';
  businessId: ID;
  title: string;
  topic: string;
  category: string;
  duration: ReelDuration;
  style: ReelStyle;
  hook: string;
  scenes: ReelScene[];
  voiceover: string;
  caption: string;
  hashtags: string[];
  music: string;
  cta: string;
  media: ReelMedia[];
  coverGradient: string;
  status: ContentStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ContentItem = ContentPost | Reel;

export interface AppNotification {
  id: ID;
  title: string;
  body: string;
  type: 'ai' | 'calendar' | 'performance' | 'system';
  createdAt: string;
  read: boolean;
  link?: string;
}

export interface PerformancePoint {
  week: string;
  engagement: number;
  reach: number;
  followers: number;
}

export interface AISuggestion {
  id: string;
  title: string;
  description: string;
  kind: ContentKind;
  category: string;
  topic: string;
  tag: string;
  minutes: number;
}

export interface DashboardData {
  performance: PerformancePoint[];
  suggestions: AISuggestion[];
}

export interface InstagramDayPoint {
  day: string;
  engagement: number;
  reach: number;
}

export interface InstagramProfile {
  businessId: string;
  username: string;
  followers: number;
  following: number;
  postsCount: number;
  engagementRate: number;
  reach: number;
  profileVisits: number;
  websiteClicks: number;
  followerGrowth: number;
  bio: string;
  history: InstagramDayPoint[];
}

export interface CalendarConfig {
  defaultTime: string;
  timeSlots: string[];
}

export interface PostBrief {
  business: Business;
  category: string;
  topic: string;
  audience: string;
  tone: Tone;
  objective: Objective;
  hashtagCount?: number;
  emojiUsage?: boolean;
}

export interface GeneratedPostCopy {
  captions: string[];
  hashtags: string[];
  ideas: string[];
  headlines: string[];
  ctas: string[];
}

export interface ReelBrief {
  business: Business;
  topic: string;
  category: string;
  duration: ReelDuration;
  style: ReelStyle;
  hashtagCount?: number;
  emojiUsage?: boolean;
}

export interface GeneratedReel {
  title: string;
  hook: string;
  hookOptions: string[];
  scenes: ReelScene[];
  voiceover: string;
  caption: string;
  hashtags: string[];
  music: string;
  cta: string;
}

export interface ChatMessage {
  id: ID;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface ChatContext {
  business: Business;
  history: ChatMessage[];
  hashtagCount?: number;
  emojiUsage?: boolean;
}

/** Every AI feature talks to this interface, so a real provider can replace the mock later. */
export interface AIProvider {
  generatePostCopy(brief: PostBrief): Promise<GeneratedPostCopy>;
  generateReel(brief: ReelBrief): Promise<GeneratedReel>;
  chat(message: string, context: ChatContext): Promise<string>;
}

export interface AiProviderStatus {
  name: string;
  enabled: boolean;
  configured: boolean;
  model: string;
}

/** Server-side AI status from GET /api/ai/status. Never contains keys. */
export interface AiStatus {
  configured: boolean;
  credits: number;
  maxCredits: number;
  providers: AiProviderStatus[];
}

export interface AppSettings {
  profile: {
    fullName: string;
    email: string;
    role: string;
  };
  business: {
    timezone: string;
    weekStartsOn: 'monday' | 'sunday';
  };
  brand: {
    defaultTone: Tone;
    defaultObjective: Objective;
    hashtagCount: number;
  };
  notifications: {
    weeklyDigest: boolean;
    publishingConfirmations: boolean;
    aiCreditAlerts: boolean;
    productUpdates: boolean;
  };
  ai: {
    creativity: 'Balanced' | 'Creative' | 'Bold';
    emojiUsage: boolean;
    credits: number;
  };
  theme: ThemeMode;
}

export interface Toast {
  id: ID;
  message: string;
  tone: ToastTone;
}

export interface CalendarEvent {
  id: string;
  contentId: ID;
  kind: ContentKind;
  title: string;
  category: string;
  date: string;
  status: ContentStatus;
  businessId: ID;
}
