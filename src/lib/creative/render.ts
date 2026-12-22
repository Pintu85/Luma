import { alpha, mix, tonesFrom } from './palettes';
import type { Palette, Tones } from './palettes';

/* ------------------------------------------------------------------ types */

export type Shape = 'auto' | 'rounded' | 'circle' | 'arch' | 'square';
type DrawShape = Exclude<Shape, 'auto'>;

export interface FontPair {
  id: string;
  name: string;
  display: string;
  displayWeight: string;
  displayItalic?: boolean;
  /** Some display fonts look small at the same size. */
  scale: number;
  upper?: boolean;
  body: string;
}

export const FONT_PAIRS: FontPair[] = [
  { id: 'modern', name: 'Modern', display: '"Plus Jakarta Sans"', displayWeight: '800', scale: 1, body: '"Plus Jakarta Sans"' },
  { id: 'editorial', name: 'Editorial', display: '"Instrument Serif"', displayWeight: '400', scale: 1.22, body: '"Plus Jakarta Sans"' },
  { id: 'bold', name: 'Bold', display: '"Bebas Neue"', displayWeight: '400', scale: 1.3, upper: true, body: '"Plus Jakarta Sans"' },
  { id: 'classic', name: 'Classic', display: '"Playfair Display"', displayWeight: '700', scale: 0.95, body: '"Plus Jakarta Sans"' },
];

export const FORMATS = [
  { id: 'square', label: 'Square', ratio: '1:1', w: 1080, h: 1080 },
  { id: 'portrait', label: 'Portrait', ratio: '4:5', w: 1080, h: 1350 },
  { id: 'story', label: 'Story', ratio: '9:16', w: 1080, h: 1920 },
] as const;

export type FormatId = (typeof FORMATS)[number]['id'];

export interface Spec {
  w: number;
  h: number;
  palette: Palette;
  font: FontPair;
  headline: string;
  subline: string;
  price: string;
  oldPrice: string;
  badge: string;
  cta: string;
  brandName: string;
  photo: HTMLImageElement | null;
  logo: HTMLImageElement | null;
  showLogo: boolean;
  shape: Shape;
  zoom: number;
  dx: number;
  dy: number;
  shadow: boolean;
  cutout: boolean;
  /** Draws a "your photo here" hint. Only for the on-screen preview. */
  placeholder: boolean;
}

interface Box { x: number; y: number; w: number; h: number }

interface Kit {
  ctx: CanvasRenderingContext2D;
  s: Spec;
  t: Tones;
  W: number;
  H: number;
  m: number;
  tall: boolean;
}

export interface TemplateDef {
  id: string;
  label: string;
  group: 'Product' | 'Sale' | 'Minimal' | 'Dark' | 'Quote';
  needsPhoto: boolean;
  defaultShape: DrawShape;
  draw: (k: Kit) => void;
}

/* ------------------------------------------------------------- primitives */

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function shapePath(ctx: CanvasRenderingContext2D, shape: DrawShape, b: Box) {
  const min = Math.min(b.w, b.h);
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
  } else if (shape === 'arch') {
    const r = b.w / 2;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + b.h - min * 0.06);
    ctx.lineTo(b.x, b.y + r);
    ctx.arc(b.x + r, b.y + r, r, Math.PI, 0);
    ctx.lineTo(b.x + b.w, b.y + b.h - min * 0.06);
    ctx.arcTo(b.x + b.w, b.y + b.h, b.x + b.w - min * 0.06, b.y + b.h, min * 0.06);
    ctx.lineTo(b.x + min * 0.06, b.y + b.h);
    ctx.arcTo(b.x, b.y + b.h, b.x, b.y + b.h - min * 0.06, min * 0.06);
    ctx.closePath();
  } else if (shape === 'square') {
    rr(ctx, b.x, b.y, b.w, b.h, min * 0.015);
  } else {
    rr(ctx, b.x, b.y, b.w, b.h, min * 0.07);
  }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, alpha(color, a));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

interface TextOpts {
  family: string;
  weight?: string;
  italic?: boolean;
  size: number;
  color: string;
  maxW: number;
  maxLines?: number;
  lh?: number;
  align?: CanvasTextAlign;
  upper?: boolean;
  spacing?: number;
  minScale?: number;
}

interface Laid {
  lines: string[];
  size: number;
  h: number;
  w: number;
  draw: (x: number, y: number) => void;
}

function setFont(ctx: CanvasRenderingContext2D, o: { family: string; weight?: string; italic?: boolean }, size: number, spacing = 0) {
  ctx.font = `${o.italic ? 'italic ' : ''}${o.weight ?? '600'} ${size}px ${o.family}, system-ui, sans-serif`;
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing * size}px`;
}

/** Wraps and shrinks text to fit a box. Measure first, draw later. */
function layoutText(ctx: CanvasRenderingContext2D, text: string, o: TextOpts): Laid {
  const source = (o.upper ? text.toUpperCase() : text).trim();
  const maxLines = o.maxLines ?? 1;
  const lh = o.lh ?? 1.15;
  const spacing = o.spacing ?? 0;
  const minSize = o.size * (o.minScale ?? 0.5);
  let size = o.size;
  let lines: string[] = [];

  const wrap = (px: number): string[] => {
    setFont(ctx, o, px, spacing);
    const out: string[] = [];
    let line = '';
    for (const word of source.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= o.maxW || !line) line = next;
      else { out.push(line); line = word; }
    }
    if (line) out.push(line);
    return out;
  };

  for (; size >= minSize; size -= Math.max(1, o.size * 0.03)) {
    lines = wrap(size);
    setFont(ctx, o, size, spacing);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= o.maxW + 0.5)) break;
  }
  size = Math.max(size, minSize);
  lines = wrap(size);
  setFont(ctx, o, size, spacing);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > o.maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  const width = lines.reduce((max, l) => Math.max(max, ctx.measureText(l).width), 0);
  const finalSize = size;

  return {
    lines,
    size: finalSize,
    w: width,
    h: source ? lines.length * finalSize * lh : 0,
    draw: (x, y) => {
      if (!source) return;
      setFont(ctx, o, finalSize, spacing);
      ctx.fillStyle = o.color;
      ctx.textAlign = o.align ?? 'left';
      ctx.textBaseline = 'top';
      lines.forEach((line, i) => ctx.fillText(line, x, y + i * finalSize * lh + (finalSize * (lh - 1)) / 2));
    },
  };
}

function resetText(ctx: CanvasRenderingContext2D) {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
}

/** Draws a pill and returns its width. `align` decides which side of x it grows from. */
function pill(
  k: Kit, text: string, x: number, y: number,
  o: { bg: string; fg: string; size: number; align?: 'left' | 'center' | 'right'; stroke?: string; upper?: boolean; spacing?: number },
): { w: number; h: number } {
  const { ctx } = k;
  const label = o.upper ? text.toUpperCase() : text;
  setFont(ctx, { family: k.s.font.body, weight: '800' }, o.size, o.spacing ?? 0);
  const textW = ctx.measureText(label).width;
  const padX = o.size * 0.95;
  const h = o.size * 2.15;
  const w = textW + padX * 2;
  const left = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  rr(ctx, left, y, w, h, h / 2);
  ctx.fillStyle = o.bg;
  ctx.fill();
  if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = Math.max(2, o.size * 0.1); ctx.stroke(); }
  ctx.fillStyle = o.fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, left + padX, y + h / 2 + o.size * 0.04);
  resetText(ctx);
  return { w, h };
}

function brandMark(k: Kit, x: number, y: number, color: string, align: 'left' | 'center' | 'right' = 'left'): { w: number; h: number } {
  const { ctx, s, W } = k;
  if (!s.showLogo) return { w: 0, h: 0 };
  const size = W * 0.05;
  const name = s.brandName.trim();
  setFont(ctx, { family: s.font.body, weight: '800' }, size * 0.5, 0.01);
  const nameW = name ? ctx.measureText(name).width : 0;
  const logoW = s.logo ? size + (name ? size * 0.3 : 0) : 0;
  const total = logoW + nameW;
  let left = x;
  if (align === 'center') left = x - total / 2;
  if (align === 'right') left = x - total;
  if (s.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(left + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
    const sc = Math.max(size / s.logo.width, size / s.logo.height);
    ctx.drawImage(s.logo, left + size / 2 - (s.logo.width * sc) / 2, y + size / 2 - (s.logo.height * sc) / 2, s.logo.width * sc, s.logo.height * sc);
    ctx.restore();
  }
  if (name) {
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, left + logoW, y + size / 2 + size * 0.02);
  }
  resetText(ctx);
  return { w: total, h: size };
}

function cta(k: Kit, x: number, y: number, bg: string, fg: string, align: 'left' | 'center' | 'right' = 'center'): number {
  if (!k.s.cta.trim()) return 0;
  return pill(k, `${k.s.cta.trim()}  →`, x, y, { bg, fg, size: k.W * 0.03, align }).h;
}

function priceRow(k: Kit, x: number, y: number, color: string, muted: string, size: number, align: 'left' | 'center' | 'right'): number {
  const { ctx, s, W } = k;
  if (!s.price.trim() && !s.oldPrice.trim()) return 0;
  const main = layoutText(ctx, s.price, { family: s.font.body, weight: '800', size, color, maxW: W * 0.8, align: 'left', lh: 1 });
  const oldSize = size * 0.55;
  const old = layoutText(ctx, s.oldPrice, { family: s.font.body, weight: '600', size: oldSize, color: muted, maxW: W * 0.4, align: 'left', lh: 1 });
  const gap = main.w && old.w ? size * 0.3 : 0;
  const total = main.w + gap + old.w;
  let left = x;
  if (align === 'center') left = x - total / 2;
  if (align === 'right') left = x - total;
  main.draw(left, y);
  if (old.w) {
    const oy = y + (size - oldSize) * 0.55;
    old.draw(left + main.w + gap, oy);
    ctx.strokeStyle = muted;
    ctx.lineWidth = Math.max(2, oldSize * 0.07);
    ctx.beginPath();
    ctx.moveTo(left + main.w + gap, oy + oldSize * 0.55);
    ctx.lineTo(left + main.w + gap + old.w, oy + oldSize * 0.55);
    ctx.stroke();
  }
  return size * 1.05;
}

function head(k: Kit, text: string, o: { size: number; maxW: number; maxLines: number; color: string; align: CanvasTextAlign; lh?: number }): Laid {
  const f = k.s.font;
  return layoutText(k.ctx, text, {
    family: f.display, weight: f.displayWeight, italic: f.displayItalic, size: o.size * f.scale, color: o.color,
    maxW: o.maxW, maxLines: o.maxLines, align: o.align, upper: f.upper, lh: o.lh ?? (f.upper ? 0.98 : 1.04), spacing: f.upper ? 0.01 : -0.005, minScale: 0.45,
  });
}

function sub(k: Kit, text: string, o: { size: number; maxW: number; maxLines: number; color: string; align: CanvasTextAlign }): Laid {
  return layoutText(k.ctx, text, { family: k.s.font.body, weight: '500', size: o.size, color: o.color, maxW: o.maxW, maxLines: o.maxLines, align: o.align, lh: 1.38, minScale: 0.7 });
}

function resolveShape(k: Kit, fallback: DrawShape): DrawShape {
  return k.s.shape === 'auto' ? fallback : k.s.shape;
}

function placeholder(k: Kit, shape: DrawShape, b: Box, dark: boolean) {
  const { ctx, t, W } = k;
  ctx.save();
  shapePath(ctx, shape, b);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.07)' : alpha(t.accent, 0.1);
  ctx.fill();
  ctx.setLineDash([W * 0.014, W * 0.012]);
  ctx.lineWidth = W * 0.003;
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.35)' : alpha(t.accent, 0.5);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.75)' : t.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setFont(ctx, { family: k.s.font.body, weight: '700' }, Math.min(b.w, b.h) * 0.065);
  ctx.fillText('Add your photo', b.x + b.w / 2, b.y + b.h / 2);
  ctx.restore();
}

/** Places the photo in a box: framed (cropped to a shape) or, for cut-outs, free with a soft shadow. */
function photo(k: Kit, b: Box, fallbackShape: DrawShape, opts: { dark?: boolean } = {}) {
  const { ctx, s, W } = k;
  const shape = resolveShape(k, fallbackShape);
  const img = s.photo;
  if (!img) { if (s.placeholder) placeholder(k, shape, b, !!opts.dark); return; }

  if (s.cutout) {
    const sc = Math.min(b.w / img.width, b.h / img.height) * s.zoom;
    const dw = img.width * sc;
    const dh = img.height * sc;
    const cx = b.x + b.w / 2 + s.dx * b.w * 0.5;
    const cy = b.y + b.h / 2 + s.dy * b.h * 0.5;
    ctx.save();
    if (s.shadow) { ctx.shadowColor = 'rgba(10,8,30,0.32)'; ctx.shadowBlur = W * 0.05; ctx.shadowOffsetY = W * 0.025; }
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
    return;
  }

  if (s.shadow && !opts.dark) {
    ctx.save();
    ctx.shadowColor = 'rgba(10,8,30,0.28)';
    ctx.shadowBlur = W * 0.05;
    ctx.shadowOffsetY = W * 0.022;
    shapePath(ctx, shape, b);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  shapePath(ctx, shape, b);
  ctx.clip();
  const sc = Math.max(b.w / img.width, b.h / img.height) * s.zoom;
  const dw = img.width * sc;
  const dh = img.height * sc;
  const panX = Math.max(0, (dw - b.w) / 2);
  const panY = Math.max(0, (dh - b.h) / 2);
  ctx.drawImage(img, b.x + b.w / 2 - dw / 2 + s.dx * panX, b.y + b.h / 2 - dh / 2 + s.dy * panY, dw, dh);
  ctx.restore();
}

/* -------------------------------------------------------------- templates */

const spotlight: TemplateDef = {
  id: 'spotlight', label: 'Spotlight', group: 'Product', needsPhoto: true, defaultShape: 'arch',
  draw: (k) => {
    const { ctx, s, t, W, H, m } = k;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, t.lightBg);
    g.addColorStop(1, t.lightBg2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    glow(ctx, W * 0.95, H * 0.05, W * 0.6, t.accent2, 0.55);
    glow(ctx, W * 0.02, H * 0.98, W * 0.6, t.accent, 0.22);

    brandMark(k, m, m, t.lightInk, 'left');
    if (s.badge.trim()) pill(k, s.badge, W - m, m, { bg: t.accent, fg: t.accentInk, size: W * 0.024, align: 'right', upper: true, spacing: 0.08 });

    let y = m + W * (k.tall ? 0.12 : 0.085);
    const h1 = head(k, s.headline, { size: W * (k.tall ? 0.095 : 0.08), maxW: W - m * 2, maxLines: 2, color: t.lightInk, align: 'center' });
    h1.draw(W / 2, y);
    y += h1.h + W * 0.01;
    const h2 = sub(k, s.subline, { size: W * 0.029, maxW: W * 0.78, maxLines: k.tall ? 2 : 1, color: t.lightMuted, align: 'center' });
    h2.draw(W / 2, y);
    y += h2.h + W * 0.05;

    const hasPrice = Boolean(s.price.trim() || s.oldPrice.trim());
    const hasCta = Boolean(s.cta.trim());
    const rowH = W * 0.066;
    const bottomH = m * 0.9 + (hasPrice || hasCta ? (k.tall && hasPrice && hasCta ? rowH * 2 + W * 0.02 : rowH) + W * 0.03 : 0);
    const avail = H - bottomH - y;
    const size = Math.min(W * 0.74, avail);
    const box = { x: (W - size) / 2, y: y + (avail - size) / 2, w: size, h: size };
    const cx = W / 2;
    const cy = box.y + size / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.56, 0, Math.PI * 2);
    ctx.fillStyle = alpha(t.accent, 0.08);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = alpha(t.accent, 0.22);
    ctx.lineWidth = W * 0.003;
    ctx.stroke();
    photo(k, box, 'arch');

    const rowY = H - m * 0.9 - rowH;
    if (k.tall) {
      cta(k, W / 2, rowY, t.accent, t.accentInk);
      if (hasPrice) priceRow(k, W / 2, rowY - W * 0.02 - rowH + W * 0.004, t.lightInk, t.lightMuted, W * 0.065, 'center');
    } else if (hasPrice && hasCta) {
      priceRow(k, W / 2 - W * 0.02, rowY + W * 0.003, t.lightInk, t.lightMuted, W * 0.06, 'right');
      cta(k, W / 2 + W * 0.02, rowY, t.accent, t.accentInk, 'left');
    } else if (hasPrice) {
      priceRow(k, W / 2, rowY + W * 0.003, t.lightInk, t.lightMuted, W * 0.06, 'center');
    } else {
      cta(k, W / 2, rowY, t.accent, t.accentInk);
    }
  },
};

const editorial: TemplateDef = {
  id: 'editorial', label: 'Editorial', group: 'Product', needsPhoto: true, defaultShape: 'arch',
  draw: (k) => {
    const { ctx, s, t, W, H, m } = k;
    ctx.fillStyle = t.lightBg;
    ctx.fillRect(0, 0, W, H);
    glow(ctx, W * 0.1, H * 0.1, W * 0.5, t.accent2, 0.4);

    if (!k.tall) {
      // Photo on the right, text on the left.
      const pw = W * 0.4;
      const ph = Math.min(H * 0.74, pw * 1.5);
      const px = W - m - pw;
      const py = (H - ph) / 2;
      rr(ctx, px + W * 0.025, py + W * 0.025, pw, ph, pw / 2);
      ctx.fillStyle = t.accent;
      ctx.fill();
      photo(k, { x: px, y: py, w: pw, h: ph }, 'arch');

      const tw = px - m - W * 0.04;
      const mark = brandMark(k, m, m, t.lightInk, 'left');
      const pieces: Array<{ h: number; draw: (y: number) => void }> = [];
      if (s.badge.trim()) pieces.push({ h: W * 0.052 + W * 0.025, draw: (y) => { pill(k, s.badge, m, y, { bg: t.accent2, fg: t.lightInk, size: W * 0.022, upper: true, spacing: 0.08 }); } });
      const h1 = head(k, s.headline, { size: W * 0.12, maxW: tw, maxLines: 4, color: t.lightInk, align: 'left' });
      pieces.push({ h: h1.h + W * 0.02, draw: (y) => h1.draw(m, y) });
      const h2 = sub(k, s.subline, { size: W * 0.028, maxW: tw, maxLines: 4, color: t.lightMuted, align: 'left' });
      if (h2.h) pieces.push({ h: h2.h + W * 0.035, draw: (y) => h2.draw(m, y) });
      if (s.price.trim() || s.oldPrice.trim()) pieces.push({ h: W * 0.07 + W * 0.03, draw: (y) => { priceRow(k, m, y, t.accent, t.lightMuted, W * 0.06, 'left'); } });
      if (s.cta.trim()) pieces.push({ h: W * 0.065, draw: (y) => { cta(k, m, y, t.lightInk, '#ffffff', 'left'); } });
      const total = pieces.reduce((n, p) => n + p.h, 0);
      let y = Math.max(m + mark.h + W * 0.04, (H - total) / 2);
      pieces.forEach((p) => { p.draw(y); y += p.h; });
    } else {
      // Story: photo on top, text underneath.
      brandMark(k, m, m, t.lightInk, 'left');
      const pw = W - m * 2;
      const ph = H * 0.46;
      const py = m + W * 0.11;
      rr(ctx, m + W * 0.03, py + W * 0.03, pw, ph, pw * 0.5);
      ctx.fillStyle = t.accent;
      ctx.fill();
      photo(k, { x: m, y: py, w: pw, h: ph }, 'arch');
      let y = py + ph + W * 0.08;
      if (s.badge.trim()) { const b = pill(k, s.badge, m, y, { bg: t.accent2, fg: t.lightInk, size: W * 0.024, upper: true, spacing: 0.08 }); y += b.h + W * 0.025; }
      const h1 = head(k, s.headline, { size: W * 0.13, maxW: W - m * 2, maxLines: 3, color: t.lightInk, align: 'left' });
      h1.draw(m, y);
      y += h1.h + W * 0.02;
      const h2 = sub(k, s.subline, { size: W * 0.03, maxW: W - m * 2, maxLines: 3, color: t.lightMuted, align: 'left' });
      h2.draw(m, y);
      y += h2.h + W * 0.035;
      y += priceRow(k, m, y, t.accent, t.lightMuted, W * 0.07, 'left') + W * 0.03;
      cta(k, m, y, t.lightInk, '#ffffff', 'left');
    }
  },
};

const boldSale: TemplateDef = {
  id: 'bold-sale', label: 'Bold sale', group: 'Sale', needsPhoto: true, defaultShape: 'circle',
  draw: (k) => {
    const { ctx, s, t, W, H, m } = k;
    ctx.fillStyle = t.accent;
    ctx.fillRect(0, 0, W, H);
    glow(ctx, W * 0.8, H * 0.2, W * 0.7, t.accent2, 0.5);
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.strokeStyle = t.accentInk;
    ctx.lineWidth = W * 0.012;
    for (let i = -H; i < W + H; i += W * 0.06) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - H * 0.5, H);
      ctx.stroke();
    }
    ctx.restore();

    const word = (s.badge.trim() || 'SALE').toUpperCase();
    const giant = layoutText(ctx, word, { family: s.font.display, weight: s.font.displayWeight, size: W * 0.5 * s.font.scale, color: alpha(t.accentInk, 0.13), maxW: W - m, align: 'center', lh: 1, minScale: 0.2 });
    giant.draw(W / 2, m + W * 0.05);
    brandMark(k, W / 2, m, t.accentInk, 'center');

    // Measure the text block first, then give the photo whatever room is left.
    const h1 = head(k, s.headline, { size: W * (k.tall ? 0.1 : 0.082), maxW: W - m * 2, maxLines: 2, color: t.accentInk, align: 'center' });
    const h2 = sub(k, s.subline, { size: W * 0.028, maxW: W * 0.8, maxLines: k.tall ? 2 : 1, color: alpha(t.accentInk, 0.85), align: 'center' });
    const hasOld = Boolean(s.oldPrice.trim());
    const ctaH = s.cta.trim() ? W * 0.065 : 0;
    const oldH = hasOld ? W * 0.05 : 0;
    const blockH = h1.h + W * 0.012 + h2.h + (oldH ? oldH + W * 0.01 : 0) + (ctaH ? ctaH + W * 0.03 : 0);
    const blockTop = H - m - blockH;
    const regionTop = m + W * 0.09;
    const region = blockTop - W * 0.05 - regionTop;
    const d = Math.max(W * 0.3, Math.min(W * 0.62, region));
    const cx = W / 2;
    const cy = regionTop + Math.max(d / 2, region / 2);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = W * 0.05;
    ctx.shadowOffsetY = W * 0.02;
    ctx.beginPath();
    ctx.arc(cx, cy, d / 2 + W * 0.014, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    photo(k, { x: cx - d / 2, y: cy - d / 2, w: d, h: d }, 'circle');

    if (s.price.trim()) {
      const r = Math.min(W * 0.13, d * 0.28);
      const bx = cx + d * 0.38;
      const by = cy - d * 0.36;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(-0.2);
      ctx.beginPath();
      const spikes = 16;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? r : r * 0.86;
        const a = (Math.PI * i) / spikes;
        ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = t.accent2;
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = W * 0.02;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      const label = layoutText(ctx, s.price, { family: s.font.body, weight: '800', size: r * 0.5, color: mix(t.accent, '#000000', 0.55), maxW: r * 1.5, align: 'center', lh: 1, minScale: 0.4 });
      label.draw(0, -label.h / 2);
      ctx.restore();
    }

    let y = blockTop;
    h1.draw(W / 2, y);
    y += h1.h + W * 0.012;
    h2.draw(W / 2, y);
    y += h2.h;
    if (hasOld) {
      y += W * 0.01;
      const old = layoutText(ctx, s.oldPrice, { family: s.font.body, weight: '600', size: W * 0.032, color: alpha(t.accentInk, 0.7), maxW: W * 0.4, align: 'center', lh: 1 });
      old.draw(W / 2, y + W * 0.006);
      ctx.strokeStyle = alpha(t.accentInk, 0.7);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(W / 2 - old.w / 2, y + W * 0.006 + old.size * 0.55);
      ctx.lineTo(W / 2 + old.w / 2, y + W * 0.006 + old.size * 0.55);
      ctx.stroke();
      y += oldH;
    }
    if (ctaH) cta(k, W / 2, H - m - ctaH, t.accentInk, t.accent);
  },
};

const newArrival: TemplateDef = {
  id: 'new-arrival', label: 'New in', group: 'Product', needsPhoto: true, defaultShape: 'rounded',
  draw: (k) => {
    const { ctx, s, t, W, H, m } = k;
    ctx.fillStyle = mix(t.lightBg, '#ffffff', 0.5);
    ctx.fillRect(0, 0, W, H);

    brandMark(k, W / 2, m, t.lightInk, 'center');
    const hasPrice = Boolean(s.price.trim() || s.oldPrice.trim());
    const hasCta = Boolean(s.cta.trim());
    const colW = W * (hasPrice ? 0.54 : 0.84);
    const h1 = head(k, s.headline, { size: W * 0.075, maxW: colW, maxLines: 2, color: t.lightInk, align: 'left' });
    const h2 = sub(k, s.subline, { size: W * 0.026, maxW: colW, maxLines: 2, color: t.lightMuted, align: 'left' });
    const ctaH = hasCta ? W * 0.065 : 0;
    const leftH = h1.h + W * 0.012 + h2.h + (!hasPrice && ctaH ? ctaH + W * 0.025 : 0);
    const rightH = hasPrice ? W * 0.075 + (ctaH ? ctaH + W * 0.02 : 0) : 0;
    const blockH = Math.max(leftH, rightH);
    const blockTop = H - m - blockH;
    const regionTop = m + W * 0.09;
    const region = blockTop - W * 0.04 - regionTop;
    const d = Math.max(W * 0.3, Math.min(W * 0.7, region));
    const bw = k.tall ? W * 0.78 : d;
    const bh = k.tall ? Math.max(W * 0.3, Math.min(region, bw * 1.3)) : d;
    const cy = regionTop + Math.max(bh / 2, region / 2);

    glow(ctx, W * 0.5, cy, W * 0.7, t.accent2, 0.5);
    const word = (s.badge.trim() || 'NEW').toUpperCase();
    const giant = layoutText(ctx, word, { family: s.font.display, weight: s.font.displayWeight, size: W * 0.62 * s.font.scale, color: '#000', maxW: W - m, align: 'center', lh: 1, minScale: 0.2 });
    ctx.save();
    ctx.strokeStyle = alpha(t.accent, 0.5);
    ctx.lineWidth = W * 0.004;
    setFont(ctx, { family: s.font.display, weight: s.font.displayWeight, italic: s.font.displayItalic }, giant.size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(giant.lines[0] ?? word, W / 2, cy);
    ctx.restore();

    photo(k, { x: W / 2 - bw / 2, y: cy - bh / 2, w: bw, h: bh }, 'rounded');

    h1.draw(m, blockTop);
    h2.draw(m, blockTop + h1.h + W * 0.012);
    if (hasPrice) {
      priceRow(k, W - m, blockTop + W * 0.004, t.accent, t.lightMuted, W * 0.065, 'right');
      if (ctaH) cta(k, W - m, blockTop + W * 0.075 + W * 0.02, t.accent, t.accentInk, 'right');
    } else if (ctaH) {
      cta(k, m, blockTop + h1.h + W * 0.012 + h2.h + W * 0.025, t.accent, t.accentInk, 'left');
    }
  },
};

const galleryFrame: TemplateDef = {
  id: 'gallery', label: 'Gallery', group: 'Minimal', needsPhoto: true, defaultShape: 'square',
  draw: (k) => {
    const { ctx, s, t, W, H, m } = k;
    ctx.fillStyle = mix(t.lightBg, '#ffffff', 0.55);
    ctx.fillRect(0, 0, W, H);
    const inset = m * 0.55;
    ctx.strokeStyle = alpha(t.lightInk, 0.55);
    ctx.lineWidth = W * 0.002;
    ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);

    const name = layoutText(ctx, s.brandName || ' ', { family: s.font.body, weight: '700', size: W * 0.022, color: t.lightInk, maxW: W * 0.6, align: 'center', upper: true, spacing: 0.32, lh: 1 });
    name.draw(W / 2, m + W * 0.02);

    const textH = W * 0.36;
    const top = m + W * 0.09;
    const availH = H - top - textH - m * 0.6;
    const cw = Math.min(W * (k.tall ? 0.76 : 0.62), availH * 0.82);
    const ch = Math.min(availH, cw * (k.tall ? 1.4 : 1.18));
    const cardX = (W - cw) / 2;
    const cardY = top + (availH - ch) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(30,20,50,0.2)';
    ctx.shadowBlur = W * 0.05;
    ctx.shadowOffsetY = W * 0.02;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cardX, cardY, cw, ch);
    ctx.restore();
    const pad = cw * 0.06;
    photo(k, { x: cardX + pad, y: cardY + pad, w: cw - pad * 2, h: ch - pad * 2 }, 'square');

    let y = cardY + ch + W * 0.055;
    const h1 = head(k, s.headline, { size: W * 0.062, maxW: W - m * 2.4, maxLines: 2, color: t.lightInk, align: 'center' });
    h1.draw(W / 2, y);
    y += h1.h + W * 0.012;
    if (s.price.trim() || s.oldPrice.trim()) y += priceRow(k, W / 2, y, t.accent, t.lightMuted, W * 0.04, 'center') + W * 0.014;
    const h2 = sub(k, s.subline, { size: W * 0.024, maxW: W * 0.64, maxLines: 2, color: t.lightMuted, align: 'center' });
    h2.draw(W / 2, y);
    y += h2.h + W * 0.02;
    if (s.cta.trim() && y < H - m - W * 0.04) {
      const label = layoutText(ctx, s.cta, { family: s.font.body, weight: '800', size: W * 0.022, color: t.lightInk, maxW: W * 0.5, align: 'center', upper: true, spacing: 0.2, lh: 1 });
      label.draw(W / 2, y);
      ctx.fillStyle = t.lightInk;
      ctx.fillRect(W / 2 - label.w / 2, y + label.size * 1.5, label.w, 2);
    }
  },
};

const nightGlow: TemplateDef = {
  id: 'night-glow', label: 'Night glow', group: 'Dark', needsPhoto: true, defaultShape: 'rounded',
  draw: (k) => {
    const { ctx, s, t, W, H, m } = k;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, t.darkBg2);
    g.addColorStop(1, t.darkBg);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    glow(ctx, W * 0.85, H * 0.18, W * 0.75, t.accent2, 0.55);
    glow(ctx, W * 0.1, H * 0.62, W * 0.7, t.accent, 0.7);

    brandMark(k, m, m, '#ffffff', 'left');
    if (s.badge.trim()) pill(k, s.badge, W - m, m, { bg: 'rgba(255,255,255,0.14)', fg: '#ffffff', size: W * 0.022, align: 'right', stroke: 'rgba(255,255,255,0.3)', upper: true, spacing: 0.08 });

    const cardH = H * (k.tall ? 0.3 : 0.34);
    const cardY = H - m * 0.8 - cardH;
    const pTop = m + W * 0.1;
    const pH = cardY - W * 0.05 - pTop;
    const pW = Math.min(W - m * 2, pH * 1.2);
    photo(k, { x: (W - pW) / 2, y: pTop, w: pW, h: pH }, 'rounded', { dark: true });

    rr(ctx, m, cardY, W - m * 2, cardH, W * 0.045);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = W * 0.002;
    ctx.stroke();

    const ix = m + W * 0.05;
    const iw = W - m * 2 - W * 0.1;
    let y = cardY + W * 0.045;
    const h1 = head(k, s.headline, { size: W * 0.07, maxW: iw, maxLines: 2, color: '#ffffff', align: 'left' });
    h1.draw(ix, y);
    y += h1.h + W * 0.01;
    const h2 = sub(k, s.subline, { size: W * 0.026, maxW: iw, maxLines: 2, color: t.darkMuted, align: 'left' });
    h2.draw(ix, y);
    const rowY = cardY + cardH - W * 0.045 - W * 0.065;
    if (s.price.trim() || s.oldPrice.trim()) priceRow(k, ix, rowY + W * 0.004, '#ffffff', t.darkMuted, W * 0.052, 'left');
    cta(k, ix + iw, rowY, '#ffffff', t.darkBg, 'right');
  },
};

const fullBleed: TemplateDef = {
  id: 'full-bleed', label: 'Full bleed', group: 'Product', needsPhoto: true, defaultShape: 'square',
  draw: (k) => {
    const { ctx, s, t, W, H, m } = k;
    const g0 = ctx.createLinearGradient(0, 0, W, H);
    g0.addColorStop(0, t.darkBg2);
    g0.addColorStop(1, t.accent);
    ctx.fillStyle = g0;
    ctx.fillRect(0, 0, W, H);
    if (s.photo) {
      const sc = Math.max(W / s.photo.width, H / s.photo.height) * s.zoom;
      const dw = s.photo.width * sc;
      const dh = s.photo.height * sc;
      ctx.drawImage(s.photo, W / 2 - dw / 2 + s.dx * Math.max(0, (dw - W) / 2), H / 2 - dh / 2 + s.dy * Math.max(0, (dh - H) / 2), dw, dh);
    } else if (s.placeholder) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      setFont(ctx, { family: s.font.body, weight: '700' }, W * 0.04);
      ctx.fillText('Add your photo', W / 2, H * 0.35);
    }
    const shade = ctx.createLinearGradient(0, H * 0.3, 0, H);
    shade.addColorStop(0, 'rgba(8,6,20,0)');
    shade.addColorStop(0.55, 'rgba(8,6,20,0.62)');
    shade.addColorStop(1, 'rgba(8,6,20,0.9)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
    const top = ctx.createLinearGradient(0, 0, 0, H * 0.18);
    top.addColorStop(0, 'rgba(8,6,20,0.5)');
    top.addColorStop(1, 'rgba(8,6,20,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, H * 0.18);

    brandMark(k, m, m, '#ffffff', 'left');
    const iw = W - m * 2;
    const cta0 = s.cta.trim() ? W * 0.065 : 0;
    const priceH = s.price.trim() || s.oldPrice.trim() ? W * 0.08 : 0;
    let y = H - m - cta0 - (cta0 && priceH ? 0 : 0);
    // Build upwards: CTA row, then text.
    const ctaY = H - m - cta0;
    cta(k, m, ctaY, '#ffffff', t.darkBg, 'left');
    if (priceH) priceRow(k, W - m, ctaY - W * 0.003, '#ffffff', 'rgba(255,255,255,0.7)', W * 0.06, 'right');
    y = ctaY - W * 0.05;
    const h2 = sub(k, s.subline, { size: W * 0.03, maxW: iw * 0.8, maxLines: 2, color: 'rgba(255,255,255,0.85)', align: 'left' });
    y -= h2.h;
    h2.draw(m, y);
    y -= W * 0.015;
    const h1 = head(k, s.headline, { size: W * 0.115, maxW: iw, maxLines: 3, color: '#ffffff', align: 'left' });
    y -= h1.h;
    h1.draw(m, y);
    if (s.badge.trim()) pill(k, s.badge, m, y - W * 0.075, { bg: t.accent2, fg: mix(t.accent, '#000000', 0.6), size: W * 0.022, upper: true, spacing: 0.08 });
  },
};

const quoteCard: TemplateDef = {
  id: 'quote', label: 'Quote', group: 'Quote', needsPhoto: false, defaultShape: 'circle',
  draw: (k) => {
    const { ctx, s, t, W, H, m } = k;
    ctx.fillStyle = t.lightBg;
    ctx.fillRect(0, 0, W, H);
    ctx.beginPath();
    ctx.arc(W * 0.95, H * 0.08, W * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = alpha(t.accent2, 0.7);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W * 0.02, H * 1.0, W * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = alpha(t.accent, 0.12);
    ctx.fill();

    const mark = layoutText(ctx, '“', { family: s.font.display, weight: s.font.displayWeight, size: W * 0.5, color: t.accent, maxW: W, align: 'left', lh: 1, minScale: 1 });
    mark.draw(m - W * 0.01, m * 0.4);
    const top = m + W * 0.2;
    const iw = W - m * 2;
    const h1 = head(k, s.headline, { size: W * 0.085, maxW: iw, maxLines: k.tall ? 9 : 6, color: t.lightInk, align: 'left', lh: 1.12 });
    const blockH = h1.h + W * 0.04 + (s.subline.trim() ? W * 0.06 : 0);
    const y = Math.max(top, (H - blockH) / 2 + W * 0.03);
    h1.draw(m, y);
    let by = y + h1.h + W * 0.045;
    if (s.subline.trim()) {
      ctx.fillStyle = t.accent;
      ctx.fillRect(m, by + W * 0.022, W * 0.06, W * 0.006);
      const h2 = layoutText(ctx, s.subline, { family: s.font.body, weight: '700', size: W * 0.03, color: t.lightInk, maxW: iw - W * 0.09, align: 'left', lh: 1.2, minScale: 0.7 });
      h2.draw(m + W * 0.08, by);
      by += h2.h;
    }
    brandMark(k, m, H - m - W * 0.05, t.lightInk, 'left');
    if (s.cta.trim()) cta(k, W - m, H - m - W * 0.065, t.accent, t.accentInk, 'right');
    if (s.photo) {
      const d = W * 0.15;
      photo(k, { x: W - m - d, y: m, w: d, h: d }, 'circle');
    }
  },
};

export const TEMPLATES: TemplateDef[] = [spotlight, editorial, boldSale, newArrival, galleryFrame, nightGlow, fullBleed, quoteCard];

export function templateById(id: string): TemplateDef {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}

/* ------------------------------------------------------------------ entry */

/** Draws one creative at its natural size (spec.w by spec.h). Scale the context first to draw a thumbnail. */
export function drawCreative(ctx: CanvasRenderingContext2D, template: TemplateDef, spec: Spec) {
  const t = tonesFrom(spec.palette.accent, spec.palette.accent2);
  const k: Kit = { ctx, s: spec, t, W: spec.w, H: spec.h, m: spec.w * 0.07, tall: spec.h / spec.w > 1.5 };
  ctx.save();
  ctx.clearRect(0, 0, spec.w, spec.h);
  try {
    template.draw(k);
  } finally {
    resetText(ctx);
    ctx.restore();
  }
}

/** Makes sure the canvas fonts are ready before drawing. */
export async function loadCreativeFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const wanted = [
    '800 40px "Plus Jakarta Sans"', '500 40px "Plus Jakarta Sans"', '700 40px "Plus Jakarta Sans"',
    '400 40px "Instrument Serif"', '400 40px "Bebas Neue"', '700 40px "Playfair Display"',
  ];
  await Promise.all(wanted.map((f) => document.fonts.load(f).catch(() => [])));
}
