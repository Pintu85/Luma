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
export type AccentTheme = 'violet' | 'maroon' | 'blue' | 'emerald' | 'amber';
export type PostTemplateId = 'minimal' | 'bold' | 'editorial' | 'frame' | 'split' | 'overlay' | 'showcase';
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
  /** Public contact details (optional). */
  contactEmail?: string;
  contactPhone?: string;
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

/** Where a featured product comes from: the Luma catalogue, or a synced Shopify store. */
export type OfferingSource = 'product' | 'shopify';

/** A product or service the AI can feature, normalised across sources. */
export interface Offering {
  source: OfferingSource;
  id: ID;
  name: string;
  category: string;
  description: string;
  price: number | null;
  currency: string;
  imageUrl: string;
}

/** What a saved post or Reel remembers about its featured product. */
export interface OfferingRef {
  source: OfferingSource;
  id: ID;
  name: string;
}

export type OfferingNeed = 'required' | 'optional' | 'none';

export interface PlaybookPostType {
  id: string;
  name: string;
  description: string;
  offering: OfferingNeed;
}

export interface PlaybookReelTemplate {
  id: string;
  name: string;
  description: string;
  beats: string[];
}

/** Content strategy for one business type: the post types and Reel formats that work for it. */
export interface Playbook {
  id: string;
  name: string;
  description: string;
  postTypes: PlaybookPostType[];
  reelTemplates: PlaybookReelTemplate[];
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
  /** Corner sticker for the Product showcase layout, e.g. NEW ARRIVAL or 40% OFF. */
  overlayBadge?: string;
  /** Price line for the Product showcase layout, e.g. ₹1,099. */
  overlayPrice?: string;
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
  playbookId?: string;
  postTypeId?: string;
  offering?: OfferingRef | null;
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
  /** Set when the item came from the Media Library; export then uses the library file. */
  assetId?: string;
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
  playbookId?: string;
  reelTemplateId?: string;
  offering?: OfferingRef | null;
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
  playbookId?: string;
  postTypeId?: string;
  offering?: Offering | null;
  /** The owner's change request when refining, plus the version they want changed. */
  feedback?: string;
  previousVersion?: string;
  useBrandVoice?: boolean;
  /** Let a vision AI look at the featured product's photo. Default true. */
  usePhoto?: boolean;
  /** A photo the owner uploaded (data URL) for the AI to look at, when no product is picked. */
  photoDataUrl?: string;
}

export interface GeneratedPostCopy {
  captions: string[];
  hashtags: string[];
  ideas: string[];
  headlines: string[];
  ctas: string[];
  /** Why the post should work, plus one practical tip. */
  tip?: string;
  /** Feedback on the product photo, when the AI looked at it. */
  photoNote?: string;
  /** Short sticker texts for the corner of the image (never an invented offer). */
  badges?: string[];
  /** True when the AI actually saw the product photo. */
  usedPhoto?: boolean;
}

export interface ReelBrief {
  business: Business;
  topic: string;
  category: string;
  duration: ReelDuration;
  style: ReelStyle;
  hashtagCount?: number;
  emojiUsage?: boolean;
  playbookId?: string;
  reelTemplateId?: string;
  offering?: Offering | null;
  feedback?: string;
  previousVersion?: string;
  useBrandVoice?: boolean;
  usePhoto?: boolean;
  /** A photo the owner uploaded, sent so the AI can look at it. */
  photoDataUrl?: string | null;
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
  /** The single most important filming tip. */
  tip?: string;
  photoNote?: string;
  usedPhoto?: boolean;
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
    /** Learn the brand voice from scheduled and published captions. Missing means on. */
    brandVoice?: boolean;
  };
  theme: ThemeMode;
  /** Accent colour theme. Missing means violet. */
  accent?: AccentTheme;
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
