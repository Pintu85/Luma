import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  ShopifyError,
  ShopifyGate,
  ShopifyLoading,
  ShopifyStoreWarnings,
  useShopifyGate,
} from '@/components/shopify/ShopifyShared';
import { cn, errorMessage, formatDateTime } from '@/lib/utils';
import {
  createShopifyProduct,
  formatShopifyMoney,
  generateShopifyProductCopy,
  listShopifyProducts,
  syncShopifyProducts,
  updateShopifyProduct,
  type ShopifyProduct,
  type ShopifyProductAiResponse,
  type ShopifyProductList,
  type ShopifyProductRequest,
  type ShopifyProductVariantInput,
} from '@/services/shopifyApi';
import { useAppStore } from '@/store/useAppStore';

interface VariantDraft {
  shopifyVariantId: string | null;
  title: string;
  sku: string;
  price: string;
  compareAtPrice: string;
}

interface ProductDraft {
  title: string;
  descriptionHtml: string;
  productType: string;
  vendor: string;
  status: string;
  tags: string;
  seoTitle: string;
  seoDescription: string;
  imageUrls: string;
  variants: VariantDraft[];
}

const PAGE_SIZE = 12;

function emptyDraft(): ProductDraft {
  return {
    title: '',
    descriptionHtml: '',
    productType: '',
    vendor: '',
    status: 'DRAFT',
    tags: '',
    seoTitle: '',
    seoDescription: '',
    imageUrls: '',
    variants: [{ shopifyVariantId: null, title: 'Default Title', sku: '', price: '0', compareAtPrice: '' }],
  };
}

function draftFromProduct(product: ShopifyProduct): ProductDraft {
  return {
    title: product.title,
    descriptionHtml: product.descriptionHtml,
    productType: product.productType,
    vendor: product.vendor,
    status: product.status || 'DRAFT',
    tags: product.tags.join(', '),
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    imageUrls: product.images.map((image) => image.url).join('\n'),
    variants: product.variants.map((variant) => ({
      shopifyVariantId: variant.shopifyVariantId || null,
      title: variant.title,
      sku: variant.sku,
      price: String(variant.price),
      compareAtPrice: variant.compareAtPrice === null ? '' : String(variant.compareAtPrice),
    })),
  };
}

function draftToRequest(businessId: string, draft: ProductDraft): ShopifyProductRequest {
  const variants: ShopifyProductVariantInput[] = draft.variants.map((variant) => ({
    shopifyVariantId: variant.shopifyVariantId,
    title: variant.title.trim() || 'Default Title',
    sku: variant.sku.trim() || null,
    price: Number(variant.price) || 0,
    compareAtPrice: variant.compareAtPrice.trim() === '' ? null : Number(variant.compareAtPrice),
  }));
  return {
    businessId,
    title: draft.title.trim(),
    descriptionHtml: draft.descriptionHtml.trim() || null,
    productType: draft.productType.trim() || null,
    vendor: draft.vendor.trim() || null,
    status: draft.status,
    tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    seoTitle: draft.seoTitle.trim() || null,
    seoDescription: draft.seoDescription.trim() || null,
    imageUrls: draft.imageUrls.split('\n').map((url) => url.trim()).filter(Boolean),
    variants,
  };
}

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  DRAFT: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  ARCHIVED: 'bg-ink/[0.06] text-muted',
};

export function ShopifyProducts() {
  const gate = useShopifyGate();
  const toast = useAppStore((state) => state.toast);

  const [data, setData] = useState<ShopifyProductList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [syncing, setSyncing] = useState(false);

  const [selected, setSelected] = useState<ShopifyProduct | null>(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [aiResult, setAiResult] = useState<ShopifyProductAiResponse | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    if (!gate.businessId || !gate.connected) return;
    setLoading(true);
    setError('');
    try {
      setData(await listShopifyProducts(gate.businessId, { search, status, category, page, pageSize: PAGE_SIZE }));
    } catch (err) {
      setError(errorMessage(err) || 'Could not load products.');
    } finally {
      setLoading(false);
    }
  }, [gate.businessId, gate.connected, search, status, category, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const syncNow = async () => {
    setSyncing(true);
    try {
      await syncShopifyProducts(gate.businessId);
      toast('Product sync queued. Data refreshes when the worker runs.', 'success');
      await gate.reload();
      await load();
    } catch (err) {
      toast(errorMessage(err) || 'Could not start product sync.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const openProduct = (product: ShopifyProduct) => {
    setSelected(product);
    setEditing(false);
    setAiResult(null);
    setFormError('');
  };

  const startEdit = (product: ShopifyProduct) => {
    setDraft(draftFromProduct(product));
    setEditing(true);
    setAiResult(null);
    setFormError('');
  };

  const startCreate = () => {
    setSelected(null);
    setDraft(emptyDraft());
    setCreating(true);
    setAiResult(null);
    setFormError('');
  };

  const updateDraft = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateVariant = (index: number, patch: Partial<VariantDraft>) => {
    setDraft((prev) => ({ ...prev, variants: prev.variants.map((v, i) => (i === index ? { ...v, ...patch } : v)) }));
  };

  const addVariant = () => {
    setDraft((prev) => ({
      ...prev,
      variants: [...prev.variants, { shopifyVariantId: null, title: '', sku: '', price: prev.variants[0]?.price || '0', compareAtPrice: '' }],
    }));
  };

  const removeVariant = (index: number) => {
    setDraft((prev) => ({ ...prev, variants: prev.variants.filter((_, i) => i !== index) }));
  };

  const save = async () => {
    setFormError('');
    if (!draft.title.trim()) {
      setFormError('Product title is required.');
      return;
    }
    if (draft.variants.length === 0) {
      setFormError('Add at least one variant.');
      return;
    }
    for (const variant of draft.variants) {
      if (variant.price.trim() === '' || Number.isNaN(Number(variant.price)) || Number(variant.price) < 0) {
        setFormError('Each variant needs a valid price of 0 or more.');
        return;
      }
      if (variant.title.trim().length === 0) {
        setFormError('Each variant needs a title.');
        return;
      }
      if (variant.compareAtPrice.trim() !== '' && (Number.isNaN(Number(variant.compareAtPrice)) || Number(variant.compareAtPrice) < 0)) {
        setFormError('Compare-at price must be empty or a number of 0 or more.');
        return;
      }
    }
    setSaving(true);
    try {
      const request = draftToRequest(gate.businessId, draft);
      if (creating) {
        const created = await createShopifyProduct(request);
        toast(`Product "${created.title}" was created on Shopify.`, 'success');
        setCreating(false);
        setSelected(created);
        await load();
      } else if (selected) {
        const updated = await updateShopifyProduct(selected.id, request);
        toast(`Product "${updated.title}" was updated on Shopify.`, 'success');
        setSelected(updated);
        setEditing(false);
        await load();
      }
    } catch (err) {
      const message = errorMessage(err) || 'Shopify did not accept the product change.';
      setFormError(message);
      toast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const generateCopy = async (product: ShopifyProduct) => {
    setAiBusy(true);
    try {
      const res = await generateShopifyProductCopy(gate.businessId, product.id);
      setAiResult(res);
      useAppStore.getState().setAiCredits(res.credits);
    } catch (err) {
      toast(errorMessage(err) || 'The AI request failed.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const applyAiToDraft = () => {
    if (!aiResult) return;
    if (!editing && selected) {
      setDraft(draftFromProduct(selected));
      setEditing(true);
    }
    setDraft((prev) => ({
      ...prev,
      seoTitle: aiResult.seoTitle || prev.seoTitle,
      seoDescription: aiResult.seoDescription || prev.seoDescription,
      descriptionHtml: aiResult.description ? `<p>${aiResult.description.replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br />')}</p>` : prev.descriptionHtml,
    }));
    toast('AI suggestions copied into the edit form. Review them, then click Save to Shopify to apply.', 'info');
  };

  const currency = data?.currencyCode || gate.currency;
  const products = data?.items ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Shopify"
        icon={Package}
        title="Shopify Products"
        description={`Products synced from ${gate.status?.store?.storeName || 'your Shopify store'}. Changes are sent to Shopify only when you save.`}
        actions={
          gate.connected ? (
            <>
              <Button variant="secondary" onClick={() => { void gate.reload(); void load(); }} loading={gate.loading || loading}>
                {!(gate.loading || loading) && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                Refresh
              </Button>
              <Button variant="secondary" onClick={() => void syncNow()} loading={syncing}>
                {!syncing && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                Sync products
              </Button>
              <Button onClick={startCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New product
              </Button>
            </>
          ) : undefined
        }
      />

      <ShopifyGate gate={gate} onRetry={() => void gate.reload()}>
        <ShopifyStoreWarnings status={gate.status} />

        <div className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search title, SKU or handle…"
              className="input pl-9"
              aria-label="Search products"
            />
          </div>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="input w-full cursor-pointer sm:w-40" aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className="input w-full cursor-pointer sm:w-48" aria-label="Filter by category">
            <option value="all">All categories</option>
            {(data?.categories ?? []).map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>

        {loading && !data ? (
          <ShopifyLoading label="Loading products…" />
        ) : error && !data ? (
          <ShopifyError message={error} onRetry={() => void load()} />
        ) : products.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Package}
              title={search || status !== 'all' || category !== 'all' ? 'No products match these filters' : 'No products yet'}
              description={
                search || status !== 'all' || category !== 'all'
                  ? 'Clear the search or filters to see more products.'
                  : 'Connect and sync your Shopify store, or create a product to send to Shopify.'
              }
              action={gate.connected ? <Button onClick={startCreate}><Plus className="h-4 w-4" aria-hidden="true" />New product</Button> : undefined}
            />
          </div>
        ) : (
          <>
            {error && <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => openProduct(product)}
                  className="card card-hover flex flex-col overflow-hidden text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20"
                >
                  <div className="flex h-40 items-center justify-center bg-surface2/70">
                    {product.featuredImageUrl ? (
                      <img src={product.featuredImageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <ImageOff className="h-7 w-7 text-muted/50" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-2 text-[13.5px] font-bold leading-snug text-ink">{product.title}</h2>
                      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase', STATUS_STYLES[product.status] ?? STATUS_STYLES.ARCHIVED)}>
                        {product.status}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[11.5px] text-muted">
                      {[product.vendor, product.productType || product.category].filter(Boolean).join(' · ') || 'No category'}
                    </div>
                    <div className="mt-auto flex items-end justify-between gap-2 pt-3">
                      <div>
                        <div className="text-sm font-extrabold text-ink">{formatShopifyMoney(product.price, currency)}</div>
                        <div className="text-[11px] text-muted">{product.variants.length} variant{product.variants.length === 1 ? '' : 's'}</div>
                      </div>
                      <div className="text-right">
                        <div className={cn('text-xs font-bold', product.totalInventory <= 0 ? 'text-rose-600 dark:text-rose-400' : 'text-ink')}>
                          {product.totalInventory} in stock
                        </div>
                        <div className="text-[11px] text-muted">{product.sku || 'No SKU'}</div>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted">
                Showing {products.length} of {data?.totalCount ?? 0} products · synced {formatDateTime(data?.items[0]?.syncedAtUtc)}
              </span>
              {(data?.totalPages ?? 0) > 1 && (
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />Previous
                  </Button>
                  <span className="text-xs font-semibold text-ink">Page {page} of {data?.totalPages}</span>
                  <Button size="sm" variant="secondary" disabled={page >= (data?.totalPages ?? 1)} onClick={() => setPage((p) => p + 1)}>
                    Next<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </ShopifyGate>

      {/* Product detail modal */}
      <Modal
        open={Boolean(selected) && !editing}
        onClose={() => setSelected(null)}
        size="xl"
        title={selected?.title ?? 'Product'}
        description={selected ? `${selected.status} · ${selected.variants.length} variant(s) · updated on Shopify ${formatDateTime(selected.shopifyUpdatedAtUtc)}` : undefined}
        footer={
          selected ? (
            <>
              <Link to="/shopify/inventory" className="mr-auto inline-flex items-center rounded-xl px-2 py-2 text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">
                Update stock in Inventory
              </Link>
              <Button variant="secondary" onClick={() => startEdit(selected)}>Edit product</Button>
              <Button onClick={() => setSelected(null)}>Close</Button>
            </>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-5">
            {selected.images.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {selected.images.map((image) => (
                  <img key={image.id} src={image.url} alt={image.altText || ''} className="h-24 w-24 shrink-0 rounded-xl border border-line object-cover" />
                ))}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Price</div>
                <div className="mt-1 text-lg font-extrabold text-ink">{formatShopifyMoney(selected.price, currency)}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Total inventory</div>
                <div className="mt-1 text-lg font-extrabold text-ink">{selected.totalInventory}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Vendor</div>
                <div className="mt-1 text-sm text-ink">{selected.vendor || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Type / Category</div>
                <div className="mt-1 text-sm text-ink">{[selected.productType, selected.category].filter(Boolean).join(' / ') || '—'}</div>
              </div>
            </div>

            {selected.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selected.tags.map((tag) => <span key={tag} className="chip cursor-default">{tag}</span>)}
              </div>
            )}

            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Description</div>
              <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">{selected.descriptionText || 'No description.'}</p>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Variants</div>
              <div className="mt-2 overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="bg-surface2/60 text-[10.5px] uppercase tracking-[0.08em] text-muted">
                    <tr>
                      <th className="px-3 py-2 font-bold">Variant</th>
                      <th className="px-3 py-2 font-bold">SKU</th>
                      <th className="px-3 py-2 font-bold">Price</th>
                      <th className="px-3 py-2 font-bold">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {selected.variants.map((variant) => (
                      <tr key={variant.id}>
                        <td className="px-3 py-2 font-semibold text-ink">{variant.title}</td>
                        <td className="px-3 py-2 text-muted">{variant.sku || '—'}</td>
                        <td className="px-3 py-2 text-ink">{formatShopifyMoney(variant.price, currency)}</td>
                        <td className="px-3 py-2 text-ink">{variant.tracked ? variant.inventoryQuantity : 'Not tracked'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {(selected.seoTitle || selected.seoDescription) && (
              <div className="rounded-2xl border border-line bg-surface2/50 p-4 text-xs">
                <div className="font-bold text-ink">SEO</div>
                <div className="mt-1 text-ink">{selected.seoTitle || '—'}</div>
                <div className="mt-1 text-muted">{selected.seoDescription || '—'}</div>
              </div>
            )}

            {/* AI product assistant */}
            <section className="rounded-2xl border border-line p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="text-[13px] font-bold text-ink">AI product copy</div>
                    <p className="text-[11.5px] leading-relaxed text-muted">
                      Creates a description, SEO text, captions, hashtags and campaign ideas. Nothing changes on Shopify until you edit and save.
                    </p>
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => void generateCopy(selected)} loading={aiBusy}>
                  {!aiBusy && <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
                  Generate copy
                </Button>
              </div>
              {aiResult && (
                <div className="mt-4 space-y-3 border-t border-line pt-4 text-xs">
                  <AiBlock label="Suggested description" text={aiResult.description} />
                  <AiBlock label="SEO title" text={aiResult.seoTitle} />
                  <AiBlock label="SEO description" text={aiResult.seoDescription} />
                  {aiResult.captions.length > 0 && (
                    <div>
                      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Captions</div>
                      <ul className="mt-1 space-y-1.5">
                        {aiResult.captions.map((caption, index) => <li key={index} className="rounded-lg bg-surface2/60 px-3 py-2 leading-relaxed text-ink">{caption}</li>)}
                      </ul>
                    </div>
                  )}
                  {aiResult.hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {aiResult.hashtags.map((tag) => <span key={tag} className="chip cursor-default">{tag}</span>)}
                    </div>
                  )}
                  {aiResult.campaignIdeas.length > 0 && (
                    <div>
                      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Campaign ideas</div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-ink">
                        {aiResult.campaignIdeas.map((idea, index) => <li key={index}>{idea}</li>)}
                      </ul>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[10.5px] text-muted">{aiResult.provider} · {aiResult.model} · {aiResult.credits} credits left</span>
                    <Button size="sm" onClick={applyAiToDraft}>Use in edit form</Button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </Modal>

      {/* Create / edit modal */}
      <Modal
        open={creating || editing}
        onClose={() => !saving && (creating ? setCreating(false) : setEditing(false))}
        size="xl"
        title={creating ? 'New product' : 'Edit product'}
        description={creating ? 'The product is created on Shopify first. It appears here after Shopify confirms it.' : 'Changes are sent to Shopify when you click Save to Shopify.'}
        footer={
          <>
            <Button variant="secondary" onClick={() => (creating ? setCreating(false) : setEditing(false))} disabled={saving}>Cancel</Button>
            <Button onClick={() => void save()} loading={saving}>
              {saving ? 'Saving to Shopify…' : 'Save to Shopify'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}
          <div>
            <label className="label" htmlFor="product-title">Title</label>
            <input id="product-title" value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} maxLength={300} className="input" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="product-status">Status</label>
              <select id="product-status" value={draft.status} onChange={(event) => updateDraft('status', event.target.value)} className="input cursor-pointer">
                <option value="ACTIVE">Active</option>
                <option value="DRAFT">Draft</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="product-type">Product type</label>
              <input id="product-type" value={draft.productType} onChange={(event) => updateDraft('productType', event.target.value)} maxLength={120} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="product-vendor">Vendor</label>
              <input id="product-vendor" value={draft.vendor} onChange={(event) => updateDraft('vendor', event.target.value)} maxLength={120} className="input" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="product-description">Description (HTML)</label>
            <textarea id="product-description" value={draft.descriptionHtml} onChange={(event) => updateDraft('descriptionHtml', event.target.value)} rows={5} className="input resize-y font-mono text-xs" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="product-seo-title">SEO title</label>
              <input id="product-seo-title" value={draft.seoTitle} onChange={(event) => updateDraft('seoTitle', event.target.value)} maxLength={300} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="product-tags">Tags (comma separated)</label>
              <input id="product-tags" value={draft.tags} onChange={(event) => updateDraft('tags', event.target.value)} className="input" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="product-seo-description">SEO description</label>
            <textarea id="product-seo-description" value={draft.seoDescription} onChange={(event) => updateDraft('seoDescription', event.target.value)} maxLength={500} rows={2} className="input resize-y" />
          </div>
          <div>
            <label className="label" htmlFor="product-images">Image URLs (one per line, public https)</label>
            <textarea id="product-images" value={draft.imageUrls} onChange={(event) => updateDraft('imageUrls', event.target.value)} rows={2} className="input resize-y font-mono text-xs" placeholder="https://cdn.example.com/product.jpg" />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="label mb-0">Variants</div>
              <Button size="sm" variant="secondary" onClick={addVariant} disabled={draft.variants.length >= 100}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />Add variant
              </Button>
            </div>
            <div className="space-y-3">
              {draft.variants.map((variant, index) => (
                <div key={index} className="rounded-2xl border border-line bg-surface2/40 p-3.5">
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div>
                      <label className="text-[11px] font-bold text-muted">Title</label>
                      <input value={variant.title} onChange={(event) => updateVariant(index, { title: event.target.value })} className="input mt-1" placeholder="Default Title" />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-muted">SKU</label>
                      <input value={variant.sku} onChange={(event) => updateVariant(index, { sku: event.target.value })} className="input mt-1" disabled={Boolean(variant.shopifyVariantId) && !creating} placeholder="SKU-001" />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-muted">Price</label>
                      <input type="number" min={0} step="0.01" value={variant.price} onChange={(event) => updateVariant(index, { price: event.target.value })} className="input mt-1" />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-muted">Compare-at</label>
                      <input type="number" min={0} step="0.01" value={variant.compareAtPrice} onChange={(event) => updateVariant(index, { compareAtPrice: event.target.value })} className="input mt-1" placeholder="Optional" />
                    </div>
                  </div>
                  {draft.variants.length > 1 && (
                    <button type="button" onClick={() => removeVariant(index)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline dark:text-rose-400">
                      <Trash2 className="h-3 w-3" aria-hidden="true" />Remove variant
                    </button>
                  )}
                  {variant.shopifyVariantId && !creating && (
                    <p className="mt-1.5 text-[10.5px] text-muted">SKU of an existing variant is kept as-is on Shopify. New variants use the Title option only.</p>
                  )}
                </div>
              ))}
            </div>
            <p className="help">Luma sends variants as the Shopify &ldquo;Title&rdquo; option. SKU is set only when a variant is created.</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function AiBlock({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <p className="mt-1 whitespace-pre-wrap leading-relaxed text-ink">{text || '—'}</p>
    </div>
  );
}
