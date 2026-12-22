import { instagramHandle } from '@/lib/utils';
import type { Business, Reel, ReelScene } from '@/types';

const W = 1080;
const H = 1920;

export interface RenderedReelScene {
  imageUrl: string | null;
  overlayUrl: string | null;
  preRendered: boolean;
}

function parseCssGradient(ctx: CanvasRenderingContext2D, bg: string): string | CanvasGradient {
  const trimmed = bg.trim();
  const gradMatch = /^linear-gradient\(\s*([+-]?\d+(?:\.\d+)?)deg\s*,(.+)\)$/i.exec(trimmed);
  if (gradMatch) {
    const angleDeg = Number(gradMatch[1]);
    const stopsRaw = gradMatch[2].split(/,(?![^(]*\))/);
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const cx = W / 2;
    const cy = H / 2;
    const len = (Math.abs(Math.sin(rad)) * H + Math.abs(Math.cos(rad)) * W) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len,
    );
    stopsRaw.forEach((rawStop, idx) => {
      const stop = rawStop.trim();
      const parts = stop.match(/^(.+?)\s+(\d+(?:\.\d+)?)%$/);
      const color = parts ? parts[1].trim() : stop;
      const offset = parts ? Math.max(0, Math.min(1, Number(parts[2]) / 100)) : stopsRaw.length > 1 ? idx / (stopsRaw.length - 1) : 0;
      try {
        grad.addColorStop(offset, color);
      } catch {
        // ignore unparseable stop
      }
    });
    return grad;
  }
  return trimmed || '#1f1b38';
}

function loadImageElement(src: string, useCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src}`));
    img.src = src;
  });
}

/**
 * Ensures SVGs without explicit width/height attributes get concrete dimensions
 * from viewBox so Chromium always rasterizes them cleanly onto HTML5 Canvas.
 */
async function loadSameOriginSvg(src: string): Promise<HTMLImageElement> {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`SVG fetch failed (${res.status})`);
  let svgText = await res.text();
  const openTagMatch = /<svg\b[^>]*>/i.exec(svgText);
  if (openTagMatch) {
    let openTag = openTagMatch[0];
    const hasWidth = /\bwidth\s*=/i.test(openTag);
    const hasHeight = /\bheight\s*=/i.test(openTag);
    if (!hasWidth || !hasHeight) {
      const vbMatch = /viewBox\s*=\s*["']([^"']+)["']/i.exec(openTag);
      const parts = vbMatch ? vbMatch[1].trim().split(/[\s,]+/) : [];
      const w = parts.length === 4 ? parts[2] : '1080';
      const h = parts.length === 4 ? parts[3] : '1350';
      const inject = `${!hasWidth ? ` width="${w}"` : ''}${!hasHeight ? ` height="${h}"` : ''}`;
      openTag = openTag.replace(/<svg\b/i, `<svg${inject}`);
      svgText = svgText.replace(openTagMatch[0], openTag);
    }
  }
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  return loadImageElement(dataUrl, false);
}

async function tryLoadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  const trimmed = src.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.startsWith('data:')) {
      return await loadImageElement(trimmed, false);
    }
    const isSameOrigin = trimmed.startsWith('/') || trimmed.startsWith(window.location.origin);
    if (/\.svg(?:[?#]|$)/i.test(trimmed) && isSameOrigin) {
      return await loadSameOriginSvg(trimmed);
    }
    if (isSameOrigin) {
      return await loadImageElement(trimmed, false);
    }
    return await loadImageElement(trimmed, true);
  } catch {
    return null;
  }
}

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement): void {
  const nw = img.naturalWidth || img.width || W;
  const nh = img.naturalHeight || img.height || H;
  const imgRatio = nw / nh;
  const canvasRatio = W / H;
  let sx = 0;
  let sy = 0;
  let sw = nw;
  let sh = nh;
  if (imgRatio > canvasRatio) {
    sw = nh * canvasRatio;
    sx = (nw - sw) / 2;
  } else {
    sh = nw / canvasRatio;
    sy = (nh - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (words.join(' ').length > lines.join(' ').length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    lines[lines.length - 1] = `${last}…`;
  }
  return lines;
}

function drawSceneOverlay(
  ctx: CanvasRenderingContext2D,
  scene: ReelScene,
  index: number,
  totalScenes: number,
  business: Business,
): void {
  // Smooth vertical scrim matching ReelPlayer (no boxy hard line).
  const scrim = ctx.createLinearGradient(0, 0, 0, H);
  scrim.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  scrim.addColorStop(0.24, 'rgba(0, 0, 0, 0.10)');
  scrim.addColorStop(0.55, 'rgba(0, 0, 0, 0.08)');
  scrim.addColorStop(0.78, 'rgba(0, 0, 0, 0.55)');
  scrim.addColorStop(1, 'rgba(0, 0, 0, 0.88)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, W, H);

  const padX = 64;

  // Story progress bars.
  const barGap = 10;
  const barW = (W - padX * 2 - barGap * (totalScenes - 1)) / Math.max(1, totalScenes);
  for (let i = 0; i < totalScenes; i += 1) {
    ctx.fillStyle = i <= index ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.roundRect(padX + i * (barW + barGap), 46, barW, 8, 4);
    ctx.fill();
  }

  // Handle & location header.
  const handle = instagramHandle(business.instagram) || 'yourbrand';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 32px Inter, "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`@${handle}`, padX, 82);
  if (business.location) {
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '500 24px Inter, "Segoe UI", system-ui, sans-serif';
    ctx.fillText(business.location, padX, 122);
  }

  // Rounded frosted scene pill badge.
  const pillText = (index === 0 ? 'OPENING HOOK' : `SCENE ${index + 1}${scene.label ? ` · ${scene.label}` : ''}`).toUpperCase();
  ctx.font = '700 24px Inter, "Segoe UI", system-ui, sans-serif';
  const pillPadX = 28;
  const pillH = 54;
  const pillW = Math.min(W - padX * 2, ctx.measureText(pillText).width + pillPadX * 2);
  const pillY = 178;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.roundRect(padX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, padX + pillPadX, pillY + pillH / 2 + 1);

  // Bottom headline + voiceover subline.
  const maxTextW = W - padX * 2;
  const headlineText = (scene.onScreenText || scene.label || '').trim();
  ctx.font = '800 76px Inter, "Segoe UI", "Segoe UI Emoji", system-ui, sans-serif';
  const headlineLines = wrapText(ctx, headlineText, maxTextW, 3);
  const headlineLH = 88;

  const subText = (scene.voiceover || '').trim();
  ctx.font = '500 36px Inter, "Segoe UI", "Segoe UI Emoji", system-ui, sans-serif';
  const subLines = subText ? wrapText(ctx, subText, maxTextW, 3) : [];
  const subLH = 48;

  const bottomSafeY = H - 230;
  const subBlockH = subLines.length > 0 ? 28 + subLines.length * subLH : 0;
  const headBlockH = headlineLines.length * headlineLH;
  let y = bottomSafeY - subBlockH - headBlockH;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 76px Inter, "Segoe UI", "Segoe UI Emoji", system-ui, sans-serif';
  for (const line of headlineLines) {
    ctx.fillText(line, padX, y);
    y += headlineLH;
  }

  if (subLines.length > 0) {
    y += 26;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '500 36px Inter, "Segoe UI", "Segoe UI Emoji", system-ui, sans-serif';
    for (const line of subLines) {
      ctx.fillText(line, padX, y);
      y += subLH;
    }
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
}

/**
 * Renders a Reel scene to match ReelPlayer visually:
 * - If the image loads in the browser (data URL, same-origin SVG/image, or CORS-enabled URL),
 *   returns a single pre-rendered 1080×1920 JPEG.
 * - If a remote URL is blocked by CORS (e.g. R2 without CORS headers), returns the raw
 *   imageUrl plus a transparent PNG overlay so the API composites them in FFmpeg.
 */
export async function renderReelScene(
  scene: ReelScene,
  index: number,
  totalScenes: number,
  reel: Pick<Reel, 'coverGradient'>,
  business: Business,
  imageSrc: string | null,
): Promise<RenderedReelScene> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas renderer.');

  const loadedImg = imageSrc ? await tryLoadCanvasImage(imageSrc) : null;

  // Remote URL blocked by browser CORS -> render transparent PNG overlay and let backend fetch the background image.
  if (imageSrc && !loadedImg && /^https?:\/\//i.test(imageSrc.trim())) {
    ctx.clearRect(0, 0, W, H);
    drawSceneOverlay(ctx, scene, index, totalScenes, business);
    return {
      imageUrl: imageSrc.trim(),
      overlayUrl: canvas.toDataURL('image/png'),
      preRendered: true,
    };
  }

  ctx.fillStyle = parseCssGradient(ctx, reel.coverGradient);
  ctx.fillRect(0, 0, W, H);
  if (loadedImg) {
    drawCoverImage(ctx, loadedImg);
  }
  drawSceneOverlay(ctx, scene, index, totalScenes, business);
  return {
    imageUrl: canvas.toDataURL('image/jpeg', 0.9),
    overlayUrl: null,
    preRendered: true,
  };
}

/**
 * Renders only the text layer of a scene as a transparent 1080×1920 PNG. Used for video scenes:
 * the API draws the uploaded clip underneath it.
 */
export function renderReelSceneOverlay(scene: ReelScene, index: number, totalScenes: number, business: Business): string {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas renderer.');
  ctx.clearRect(0, 0, W, H);
  drawSceneOverlay(ctx, scene, index, totalScenes, business);
  return canvas.toDataURL('image/png');
}
