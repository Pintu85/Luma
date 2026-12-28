import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, Copy, Download, FolderOpen, ImagePlus, Loader2, Palette, PenLine, RefreshCw, Shuffle, Sparkles, Trash2, Type, Wand2, X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { MediaPicker } from '@/components/media/MediaPicker';
import type { MediaAsset } from '@/services/mediaLibraryApi';
import { useAppStore } from '@/store/useAppStore';
import { readApiSession } from '@/services/authService';
import { ApiError } from '@/services/apiClient';
import { fetchProducts } from '@/services/productApi';
import { generatePostCopyApi } from '@/services/aiApi';
import {
  creativeStudioLink, deleteGeneratedImage, editImage, generateImage, generateVariation, getImageStudioStatus, listImageHistory, ratioCss,
} from '@/services/imageStudioApi';
import type { GeneratedImage, ImageRatio, ImageStudioStatus } from '@/services/imageStudioApi';
import { cn } from '@/lib/utils';
import type { GeneratedPostCopy, Objective, Offering, Product, Tone } from '@/types';

type Busy = null | 'generate' | 'variation' | 'edit';

const RATIO_HINTS: Record<string, string> = { '1:1': 'Feed', '4:5': 'Portrait feed', '9:16': 'Story / Reel', '16:9': 'Banner' };

function errorText(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    // A 400 without a message is a request the server could not read (for example a stale id): say so plainly.
    if (err.status === 400 && (!err.data || typeof err.data.message !== 'string')) return 'Some settings could not be read. Refresh the page and try again.';
    return err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

function objectiveFor(type: string): Objective {
  if (type === 'product_ad' || type === 'ecommerce') return 'Sales';
  if (type === 'promo_banner' || type === 'festival') return 'Promotion';
  if (type === 'brand_awareness') return 'Awareness';
  return 'Engagement';
}

export function AiImageStudio() {
  const navigate = useNavigate();
  const businesses = useAppStore((s) => s.businesses);
  const activeBusinessId = useAppStore((s) => s.activeBusinessId);
  const authMode = useAppStore((s) => s.authMode);
  const toast = useAppStore((s) => s.toast);
  const setAiCredits = useAppStore((s) => s.setAiCredits);
  const apiMode = authMode === 'api';

  const [status, setStatus] = useState<ImageStudioStatus | null>(null);
  const [statusError, setStatusError] = useState('');

  // Left panel
  const [businessChoice, setBusinessChoice] = useState<string>(activeBusinessId || '');
  // Only a business that is really in the account's list is ever sent (a stale id from local demo data is ignored).
  const businessId = businesses.some((b) => b.id === businessChoice) ? businessChoice : '';
  const setBusinessId = setBusinessChoice;
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState('');
  const [useProductImage, setUseProductImage] = useState(true);
  const [references, setReferences] = useState<MediaAsset[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [creativeType, setCreativeType] = useState('social_post');
  const [style, setStyle] = useState('photorealistic');
  const [ratio, setRatio] = useState<ImageRatio>('1:1');
  const [quality, setQuality] = useState('1K');
  const [drawText, setDrawText] = useState(false);
  const [textInImage, setTextInImage] = useState('');

  // Main area
  const [busy, setBusy] = useState<Busy>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState<GeneratedImage | null>(null);
  const [history, setHistory] = useState<GeneratedImage[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Marketing text (the existing text AI, a separate action and price)
  const [copy, setCopy] = useState<GeneratedPostCopy | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [copyError, setCopyError] = useState('');

  const timer = useRef<number | null>(null);
  const business = businesses.find((b) => b.id === businessId) ?? null;
  const product = products.find((p) => p.id === productId) ?? null;

  const loadStatus = useCallback(async () => {
    setStatusError('');
    try {
      const s = await getImageStudioStatus();
      setStatus(s);
      setAiCredits(s.credits);
      if (s.qualities[0]) setQuality(s.qualities[0].id);
    } catch (err) {
      setStatusError(errorText(err, 'The AI Image Studio could not be loaded.'));
    }
  }, [setAiCredits]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const page = await listImageHistory(1, 24);
      setHistory(page.items);
      setHistoryTotal(page.total);
    } catch {
      // The studio still works without the history strip.
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!apiMode) return;
    void loadStatus();
    void loadHistory();
  }, [apiMode, loadStatus, loadHistory]);

  useEffect(() => {
    setProductId('');
    setProducts([]);
    const session = readApiSession();
    if (!businessId || !apiMode || !session) return;
    let cancelled = false;
    fetchProducts(session.token, businessId)
      .then((items) => { if (!cancelled) setProducts(items.filter((p) => p.isActive)); })
      .catch(() => { if (!cancelled) setProducts([]); });
    return () => { cancelled = true; };
  }, [businessId, apiMode]);

  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);

  const price = status?.creditsPerImage ?? 0;
  const credits = status?.credits ?? 0;
  const blocked = !status
    ? 'loading'
    : !status.configured ? 'not_configured'
      : !status.featureIncluded ? 'plan'
        : !status.storageAvailable ? 'storage'
          : null;
  const maxRefs = status?.maxReferenceImages ?? 0;
  const canUseReferences = Boolean(status?.supportsReferenceImages);
  const usedRefs = references.length + (canUseReferences && product && useProductImage && product.imageUrl ? 1 : 0);
  const canGenerate = !blocked && !busy && credits >= price && (prompt.trim().length >= 3 || Boolean(product)) && (!drawText || textInImage.trim().length > 0);

  const startTimer = () => {
    setElapsed(0);
    if (timer.current) window.clearInterval(timer.current);
    timer.current = window.setInterval(() => setElapsed((n) => n + 1), 1000);
  };
  const stopTimer = () => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
  };

  const run = async (kind: Exclude<Busy, null>, action: () => ReturnType<typeof generateImage>) => {
    if (busy) return;
    setBusy(kind);
    setError('');
    startTimer();
    try {
      const result = await action();
      setCurrent(result.image);
      setCopy(null);
      setStatus((s) => (s ? { ...s, credits: result.credits } : s));
      setAiCredits(result.credits);
      toast(result.replayed ? 'This image was already made; no new credits were used.' : `Image saved to your Media Library. ${result.image.creditsCharged} credits used.`, 'success');
      setEditOpen(false);
      setInstruction('');
      void loadHistory();
    } catch (err) {
      setError(errorText(err, 'The image could not be generated. No credits were used.'));
      // The balance may have changed elsewhere; refresh it quietly.
      void getImageStudioStatus().then((s) => { setStatus(s); setAiCredits(s.credits); }).catch(() => undefined);
    } finally {
      stopTimer();
      setBusy(null);
    }
  };

  const onGenerate = () => run('generate', () => generateImage({
    prompt,
    creativeType,
    style,
    aspectRatio: ratio,
    quality,
    businessId: businessId || null,
    productId: productId || null,
    useProductImage: canUseReferences && Boolean(product?.imageUrl) && useProductImage,
    referenceAssetIds: references.map((r) => r.id),
    textInImage: drawText ? textInImage : null,
  }));

  const onVariation = () => current && run('variation', () => generateVariation(current.id));
  const onEdit = () => current && instruction.trim().length >= 3 && run('edit', () => editImage(current.id, instruction));

  const onDelete = async () => {
    if (!current) return;
    setDeleting(true);
    try {
      await deleteGeneratedImage(current.id);
      toast('Image deleted from your history and Media Library.', 'success');
      setCurrent(null);
      setCopy(null);
      void loadHistory();
    } catch (err) {
      toast(errorText(err, 'The image could not be deleted.'), 'error');
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const writeCopy = async () => {
    const session = readApiSession();
    if (!session || !business || !current) return;
    setCopyBusy(true);
    setCopyError('');
    try {
      const offering: Offering | null = product
        ? { source: 'product', id: product.id, name: product.name, category: product.category, description: product.description, price: product.price, currency: product.currency, imageUrl: product.imageUrl }
        : null;
      const tone: Tone = creativeType === 'promo_banner' || creativeType === 'festival' ? 'Promotional' : style === 'premium' ? 'Luxury' : 'Friendly';
      const res = await generatePostCopyApi(session.token, {
        business,
        category: business.category,
        topic: (current.prompt || prompt).slice(0, 600),
        audience: business.targetAudience,
        tone,
        objective: objectiveFor(current.creativeType),
        hashtagCount: 12,
        emojiUsage: true,
        offering,
        usePhoto: false,
      });
      setCopy(res.data);
      setAiCredits(res.credits);
      setStatus((s) => (s ? { ...s, credits: res.credits } : s));
    } catch (err) {
      setCopyError(errorText(err, 'Marketing text could not be written.'));
    } finally {
      setCopyBusy(false);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied.', 'success');
    } catch {
      toast('Copy failed. Select the text and copy it manually.', 'error');
    }
  };

  const studioLink = useMemo(() => (current ? creativeStudioLink(current, {
    headline: copy?.headlines[0],
    cta: copy?.ctas[0],
  }) : null), [current, copy]);

  if (!apiMode) {
    return (
      <div>
        <PageHeader eyebrow="AI Studio" icon={Sparkles} title="AI Image Studio" description="Generate marketing images with AI." />
        <div className="card p-6 text-sm text-muted">Sign in with a Luma account to generate AI images. Images are made on the server and saved to your Media Library.</div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="AI Studio"
        icon={Sparkles}
        title="AI Image Studio"
        description="Create marketing images for your business with AI. Every image is saved to your Media Library and can be finished in Creative Studio."
        actions={status ? (
          <span className="chip">
            {credits} credits · {price} per image
          </span>
        ) : undefined}
      />

      {statusError && (
        <div className="card mb-5 flex items-center justify-between gap-3 p-4 text-sm">
          <span className="text-rose-600 dark:text-rose-300">{statusError}</span>
          <Button size="sm" variant="secondary" onClick={() => void loadStatus()}><RefreshCw className="h-3.5 w-3.5" />Retry</Button>
        </div>
      )}
      {blocked === 'not_configured' && (
        <Banner title="AI image generation is not set up yet">
          An admin needs to add an image generation API key (Gemini, with billing enabled) under Admin → Integrations. Text AI keeps working without it.
        </Banner>
      )}
      {blocked === 'plan' && (
        <Banner title="Not included in your plan">
          AI image generation is not part of your current plan. <Link to="/billing" className="link">See plans</Link>
        </Banner>
      )}
      {blocked === 'storage' && (
        <Banner title="Media storage is not configured">
          Generated images are saved to the Media Library, which needs the private R2 bucket. Ask an admin to set it up.
        </Banner>
      )}

      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* ---------------- left panel ---------------- */}
        <section className="card flex flex-col gap-4 p-5" aria-label="Image settings">
          <div>
            <label className="label" htmlFor="img-business">Business</label>
            <Select id="img-business" value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
              <option value="">No business (generic image)</option>
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <p className="help">Brand tone, colours and audience guide the mood. Names, logos and claims are never added unless you type them.</p>
          </div>

          {business && (
            <div>
              <label className="label" htmlFor="img-product">Product (optional)</label>
              <Select id="img-product" value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="">No product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
              {product && (
                product.imageUrl && canUseReferences ? (
                  <label className="mt-2 flex items-start gap-2 text-xs text-muted">
                    <input type="checkbox" className="mt-0.5" checked={useProductImage} onChange={(e) => setUseProductImage(e.target.checked)} />
                    <span>Use the product photo as a reference. The AI tries to keep the product's look but may not reproduce it exactly — check the result.</span>
                  </label>
                ) : <p className="help">{product.imageUrl ? "The current image model can't use photos, so the product's name and description guide the image." : 'This product has no photo, so only its name and description are used.'}</p>
              )}
            </div>
          )}

          <div>
            <label className="label" htmlFor="img-prompt">Describe the image</label>
            <textarea
              id="img-prompt"
              className="input min-h-[110px] resize-y"
              placeholder="For example: a cup of masala chai on a rustic wooden table, morning light, steam rising"
              value={prompt}
              maxLength={status?.maxPromptLength ?? 1500}
              onChange={(e) => setPrompt(e.target.value)}
            />
            <p className="help flex justify-between"><span>{product ? 'Optional when a product is picked.' : 'At least 3 characters.'}</span><span>{prompt.length}/{status?.maxPromptLength ?? 1500}</span></p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="img-type">Creative type</label>
              <Select id="img-type" value={creativeType} onChange={(e) => setCreativeType(e.target.value)}>
                {(status?.creativeTypes ?? []).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </Select>
            </div>
            <div>
              <label className="label" htmlFor="img-quality">Quality</label>
              <Select id="img-quality" value={quality} onChange={(e) => setQuality(e.target.value)}>
                {(status?.qualities ?? []).map((q) => <option key={q.id} value={q.id}>{q.label} · {q.credits} credits</option>)}
              </Select>
            </div>
          </div>

          <div>
            <span className="label">Style</span>
            <div className="flex flex-wrap gap-1.5">
              {(status?.styles ?? []).map((o) => (
                <button key={o.id} type="button" className={cn('chip', style === o.id && 'chip-active')} onClick={() => setStyle(o.id)} aria-pressed={style === o.id}>{o.label}</button>
              ))}
            </div>
          </div>

          <div>
            <span className="label">Aspect ratio</span>
            <div className="grid grid-cols-4 gap-2">
              {(status?.aspectRatios ?? []).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRatio(r)}
                  aria-pressed={ratio === r}
                  className={cn('flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[11px] font-semibold transition',
                    ratio === r ? 'glass-option-on' : 'glass-option text-muted hover:text-ink')}
                >
                  <span className="block w-5 rounded-sm border-2 border-current" style={{ aspectRatio: ratioCss(r) }} aria-hidden="true" />
                  {r}
                  <span className="text-[10px] font-normal">{RATIO_HINTS[r]}</span>
                </button>
              ))}
            </div>
          </div>

          {status?.supportsReferenceImages && maxRefs > 0 && (
            <div>
              <span className="label">Reference images (optional)</span>
              <div className="flex flex-wrap items-center gap-2">
                {references.map((r) => (
                  <span key={r.id} className="chip max-w-[180px]">
                    <span className="truncate">{r.fileName}</span>
                    <button type="button" aria-label={`Remove ${r.fileName}`} onClick={() => setReferences((list) => list.filter((x) => x.id !== r.id))}><X className="h-3 w-3" /></button>
                  </span>
                ))}
                {usedRefs < maxRefs && (
                  <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)}><ImagePlus className="h-3.5 w-3.5" />Add from Media Library</Button>
                )}
              </div>
              <p className="help">Up to {maxRefs} in total, including the product photo. Used for subject, mood and setting.</p>
            </div>
          )}

          <div className="rounded-xl border border-line p-3">
            <label className="flex items-start gap-2 text-sm font-semibold text-ink">
              <input type="checkbox" className="mt-1" checked={drawText} onChange={(e) => setDrawText(e.target.checked)} />
              <span>Draw text into the image</span>
            </label>
            {drawText ? (
              <>
                <input className="input mt-2" maxLength={120} placeholder="Exact words, for example: Diwali Sale" value={textInImage} onChange={(e) => setTextInImage(e.target.value)} />
                <p className="help">AI can misspell or misplace text. For exact prices and offers, add text in Creative Studio instead.</p>
              </>
            ) : (
              <p className="help">Off by default: images come without text, and you add headline, offer and CTA in Creative Studio.</p>
            )}
          </div>

          <div className="mt-1 border-t border-line pt-4">
            <div className="mb-3 flex items-center justify-between text-sm">
              <span className="text-muted">Estimated cost</span>
              <span className="font-bold text-ink">{price} credits <span className="font-normal text-muted">· you have {credits}</span></span>
            </div>
            {status && credits < price && (
              <p className="mb-3 text-xs text-rose-600 dark:text-rose-300">Not enough credits. <Link to="/billing" className="link">Get more credits</Link></p>
            )}
            <Button className="w-full" size="lg" onClick={() => void onGenerate()} disabled={!canGenerate} loading={busy === 'generate'}>
              <Wand2 className="h-4 w-4" />Generate image
            </Button>
            <p className="help">You are charged only when an image is generated and saved. Failed attempts are refunded automatically.</p>
          </div>
        </section>

        {/* ---------------- main area ---------------- */}
        <section className="flex min-w-0 flex-col gap-5" aria-label="Result">
          <div className="card p-5">
            {busy ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-center" role="status" aria-live="polite">
                <Loader2 className="h-8 w-8 animate-spin text-brand-600" aria-hidden="true" />
                <p className="font-semibold text-ink">{busy === 'generate' ? 'Generating your image…' : busy === 'variation' ? 'Making a variation…' : 'Applying your edit…'}</p>
                <p className="text-xs text-muted">{elapsed}s · usually 10–40 seconds. Keep this page open.</p>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center" role="alert">
                <AlertTriangle className="h-8 w-8 text-amber-500" aria-hidden="true" />
                <p className="max-w-md text-sm text-ink">{error}</p>
                <Button size="sm" variant="secondary" onClick={() => setError('')}>Dismiss</Button>
              </div>
            ) : current ? (
              <div className="flex flex-col gap-4 xl:flex-row">
                <div className="mx-auto w-full max-w-[520px] overflow-hidden rounded-2xl border border-line bg-surface2" style={{ aspectRatio: ratioCss(current.aspectRatio) }}>
                  {current.previewUrl
                    ? <img src={current.previewUrl} alt={`AI image: ${current.prompt}`} className="h-full w-full object-contain" />
                    : <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">The file is no longer in your Media Library.</div>}
                </div>
                <div className="flex min-w-[220px] flex-col gap-2">
                  <p className="text-xs text-muted">
                    {current.kind === 'generate' ? 'New image' : current.kind === 'variation' ? 'Variation' : 'Edited copy'} · {current.aspectRatio}
                    {current.width && current.height ? ` · ${current.width}×${current.height}` : ''} · {current.creditsCharged} credits
                  </p>
                  <p className="line-clamp-3 text-sm text-ink">{current.prompt}</p>
                  {current.downloadUrl && (
                    <a className="btn btn-secondary h-9 px-3 text-sm" href={current.downloadUrl}><Download className="h-4 w-4" />Download</a>
                  )}
                  <Link className="btn btn-secondary h-9 px-3 text-sm" to="/media"><FolderOpen className="h-4 w-4" />Saved in Media Library</Link>
                  {studioLink && (
                    <Button variant="secondary" size="sm" onClick={() => navigate(studioLink)}><Palette className="h-4 w-4" />Open in Creative Studio</Button>
                  )}
                  {status?.supportsVariations && (
                    <Button variant="secondary" size="sm" onClick={() => void onVariation()} disabled={!current.fileAvailable || credits < price}>
                      <Shuffle className="h-4 w-4" />Variation · {price} credits
                    </Button>
                  )}
                  {status?.supportsEditing && (
                    <Button variant="secondary" size="sm" onClick={() => setEditOpen((v) => !v)} disabled={!current.fileAvailable}>
                      <PenLine className="h-4 w-4" />Edit with AI
                    </Button>
                  )}
                  {editOpen && (
                    <div className="rounded-xl border border-line p-3">
                      <label className="label" htmlFor="img-edit">What should change?</label>
                      <input id="img-edit" className="input" maxLength={500} placeholder="For example: make the background soft blue" value={instruction} onChange={(e) => setInstruction(e.target.value)} />
                      <p className="help">Creates a new image; the original stays as it is.</p>
                      <Button className="mt-2 w-full" size="sm" onClick={() => void onEdit()} disabled={instruction.trim().length < 3 || credits < price}>Apply edit · {price} credits</Button>
                    </div>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" />Delete</Button>
                </div>
              </div>
            ) : (
              <EmptyState icon={Sparkles} title="Your image will appear here" description="Pick your settings on the left and generate. You'll see the cost before anything is charged." />
            )}
            {status && <p className="mt-4 text-[11px] leading-relaxed text-muted">{status.notice}</p>}
          </div>

          {current && (
            <div className="card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><Type className="h-4 w-4" />Marketing text</h2>
                  <p className="text-xs text-muted">Headlines, captions, CTAs and hashtags from the text AI (1 credit). Add them as an overlay in Creative Studio.</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => void writeCopy()} disabled={!business || copyBusy} loading={copyBusy}>
                  <Sparkles className="h-3.5 w-3.5" />{copy ? 'Write again' : 'Write marketing text'}
                </Button>
              </div>
              {!business && <p className="text-xs text-muted">Choose a business on the left to write marketing text.</p>}
              {copyError && <p className="text-xs text-rose-600 dark:text-rose-300">{copyError}</p>}
              {copy && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <CopyList title="Headlines" items={copy.headlines} onCopy={copyText} />
                  <CopyList title="Calls to action" items={copy.ctas} onCopy={copyText} />
                  <CopyList title="Captions" items={copy.captions.slice(0, 2)} onCopy={copyText} />
                  <CopyList title="Hashtags" items={copy.hashtags.length ? [copy.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')] : []} onCopy={copyText} />
                </div>
              )}
            </div>
          )}

          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">Recent images {historyTotal > 0 && <span className="font-normal text-muted">({historyTotal})</span>}</h2>
              <Link to="/media" className="link text-xs">All media</Link>
            </div>
            {historyLoading && history.length === 0 ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton aspect-square" />)}</div>
            ) : history.length === 0 ? (
              <p className="text-xs text-muted">No AI images yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setCurrent(item); setError(''); setCopy(null); setEditOpen(false); }}
                    className={cn('aspect-square overflow-hidden rounded-xl border bg-surface2 transition', current?.id === item.id ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-line hover:border-brand-300')}
                    aria-label={`Open image: ${item.prompt}`}
                  >
                    {item.previewUrl ? <img src={item.previewUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="text-[10px] text-muted">Deleted</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <MediaPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        kinds={['image', 'design']}
        title="Choose a reference image"
        onPick={(asset) => setReferences((list) => (list.some((x) => x.id === asset.id) ? list : [...list, asset]))}
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void onDelete()}
        title="Delete this image?"
        description="It is removed from your AI image history and your Media Library. Credits are not returned. This can't be undone."
        confirmLabel="Delete"
        tone="danger"
        loading={deleting}
      />
    </div>
  );
}

function Banner({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card mb-5 flex items-start gap-3 border-amber-300/60 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
      <div>
        <p className="font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-muted">{children}</p>
      </div>
    </div>
  );
}

function CopyList({ title, items, onCopy }: { title: string; items: string[]; onCopy: (text: string) => void }) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {items.slice(0, 3).map((text, i) => (
          <li key={i} className="flex items-start justify-between gap-2 text-sm text-ink">
            <span className="min-w-0 break-words">{text}</span>
            <button type="button" className="shrink-0 text-muted hover:text-ink" aria-label={`Copy ${title.toLowerCase()}`} onClick={() => onCopy(text)}><Copy className="h-3.5 w-3.5" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
