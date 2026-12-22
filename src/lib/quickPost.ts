import { DESIGN_BACKGROUNDS } from '@/lib/constants';
import type { Business, Objective, PostDesign } from '@/types';

/* ---------- The four "what is this post for?" choices ---------- */

export type QuickChipId = 'new' | 'sale' | 'restock' | 'festival';

export interface QuickChip {
  id: QuickChipId;
  label: string;
  /** Sentence sent to the AI so it knows what kind of post this is. */
  topic: string;
  category: string;
  objective: Objective;
  placeholder: string;
}

export const QUICK_CHIPS: QuickChip[] = [
  {
    id: 'new',
    label: 'New product',
    topic: 'Announce a new product that has just arrived',
    category: 'Product Launch',
    objective: 'Awareness',
    placeholder: "e.g. Men's black steel watch with a date dial",
  },
  {
    id: 'sale',
    label: 'Sale or offer',
    topic: 'Announce a sale or special offer',
    category: 'Promotion',
    objective: 'Sales',
    placeholder: 'e.g. Our summer sale on watches, this week only',
  },
  {
    id: 'restock',
    label: 'Back in stock',
    topic: 'Tell customers this product is back in stock',
    category: 'Announcement',
    objective: 'Sales',
    placeholder: 'e.g. The black dial is back after selling out',
  },
  {
    id: 'festival',
    label: 'Festival special',
    topic: 'Make a festive season post for customers',
    category: 'Seasonal',
    objective: 'Sales',
    placeholder: 'e.g. Diwali gift idea for him',
  },
];

/* ---------- "Price or offer" box ---------- */

const PLAIN_PRICE = /^(?:₹|rs\.?|inr|\$|€|£)?\s*\d[\d,]*(?:\.\d+)?$/i;

/**
 * Turns what the owner typed into a price line or a corner sticker.
 * "1099" or "₹1,099" is a price; "40% off this week" becomes "40% OFF".
 */
export function parseOffer(input: string): { price: string; badge: string } {
  const text = input.trim();
  if (!text) return { price: '', badge: '' };
  if (PLAIN_PRICE.test(text)) return { price: /^\d/.test(text) ? `₹${text}` : text, badge: '' };
  const percent = text.match(/(\d{1,2})\s*%/);
  if (percent) return { price: '', badge: `${percent[1]}% OFF` };
  if (/\b(off|sale|free|combo|offer|buy)\b/i.test(text) && text.length <= 18) return { price: '', badge: text.toUpperCase() };
  return { price: '', badge: '' };
}

/* ---------- Colours taken from the product photo ---------- */

export interface PhotoTone {
  /** Hue 0 to 360 of the photo's most noticeable colour. */
  h: number;
  /** Saturation 0 to 1. */
  s: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the photo.'));
    img.src = src;
  });
}

/** The photo's dominant colour, weighted towards colourful, mid-light pixels. */
export async function photoTone(src: string): Promise<PhotoTone | null> {
  try {
    const img = await loadImage(src);
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    let x = 0;
    let y = 0;
    let weightSum = 0;
    let satSum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const l = (max + min) / 2;
      const d = max - min;
      if (d < 0.04) continue;
      const s = d / (1 - Math.abs(2 * l - 1) || 1);
      let h = 0;
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
      const weight = s * (1 - Math.abs(2 * l - 1));
      x += Math.cos((h * Math.PI) / 180) * weight;
      y += Math.sin((h * Math.PI) / 180) * weight;
      satSum += s * weight;
      weightSum += weight;
    }
    if (weightSum < 0.5) return { h: 225, s: 0.08 };
    return { h: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, s: Math.min(1, satSum / weightSum) };
  } catch {
    return null;
  }
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function luminance(hex: string): number {
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function gradient(a: string, b: string): string {
  return `linear-gradient(135deg, ${a} 0%, ${b} 100%)`;
}

/* ---------- The looks ---------- */

export interface QuickLook {
  id: string;
  label: string;
  note: string;
  patch: Partial<PostDesign>;
}

/**
 * Four ready-made looks for the same copy. With a photo they put the product front and centre;
 * without one they fall back to the typographic templates.
 */
export function buildLooks(tone: PhotoTone | null, hasPhoto: boolean, business: Pick<Business, 'brandColors'>): QuickLook[] {
  const h = tone?.h ?? 255;
  // A near-grey photo (a black watch, say) still gets a little colour so the post is not dull.
  const s = Math.max(0.28, Math.min(0.6, tone?.s ?? 0.3));
  const darkA = hslToHex(h, s * 0.7, 0.1);
  const darkB = hslToHex(h, s * 0.65, 0.22);
  const lightA = hslToHex(h, 0.7, 0.97);
  const lightB = hslToHex(h, 0.55, 0.88);
  const lightText = hslToHex(h, 0.5, 0.14);

  const looks: QuickLook[] = [
    {
      id: 'dark',
      label: 'Dark studio',
      note: 'Premium and bold',
      patch: { templateId: hasPhoto ? 'showcase' : 'bold', background: gradient(darkA, darkB), textColor: '#ffffff', font: 'sans', align: 'left', sampleImage: null },
    },
    {
      id: 'light',
      label: 'Light & fresh',
      note: 'Clean and bright',
      patch: { templateId: hasPhoto ? 'showcase' : 'minimal', background: gradient(lightA, lightB), textColor: lightText, font: 'sans', align: 'left', sampleImage: null },
    },
  ];

  const brand = business.brandColors?.find((value) => /^#[0-9a-f]{6}$/i.test(value));
  if (brand) {
    const text = luminance(brand) < 0.4 ? '#ffffff' : '#171326';
    looks.push({
      id: 'brand',
      label: 'Your brand colours',
      note: 'Matches your profile',
      patch: { templateId: hasPhoto ? 'showcase' : 'bold', background: gradient(brand, brand), textColor: text, font: 'sans', align: 'left', sampleImage: null },
    });
  } else {
    const preset = DESIGN_BACKGROUNDS[1];
    looks.push({
      id: 'warm',
      label: 'Warm cream',
      note: 'Soft and friendly',
      patch: { templateId: hasPhoto ? 'showcase' : 'editorial', background: preset.value, textColor: preset.text, font: 'display', align: 'left', sampleImage: null },
    });
  }

  looks.push(
    hasPhoto
      ? {
          id: 'photo',
          label: 'Photo first',
          note: 'Full-size photo, text on top',
          patch: { templateId: 'overlay', background: gradient(darkA, darkB), textColor: '#ffffff', font: 'sans', align: 'left', sampleImage: null },
        }
      : {
          id: 'editorial',
          label: 'Editorial',
          note: 'Magazine style',
          patch: { templateId: 'editorial', background: DESIGN_BACKGROUNDS[2].value, textColor: DESIGN_BACKGROUNDS[2].text, font: 'display', align: 'left', sampleImage: null },
        },
  );
  return looks;
}
