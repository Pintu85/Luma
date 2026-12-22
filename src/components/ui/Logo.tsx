import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-gradient-to-br from-brand-400 via-brand-600 to-brand-800 text-white shadow-glow',
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-white/20 blur-[2px]" />
      <Sparkles style={{ width: size * 0.52, height: size * 0.52 }} strokeWidth={2.2} />
    </span>
  );
}

export function Logo({
  compact = false,
  inverted = false,
  className,
}: {
  compact?: boolean;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark size={36} />
      {!compact && (
        <div className="leading-none">
          <div className={cn('text-[20px] font-extrabold tracking-[-0.04em]', inverted ? 'text-white' : 'text-ink')}>
            luma<span className="text-brand-500">.</span>
          </div>
          <div
            className={cn(
              'mt-1 text-[9px] font-bold uppercase tracking-[0.2em]',
              inverted ? 'text-white/55' : 'text-muted',
            )}
          >
            Social Studio
          </div>
        </div>
      )}
    </div>
  );
}
