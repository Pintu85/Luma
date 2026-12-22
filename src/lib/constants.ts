import type {
  AspectRatio,
  Business,
  ContentStatus,
  DesignFont,
  Objective,
  PostDesign,
  PostTemplateId,
  ReelDuration,
  ReelStyle,
  TextAlign,
  Tone,
} from '@/types';

export const APP_NAME = 'Luma';
export const APP_TAGLINE = 'AI Social Media Studio';

/**
 * Optional shared demo account on the API, shown on the sign-in page. Set VITE_DEMO_EMAIL and
 * VITE_DEMO_PASSWORD only for a demo deployment: Vite puts them in the public JavaScript bundle,
 * so this must be a low-privilege account (never an admin) on a server you are happy to share.
 * When they are unset, no credentials are shown and "Explore the demo" opens the browser-only demo.
 */
const demoEmail = (import.meta.env.VITE_DEMO_EMAIL as string | undefined)?.trim() ?? '';
const demoPassword = (import.meta.env.VITE_DEMO_PASSWORD as string | undefined) ?? '';
export const DEMO_CREDENTIALS: { email: string; password: string } | null =
  demoEmail && demoPassword ? { email: demoEmail.toLowerCase(), password: demoPassword } : null;

export const CATEGORIES = [
  'Product Launch',
  'Behind the Scenes',
  'Promotion',
  'Educational',
  'Customer Story',
  'Seasonal',
  'Event',
  'Announcement',
];

export const REEL_CATEGORIES = [
  'Product Launch',
  'Behind the Scenes',
  'Tutorial',
  'Customer Story',
  'Promotion',
  'Seasonal',
  'Event',
  'Announcement',
];

export const TONES: Tone[] = ['Professional', 'Friendly', 'Luxury', 'Funny', 'Promotional'];
export const OBJECTIVES: Objective[] = ['Engagement', 'Awareness', 'Sales', 'Promotion'];

export const AUDIENCES = [
  'Local customers',
  'New audience',
  'Existing followers',
  'Young professionals',
  'Couples & families',
  'Small business owners',
];

export const BUSINESS_CATEGORIES = [
  'Florist',
  'Cafe',
  'Fitness Studio',
  'Beauty & Wellness',
  'Fashion & Lifestyle',
  'Food & Beverage',
  'Creative Studio',
  'Consulting',
  'Retail',
  'Other',
];

export const BRAND_TONES = [
  'Warm & poetic',
  'Friendly & grounded',
  'Energetic & motivating',
  'Minimal & refined',
  'Playful & bold',
  'Professional & trustworthy',
];

export const REEL_STYLES: ReelStyle[] = ['Promotional', 'Educational', 'Cinematic', 'Trending'];
export const REEL_DURATIONS: ReelDuration[] = [15, 30, 60];

export const STATUS_META: Record<
  ContentStatus,
  { label: string; className: string; dot: string }
> = {
  draft: {
    label: 'Draft',
    className: 'bg-slate-500/10 text-slate-600 dark:bg-slate-400/10 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
  scheduled: {
    label: 'Scheduled',
    className: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  published: {
    label: 'Published',
    className: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
};

export const POST_FORMATS: Array<{
  id: AspectRatio;
  label: string;
  ratio: number;
  hint: string;
}> = [
  { id: '1:1', label: 'Square', ratio: 1, hint: '1:1 · Feed' },
  { id: '4:5', label: 'Portrait', ratio: 4 / 5, hint: '4:5 · Max reach' },
  { id: '1.91:1', label: 'Landscape', ratio: 1.91, hint: '1.91:1 · Wide' },
];

export const POST_TEMPLATES: Array<{
  id: PostTemplateId;
  name: string;
  description: string;
}> = [
  { id: 'showcase', name: 'Product showcase', description: 'Your product photo, front and centre' },
  { id: 'minimal', name: 'Minimal', description: 'Quiet type, plenty of air' },
  { id: 'bold', name: 'Bold block', description: 'Big type, strong impact' },
  { id: 'editorial', name: 'Editorial', description: 'Magazine-style serif' },
  { id: 'frame', name: 'Soft frame', description: 'Centered and composed' },
  { id: 'split', name: 'Split', description: 'Type plus a visual accent' },
  { id: 'overlay', name: 'Photo overlay', description: 'Made for images' },
];

export const DESIGN_BACKGROUNDS: Array<{ name: string; value: string; text: string }> = [
  { name: 'Lilac mist', value: 'linear-gradient(135deg, #f0eaff 0%, #d9ccff 58%, #f8e9ff 100%)', text: '#241454' },
  { name: 'Warm cream', value: 'linear-gradient(135deg, #fff7ec 0%, #f6e3cc 100%)', text: '#3d2516' },
  { name: 'Blush', value: 'linear-gradient(135deg, #ffe7e2 0%, #f6c3bd 100%)', text: '#4a1d24' },
  { name: 'Deep ink', value: 'linear-gradient(135deg, #1c1938 0%, #100e24 100%)', text: '#ffffff' },
  { name: 'Sage', value: 'linear-gradient(135deg, #e8f1e4 0%, #bcd6be 100%)', text: '#173322' },
  { name: 'Sunset', value: 'linear-gradient(135deg, #ffe0aa 0%, #ffa27e 55%, #e083aa 100%)', text: '#3b1526' },
  { name: 'Ocean', value: 'linear-gradient(135deg, #dceeff 0%, #9bc9fb 58%, #c9b9f8 100%)', text: '#12264b' },
  { name: 'Fresh lime', value: 'linear-gradient(135deg, #ebffc4 0%, #c4ea6c 100%)', text: '#1a2b0b' },
  { name: 'Terracotta', value: 'linear-gradient(135deg, #f4c3a6 0%, #d77f5c 100%)', text: '#3a170c' },
];

export const DESIGN_FONTS: Array<{ id: DesignFont; label: string; css: string }> = [
  { id: 'sans', label: 'Plus Jakarta Sans', css: '"Plus Jakarta Sans", "Segoe UI", sans-serif' },
  { id: 'display', label: 'Instrument Serif', css: '"Instrument Serif", Georgia, serif' },
  { id: 'classic', label: 'Georgia', css: 'Georgia, "Times New Roman", serif' },
];

export const TEXT_ALIGNS: Array<{ id: TextAlign; label: string }> = [
  { id: 'left', label: 'Left' },
  { id: 'center', label: 'Center' },
  { id: 'right', label: 'Right' },
];

export const SAMPLE_IMAGES: Array<{ id: string; name: string; src: string }> = [
  { id: 'bloom', name: 'Floral still life', src: '/samples/bloom.svg' },
  { id: 'cedar', name: 'Coffee break', src: '/samples/cedar.svg' },
  { id: 'nova', name: 'Studio energy', src: '/samples/nova.svg' },
  { id: 'studio', name: 'Creator desk', src: '/samples/studio.svg' },
];

export const REEL_COVER_GRADIENTS: Array<{ name: string; value: string }> = [
  { name: 'Violet dusk', value: 'linear-gradient(160deg, #2a1a63 0%, #6d4aff 48%, #d7c5ff 100%)' },
  { name: 'Golden hour', value: 'linear-gradient(160deg, #7a2e1d 0%, #f08b52 52%, #ffe2a8 100%)' },
  { name: 'Fresh mint', value: 'linear-gradient(160deg, #083b34 0%, #1d8a78 52%, #b9f5df 100%)' },
  { name: 'Berry pop', value: 'linear-gradient(160deg, #4b123f 0%, #c0448f 52%, #ffd0e9 100%)' },
  { name: 'Midnight', value: 'linear-gradient(160deg, #0c1024 0%, #27306a 55%, #7b8cff 100%)' },
];

export const DEFAULT_DESIGN: PostDesign = {
  templateId: 'minimal',
  format: '4:5',
  background: DESIGN_BACKGROUNDS[0].value,
  sampleImage: null,
  uploadImage: null,
  textColor: DESIGN_BACKGROUNDS[0].text,
  font: 'sans',
  align: 'left',
  overlayTitle: '',
  overlayBody: '',
  overlayCta: '',
  overlayBadge: '',
  overlayPrice: '',
};

export const SAMPLE_TOPICS = [
  'Our new spring bouquet collection is here, with same-day delivery across the city',
  'A slow Sunday brunch menu with three new seasonal plates',
  'A 21-day beginner strength programme starting this Monday',
];

export function sampleTopicForBusiness(business?: Business): string {
  if (!business) return SAMPLE_TOPICS[0];
  if (business.category === 'Cafe') return SAMPLE_TOPICS[1];
  if (business.category === 'Fitness Studio') return SAMPLE_TOPICS[2];
  return SAMPLE_TOPICS[0];
}

export const AI_CREDIT_START = 48;
