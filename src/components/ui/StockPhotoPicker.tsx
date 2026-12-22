import { useEffect, useState, type FormEvent } from 'react';
import { Image as ImageIcon, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { errorMessage } from '@/lib/utils';
import { readApiSession } from '@/services/authService';
import { searchStockMedia, type StockMediaItem } from '@/services/stockMediaApi';
import { useAppStore } from '@/store/useAppStore';

export interface StockPhotoPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (item: StockMediaItem) => void;
  initialQuery?: string;
  title?: string;
}

export function StockPhotoPicker({
  open,
  onClose,
  onSelect,
  initialQuery = 'fashion cotton textile',
  title = 'Search stock photos',
}: StockPhotoPickerProps) {
  const authMode = useAppStore((state) => state.authMode);
  const apiMode = authMode === 'api';

  const [query, setQuery] = useState(initialQuery);
  const [items, setItems] = useState<StockMediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);

  const runSearch = async (rawQuery: string, targetPage: number, append: boolean) => {
    const clean = rawQuery.trim();
    if (!apiMode) {
      setError('Sign in with the Luma API server to search Pixabay/Pexels stock photos.');
      return;
    }
    if (clean.length < 2) {
      setError('Type at least 2 characters to search.');
      return;
    }
    const session = readApiSession();
    if (!session) {
      setError('Your session has ended. Sign in again.');
      return;
    }
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');
    try {
      const res = await searchStockMedia(session.token, clean, 'all', targetPage, 12);
      setItems((prev) => (append ? [...prev, ...res.items] : res.items));
      setPage(res.page);
      setTotal(res.total);
      setSearched(true);
    } catch (err) {
      setError(errorMessage(err) || 'Could not search stock photos.');
      if (!append) setItems([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const defaultQ = initialQuery.trim() || 'minimal product studio';
    setQuery(defaultQ);
    if (apiMode) {
      void runSearch(defaultQ, 1, false);
    } else {
      setError('Sign in with the Luma API server to search Pixabay/Pexels stock photos.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runSearch(query, 1, false);
  };

  const canLoadMore = items.length < total && items.length > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description="Powered by Pixabay & Pexels through the Luma API."
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="e.g. cotton kurta, jaipur textile, minimal studio…"
              className="input h-10 pl-10"
              aria-label="Search stock photos"
              maxLength={100}
            />
          </div>
          <Button type="submit" loading={loading} disabled={!apiMode}>
            {!loading && <Search className="h-4 w-4" aria-hidden="true" />}
            Search
          </Button>
        </form>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="aspect-square animate-pulse rounded-xl bg-ink/[0.06]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-4 py-12 text-center">
            <ImageIcon className="h-7 w-7 text-muted" aria-hidden="true" />
            <p className="mt-2 text-sm font-bold text-ink">
              {searched ? 'No stock photos found' : 'Search for a photo'}
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted">
              {searched ? 'Try another keyword like "fashion", "fabric", "flowers", or "coffee".' : 'Enter a keyword above to browse free stock photos.'}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {items.map((item) => (
                <button
                  key={`${item.source}-${item.id}`}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-surface2 text-left transition hover:border-brand-400 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25"
                  title={`Use photo by ${item.photographer || item.source}`}
                >
                  <img
                    src={item.thumbnailUrl || item.url}
                    alt={item.alt || 'Stock photo'}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-white backdrop-blur-sm">
                    {item.source}
                  </span>
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    <span className="block truncate text-[10.5px] font-semibold text-white">
                      {item.photographer || 'Select photo'}
                    </span>
                  </span>
                </button>
              ))}
            </div>

            {canLoadMore && (
              <div className="flex justify-center pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void runSearch(query, page + 1, true)}
                  loading={loadingMore}
                >
                  Load more ({items.length} of {total})
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
