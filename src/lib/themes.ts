import type { AccentTheme } from '@/types';

export interface ThemeDefinition {
  id: AccentTheme;
  label: string;
  hint: string;
  /** Preview colours for the picker only. The real values live in src/index.css. */
  from: string;
  to: string;
}

export const DEFAULT_ACCENT: AccentTheme = 'violet';

export const THEMES: ThemeDefinition[] = [
  { id: 'violet', label: 'Violet', hint: 'The classic Luma look', from: '#6d4aff', to: '#c4b0ff' },
  { id: 'maroon', label: 'Maroon', hint: 'Warm and premium', from: '#8a1c3f', to: '#f2a7bb' },
  { id: 'blue', label: 'Royal blue', hint: 'Clean and trustworthy', from: '#1d4ed8', to: '#9cc3ff' },
  { id: 'emerald', label: 'Emerald', hint: 'Fresh and calm', from: '#047857', to: '#86e6bf' },
  { id: 'amber', label: 'Amber', hint: 'Warm and energetic', from: '#c2410c', to: '#ffc18a' },
];

export function isAccentTheme(value: unknown): value is AccentTheme {
  return THEMES.some((theme) => theme.id === value);
}

/** Sets data-theme on <html>. Violet is the default and needs no attribute. */
export function applyAccent(accent: AccentTheme | undefined): void {
  const root = document.documentElement;
  if (!accent || accent === DEFAULT_ACCENT) root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', accent);
}
