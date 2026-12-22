import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookmarkPlus, Download, FolderOpen, Image as ImageIcon, Loader2, Move, Palette as PaletteIcon, RotateCcw, Scissors, Sparkles, Type, Wand2,
} from 'lucide-react';
import { MediaPicker } from '@/components/media/MediaPicker';
import { fetchMediaBlob, getMedia, uploadMedia } from '@/services/mediaLibraryApi';
import type { MediaAsset } from '@/services/mediaLibraryApi';
import { removeBackgroundToLibrary } from '@/services/backgroundRemovalApi';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { StockPhotoPicker } from '@/components/ui/StockPhotoPicker';
import { useAppStore } from '@/store/useAppStore';
import { readApiSession } from '@/services/authService';
import { fetchProducts } from '@/services/productApi';
import { removeBackground } from '@/services/backgroundRemovalApi';
import { API_BASE_URL } from '@/services/apiClient';
import { readStorage } from '@/services/storageService';
import { formatProductPrice, loadProductPhotoDataUrl } from '@/lib/productPhoto';
import { brandPalette, PRESET_PALETTES } from '@/lib/creative/palettes';
import type { Palette } from '@/lib/creative/palettes';
import { drawCreative, FONT_PAIRS, FORMATS, loadCreativeFonts, TEMPLATES, templateById } from '@/lib/creative/render';
import type { FormatId, Shape, Spec } from '@/lib/creative/render';
import { cn, readImageAsDataUrl } from '@/lib/utils';
import type { Product } from '@/types';

type Tab = 'content' | 'style' | 'photo';

const SHAPES: Array<{ id: Shape; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'arch', label: 'Arch' },
  { id: 'circle', label: 'Circle' },
  { id: 'square', label: 'Square' },
];

const CTA_IDEAS = ['Shop now', 'Order today', 'Book now', 'Learn more', 'Get yours'];

/** Where the design's photo came from, so a saved design can load it again. */
type PhotoRef =
  | { type: 'asset'; assetId: string }
  | { type: 'product'; productId: string; url: string }
  | { type: 'url'; url: string }
  | { type: 'file' };

/** The settings kept with a design saved to the Media Library. Version it so old saves keep loading. */
interface SavedDesign {
  version: 1;
  templateId: string;
  formatId: FormatId;
  paletteId: string;
  fontId: string;
  shape: Shape;
  showLogo: boolean;
  shadow: boolean;
  headline: string;
  subline: string;
  price: string;
  oldPrice: string;
  badge: string;
  cta: string;
  zoom: number;
  dx: number;
  dy: number;
  useCutout: boolean;
  photo: PhotoRef | null;
  cutoutAssetId: string | null;
}

async function assetDataUrl(assetId: string): Promise<string> {
  const blob = await fetchMediaBlob(assetId);
  return readImageAsDataUrl(new File([blob], 'photo', { type: blob.type || 'image/jpeg' }), 1200, 0.86);
}

function toImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('That photo could not be read.'));
    el.src = src;
  });
}

function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: Array<{ id: T; label: string }>; onChange: (id: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-surface2 p-1">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn('flex-1 rounded-lg px-2 py-1.5 text-xs font-bold transition', value === option.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-[13px] font-semibold text-ink">
      {children}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-11 rounded-full transition', checked ? 'bg-brand-500' : 'bg-line')}
      >
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  );
}

function Thumb({ templateId, spec, active, onPick }: { templateId: string; spec: Spec; active: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const template = templateById(templateId);
  const tw = 260;
  const th = Math.round((tw * spec.h) / spec.w);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = tw;
    canvas.height = th;
    ctx.save();
    ctx.scale(tw / spec.w, th / spec.h);
    drawCreative(ctx, template, { ...spec, placeholder: false });
    ctx.restore();
  }, [spec, template, tw, th]);

  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      aria-label={`Use the ${template.label} template`}
      className={cn('group shrink-0 text-left transition', active ? '' : 'opacity-90 hover:opacity-100')}
    >
      <span className={cn('block overflow-hidden rounded-xl border-2 bg-surface2 shadow-sm transition group-hover:-translate-y-0.5', active ? 'border-brand-500 ring-4 ring-brand-500/15' : 'border-transparent')}>
        <canvas ref={ref} style={{ height: 150, width: Math.round((150 * spec.w) / spec.h) }} className="block" />
      </span>
      <span className={cn('mt-1.5 block text-center text-[11.5px] font-bold', active ? 'text-brand-600 dark:text-brand-300' : 'text-muted')}>{template.label}</span>
    </button>
  );
}

export function CreativeStudio() {
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const authMode = useAppStore((state) => state.authMode);
  const toast = useAppStore((state) => state.toast);
  const business = businesses.find((item) => item.id === activeBusinessId) ?? businesses[0];
  const apiMode = authMode === 'api';

  const [products, setProducts] = useState<Product[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [tab, setTab] = useState<Tab>('content');

  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const [formatId, setFormatId] = useState<FormatId>('square');
  const [paletteId, setPaletteId] = useState('brand');
  const [fontId, setFontId] = useState('modern');
  const [shape, setShape] = useState<Shape>('auto');
  const [showLogo, setShowLogo] = useState(true);
  const [shadow, setShadow] = useState(true);

  const [headline, setHeadline] = useState('Fresh picks for you');
  const [subline, setSubline] = useState('Handcrafted with care');
  const [price, setPrice] = useState('');
  const [oldPrice, setOldPrice] = useState('');
  const [badge, setBadge] = useState('');
  const [cta, setCta] = useState('Shop now');

  const [photoSrc, setPhotoSrc] = useState('');
  const [cutoutSrc, setCutoutSrc] = useState('');
  const [useCutout, setUseCutout] = useState(true);
  const [photoEl, setPhotoEl] = useState<HTMLImageElement | null>(null);
  const [logoEl, setLogoEl] = useState<HTMLImageElement | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [cutting, setCutting] = useState(false);
  const [error, setError] = useState('');
  const [stockOpen, setStockOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [dx, setDx] = useState(0);
  const [dy, setDy] = useState(0);
  const [fontsReady, setFontsReady] = useState(false);
  const [photoRef, setPhotoRef] = useState<PhotoRef | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [cutoutAssetId, setCutoutAssetId] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [savingDesign, setSavingDesign] = useState(false);
  const [openedDesign, setOpenedDesign] = useState<string | null>(null);
  const [searchParams] = useSearchParams();

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stageW, setStageW] = useState(640);

  const format = FORMATS.find((item) => item.id === formatId) ?? FORMATS[0];
  const activeProducts = products.filter((item) => item.businessId === business?.id);

  /* ---- data ---- */
  useEffect(() => { void loadCreativeFonts().then(() => setFontsReady(true)); }, []);

  useEffect(() => {
    if (!business) return;
    let cancelled = false;
    const session = readApiSession();
    if (apiMode && session) {
      fetchProducts(session.token, business.id)
        .then((items) => { if (!cancelled) setProducts(items); })
        .catch(() => { if (!cancelled) setProducts([]); });
    } else {
      setProducts(readStorage<Product[]>(`products:${business.id}`, []));
    }
    return () => { cancelled = true; };
  }, [business, apiMode]);

  // The business logo, when it can be read.
  useEffect(() => {
    let cancelled = false;
    setLogoEl(null);
    if (!business?.logoUrl) return;
    loadProductPhotoDataUrl(business.logoUrl).then(toImage).then((el) => { if (!cancelled) setLogoEl(el); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [business?.logoUrl]);

  const activeSrc = useCutout && cutoutSrc ? cutoutSrc : photoSrc;
  useEffect(() => {
    let cancelled = false;
    if (!activeSrc) { setPhotoEl(null); return; }
    toImage(activeSrc).then((el) => { if (!cancelled) setPhotoEl(el); }).catch(() => { if (!cancelled) setError('That photo could not be read.'); });
    return () => { cancelled = true; };
  }, [activeSrc]);

  const loadPhoto = useCallback(async (url: string, ref: PhotoRef | null = url ? { type: 'url', url } : null) => {
    setPhotoRef(ref);
    if (ref?.type !== 'file') setPhotoFile(null);
    setCutoutAssetId(null);
    setCutoutSrc('');
    setDx(0); setDy(0); setZoom(1);
    setError('');
    if (!url) { setPhotoSrc(''); return; }
    setPhotoLoading(true);
    try {
      setPhotoSrc(await loadProductPhotoDataUrl(url));
    } catch (err) {
      setPhotoSrc('');
      setError(err instanceof Error ? err.message : 'That photo could not be loaded.');
    } finally {
      setPhotoLoading(false);
    }
  }, []);

  const selectProduct = (selected: Product | null) => {
    setProduct(selected);
    if (!selected) return;
    setHeadline(selected.name.slice(0, 60));
    setPrice(formatProductPrice(selected.price, selected.currency));
    const blurb = selected.description?.trim().split(/(?<=[.!?])\s/)[0] ?? '';
    if (blurb) setSubline(blurb.slice(0, 90));
    void loadPhoto(selected.imageUrl, selected.imageUrl ? { type: 'product', productId: selected.id, url: selected.imageUrl } : null);
  };

  const handleUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { void loadPhoto(String(reader.result), { type: 'file' }); setPhotoFile(file); };
    reader.readAsDataURL(file);
  };

  /** A photo picked from the Media Library: read through the API so the canvas can export it. */
  const pickLibraryPhoto = async (asset: MediaAsset) => {
    setCutoutSrc(''); setCutoutAssetId(null); setPhotoFile(null);
    setDx(0); setDy(0); setZoom(1);
    setError('');
    setPhotoLoading(true);
    try {
      setPhotoSrc(await assetDataUrl(asset.id));
      setPhotoRef({ type: 'asset', assetId: asset.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That photo could not be loaded.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const cutOut = async () => {
    if (!photoSrc) return;
    setCutting(true);
    setError('');
    try {
      const blob = await (await fetch(photoSrc)).blob();
      const file = new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' });
      let url: string;
      if (apiMode) {
        // The cut-out is also kept in the Media Library as an AI-generated image.
        const result = await removeBackgroundToLibrary(file, business?.id);
        url = result.url;
        setCutoutAssetId(result.assetId);
        if (result.libraryMessage) toast(result.libraryMessage, 'info');
      } else {
        url = await removeBackground(file);
      }
      const absolute = url.startsWith('/') ? `${API_BASE_URL}${url}` : url;
      setCutoutSrc(await loadProductPhotoDataUrl(absolute));
      setUseCutout(true);
      toast('Background removed.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the background.');
    } finally {
      setCutting(false);
    }
  };

  /* ---- spec ---- */
  const palettes = useMemo<Palette[]>(() => {
    const own = brandPalette(business?.brandColors);
    return own ? [own, ...PRESET_PALETTES] : PRESET_PALETTES;
  }, [business?.brandColors]);
  const palette = palettes.find((p) => p.id === paletteId) ?? palettes[0];
  const font = FONT_PAIRS.find((f) => f.id === fontId) ?? FONT_PAIRS[0];
  const isCutout = Boolean(useCutout && cutoutSrc);

  const spec = useMemo<Spec>(() => ({
    w: format.w, h: format.h, palette, font, headline, subline, price, oldPrice, badge, cta,
    brandName: business?.name ?? '', photo: photoEl, logo: logoEl, showLogo, shape, zoom, dx, dy, shadow, cutout: isCutout, placeholder: true,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [format, palette, font, headline, subline, price, oldPrice, badge, cta, business?.name, photoEl, logoEl, showLogo, shape, zoom, dx, dy, shadow, isCutout, fontsReady]);

  const template = templateById(templateId);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = spec.w;
    canvas.height = spec.h;
    drawCreative(ctx, template, spec);
  }, [spec, template]);

  /* ---- stage sizing ---- */
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setStageW(el.clientWidth));
    observer.observe(el);
    setStageW(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  const availH = typeof window === 'undefined' ? 700 : Math.min(window.innerHeight * 0.68, 820);
  const scale = Math.min((stageW - 32) / format.w, availH / format.h);
  const shownW = Math.max(160, Math.floor(format.w * scale));
  const shownH = Math.floor((shownW * format.h) / format.w);

  /* ---- drag to reposition ---- */
  const drag = useRef<{ x: number; y: number } | null>(null);
  const onDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!photoEl) return;
    drag.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const ddx = event.clientX - drag.current.x;
    const ddy = event.clientY - drag.current.y;
    drag.current = { x: event.clientX, y: event.clientY };
    setDx((v) => Math.max(-1, Math.min(1, v + ddx / (shownW * 0.3))));
    setDy((v) => Math.max(-1, Math.min(1, v + ddy / (shownH * 0.3))));
  };
  const onUp = () => { drag.current = null; };

  /* ---- saved designs ---- */
  // Reopen a design saved to the Media Library (?design={id}). The id stays in the URL: the page can be
  // mounted more than once (StrictMode, page transitions), and each mount must still see it. Only the
  // mount that is still on screen applies the result.
  const designParam = searchParams.get('design');
  useEffect(() => {
    if (!designParam || !apiMode || designParam === openedDesign) return;
    let cancelled = false;
    (async () => {
      try {
        const detail = await getMedia(designParam);
        if (!detail.designJson) throw new Error('This file has no saved design settings, so it can only be used as an image.');
        const d = JSON.parse(detail.designJson) as Partial<SavedDesign>;
        if (cancelled) return;
        if (d.templateId && TEMPLATES.some((t) => t.id === d.templateId)) setTemplateId(d.templateId);
        if (d.formatId && FORMATS.some((f) => f.id === d.formatId)) setFormatId(d.formatId);
        if (d.paletteId) setPaletteId(d.paletteId);
        if (d.fontId) setFontId(d.fontId);
        if (d.shape) setShape(d.shape);
        if (typeof d.showLogo === 'boolean') setShowLogo(d.showLogo);
        if (typeof d.shadow === 'boolean') setShadow(d.shadow);
        setHeadline(d.headline ?? ''); setSubline(d.subline ?? ''); setPrice(d.price ?? ''); setOldPrice(d.oldPrice ?? '');
        setBadge(d.badge ?? ''); setCta(d.cta ?? '');
        const photo = d.photo ?? null;
        if (photo?.type === 'asset') await pickLibraryPhoto({ id: photo.assetId } as MediaAsset);
        else if (photo?.type === 'product' || photo?.type === 'url') await loadPhoto(photo.url, photo);
        else await loadPhoto('');
        if (cancelled) return;
        if (d.cutoutAssetId) {
          try {
            const cut = await assetDataUrl(d.cutoutAssetId);
            if (cancelled) return;
            setCutoutSrc(cut);
            setCutoutAssetId(d.cutoutAssetId);
          } catch {
            toast('The saved cut-out is no longer in your Media Library; the original photo is used.', 'info');
          }
        }
        setUseCutout(d.useCutout ?? true);
        setZoom(d.zoom ?? 1); setDx(d.dx ?? 0); setDy(d.dy ?? 0);
        setOpenedDesign(designParam);
        toast(`Opened “${detail.asset.fileName}”.`, 'success');
      } catch (err) {
        if (!cancelled) toast(err instanceof Error ? err.message : 'That design could not be opened.', 'error');
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [designParam, apiMode]);

  // Open a Media Library image as the photo (?asset={id}), for example from the AI Image Studio.
  // Optional headline, subline, cta and format params fill the text overlay; nothing is drawn into the image itself.
  const assetParam = searchParams.get('asset');
  const [openedAsset, setOpenedAsset] = useState<string | null>(null);
  useEffect(() => {
    if (!assetParam || !apiMode || designParam || assetParam === openedAsset) return;
    let cancelled = false;
    (async () => {
      const formatParam = searchParams.get('format');
      if (formatParam && FORMATS.some((f) => f.id === formatParam)) setFormatId(formatParam as FormatId);
      const text = (key: string, max: number) => (searchParams.get(key) ?? '').trim().slice(0, max);
      if (text('headline', 60)) setHeadline(text('headline', 60));
      if (text('subline', 90)) setSubline(text('subline', 90));
      if (text('cta', 30)) setCta(text('cta', 30));
      await pickLibraryPhoto({ id: assetParam } as MediaAsset);
      if (!cancelled) setOpenedAsset(assetParam);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetParam, apiMode, designParam]);

  const renderFull = (): HTMLCanvasElement | null => {
    const off = document.createElement('canvas');
    off.width = spec.w;
    off.height = spec.h;
    const ctx = off.getContext('2d');
    if (!ctx) return null;
    drawCreative(ctx, template, { ...spec, placeholder: false });
    return off;
  };

  const saveToLibrary = async () => {
    if (savingDesign) return;
    const off = renderFull();
    if (!off) { toast('Could not render the design.', 'error'); return; }
    setSavingDesign(true);
    try {
      // A photo uploaded from this computer is kept in the library too, so the design can be reopened with it.
      let ref = photoRef;
      if (ref?.type === 'file' && photoFile) {
        const uploaded = await uploadMedia(photoFile, photoFile.name, { businessId: business?.id });
        ref = { type: 'asset', assetId: uploaded.asset.id };
        setPhotoRef(ref);
        setPhotoFile(null);
      }
      const design: SavedDesign = {
        version: 1, templateId, formatId, paletteId, fontId, shape, showLogo, shadow,
        headline, subline, price, oldPrice, badge, cta, zoom, dx, dy, useCutout,
        photo: ref?.type === 'file' ? null : ref,
        cutoutAssetId: cutoutSrc ? cutoutAssetId : null,
      };
      const blob = await new Promise<Blob | null>((resolve) => off.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Could not export the image.');
      const name = (headline.trim() || template.label).slice(0, 80);
      await uploadMedia(blob, `${name}.png`, {
        source: 'creative_studio',
        businessId: business?.id,
        designJson: JSON.stringify(design),
        photoAssetId: ref?.type === 'asset' ? ref.assetId : undefined,
      });
      toast('Design saved to your Media Library. You can reopen it from there to edit.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'The design could not be saved.', 'error');
    } finally {
      setSavingDesign(false);
    }
  };

  /* ---- export ---- */
  const download = (type: 'png' | 'jpg') => {
    const off = renderFull();
    if (!off) return;
    const slug = (business?.name ?? 'luma').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    off.toBlob((blob) => {
      if (!blob) { toast('Could not export the image.', 'error'); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${slug}-${template.id}-${format.id}.${type}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, type === 'png' ? 'image/png' : 'image/jpeg', 0.93);
  };

  const ideas = useMemo(() => {
    const name = (product?.name ?? headline).trim();
    if (!name) return [];
    return [`Meet ${name}`, `New: ${name}`, `${name}, made for you`, 'Back in stock', 'Limited drop'].map((s) => s.slice(0, 60));
  }, [product, headline]);

  const resetPhotoPosition = () => { setDx(0); setDy(0); setZoom(1); };

  const tabs: Array<{ id: Tab; label: string; icon: typeof Type }> = [
    { id: 'content', label: 'Content', icon: Type },
    { id: 'style', label: 'Style', icon: PaletteIcon },
    { id: 'photo', label: 'Photo', icon: ImageIcon },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Creative Studio"
        icon={Wand2}
        title="Design a post in seconds"
        description="Pick a template, drop in your product, and it picks up your brand colours automatically. Export for Instagram, Stories or your shop."
      />

      <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* Controls */}
        <section className="card self-start p-0">
          <div role="tablist" aria-label="Design controls" className="flex gap-1 border-b border-line p-2">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-bold transition', tab === item.id ? 'bg-brand-500 text-white shadow-sm' : 'text-muted hover:bg-surface2 hover:text-ink')}
              >
                <item.icon className="h-4 w-4" aria-hidden="true" />{item.label}
              </button>
            ))}
          </div>

          <div className="space-y-4 p-5">
            {tab === 'content' && (
              <>
                <div>
                  <label className="label" htmlFor="cs-product">Product</label>
                  <Select
                    id="cs-product"
                    value={product?.id ?? ''}
                    onChange={(event) => selectProduct(activeProducts.find((item) => item.id === event.target.value) ?? null)}
                  >
                    <option value="">Start from scratch</option>
                    {activeProducts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="label" htmlFor="cs-headline">Headline</label>
                  <input id="cs-headline" className="input" value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={60} />
                  {ideas.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Headline ideas">
                      {ideas.map((idea) => (
                        <button key={idea} type="button" onClick={() => setHeadline(idea)} className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-brand-300 hover:text-ink">{idea}</button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label className="label" htmlFor="cs-subline">Supporting line</label>
                  <input id="cs-subline" className="input" value={subline} onChange={(e) => setSubline(e.target.value)} maxLength={90} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="cs-price">Price</label>
                    <input id="cs-price" className="input" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="₹1,499" maxLength={20} />
                  </div>
                  <div>
                    <label className="label" htmlFor="cs-old">Was <span className="font-normal text-muted">(optional)</span></label>
                    <input id="cs-old" className="input" value={oldPrice} onChange={(e) => setOldPrice(e.target.value)} placeholder="₹1,999" maxLength={20} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="cs-badge">Badge <span className="font-normal text-muted">(optional)</span></label>
                    <input id="cs-badge" className="input" value={badge} onChange={(e) => setBadge(e.target.value)} placeholder="NEW, 30% OFF…" maxLength={16} />
                  </div>
                  <div>
                    <label className="label" htmlFor="cs-cta">Button</label>
                    <input id="cs-cta" className="input" value={cta} onChange={(e) => setCta(e.target.value)} maxLength={24} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5" aria-label="Button ideas">
                  {CTA_IDEAS.map((idea) => (
                    <button key={idea} type="button" onClick={() => setCta(idea)} className={cn('rounded-full border px-2.5 py-1 text-[11px] font-semibold transition', cta === idea ? 'border-brand-400 bg-brand-500/10 text-brand-700 dark:text-brand-200' : 'border-line text-muted hover:border-brand-300 hover:text-ink')}>{idea}</button>
                  ))}
                </div>
              </>
            )}

            {tab === 'style' && (
              <>
                <div>
                  <span className="label">Colours</span>
                  <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Colour palette">
                    {palettes.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={palette.id === p.id}
                        title={p.name}
                        onClick={() => setPaletteId(p.id)}
                        className={cn('relative h-10 w-10 overflow-hidden rounded-full border-2 transition', palette.id === p.id ? 'scale-110 border-ink' : 'border-transparent hover:scale-105')}
                        style={{ background: `linear-gradient(135deg, ${p.accent} 50%, ${p.accent2} 50%)` }}
                      >
                        <span className="sr-only">{p.name}</span>
                      </button>
                    ))}
                  </div>
                  <p className="help mt-2">{palette.id === 'brand' ? 'From your business profile.' : palette.name}</p>
                </div>

                <div>
                  <span className="label">Fonts</span>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Font pairing">
                    {FONT_PAIRS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        role="radio"
                        aria-checked={font.id === f.id}
                        onClick={() => setFontId(f.id)}
                        className={cn('rounded-xl border px-3 py-2.5 text-left transition', font.id === f.id ? 'border-brand-400 bg-brand-500/10' : 'border-line hover:border-brand-200')}
                      >
                        <span className="block text-xl leading-none text-ink" style={{ fontFamily: `${f.display}, serif`, fontWeight: Number(f.displayWeight), textTransform: f.upper ? 'uppercase' : undefined }}>Aa</span>
                        <span className="mt-1 block text-[11px] font-bold text-muted">{f.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="label">Photo shape</span>
                  <Segmented label="Photo shape" value={shape} options={SHAPES} onChange={setShape} />
                </div>

                <div className="space-y-3 rounded-xl bg-surface2 p-3.5">
                  <Toggle checked={showLogo} onChange={setShowLogo}>Show my logo and name</Toggle>
                  <Toggle checked={shadow} onChange={setShadow}>Soft shadow</Toggle>
                </div>
              </>
            )}

            {tab === 'photo' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="btn-secondary flex h-10 cursor-pointer items-center justify-center gap-2 px-3 text-[13px]">
                    <ImageIcon className="h-4 w-4" aria-hidden="true" />Upload
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => { handleUpload(e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                  <Button variant="secondary" size="md" onClick={() => setStockOpen(true)}>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />Stock photos
                  </Button>
                  {apiMode && (
                    <Button variant="secondary" size="md" className="col-span-2" onClick={() => setLibraryOpen(true)}>
                      <FolderOpen className="h-4 w-4" aria-hidden="true" />Media Library
                    </Button>
                  )}
                </div>

                <div className="rounded-xl border border-line p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300"><Scissors className="h-4 w-4" aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold text-ink">Remove background</p>
                      <p className="text-xs leading-relaxed text-muted">Cuts your product out so it floats on the design. Works best on a plain backdrop.</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="secondary" onClick={() => void cutOut()} loading={cutting} disabled={!photoSrc || cutting}>
                          {cutoutSrc ? 'Redo cut-out' : 'Cut out product'}
                        </Button>
                        {cutoutSrc && <Toggle checked={useCutout} onChange={setUseCutout}><span className="mr-2 text-xs">Use it</span></Toggle>}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="label !mb-0" htmlFor="cs-zoom">Zoom</label>
                    <button type="button" onClick={resetPhotoPosition} className="inline-flex items-center gap-1 text-[11px] font-bold text-muted hover:text-ink"><RotateCcw className="h-3 w-3" aria-hidden="true" />Reset</button>
                  </div>
                  <input id="cs-zoom" type="range" min={1} max={2.5} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="mt-2 w-full accent-[#6d4aff]" />
                  <p className="help mt-1.5 flex items-center gap-1.5"><Move className="h-3.5 w-3.5" aria-hidden="true" />Drag the photo in the preview to move it.</p>
                </div>
              </>
            )}

            {(error || photoLoading) && (
              <p role="status" className={cn('flex items-start gap-2 text-xs font-medium', error ? 'text-rose-600 dark:text-rose-400' : 'text-muted')}>
                {photoLoading && !error && <><Loader2 className="mt-0.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />Loading photo…</>}
                {error}
              </p>
            )}
          </div>
        </section>

        {/* Stage */}
        <div className="min-w-0 space-y-4">
          <section className="card p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div role="radiogroup" aria-label="Format" className="flex gap-1 rounded-xl bg-surface2 p-1">
                {FORMATS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={formatId === f.id}
                    onClick={() => setFormatId(f.id)}
                    className={cn('flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold transition', formatId === f.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
                  >
                    <span className="inline-block rounded-[3px] border-2 border-current" style={{ width: 12, height: Math.round((12 * f.h) / f.w) }} aria-hidden="true" />
                    {f.label}<span className="hidden font-medium opacity-60 sm:inline">{f.ratio}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                {apiMode && (
                  <Button variant="secondary" size="sm" onClick={() => void saveToLibrary()} loading={savingDesign}>
                    <BookmarkPlus className="h-4 w-4" aria-hidden="true" />Save to library
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => download('jpg')}>JPG</Button>
                <Button size="sm" onClick={() => download('png')}>
                  <Download className="h-4 w-4" aria-hidden="true" />Download PNG
                </Button>
              </div>
            </div>

            <div
              ref={stageRef}
              className="flex justify-center rounded-2xl p-4"
              style={{ backgroundColor: 'rgb(var(--surface-2))', backgroundImage: 'radial-gradient(rgb(var(--line)) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
            >
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`${template.label} design preview`}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                style={{ width: shownW, height: shownH, touchAction: 'none' }}
                className={cn('block rounded-lg bg-white shadow-lift', photoEl ? 'cursor-grab active:cursor-grabbing' : '')}
              />
            </div>
          </section>

          <section className="card p-4 sm:p-5" aria-label="Templates">
            <div className="mb-3 flex items-end justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-ink">Templates</h2>
                <p className="text-xs text-muted">Each one is shown with your own content and colours.</p>
              </div>
            </div>
            <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
              {TEMPLATES.map((item) => (
                <Thumb key={item.id} templateId={item.id} spec={spec} active={item.id === templateId} onPick={() => setTemplateId(item.id)} />
              ))}
            </div>
          </section>
        </div>
      </div>

      <StockPhotoPicker
        open={stockOpen}
        onClose={() => setStockOpen(false)}
        initialQuery={business?.category || 'product studio'}
        onSelect={(item) => void loadPhoto(item.url)}
      />
      {apiMode && (
        <MediaPicker
          open={libraryOpen}
          onClose={() => setLibraryOpen(false)}
          kinds={['image', 'design']}
          title="Choose a photo from your Media Library"
          businessId={business?.id}
          onPick={(asset) => void pickLibraryPhoto(asset)}
        />
      )}
    </div>
  );
}
