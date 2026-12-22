/** Colour helpers and the palettes used by Creative Studio templates. */

export interface Palette {
  id: string;
  name: string;
  accent: string;
  accent2: string;
}

export interface Tones {
  accent: string;
  accent2: string;
  accentInk: string;
  lightBg: string;
  lightBg2: string;
  lightInk: string;
  lightMuted: string;
  darkBg: string;
  darkBg2: string;
  darkInk: string;
  darkMuted: string;
}

type RGB = [number, number, number];

export function parseHex(hex: string): RGB {
  let value = hex.trim().replace('#', '');
  if (value.length === 3) value = value.split('').map((c) => c + c).join('');
  const n = Number.parseInt(value.slice(0, 6), 16);
  if (Number.isNaN(n)) return [109, 74, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}

export function mix(a: string, b: string, t: number): string {
  const x = parseHex(a);
  const y = parseHex(b);
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function readableOn(bg: string): string {
  return luminance(bg) > 0.42 ? '#16121f' : '#ffffff';
}

export function alpha(hex: string, a: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function saturation(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => v / 255) as RGB;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

export function tonesFrom(accentIn: string, accent2In: string): Tones {
  // Keep the accent dark enough for white text.
  let accent = accentIn;
  while (luminance(accent) > 0.34) accent = mix(accent, '#000000', 0.12);
  const accent2 = accent2In;
  return {
    accent,
    accent2,
    accentInk: readableOn(accent),
    lightBg: mix(accent2, '#ffffff', 0.8),
    lightBg2: mix(accent, '#ffffff', 0.88),
    lightInk: mix(accent, '#000000', 0.78),
    lightMuted: mix(accent, '#6b6478', 0.6),
    darkBg: mix(accent, '#000000', 0.86),
    darkBg2: mix(accent, '#000000', 0.62),
    darkInk: '#ffffff',
    darkMuted: mix(accent, '#ffffff', 0.7),
  };
}

/** Builds a palette from a business's brand colours, or null when there are none. */
export function brandPalette(colors: string[] | undefined): Palette | null {
  const valid = (colors ?? []).filter((c) => /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c.trim())).map((c) => (c.startsWith('#') ? c : `#${c}`));
  if (valid.length === 0) return null;
  const sorted = [...valid].sort((a, b) => luminance(a) - luminance(b));
  const colourful = sorted.find((c) => saturation(c) > 0.18) ?? sorted[0];
  const second = valid.find((c) => c !== colourful) ?? mix(colourful, '#ffffff', 0.45);
  return { id: 'brand', name: 'Your brand', accent: colourful, accent2: second };
}

export const PRESET_PALETTES: Palette[] = [
  { id: 'violet', name: 'Violet', accent: '#6d4aff', accent2: '#ff8fc8' },
  { id: 'rose', name: 'Rose', accent: '#d6336c', accent2: '#ffb3c6' },
  { id: 'sunset', name: 'Sunset', accent: '#e8590c', accent2: '#ffc078' },
  { id: 'forest', name: 'Forest', accent: '#2b6f4e', accent2: '#b7e4c7' },
  { id: 'ocean', name: 'Ocean', accent: '#1c6dd0', accent2: '#8ad1ff' },
  { id: 'mono', name: 'Mono', accent: '#1d1d22', accent2: '#c9c9d1' },
];
