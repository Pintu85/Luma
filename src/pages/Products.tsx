import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Image as ImageIcon, Loader2, Package, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { cn, errorMessage, readImageAsDataUrl, uid } from '@/lib/utils';
import { readStorage, writeStorage } from '@/services/storageService';
import { readApiSession } from '@/services/authService';
import { uploadImage } from '@/services/mediaApi';
import { removeBackground } from '@/services/backgroundRemovalApi';
import {
  createProductOnApi,
  deleteProductOnApi,
  fetchProducts,
  importProductsOnApi,
  updateProductOnApi,
  type ProductInput,
} from '@/services/productApi';
import { useAppStore } from '@/store/useAppStore';
import type { Product } from '@/types';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'];

interface ProductForm {
  name: string;
  category: string;
  price: string;
  currency: string;
  sku: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
}

const EMPTY_FORM: ProductForm = {
  name: '',
  category: '',
  price: '',
  currency: 'INR',
  sku: '',
  description: '',
  imageUrl: '',
  isActive: true,
};

function formFromProduct(product: Product): ProductForm {
  return {
    name: product.name,
    category: product.category,
    price: String(product.price),
    currency: product.currency || 'INR',
    sku: product.sku,
    description: product.description,
    imageUrl: product.imageUrl,
    isActive: product.isActive,
  };
}

function formatPrice(price: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: Number.isInteger(price) ? 0 : 2,
    }).format(price);
  } catch {
    return `${currency} ${price}`;
  }
}

function validateForm(form: ProductForm): string {
  const name = form.name.trim();
  if (name.length < 2 || name.length > 120) return 'Product name must be 2 to 120 characters.';
  if (form.category.trim().length > 60) return 'Category must be 60 characters or fewer.';
  if (form.price.trim() === '' || Number.isNaN(Number(form.price))) return 'Enter a price, like 499 or 1499.50.';
  if (Number(form.price) < 0) return 'Price cannot be negative.';
  if (Number(form.price) > 100000000) return 'Price is too large.';
  if (form.sku.trim().length > 60) return 'SKU must be 60 characters or fewer.';
  if (form.description.trim().length > 2000) return 'Description must be 2000 characters or fewer.';
  return '';
}

export function Products() {
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const authMode = useAppStore((state) => state.authMode);
  const toast = useAppStore((state) => state.toast);
  const apiMode = authMode === 'api';

  const activeBusiness = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importSource, setImportSource] = useState('dummyjson');
  const [importBusy, setImportBusy] = useState(false);
  const [importStoreUrl, setImportStoreUrl] = useState('');
  const [importAccessToken, setImportAccessToken] = useState('');
  const [importConsumerKey, setImportConsumerKey] = useState('');
  const [importConsumerSecret, setImportConsumerSecret] = useState('');
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [removingBg, setRemovingBg] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bgFileRef = useRef<HTMLInputElement>(null);

  const localKey = activeBusiness ? `products:${activeBusiness.id}` : '';

  useEffect(() => {
    if (!activeBusiness) return;
    let cancelled = false;
    const session = readApiSession();
    setLoadError('');
    if (apiMode && session) {
      setLoading(true);
      fetchProducts(session.token, activeBusiness.id)
        .then((items) => {
          if (!cancelled) setProducts(items);
        })
        .catch((error) => {
          if (!cancelled) {
            setProducts([]);
            setLoadError(errorMessage(error));
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setProducts(readStorage<Product[]>(localKey, []));
    }
    return () => {
      cancelled = true;
    };
  }, [activeBusiness, apiMode, localKey]);

  const activeCount = useMemo(() => products.filter((product) => product.isActive).length, [products]);

  if (!activeBusiness) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Add a business first.</div>;
  }

  const setField = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    if (formError) setFormError('');
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setForm(formFromProduct(product));
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditing(null);
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadBusy(true);
    try {
      const session = readApiSession();
      if (apiMode && session) {
        setField('imageUrl', await uploadImage(session.token, file));
      } else {
        setField('imageUrl', await readImageAsDataUrl(file, 900, 0.78));
      }
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setUploadBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleImportProducts = async () => {
    if (!activeBusiness) return;
    const session = readApiSession();
    if (!apiMode || !session) {
      toast('Product import needs the Luma API. Sign in with the server.', 'info');
      return;
    }
    setImportBusy(true);
    try {
      const result = await importProductsOnApi(session.token, activeBusiness.id, {
        source: importSource,
        storeUrl: importStoreUrl || undefined,
        accessToken: importAccessToken || undefined,
        consumerKey: importConsumerKey || undefined,
        consumerSecret: importConsumerSecret || undefined,
      });
      const session2 = readApiSession();
      if (session2) {
        setProducts(await fetchProducts(session2.token, activeBusiness.id));
      }
      toast(`Imported ${result.imported} products from ${result.source}.`, 'success');
      setImportOpen(false);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setImportBusy(false);
    }
  };

  const handleRemoveBackground = async (file: File | undefined) => {
    if (!file) return;
    if (!apiMode) {
      toast('Background removal needs the Luma API. Sign in with the server.', 'info');
      if (bgFileRef.current) bgFileRef.current.value = '';
      return;
    }
    setRemovingBg(true);
    try {
      setField('imageUrl', await removeBackground(file));
      toast('Background removed.', 'success');
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setRemovingBg(false);
      if (bgFileRef.current) bgFileRef.current.value = '';
    }
  };

  const handleSave = async () => {
    const error = validateForm(form);
    if (error) {
      setFormError(error);
      return;
    }
    const input: ProductInput = {
      name: form.name.trim(),
      category: form.category.trim(),
      price: Number(form.price),
      currency: form.currency,
      sku: form.sku.trim(),
      description: form.description.trim(),
      imageUrl: form.imageUrl,
      isActive: form.isActive,
    };

    setSaving(true);
    try {
      const session = readApiSession();
      if (apiMode && session) {
        if (editing) {
          const updated = await updateProductOnApi(session.token, activeBusiness.id, editing.id, input);
          setProducts((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
          toast('Product updated.', 'success');
        } else {
          const created = await createProductOnApi(session.token, activeBusiness.id, input);
          setProducts((previous) => [created, ...previous]);
          toast(`${created.name} added to your catalogue.`, 'success');
        }
      } else {
        const now = new Date().toISOString();
        let next: Product[];
        if (editing) {
          next = products.map((item) =>
            item.id === editing.id
              ? { ...item, ...input, updatedAt: now }
              : item,
          );
          toast('Product updated.', 'success');
        } else {
          const created: Product = {
            ...input,
            id: uid('prod'),
            businessId: activeBusiness.id,
            createdAt: now,
            updatedAt: now,
          };
          next = [created, ...products];
          toast(`${created.name} added to your catalogue.`, 'success');
        }
        writeStorage(localKey, next);
        setProducts(next);
      }
      setModalOpen(false);
      setEditing(null);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const session = readApiSession();
      if (apiMode && session) {
        await deleteProductOnApi(session.token, activeBusiness.id, deleteTarget.id);
      } else {
        writeStorage(localKey, products.filter((item) => item.id !== deleteTarget.id));
      }
      setProducts((previous) => previous.filter((item) => item.id !== deleteTarget.id));
      toast(`${deleteTarget.name} removed.`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue"
        icon={Package}
        title="Products"
        description={`Products for ${activeBusiness.name}. Use them as the source for posts, reels and promotions.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import products
            </Button>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add product
            </Button>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          {products.length} {products.length === 1 ? 'product' : 'products'} · {activeCount} active
        </span>
        <span>
          {apiMode
            ? 'Saved to your account on the server. Images are stored in the API uploads folder.'
            : 'Saved in this browser (local demo).'}
        </span>
      </div>

      {loadError && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          Could not load products: {loadError}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="card overflow-hidden">
              <div className="skeleton h-40 w-full rounded-none" />
              <div className="space-y-3 p-5">
                <div className="skeleton h-4 w-2/3" />
                <div className="skeleton h-3 w-1/3" />
                <div className="skeleton h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
            <Package className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-base font-bold text-ink">No products yet</h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
            Add your first product with a photo, price and short description. Products help Luma write posts about what you sell.
          </p>
          <Button className="mt-5" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add product
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
            <article key={product.id} className="card flex flex-col overflow-hidden">
              <div className="relative h-40 w-full bg-surface2">
                {product.imageUrl ? (
                  <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-muted/60">
                    <ImageIcon className="h-8 w-8" aria-hidden="true" />
                  </div>
                )}
                <span
                  className={cn(
                    'absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] backdrop-blur',
                    product.isActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
                  )}
                >
                  {product.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[15px] font-bold leading-snug text-ink">{product.name}</h3>
                  <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-ink">
                    {formatPrice(product.price, product.currency)}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  {product.category && (
                    <span className="rounded-full bg-brand-500/10 px-2 py-0.5 font-bold text-brand-700 dark:text-brand-200">
                      {product.category}
                    </span>
                  )}
                  {product.sku && <span className="font-mono">SKU {product.sku}</span>}
                </div>
                {product.description && (
                  <p className="mt-2.5 line-clamp-3 text-[13px] leading-relaxed text-muted">{product.description}</p>
                )}
                <div className="mt-auto flex items-center justify-end gap-1.5 pt-4">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(product)}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(product)} aria-label={`Delete ${product.name}`}>
                    <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? 'Edit product' : 'Add product'}
        description={editing ? 'Update the details and save.' : `Add a product to ${activeBusiness.name}.`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={saving}>
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel
            </Button>
            <Button onClick={() => void handleSave()} loading={saving}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {editing ? 'Save changes' : 'Add product'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="product-name" className="label">
                Product name <span className="text-rose-500">*</span>
              </label>
              <input
                id="product-name"
                value={form.name}
                onChange={(event) => setField('name', event.target.value)}
                maxLength={120}
                placeholder="e.g. Spring Burst Bouquet"
                className="input"
              />
            </div>
            <div>
              <label htmlFor="product-category" className="label">
                Category
              </label>
              <input
                id="product-category"
                value={form.category}
                onChange={(event) => setField('category', event.target.value)}
                maxLength={60}
                placeholder="e.g. Bouquets"
                className="input"
              />
            </div>
            <div>
              <label htmlFor="product-sku" className="label">
                SKU
              </label>
              <input
                id="product-sku"
                value={form.sku}
                onChange={(event) => setField('sku', event.target.value)}
                maxLength={60}
                placeholder="e.g. BLM-SPR-01"
                className="input"
              />
            </div>
            <div>
              <label htmlFor="product-price" className="label">
                Price <span className="text-rose-500">*</span>
              </label>
              <input
                id="product-price"
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(event) => setField('price', event.target.value)}
                placeholder="1499"
                className="input"
              />
            </div>
            <div>
              <label htmlFor="product-currency" className="label">
                Currency
              </label>
              <Select id="product-currency" value={form.currency} onChange={(event) => setField('currency', event.target.value)}>
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="product-description" className="label">
                Description
              </label>
              <textarea
                id="product-description"
                value={form.description}
                onChange={(event) => setField('description', event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="What is it, and why should customers care?"
                className="input resize-y leading-relaxed"
              />
            </div>
            <div className="sm:col-span-2">
              <span className="label">Product image</span>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface2 text-muted/60">
                  {form.imageUrl ? (
                    <img src={form.imageUrl} alt="Product preview" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="h-7 w-7" aria-hidden="true" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileRef}
                    id="product-image-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif"
                    className="sr-only"
                    onChange={(event) => void handleImageUpload(event.target.files?.[0])}
                  />
                  <label
                    htmlFor="product-image-upload"
                    className={cn('btn btn-secondary h-10 cursor-pointer px-4', uploadBusy && 'pointer-events-none opacity-60')}
                  >
                    {uploadBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                    {form.imageUrl ? 'Replace image' : 'Upload image'}
                  </label>
                  <label
                    htmlFor="product-bg-remove"
                    className={cn('btn btn-secondary h-10 cursor-pointer px-4', (removingBg || !apiMode) && 'pointer-events-none opacity-60')}
                  >
                    {removingBg ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImageIcon className="h-4 w-4" aria-hidden="true" />}
                    Remove background
                  </label>
                  <input id="product-bg-remove" ref={bgFileRef} type="file" accept="image/jpeg,image/png,image/webp,image/bmp" className="sr-only" onChange={(event) => void handleRemoveBackground(event.target.files?.[0])} />
                  {form.imageUrl && (
                    <Button variant="ghost" size="sm" onClick={() => setField('imageUrl', '')}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>
              <p className="help">
                {apiMode
                  ? 'JPG, PNG, WebP, GIF, BMP or AVIF up to 10 MB. The image uploads to the server.'
                  : 'PNG, JPG or WebP. The image is resized and saved in this browser.'}
              </p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="product-active" className="flex cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-ink">
                <input
                  id="product-active"
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => setField('isActive', event.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded border-line accent-[#6d4aff]"
                />
                Active product (shows as available in your catalogue)
              </label>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => !importBusy && setImportOpen(false)}
        title="Import products"
        description="Bring products in from DummyJSON, Shopify or WooCommerce."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportOpen(false)} disabled={importBusy}>
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel
            </Button>
            <Button onClick={() => void handleImportProducts()} loading={importBusy}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Source</label>
            <Select value={importSource} onChange={(event) => setImportSource(event.target.value)}>
              <option value="dummyjson">DummyJSON (demo, no keys)</option>
              <option value="shopify">Shopify (needs store URL + access token)</option>
              <option value="woocommerce">WooCommerce (needs store URL + consumer keys)</option>
            </Select>
          </div>
          {(importSource === 'shopify' || importSource === 'woocommerce') && (
            <div>
              <label className="label">Store URL</label>
              <input className="input" value={importStoreUrl} onChange={(event) => setImportStoreUrl(event.target.value)} placeholder="https://your-store.myshopify.com" />
            </div>
          )}
          {importSource === 'shopify' && (
            <div>
              <label className="label">Access token</label>
              <input className="input" value={importAccessToken} onChange={(event) => setImportAccessToken(event.target.value)} />
            </div>
          )}
          {importSource === 'woocommerce' && (
            <>
              <div>
                <label className="label">Consumer key</label>
                <input className="input" value={importConsumerKey} onChange={(event) => setImportConsumerKey(event.target.value)} />
              </div>
              <div>
                <label className="label">Consumer secret</label>
                <input className="input" value={importConsumerSecret} onChange={(event) => setImportConsumerSecret(event.target.value)} />
              </div>
            </>
          )}
          <p className="help">Products are added to the active business. Duplicates are not removed automatically.</p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => (!deleting ? setDeleteTarget(null) : undefined)}
        onConfirm={() => void handleDelete()}
        title="Delete this product?"
        description={deleteTarget ? `${deleteTarget.name} will be removed from your catalogue.` : ''}
        confirmLabel="Delete product"
        loading={deleting}
      />
    </div>
  );
}
