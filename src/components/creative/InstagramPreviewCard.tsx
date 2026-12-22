import { Bookmark, Heart, MessageCircle, MoreHorizontal, Send } from 'lucide-react';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { PostCreative, formatRatio } from '@/components/creative/PostCreative';
import { cn } from '@/lib/utils';
import type { Business, PostDesign } from '@/types';

export interface InstagramPreviewCardProps {
  business: Business;
  design: PostDesign;
  caption: string;
  hashtags: string[];
  timestampLabel?: string;
  likes?: number;
  className?: string;
}

export function InstagramPreviewCard({
  business,
  design,
  caption,
  hashtags,
  timestampLabel = 'Just now',
  likes = 1284,
  className,
}: InstagramPreviewCardProps) {
  const handle = business.instagram || '@yourbrand';
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-line bg-surface shadow-soft', className)}>
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <BusinessAvatar business={business} size="sm" />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[13px] font-bold text-ink">{business.name}</div>
          <div className="truncate text-[11px] text-muted">
            {handle} · {business.location}
          </div>
        </div>
        <MoreHorizontal className="h-4.5 w-4.5 shrink-0 text-muted" style={{ width: 18, height: 18 }} aria-hidden="true" />
      </div>

      <div className="relative w-full overflow-hidden bg-surface2" style={{ aspectRatio: formatRatio(design.format) }}>
        <PostCreative design={design} business={business} />
      </div>

      <div className="px-3.5 pb-3.5 pt-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3.5 text-ink" aria-hidden="true">
            <Heart className="h-[21px] w-[21px] fill-rose-500 text-rose-500" />
            <MessageCircle className="h-[21px] w-[21px]" />
            <Send className="h-[21px] w-[21px]" />
          </div>
          <Bookmark className="h-[21px] w-[21px] text-ink" aria-hidden="true" />
        </div>
        <p className="mt-2.5 text-[13px] font-bold text-ink">
          {likes.toLocaleString('en-IN')} likes
        </p>
        <p className="mt-1 whitespace-pre-line break-words text-[13px] leading-relaxed text-ink">
          <span className="mr-1.5 font-bold">{handle}</span>
          {caption || 'Your caption will appear here after you generate copy with AI.'}
        </p>
        {hashtags.length > 0 && (
          <p className="mt-1.5 break-words text-[12.5px] font-medium leading-relaxed text-brand-600 dark:text-brand-300">
            {hashtags.map((tag) => (tag.startsWith('#') ? tag : `#${tag}`)).join(' ')}
          </p>
        )}
        <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{timestampLabel}</p>
      </div>
    </div>
  );
}
