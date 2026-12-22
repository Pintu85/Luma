import type { ReelDuration, ReelStyle } from '@/types';

export type QuickReelChipId = 'show' | 'offer' | 'story' | 'festival';

export interface QuickReelChip {
  id: QuickReelChipId;
  label: string;
  icon: string;
  /** Sentence sent to the AI so it knows what kind of Reel this is. */
  topic: string;
  category: string;
  style: ReelStyle;
  placeholder: string;
}

/** What the owner is making, in plain words. Style and category are decided here, not asked. */
export const QUICK_REEL_CHIPS: QuickReelChip[] = [
  {
    id: 'show',
    label: 'Show my product',
    icon: '✨',
    topic: 'Show off this product in a short, eye-catching Reel',
    category: 'Product Launch',
    style: 'Promotional',
    placeholder: "e.g. Men's black steel watch with a date dial",
  },
  {
    id: 'offer',
    label: 'Sale or offer',
    icon: '🏷️',
    topic: 'Announce a sale or special offer in a short, punchy Reel',
    category: 'Promotion',
    style: 'Promotional',
    placeholder: 'e.g. Our summer sale on watches, this week only',
  },
  {
    id: 'story',
    label: 'How we make it',
    icon: '🎬',
    topic: 'Give a short behind-the-scenes look at how this is made or served',
    category: 'Behind the Scenes',
    style: 'Cinematic',
    placeholder: 'e.g. Our cold coffee, made fresh at the counter every morning',
  },
  {
    id: 'festival',
    label: 'Festival special',
    icon: '🎉',
    topic: 'Make a festive season Reel for customers',
    category: 'Seasonal',
    style: 'Trending',
    placeholder: 'e.g. Diwali gift idea for him',
  },
];

/** A Reel built from still photos: short by default, because owners post more when it is quick. */
export const QUICK_REEL_DURATION: ReelDuration = 15;

/** Tells the AI there is no camera: the Reel is made from the photos the owner already has. */
export const STILL_PHOTO_NOTE =
  'The Reel is built from the owner\'s still photos, so nothing will be filmed. Write each scene to match a photo, and say which detail to show instead of a camera move.';

export function composeReelTopic(chip: QuickReelChip, text: string, offer: string): string {
  return [chip.topic, text.trim(), offer.trim() && `Offer or price: ${offer.trim()}`, STILL_PHOTO_NOTE]
    .filter(Boolean)
    .join('. ')
    .slice(0, 300);
}
