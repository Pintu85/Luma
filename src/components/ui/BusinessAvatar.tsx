import { cn, initials, rgba, safeColor } from '@/lib/utils';
import type { Business } from '@/types';

const SIZES = {
  xs: 'h-7 w-7 text-[10px] rounded-lg',
  sm: 'h-9 w-9 text-[12px] rounded-xl',
  md: 'h-11 w-11 text-sm rounded-xl',
  lg: 'h-16 w-16 text-lg rounded-2xl',
  xl: 'h-20 w-20 text-2xl rounded-[22px]',
} as const;

export type AvatarSize = keyof typeof SIZES;

export function BusinessAvatar({
  business,
  size = 'md',
  className,
}: {
  business: Pick<Business, 'name' | 'brandColors' | 'logoUrl'>;
  size?: AvatarSize;
  className?: string;
}) {
  const first = safeColor(business.brandColors?.[0] ?? '#6d4aff', '#6d4aff');
  const second = safeColor(business.brandColors?.[1] ?? '#c7b8ff', '#b9a5ff');
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden font-extrabold tracking-tight text-white ring-1 ring-black/[0.06]',
        SIZES[size],
        className,
      )}
      style={{
        backgroundImage: `linear-gradient(135deg, ${first} 0%, ${second} 100%)`,
        textShadow: `0 1px 2px ${rgba('#000000', 0.18)}`,
      }}
      aria-hidden="true"
    >
      {business.logoUrl ? (
        <img src={business.logoUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        initials(business.name)
      )}
    </span>
  );
}
