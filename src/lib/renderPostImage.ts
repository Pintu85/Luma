import type { Business, PostDesign } from '@/types';

const DIMENSIONS: Record<PostDesign['format'], { width: number; height: number }> = {
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '1.91:1': { width: 1080, height: 566 },
};

function parseBackground(ctx: CanvasRenderingContext2D, bg: string, w: number, h: number): string | CanvasGradient {
  const trimmed = bg.trim();
  const gradMatch = /^linear-gradient\(\s*([+-]?\d+(?:\.\d+)?)deg\s*,(.+)\)$/i.exec(trimmed);
  if (gradMatch) {
    const angleDeg = Number(gradMatch[1]);
    const stopsRaw = gradMatch[2].split(/,(?![^(]*\))/);
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const cx = w / 2;
    const cy = h / 2;
    const len = (Math.abs(Math.sin(rad)) * h + Math.abs(Math.cos(rad)) * w) / 2;
    const x0 = cx - Math.cos(rad) * len;
    const y0 = cy - Math.sin(rad) * len;
    const x1 = cx + Math.cos(rad) * len;
    const y1 = cy + Math.sin(rad) * len;
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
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
  return trimmed || '#e8f0e4';
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (words.join(' ').length > lines.join(' ').length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    lines[lines.length - 1] = `${last}…`;
  }
  return lines;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for rendering.'));
    img.src = src;
  });
}

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number): void {
  const imgRatio = img.width / img.height;
  const canvasRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > canvasRatio) {
    sw = img.height * canvasRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / canvasRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
}

/**
 * Renders the PostCreator design (template gradient/photo + brand + headline + body + CTA)
 * into a 1080px-wide JPEG data URL ready for Cloudflare R2 upload & Instagram publishing.
 */
export async function renderPostDesignToJpeg(design: PostDesign, business: Business): Promise<string> {
  const { width: w, height: h } = DIMENSIONS[design.format] ?? DIMENSIONS['4:5'];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas renderer.');

  // Background fill (gradient or solid).
  ctx.fillStyle = parseBackground(ctx, design.background, w, h);
  ctx.fillRect(0, 0, w, h);

  const imageSrc = design.uploadImage?.trim() || '';
  const hasPhoto = Boolean(imageSrc);
  if (hasPhoto) {
    const img = await loadImageElement(imageSrc);
    drawCoverImage(ctx, img, w, h);
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, 'rgba(7, 6, 20, 0.25)');
    scrim.addColorStop(0.45, 'rgba(7, 6, 20, 0.35)');
    scrim.addColorStop(1, 'rgba(7, 6, 20, 0.78)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Subtle decorative circle matching PostCreative style.
    ctx.save();
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = design.textColor || '#171326';
    ctx.beginPath();
    ctx.arc(w * 0.88, h * 0.14, w * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const fg = hasPhoto ? '#ffffff' : design.textColor || '#171326';
  const isLandscape = design.format === '1.91:1';
  const padX = Math.round(w * 0.08);
  const padY = Math.round(h * (isLandscape ? 0.1 : 0.075));
  const maxTextWidth = w - padX * 2;
  const textAlign: CanvasTextAlign = design.align === 'center' ? 'center' : design.align === 'right' ? 'right' : 'left';
  const anchorX = design.align === 'center' ? w / 2 : design.align === 'right' ? w - padX : padX;
  const fontFamily =
    design.font !== 'sans'
      ? 'Georgia, "Times New Roman", serif'
      : 'Inter, "Segoe UI", system-ui, sans-serif';

  ctx.textAlign = textAlign;
  ctx.textBaseline = 'top';

  // Eyebrow (brand name).
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = fg;
  ctx.font = `700 ${Math.round(w * 0.022)}px Inter, "Segoe UI", system-ui, sans-serif`;
  const eyebrowText = (business.name || 'LUMA').toUpperCase();
  ctx.fillText(eyebrowText, anchorX, padY);
  ctx.restore();

  // Headline.
  const headlineSize = Math.round(w * (isLandscape ? 0.068 : 0.092));
  const headlineLineH = headlineSize * 1.08;
  ctx.fillStyle = fg;
  ctx.font = `${design.font === 'sans' ? '800' : '400'} ${headlineSize}px ${fontFamily}`;
  const headlineLines = wrapText(ctx, design.overlayTitle.trim() || 'Your headline goes here', maxTextWidth, isLandscape ? 2 : 4);

  // Body.
  const bodySize = Math.round(w * (isLandscape ? 0.027 : 0.032));
  const bodyLineH = bodySize * 1.48;
  ctx.font = `400 ${bodySize}px Inter, "Segoe UI", system-ui, sans-serif`;
  const bodyLines = design.overlayBody.trim() ? wrapText(ctx, design.overlayBody.trim(), maxTextWidth, isLandscape ? 2 : 4) : [];

  // CTA.
  const ctaText = design.overlayCta.trim();
  const blockH =
    headlineLines.length * headlineLineH +
    (bodyLines.length > 0 ? Math.round(h * 0.028) + bodyLines.length * bodyLineH : 0) +
    (ctaText ? Math.round(h * 0.04) + Math.round(w * 0.062) : 0);

  let y = Math.max(padY + Math.round(h * 0.09), (h - blockH) / 2);

  // Draw headline lines.
  ctx.fillStyle = fg;
  ctx.font = `${design.font === 'sans' ? '800' : '400'} ${headlineSize}px ${fontFamily}`;
  for (const line of headlineLines) {
    ctx.fillText(line, anchorX, y);
    y += headlineLineH;
  }

  // Draw body lines.
  if (bodyLines.length > 0) {
    y += Math.round(h * 0.026);
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.font = `400 ${bodySize}px Inter, "Segoe UI", system-ui, sans-serif`;
    for (const line of bodyLines) {
      ctx.fillText(line, anchorX, y);
      y += bodyLineH;
    }
    ctx.restore();
  }

  // Draw pill CTA button.
  if (ctaText) {
    y += Math.round(h * 0.038);
    ctx.font = `700 ${Math.round(w * 0.024)}px Inter, "Segoe UI", system-ui, sans-serif`;
    const btnPadX = Math.round(w * 0.038);
    const btnH = Math.round(w * 0.062);
    const btnW = Math.min(maxTextWidth, ctx.measureText(ctaText).width + btnPadX * 2);
    const btnX = design.align === 'center' ? (w - btnW) / 2 : design.align === 'right' ? w - padX - btnW : padX;
    const r = btnH / 2;
    ctx.save();
    ctx.strokeStyle = fg;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(btnX, y, btnW, btnH, r);
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ctaText, btnX + btnW / 2, y + btnH / 2 + 1);
    ctx.restore();
  }

  // Footer handle.
  if (business.instagram) {
    ctx.save();
    ctx.globalAlpha = 0.68;
    ctx.fillStyle = fg;
    ctx.textAlign = textAlign;
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${Math.round(w * 0.02)}px Inter, "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(business.instagram, anchorX, h - Math.round(h * 0.045));
    ctx.restore();
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}
