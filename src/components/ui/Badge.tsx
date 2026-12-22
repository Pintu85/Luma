import { Film, Image as ImageIcon } from 'lucide-react';
import { STATUS_META } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { ContentKind, ContentStatus } from '@/types';

export function StatusBadge({ status, className }: { status: ContentStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold leading-none',
        meta.className,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function TypeBadge({
  kind,
  className,
  withLabel = true,
}: {
  kind: ContentKind;
  className?: string;
  withLabel?: boolean;
}) {
  const Icon = kind === 'post' ? ImageIcon : Film;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-ink/[0.06] px-2.5 py-1 text-[11px] font-bold leading-none text-ink/80 backdrop-blur-sm dark:bg-white/10 dark:text-white/85',
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {withLabel ? (kind === 'post' ? 'Post' : 'Reel') : <span className="sr-only">{kind}</span>}
    </span>
  );
}
