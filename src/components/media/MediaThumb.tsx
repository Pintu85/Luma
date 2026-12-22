import { useState } from 'react';
import { Film, ImageOff, Palette, Sparkles } from 'lucide-react';
import type { MediaAsset } from '@/services/mediaLibraryApi';
import { cn } from '@/lib/utils';

/** A small preview of a library file. Videos show their first frame; a missing link shows an icon. */
export function MediaThumb({ asset, className, onExpired }: { asset: MediaAsset; className?: string; onExpired?: () => void }) {
  const [failed, setFailed] = useState(false);
  const url = asset.previewUrl;
  const fail = () => {
    setFailed(true);
    if (asset.previewExpiresAtUtc && new Date(asset.previewExpiresAtUtc).getTime() < Date.now()) onExpired?.();
  };

  return (
    <div className={cn('relative overflow-hidden bg-surface2', className)}>
      {!url || failed ? (
        <div className="flex h-full w-full items-center justify-center text-muted">
          <ImageOff className="h-6 w-6" aria-hidden="true" />
        </div>
      ) : asset.mediaType === 'video' ? (
        <video src={`${url}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" onError={fail} />
      ) : (
        <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" onError={fail} />
      )}
      {asset.mediaType === 'video' && (
        <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/60 p-1 text-white"><Film className="h-3 w-3" aria-hidden="true" /></span>
      )}
      {asset.kind === 'design' && (
        <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/60 p-1 text-white"><Palette className="h-3 w-3" aria-hidden="true" /></span>
      )}
      {asset.source === 'ai_generated' && (
        <span className="absolute right-1.5 top-1.5 rounded-md bg-black/60 p-1 text-white" title="AI generated"><Sparkles className="h-3 w-3" aria-hidden="true" /></span>
      )}
    </div>
  );
}
