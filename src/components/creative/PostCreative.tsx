import type { CSSProperties } from 'react';
import { DESIGN_FONTS, POST_FORMATS } from '@/lib/constants';
import { cn, rgba } from '@/lib/utils';
import type { Business, PostDesign } from '@/types';

function StarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 1.6c1.1 5.7 3.2 7.8 8.9 8.9-5.7 1.1-7.8 3.2-8.9 8.9-1.1-5.7-3.2-7.8-8.9-8.9 5.7-1.1 7.8-3.2 8.9-8.9Z" />
    </svg>
  );
}

export function formatRatio(format: PostDesign['format']): number {
  return POST_FORMATS.find((item) => item.id === format)?.ratio ?? 1;
}

interface PostCreativeProps {
  design: PostDesign;
  business: Business;
  /** Simplified rendering for tiny thumbnails. */
  mini?: boolean;
  className?: string;
}

/**
 * Renders the social media creative from a design config.
 * Uses container query units, so one component looks right at any size.
 */
export function PostCreative({ design, business, mini = false, className }: PostCreativeProps) {
  const fontCss = DESIGN_FONTS.find((font) => font.id === design.font)?.css ?? DESIGN_FONTS[0].css;
  const imageSrc = design.uploadImage || design.sampleImage;
  const hasImage = Boolean(imageSrc);
  const fg = hasImage ? '#ffffff' : design.textColor;
  const soft = hasImage ? 'rgba(255,255,255,0.86)' : rgba(fg, 0.76);
  const extraSoft = hasImage ? 'rgba(255,255,255,0.68)' : rgba(fg, 0.62);
  const line = hasImage ? 'rgba(255,255,255,0.34)' : rgba(fg, 0.24);
  const inverseText = fg.toUpperCase() === '#FFFFFF' ? '#171326' : '#ffffff';
  const title = design.overlayTitle.trim() || 'Your headline goes here';
  const body = design.overlayBody.trim();
  const cta = design.overlayCta.trim();
  const handle = business.instagram || '@yourbrand';
  const isSerif = design.font !== 'sans';
  const isLandscape = design.format === '1.91:1';

  const rootStyle: CSSProperties = {
    background: design.background,
    color: fg,
    fontFamily: fontCss,
    containerType: 'inline-size',
  };

  if (design.templateId === 'showcase') {
    const sFg = design.textColor;
    const sSoft = rgba(sFg, 0.7);
    const sInverse = sFg.toUpperCase() === '#FFFFFF' ? '#171326' : '#ffffff';
    const badge = design.overlayBadge?.trim() ?? '';
    const price = design.overlayPrice?.trim() ?? '';
    const centered = design.align === 'center';
    const rightAligned = design.align === 'right';
    const textAlign = centered ? 'items-center text-center' : rightAligned ? 'items-end text-right' : 'items-start text-left';
    const rowAlign = centered ? 'justify-center' : rightAligned ? 'justify-end' : 'justify-start';

    const photoCard = (
      <div className="relative min-h-0 min-w-0 flex-1">
        <div
          className="absolute inset-0 overflow-hidden rounded-[4.2cqw] bg-white/40"
          style={{ boxShadow: `0 3cqw 9cqw ${rgba(sFg, 0.28)}` }}
        >
          {imageSrc ? (
            <img src={imageSrc} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-center text-[2.6cqw] font-bold" style={{ color: sSoft }}>
              Add your product photo
            </div>
          )}
        </div>
        {badge && (
          <span
            className={cn(
              'absolute z-10 max-w-[70%] rotate-[7deg] rounded-full font-extrabold uppercase leading-none tracking-[0.04em]',
              isLandscape ? '-right-[1.2cqw] -top-[1.6cqw] px-[2.4cqw] py-[1.4cqw] text-[2.1cqw]' : '-right-[2cqw] -top-[2.4cqw] px-[4cqw] py-[2.3cqw] text-[3.4cqw]',
            )}
            style={{ backgroundColor: sFg, color: sInverse, boxShadow: `0 1.2cqw 3cqw ${rgba(sFg, 0.35)}` }}
          >
            <span className="line-clamp-1">{badge}</span>
          </span>
        )}
      </div>
    );

    const textBlock = (
      <div className={cn('flex shrink-0 flex-col', isLandscape ? 'w-[46%] justify-center gap-[2.2cqw]' : 'gap-[2.2cqw]', textAlign)}>
        <h2
          className={cn(
            'w-full',
            isLandscape ? 'line-clamp-4 text-[5.6cqw] leading-[1.04]' : 'line-clamp-2 text-[8.2cqw] leading-[1.03]',
            design.font === 'sans' ? 'font-extrabold tracking-[-0.04em]' : 'font-normal tracking-[-0.015em]',
          )}
        >
          {title}
        </h2>
        {(price || cta) && (
          <div className={cn('flex w-full flex-wrap items-center gap-x-[3cqw] gap-y-[1.6cqw]', rowAlign)}>
            {price && (
              <span className={cn('font-extrabold tracking-[-0.02em]', isLandscape ? 'text-[4.4cqw]' : 'text-[6.4cqw]')}>{price}</span>
            )}
            {cta && (
              <span
                className={cn(
                  'inline-flex max-w-full items-center rounded-full font-bold leading-tight',
                  isLandscape ? 'px-[3cqw] py-[1.5cqw] text-[1.9cqw]' : 'px-[4.2cqw] py-[2.1cqw] text-[2.6cqw]',
                )}
                style={{ backgroundColor: sFg, color: sInverse }}
              >
                <span className="line-clamp-1">{cta}</span>
              </span>
            )}
          </div>
        )}
      </div>
    );

    return (
      <div className={cn('relative h-full w-full overflow-hidden', className)} style={{ ...rootStyle, color: sFg }}>
        <div className="absolute -right-[16cqw] -top-[16cqw] h-[64cqw] w-[64cqw] rounded-full" style={{ background: rgba(sFg, 0.09) }} />
        <div className="absolute -bottom-[18cqw] -left-[12cqw] h-[48cqw] w-[48cqw] rounded-full border-[2.4cqw]" style={{ borderColor: rgba(sFg, 0.1) }} />
        <div className={cn('relative z-10 flex h-full w-full flex-col', isLandscape ? 'gap-[2.4cqw] p-[4.6cqw]' : 'gap-[3.4cqw] p-[6.6cqw]')}>
          <div className="flex items-center gap-[1.5cqw] font-bold uppercase tracking-[0.22em]" style={{ color: sSoft, fontSize: isLandscape ? '1.6cqw' : '2.1cqw' }}>
            <span className="h-[1.7cqw] w-[1.7cqw] shrink-0 rounded-full" style={{ backgroundColor: sFg }} />
            <span className="line-clamp-1">{business.name}</span>
          </div>
          {isLandscape ? (
            <div className="flex min-h-0 flex-1 items-stretch gap-[4cqw]">
              {textBlock}
              {photoCard}
            </div>
          ) : (
            <>
              {photoCard}
              {textBlock}
            </>
          )}
        </div>
      </div>
    );
  }

  if (mini) {
    return (
      <div className={cn('relative h-full w-full overflow-hidden', className)} style={rootStyle}>
        {imageSrc && <img src={imageSrc} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        {imageSrc && (
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(180deg, rgba(7,6,20,0.10) 0%, rgba(7,6,20,0.10) 35%, rgba(7,6,20,0.72) 100%)' }}
          />
        )}
        {!imageSrc && (
          <>
            <div
              className="absolute -right-[12cqw] -top-[12cqw] h-[58cqw] w-[58cqw] rounded-full"
              style={{ background: rgba(fg, 0.1) }}
            />
            <div
              className="absolute -bottom-[16cqw] -left-[10cqw] h-[42cqw] w-[42cqw] rounded-full border-[2cqw]"
              style={{ borderColor: rgba(fg, 0.14) }}
            />
          </>
        )}
        <div className="relative z-10 flex h-full w-full items-center justify-center p-[8cqw] text-center">
          <span
            className={cn('line-clamp-2', isSerif ? 'font-normal' : 'font-extrabold tracking-[-0.04em]')}
            style={{ color: fg, fontSize: '14.5cqw', lineHeight: 1.04 }}
          >
            {title}
          </span>
        </div>
      </div>
    );
  }

  const f = isLandscape
    ? {
        pad: 'p-[6.6cqw]',
        padFrame: 'p-[10.2cqw]',
        eyebrow: 'text-[1.85cqw]',
        hero: 'text-[7cqw] leading-[1.04]',
        heroTight: 'text-[9cqw] leading-[0.96]',
        heroSerif: 'text-[10.6cqw] leading-[0.98]',
        body: 'text-[2.7cqw] leading-[1.5]',
        cta: 'text-[2.05cqw]',
        meta: 'text-[1.65cqw]',
        gap: 'gap-[2.1cqw]',
      }
    : {
        pad: 'p-[7.8cqw]',
        padFrame: 'p-[12.5cqw]',
        eyebrow: 'text-[2.05cqw]',
        hero: 'text-[10.2cqw] leading-[1.02]',
        heroTight: 'text-[13.2cqw] leading-[0.95]',
        heroSerif: 'text-[15.2cqw] leading-[0.98]',
        body: 'text-[3.25cqw] leading-[1.55]',
        cta: 'text-[2.4cqw]',
        meta: 'text-[1.95cqw]',
        gap: 'gap-[2.6cqw]',
      };

  const headingFont = isSerif ? 'font-normal tracking-[-0.015em]' : 'font-extrabold tracking-[-0.045em]';
  const align =
    design.align === 'center' ? 'items-center text-center' : design.align === 'right' ? 'items-end text-right' : 'items-start text-left';

  const eyebrow = (
    <div className={cn('flex max-w-full items-center gap-[1.5cqw] font-bold uppercase tracking-[0.22em]', f.eyebrow)} style={{ color: soft }}>
      <span className="h-[1.7cqw] w-[1.7cqw] shrink-0 rounded-full" style={{ backgroundColor: fg }} />
      <span className="line-clamp-1">{business.name}</span>
    </div>
  );

  const metaRow = (left: string, right: string) => (
    <div
      className={cn('flex w-full items-center justify-between gap-[3cqw] font-bold uppercase tracking-[0.18em]', f.meta)}
      style={{ color: extraSoft }}
    >
      <span className="line-clamp-1">{left}</span>
      <span className="shrink-0">{right}</span>
    </div>
  );

  const ctaPill = cta ? (
    <span
      className={cn('mt-[1cqw] inline-flex max-w-full items-center justify-center rounded-full px-[4cqw] py-[2cqw] font-bold leading-tight', f.cta)}
      style={{ backgroundColor: fg, color: inverseText }}
    >
      <span className="line-clamp-1">{cta}</span>
    </span>
  ) : null;

  const imageOverlay =
    design.templateId === 'overlay'
      ? 'linear-gradient(180deg, rgba(7,6,20,0.22) 0%, rgba(7,6,20,0.10) 30%, rgba(7,6,20,0.24) 52%, rgba(7,6,20,0.86) 100%)'
      : design.templateId === 'split'
        ? 'linear-gradient(100deg, rgba(7,6,20,0.88) 0%, rgba(7,6,20,0.68) 48%, rgba(7,6,20,0.2) 100%)'
        : 'linear-gradient(180deg, rgba(7,6,20,0.30) 0%, rgba(7,6,20,0.14) 36%, rgba(7,6,20,0.82) 100%)';

  const imageLayer = imageSrc && (
    <>
      <img src={imageSrc} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      <div className="absolute inset-0" style={{ background: imageOverlay }} />
    </>
  );

  if (design.templateId === 'bold') {
    return (
      <div className={cn('relative h-full w-full overflow-hidden', className)} style={rootStyle}>
        {imageLayer}
        {!hasImage && (
          <>
            <div
              className="absolute -right-[13cqw] -top-[11cqw] h-[56cqw] w-[56cqw] rounded-full border-[2.6cqw]"
              style={{ borderColor: rgba(fg, 0.13) }}
            />
            <div className="absolute right-[6cqw] top-[6cqw] h-[12cqw] w-[12cqw] rotate-12" style={{ background: rgba(fg, 0.12) }} />
            <div className="absolute -bottom-[10cqw] left-[18cqw] h-[3cqw] w-[46cqw] rounded-full" style={{ background: rgba(fg, 0.1) }} />
          </>
        )}
        <div className={cn('relative z-10 flex h-full w-full flex-col justify-between', f.pad, align)}>
          <div className="flex w-full items-start justify-between gap-[2cqw]">
            {eyebrow}
            <StarMark className={cn('shrink-0', isLandscape ? 'h-[4.4cqw] w-[4.4cqw]' : 'h-[5.4cqw] w-[5.4cqw]')} />
          </div>
          <div className={cn('flex w-full flex-col', f.gap, align)}>
            <span className={cn('block h-[1.2cqw] w-[15cqw] rounded-full', align === 'items-center text-center' ? 'self-center' : align === 'items-end text-right' ? 'self-end' : 'self-start')} style={{ backgroundColor: fg }} />
            <h2 className={cn('line-clamp-4 w-full', f.heroTight, headingFont)}>{title}</h2>
            {body && <p className={cn('line-clamp-3 max-w-[90%] font-medium', f.body)} style={{ color: soft }}>{body}</p>}
            {ctaPill}
          </div>
          {metaRow(handle, business.location.split(',')[0] || 'Made with care')}
        </div>
      </div>
    );
  }

  if (design.templateId === 'editorial') {
    return (
      <div className={cn('relative h-full w-full overflow-hidden', className)} style={rootStyle}>
        {imageLayer}
        {!hasImage && (
          <>
            <div
              className="absolute -right-[20cqw] top-[14cqw] h-[74cqw] w-[74cqw] rounded-full border border-current"
              style={{ color: rgba(fg, 0.12) }}
            />
            <div className="absolute left-[7.8cqw] top-[19cqw] h-[18cqw] w-[0.5cqw]" style={{ background: rgba(fg, 0.3) }} />
            <div
              className="absolute bottom-[16cqw] right-[7.8cqw] h-[26cqw] w-[26cqw] rounded-full"
              style={{ background: rgba(fg, 0.07) }}
            />
          </>
        )}
        <div className={cn('relative z-10 flex h-full w-full flex-col justify-between', f.pad, align)}>
          <div className="w-full">
            <div className={cn('flex w-full items-center justify-between gap-[3cqw] font-bold uppercase tracking-[0.24em]', f.eyebrow)} style={{ color: soft }}>
              <span className="line-clamp-1">{business.name}</span>
              <span className="shrink-0">The Edit</span>
            </div>
            <div className="mt-[2.4cqw] h-[0.28cqw] w-full" style={{ backgroundColor: line }} />
          </div>
          <div className={cn('flex w-full flex-col', f.gap, align)}>
            <StarMark className={cn('mb-[0.6cqw]', isLandscape ? 'h-[5cqw] w-[5cqw]' : 'h-[6.2cqw] w-[6.2cqw]')} />
            <h2 className={cn('line-clamp-4 w-full', f.heroSerif, headingFont)}>{title}</h2>
            {body && (
              <p className={cn('line-clamp-3 max-w-[88%]', f.body, isSerif ? 'italic' : 'font-medium')} style={{ color: soft }}>
                {body}
              </p>
            )}
            {cta && (
              <span
                className={cn('mt-[0.8cqw] inline-flex max-w-full items-center gap-[1.6cqw] border-b pb-[0.8cqw] font-bold uppercase tracking-[0.16em]', f.cta)}
                style={{ borderColor: fg }}
              >
                <span className="line-clamp-1">{cta}</span>
                <span aria-hidden="true">→</span>
              </span>
            )}
          </div>
          {metaRow(handle, 'Save & share')}
        </div>
      </div>
    );
  }

  if (design.templateId === 'frame') {
    return (
      <div className={cn('relative h-full w-full overflow-hidden', className)} style={rootStyle}>
        {imageLayer}
        {!hasImage && (
          <>
            <div
              className="absolute -left-[18cqw] -top-[18cqw] h-[52cqw] w-[52cqw] rounded-full"
              style={{ background: rgba(fg, 0.06) }}
            />
            <div
              className="absolute -bottom-[20cqw] -right-[16cqw] h-[58cqw] w-[58cqw] rounded-full"
              style={{ background: rgba(fg, 0.07) }}
            />
          </>
        )}
        <div
          className={cn('absolute rounded-[3.4cqw] border', isLandscape ? 'inset-[3.4cqw]' : 'inset-[4.6cqw]')}
          style={{ borderColor: line, borderWidth: 'max(1px, 0.28cqw)' }}
        />
        <div className={cn('relative z-10 flex h-full w-full flex-col justify-between', f.padFrame, 'items-center text-center')}>
          <div className="flex flex-col items-center gap-[1.8cqw]">
            {eyebrow}
            <StarMark className={cn(isLandscape ? 'h-[3.6cqw] w-[3.6cqw]' : 'h-[4.4cqw] w-[4.4cqw]')} />
          </div>
          <div className={cn('flex w-full flex-col items-center', f.gap)}>
            <h2 className={cn('line-clamp-4 w-full', f.hero, headingFont)}>{title}</h2>
            {body && <p className={cn('line-clamp-3 max-w-[94%] font-medium', f.body)} style={{ color: soft }}>{body}</p>}
            {ctaPill}
          </div>
          <div className={cn('flex flex-col items-center gap-[1.2cqw] font-bold uppercase tracking-[0.2em]', f.meta)} style={{ color: extraSoft }}>
            <span className="line-clamp-1">{handle}</span>
            <span className="h-[0.3cqw] w-[8cqw]" style={{ backgroundColor: line }} />
          </div>
        </div>
      </div>
    );
  }

  if (design.templateId === 'split') {
    return (
      <div className={cn('relative h-full w-full overflow-hidden', className)} style={rootStyle}>
        {imageLayer}
        {!hasImage && (
          <>
            <div
              className="absolute -right-[20cqw] top-1/2 aspect-square w-[64cqw] -translate-y-1/2 rounded-full border-[2.4cqw]"
              style={{ borderColor: rgba(fg, 0.14) }}
            />
            <div
              className="absolute -right-[6cqw] top-1/2 aspect-square w-[34cqw] -translate-y-1/2 rounded-full"
              style={{ background: rgba(fg, 0.09) }}
            />
            <div className="absolute left-[7.8cqw] top-[19cqw] h-[0.35cqw] w-[16cqw]" style={{ background: rgba(fg, 0.36) }} />
          </>
        )}
        <div className={cn('relative z-10 flex h-full w-full flex-col justify-between', f.pad, align)}>
          <div className="w-full">{eyebrow}</div>
          <div className={cn('flex w-[92%] flex-col', f.gap, align)}>
            <h2 className={cn('line-clamp-4 w-full', f.hero, headingFont)}>{title}</h2>
            {body && <p className={cn('line-clamp-3 max-w-[84%] font-medium', f.body)} style={{ color: soft }}>{body}</p>}
            {cta && (
              <span
                className={cn('mt-[0.8cqw] inline-flex max-w-full items-center gap-[1.6cqw] font-bold', f.cta)}
              >
                <span className="line-clamp-1">{cta}</span>
                <span aria-hidden="true">→</span>
              </span>
            )}
          </div>
          {metaRow(handle, 'Swipe-worthy')}
        </div>
      </div>
    );
  }

  if (design.templateId === 'overlay') {
    return (
      <div className={cn('relative h-full w-full overflow-hidden', className)} style={rootStyle}>
        {imageLayer}
        {!hasImage && (
          <>
            <div
              className="absolute -right-[18cqw] -top-[14cqw] h-[68cqw] w-[68cqw] rounded-full"
              style={{ background: rgba(fg, 0.08) }}
            />
            <div
              className="absolute -left-[12cqw] top-[24cqw] h-[40cqw] w-[40cqw] rounded-full border-[1.6cqw]"
              style={{ borderColor: rgba(fg, 0.1) }}
            />
            <div
              className="absolute inset-x-0 bottom-0 h-[48%]"
              style={{ background: `linear-gradient(180deg, transparent 0%, ${rgba(fg, 0.06)} 100%)` }}
            />
          </>
        )}
        <div className={cn('relative z-10 flex h-full w-full flex-col justify-between', f.pad, align)}>
          <div className="flex w-full items-center justify-between gap-[3cqw]">
            {eyebrow}
            <span className={cn('shrink-0 font-bold uppercase tracking-[0.18em]', f.meta)} style={{ color: extraSoft }}>
              {handle}
            </span>
          </div>
          <div className={cn('flex w-full flex-col', f.gap, align)}>
            <h2 className={cn('line-clamp-4 w-full', f.hero, headingFont)}>{title}</h2>
            {body && <p className={cn('line-clamp-3 max-w-[90%] font-medium', f.body)} style={{ color: soft }}>{body}</p>}
            {ctaPill}
          </div>
        </div>
      </div>
    );
  }

  // minimal (default)
  return (
    <div className={cn('relative h-full w-full overflow-hidden', className)} style={rootStyle}>
      {imageLayer}
      {!hasImage && (
        <>
          <div
            className="absolute -right-[13cqw] -top-[11cqw] h-[54cqw] w-[54cqw] rounded-full"
            style={{ background: rgba(fg, 0.07) }}
          />
          <div
            className="absolute -bottom-[12cqw] -left-[9cqw] h-[36cqw] w-[36cqw] rounded-full border-[1.4cqw]"
            style={{ borderColor: rgba(fg, 0.1) }}
          />
          <StarMark className="absolute right-[7.8cqw] top-[17cqw] h-[6cqw] w-[6cqw] opacity-70" />
        </>
      )}
      <div className={cn('relative z-10 flex h-full w-full flex-col justify-between', f.pad, align)}>
        {eyebrow}
        <div className={cn('flex w-full flex-col', f.gap, align)}>
          <h2 className={cn('line-clamp-4 w-full', f.hero, headingFont)}>{title}</h2>
          {body && <p className={cn('line-clamp-3 max-w-[86%] font-medium', f.body)} style={{ color: soft }}>{body}</p>}
          {cta && (
            <span
              className={cn('mt-[1.2cqw] inline-flex max-w-full items-center rounded-full border px-[3.8cqw] py-[1.9cqw] font-bold leading-tight', f.cta)}
              style={{ borderColor: fg, color: fg }}
            >
              <span className="line-clamp-1">{cta}</span>
            </span>
          )}
        </div>
        {metaRow(handle, design.format)}
      </div>
    </div>
  );
}
