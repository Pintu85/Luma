import { useEffect, useMemo, useRef, useState } from 'react';
import { AtSign, Check, Globe, Loader2, MapPin, Plus, Save, Sparkles, Store, Trash2, Upload, X } from 'lucide-react';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { BRAND_TONES, BUSINESS_CATEGORIES } from '@/lib/constants';
import { cn, errorMessage, isValidEmail, isValidHttpUrl, normalizeInstagram, readImageAsDataUrl, safeColor } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { readApiSession } from '@/services/authService';
import { uploadImage } from '@/services/mediaApi';
import type { Business } from '@/types';

interface BusinessForm {
  name: string;
  category: string;
  description: string;
  website: string;
  instagram: string;
  logoUrl: string;
  brandColors: string[];
  brandTone: string;
  targetAudience: string;
  location: string;
  contactEmail: string;
  contactPhone: string;
}

type FormErrors = Partial<Record<keyof BusinessForm, string>>;

const EMPTY_FORM: BusinessForm = {
  name: '',
  category: '',
  description: '',
  website: '',
  instagram: '',
  logoUrl: '',
  brandColors: ['#6d4aff', '#f0b7b1', '#fff1e6'],
  brandTone: '',
  targetAudience: '',
  location: '',
  contactEmail: '',
  contactPhone: '',
};

const EXTRA_COLORS = ['#1f2937', '#c6f432', '#f59e0b', '#38bdf8', '#fb7185', '#34d399', '#a78bfa'];

function formFromBusiness(business: Business): BusinessForm {
  return {
    name: business.name,
    category: business.category,
    description: business.description,
    website: business.website,
    instagram: business.instagram,
    logoUrl: business.logoUrl ?? '',
    brandColors: business.brandColors.length > 0 ? [...business.brandColors] : ['#6d4aff'],
    brandTone: business.brandTone,
    targetAudience: business.targetAudience,
    location: business.location,
    contactEmail: business.contactEmail ?? '',
    contactPhone: business.contactPhone ?? '',
  };
}

function validateForm(form: BusinessForm): FormErrors {
  const errors: FormErrors = {};
  if (!form.name.trim()) errors.name = 'Business name is required.';
  else if (form.name.trim().length < 2) errors.name = 'Use at least 2 characters.';
  else if (form.name.trim().length > 60) errors.name = 'Keep the name under 60 characters.';
  if (!form.category) errors.category = 'Choose a business category.';
  if (!form.description.trim()) errors.description = 'Add a short description of your business.';
  else if (form.description.trim().length < 20) errors.description = 'Write at least 20 characters so AI has useful context.';
  else if (form.description.trim().length > 600) errors.description = 'Keep the description under 600 characters.';
  if (form.website.trim() && !isValidHttpUrl(form.website.trim())) {
    errors.website = 'Enter a full URL starting with http:// or https://.';
  }
  const instagram = normalizeInstagram(form.instagram);
  if (!instagram) errors.instagram = 'Add your Instagram username.';
  else if (!/^@[a-zA-Z0-9._]{2,30}$/.test(instagram)) errors.instagram = 'Use 2 to 30 letters, numbers, dots or underscores.';
  if (!form.location.trim()) errors.location = 'Add your city or area.';
  if (form.contactEmail.trim() && !isValidEmail(form.contactEmail.trim())) errors.contactEmail = 'Enter a valid email or leave it empty.';
  if (form.contactPhone.trim() && !/^\+?[0-9 ()-]{7,20}$/.test(form.contactPhone.trim())) errors.contactPhone = 'Enter a valid phone number or leave it empty.';
  if (!form.targetAudience.trim()) errors.targetAudience = 'Describe who you want to reach.';
  if (!form.brandTone) errors.brandTone = 'Choose a brand tone.';
  if (form.brandColors.length === 0) errors.brandColors = 'Add at least one brand colour.';
  if (form.brandColors.length > 6) errors.brandColors = 'Use up to 6 brand colours.';
  return errors;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{message}</p>;
}

export function Business() {
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const updateBusiness = useAppStore((state) => state.updateBusiness);
  const addBusiness = useAppStore((state) => state.addBusiness);
  const authMode = useAppStore((state) => state.authMode);
  const apiMode = authMode === 'api';
  const toast = useAppStore((state) => state.toast);

  const activeBusiness = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];

  const [mode, setMode] = useState<'edit' | 'create'>('edit');
  const [form, setForm] = useState<BusinessForm>(() => (activeBusiness ? formFromBusiness(activeBusiness) : EMPTY_FORM));
  const [errors, setErrors] = useState<FormErrors>({});
  const [logoBusy, setLogoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load the active business when the workspace or saved data changes.
  useEffect(() => {
    const current = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];
    if (current) {
      setForm(formFromBusiness(current));
      setErrors({});
      setMode('edit');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBusinessId, businesses]);

  const baseline = useMemo(() => (mode === 'create' ? EMPTY_FORM : activeBusiness ? formFromBusiness(activeBusiness) : EMPTY_FORM), [mode, activeBusiness]);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);

  function startCreate() {
    setMode('create');
    setForm(EMPTY_FORM);
    setErrors({});
  }
  if (!activeBusiness && mode !== 'create') {
    return (
      <div className="card p-8 text-center text-sm text-muted">
        No business profile found.
        <div className="mt-4 flex justify-center">
          <Button onClick={startCreate}><Plus className="h-4 w-4" aria-hidden="true" /> Add business</Button>
        </div>
      </div>
    );
  }

  const setField = <K extends keyof BusinessForm>(key: K, value: BusinessForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    if (errors[key]) setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const cancelCreate = () => {
    if (!activeBusiness) return;
    setMode('edit');
    setForm(formFromBusiness(activeBusiness));
    setErrors({});
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    setLogoBusy(true);
    try {
      const session = readApiSession();
      if (apiMode && session) {
        setField('logoUrl', await uploadImage(session.token, file));
      } else {
        setField('logoUrl', await readImageAsDataUrl(file, 256, 0.85));
      }
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setLogoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const addColor = () => {
    if (form.brandColors.length >= 6) {
      toast('You can add up to 6 brand colours.', 'info');
      return;
    }
    const used = new Set(form.brandColors.map((color) => color.toLowerCase()));
    setField('brandColors', [...form.brandColors, EXTRA_COLORS.find((color) => !used.has(color)) ?? '#6d4aff']);
  };

  const removeColor = (index: number) => {
    if (form.brandColors.length <= 1) {
      toast('Keep at least one brand colour.', 'info');
      return;
    }
    setField('brandColors', form.brandColors.filter((_, colorIndex) => colorIndex !== index));
  };

  const handleSave = async () => {
    const nextErrors = validateForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast('Please fix the highlighted fields before saving.', 'error');
      const firstKey = Object.keys(nextErrors)[0];
      const element = document.querySelector<HTMLElement>(`[data-field="${firstKey}"]`);
      element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      element?.querySelector<HTMLElement>('input, textarea, select')?.focus({ preventScroll: true });
      return;
    }
    const payload: Omit<Business, 'id'> = {
      name: form.name.trim(),
      category: form.category,
      description: form.description.trim(),
      website: form.website.trim(),
      instagram: normalizeInstagram(form.instagram),
      logoUrl: form.logoUrl,
      brandColors: form.brandColors.map((color) => safeColor(color, '#6d4aff')),
      brandTone: form.brandTone,
      targetAudience: form.targetAudience.trim(),
      location: form.location.trim(),
      contactEmail: form.contactEmail.trim(),
      contactPhone: form.contactPhone.trim(),
    };
    setSaving(true);
    try {
      if (mode === 'create') {
        const created = await addBusiness(payload);
        if (created) {
          setMode('edit');
          toast(`${created.name} added and set as your active business.`, 'success');
        }
        return;
      }
      if (await updateBusiness(activeBusiness.id, payload)) {
        toast('Business profile saved. AI results will use these details.', 'success');
      }
    } finally {
      setSaving(false);
    }
  };

  const previewBusiness = {
    name: form.name.trim() || 'Your business name',
    brandColors: form.brandColors,
    logoUrl: form.logoUrl,
  };
  const previewColor = safeColor(form.brandColors[0] ?? '#6d4aff', '#6d4aff');
  const previewColor2 = safeColor(form.brandColors[1] ?? '#b9a5ff', '#b9a5ff');

  return (
    <div>
      <PageHeader
        eyebrow="Brand profile"
        icon={Store}
        title={mode === 'create' ? 'Add a new business' : 'My Business'}
        description={
          mode === 'create'
            ? 'Give Luma the basics about this brand. All AI tools will use these details.'
            : 'Keep your brand details current. The AI studio uses them to write captions, scripts and ideas in your voice.'
        }
        actions={
          mode === 'create' ? (
            <>
              {activeBusiness && <Button variant="secondary" onClick={cancelCreate} disabled={saving}><X className="h-4 w-4" aria-hidden="true" />Cancel</Button>}
              <Button onClick={() => void handleSave()} loading={saving}>{!saving && <Check className="h-4 w-4" aria-hidden="true" />}{saving ? 'Creating…' : 'Create business'}</Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={startCreate} disabled={saving}><Plus className="h-4 w-4" aria-hidden="true" />Add business</Button>
              <Button onClick={() => void handleSave()} loading={saving} disabled={!dirty}>{!saving && <Save className="h-4 w-4" aria-hidden="true" />}{saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</Button>
            </>
          )
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          {mode === 'create' && (
            <div className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 p-4 text-sm leading-relaxed text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />
              <span>
                You are creating a new business profile.{' '}
                {apiMode
                  ? 'It will be saved to your account on the server and selected as your active workspace.'
                  : 'It will be saved in this browser and selected as your active workspace.'}
              </span>
            </div>
          )}

          <section className="card p-5 sm:p-6" aria-label="Brand basics">
            <div className="mb-5">
              <h2 className="text-[15px] font-bold tracking-tight text-ink">Brand basics</h2>
              <p className="mt-1 text-[13px] text-muted">The details customers see first.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div data-field="name">
                <label htmlFor="biz-name" className="label">Business name <span className="text-rose-500">*</span></label>
                <input id="biz-name" value={form.name} onChange={(event) => setField('name', event.target.value)} placeholder="e.g. Bloom & Co. Florals" maxLength={80} className={cn('input', errors.name && 'input-error')} aria-invalid={Boolean(errors.name)} />
                <FieldError message={errors.name} />
              </div>
              <div data-field="category">
                <label htmlFor="biz-category" className="label">Business category <span className="text-rose-500">*</span></label>
                <Select id="biz-category" value={form.category} onChange={(event) => setField('category', event.target.value)} className={cn(errors.category && 'input-error')} aria-invalid={Boolean(errors.category)}>
                  <option value="">Select a category</option>
                  {BUSINESS_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                </Select>
                <FieldError message={errors.category} />
              </div>
              <div className="sm:col-span-2" data-field="description">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="biz-description" className="label">Business description <span className="text-rose-500">*</span></label>
                  <span className="mb-1.5 text-[11px] tabular-nums text-muted">{form.description.trim().length}/600</span>
                </div>
                <textarea id="biz-description" value={form.description} onChange={(event) => setField('description', event.target.value)} placeholder="What do you offer, and what makes it worth talking about?" rows={4} maxLength={620} className={cn('input resize-y leading-relaxed', errors.description && 'input-error')} aria-invalid={Boolean(errors.description)} />
                {errors.description ? <FieldError message={errors.description} /> : <p className="help">Luma uses this to understand your brand when it writes captions and ideas.</p>}
              </div>
              <div data-field="website">
                <label htmlFor="biz-website" className="label">Website</label>
                <input id="biz-website" type="url" value={form.website} onChange={(event) => setField('website', event.target.value)} placeholder="https://yourbusiness.com" className={cn('input', errors.website && 'input-error')} aria-invalid={Boolean(errors.website)} />
                {errors.website ? <FieldError message={errors.website} /> : <p className="help">Optional. Must start with http:// or https://.</p>}
              </div>
              <div data-field="instagram">
                <label htmlFor="biz-instagram" className="label">Instagram username <span className="text-rose-500">*</span></label>
                <input id="biz-instagram" value={form.instagram} onChange={(event) => setField('instagram', event.target.value)} onBlur={() => form.instagram.trim() && setField('instagram', normalizeInstagram(form.instagram))} placeholder="@yourbrand" className={cn('input', errors.instagram && 'input-error')} aria-invalid={Boolean(errors.instagram)} />
                {errors.instagram ? <FieldError message={errors.instagram} /> : <p className="help">Just the handle. We add the @ if you forget it.</p>}
              </div>
              <div className="sm:col-span-2" data-field="location">
                <label htmlFor="biz-location" className="label">Business location <span className="text-rose-500">*</span></label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input id="biz-location" value={form.location} onChange={(event) => setField('location', event.target.value)} placeholder="e.g. Bandra West, Mumbai" className={cn('input pl-10', errors.location && 'input-error')} aria-invalid={Boolean(errors.location)} />
                </div>
                <FieldError message={errors.location} />
              </div>
              <div data-field="contactEmail">
                <label htmlFor="biz-contact-email" className="label">Contact email <span className="font-normal text-muted">(optional)</span></label>
                <input id="biz-contact-email" type="email" value={form.contactEmail} onChange={(event) => setField('contactEmail', event.target.value)} placeholder="hello@yourbusiness.com" className={cn('input', errors.contactEmail && 'input-error')} aria-invalid={Boolean(errors.contactEmail)} />
                <FieldError message={errors.contactEmail} />
              </div>
              <div data-field="contactPhone">
                <label htmlFor="biz-contact-phone" className="label">Contact phone <span className="font-normal text-muted">(optional)</span></label>
                <input id="biz-contact-phone" type="tel" value={form.contactPhone} onChange={(event) => setField('contactPhone', event.target.value)} placeholder="+91 98765 43210" className={cn('input', errors.contactPhone && 'input-error')} aria-invalid={Boolean(errors.contactPhone)} />
                <FieldError message={errors.contactPhone} />
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6" aria-label="Brand voice and audience">
            <div className="mb-5">
              <h2 className="text-[15px] font-bold tracking-tight text-ink">Voice & audience</h2>
              <p className="mt-1 text-[13px] text-muted">How you sound, and who you are speaking to.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div data-field="brandTone">
                <label htmlFor="biz-tone" className="label">Brand tone <span className="text-rose-500">*</span></label>
                <Select id="biz-tone" value={form.brandTone} onChange={(event) => setField('brandTone', event.target.value)} className={cn(errors.brandTone && 'input-error')} aria-invalid={Boolean(errors.brandTone)}>
                  <option value="">Select a tone</option>
                  {BRAND_TONES.map((tone) => <option key={tone} value={tone}>{tone}</option>)}
                </Select>
                <FieldError message={errors.brandTone} />
              </div>
              <div data-field="targetAudience">
                <label htmlFor="biz-audience" className="label">Target audience <span className="text-rose-500">*</span></label>
                <input id="biz-audience" value={form.targetAudience} onChange={(event) => setField('targetAudience', event.target.value)} placeholder="e.g. Busy professionals aged 25 to 40" className={cn('input', errors.targetAudience && 'input-error')} aria-invalid={Boolean(errors.targetAudience)} />
                {errors.targetAudience ? <FieldError message={errors.targetAudience} /> : <p className="help">This becomes the default audience in AI Post Creator.</p>}
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6" aria-label="Brand identity">
            <div className="mb-5">
              <h2 className="text-[15px] font-bold tracking-tight text-ink">Brand identity</h2>
              <p className="mt-1 text-[13px] text-muted">Your logo and colours appear in previews and Instagram layouts.</p>
            </div>
            <div className="grid gap-6">
              <div>
                <span className="label">Business logo</span>
                <div className="flex flex-wrap items-center gap-4">
                  <BusinessAvatar business={previewBusiness} size="lg" />
                  <div className="flex flex-wrap items-center gap-2">
                    <input ref={fileInputRef} id="biz-logo-upload" type="file" accept="image/*" className="sr-only" onChange={(event) => void handleLogoUpload(event.target.files?.[0])} />
                    <label htmlFor="biz-logo-upload" className={cn('btn btn-secondary h-10 cursor-pointer px-4', logoBusy && 'pointer-events-none opacity-60')}>
                      {logoBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                      {form.logoUrl ? 'Replace logo' : 'Upload logo'}
                    </label>
                    {form.logoUrl && (
                      <Button variant="ghost" size="sm" onClick={() => setField('logoUrl', '')}><Trash2 className="h-4 w-4" aria-hidden="true" />Remove</Button>
                    )}
                  </div>
                </div>
                <p className="help">
                  {apiMode
                    ? 'JPG, PNG, WebP, GIF, BMP or AVIF up to 10 MB. The logo is uploaded to the server.'
                    : 'PNG, JPG or WebP. The image is resized and saved in this browser. Without a logo, we use your initials.'}
                </p>
              </div>

              <div data-field="brandColors">
                <div className="flex items-center justify-between gap-3">
                  <span className="label mb-0">Brand colours</span>
                  <span className="text-[11px] font-medium text-muted">{form.brandColors.length} of 6</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2.5">
                  {form.brandColors.map((color, index) => (
                    <div key={`${index}-${color}`} className="flex items-center gap-2 rounded-xl border border-line bg-surface2/50 p-1.5">
                      <input type="color" value={safeColor(color, '#6d4aff')} onChange={(event) => setField('brandColors', form.brandColors.map((item, colorIndex) => (colorIndex === index ? event.target.value : item)))} className="h-8 w-9 shrink-0 rounded-[9px]" aria-label={`Brand colour ${index + 1}`} />
                      <span className="font-mono text-[11px] font-bold uppercase tracking-wide text-ink">{safeColor(color, '#6d4aff')}</span>
                      <button type="button" onClick={() => removeColor(index)} disabled={form.brandColors.length <= 1} className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30" aria-label={`Remove brand colour ${index + 1}`}><X className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                  <button type="button" onClick={addColor} disabled={form.brandColors.length >= 6} className="inline-flex h-[46px] items-center gap-1.5 rounded-xl border border-dashed border-line px-3.5 text-xs font-bold text-muted transition hover:border-brand-300 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-40">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />Add colour
                  </button>
                </div>
                <FieldError message={errors.brandColors} />
                <p className="help">Use the colour box to pick a shade. The first two colours create your avatar gradient.</p>
              </div>
            </div>
          </section>

          {mode === 'edit' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-3.5">
              <p className="text-xs leading-relaxed text-muted">
                {dirty ? 'You have unsaved changes.' : apiMode ? 'All changes are saved to your account.' : 'All changes are saved in this browser.'}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => { setForm(baseline); setErrors({}); }} disabled={!dirty}>Discard changes</Button>
                <Button size="sm" onClick={handleSave} disabled={!dirty}><Save className="h-4 w-4" aria-hidden="true" />Save changes</Button>
              </div>
            </div>
          )}
        </div>

        <aside className="min-w-0 space-y-4 xl:sticky xl:top-[96px] xl:self-start">
          <div className="card overflow-hidden">
            <div className="relative h-[92px] w-full" style={{ backgroundImage: `linear-gradient(120deg, ${previewColor} 0%, ${previewColor2} 100%)` }}>
              <div className="absolute -right-6 -top-10 h-32 w-32 rounded-full bg-white/15" aria-hidden="true" />
              <div className="absolute right-14 top-5 h-14 w-14 rounded-full border border-white/25" aria-hidden="true" />
              <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
                {mode === 'create' ? 'New profile' : 'Active workspace'}
              </span>
            </div>
            <div className="px-5 pb-5">
              <div className="-mt-8 w-fit rounded-2xl ring-4 ring-surface"><BusinessAvatar business={previewBusiness} size="xl" /></div>
              <h2 className="mt-3 break-words text-lg font-extrabold leading-tight tracking-tight text-ink">{form.name.trim() || 'Your business name'}</h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="rounded-full bg-brand-500/10 px-2.5 py-1 font-bold text-brand-700 dark:text-brand-200">{form.category || 'Category'}</span>
                {form.brandTone && <span className="font-medium">{form.brandTone}</span>}
              </div>
              <p className="mt-3 line-clamp-5 text-[13px] leading-relaxed text-muted">{form.description.trim() || 'Your business description will appear here. Tell customers what you do and why it matters.'}</p>
              <div className="mt-4 space-y-2 border-t border-line pt-4 text-[13px]">
                <div className="flex items-center gap-2.5 text-ink"><AtSign className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" /><span className="truncate font-semibold">{normalizeInstagram(form.instagram) || '@yourbrand'}</span></div>
                {form.location.trim() && <div className="flex items-center gap-2.5 text-ink"><MapPin className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" /><span className="truncate">{form.location.trim()}</span></div>}
                {form.website.trim() && <div className="flex items-center gap-2.5 text-ink"><Globe className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" /><span className="truncate">{form.website.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '')}</span></div>}
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="flex items-center gap-2 text-[13px] font-bold text-ink"><Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden="true" />How Luma uses this profile</h3>
            <ul className="mt-3 space-y-2.5">
              {['Writes captions and ideas in your brand tone.', 'Picks hashtags that fit your category and city.', 'Personalises Reel scripts for your audience.', 'Adds your logo and colours to content previews.'].map((line) => (
                <li key={line} className="flex items-start gap-2.5 text-[13px] leading-snug text-muted">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-300"><Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" /></span>
                  {line}
                </li>
              ))}
            </ul>
          </div>
          {mode === 'edit' && businesses.length > 1 && (
            <div className="rounded-2xl border border-line bg-surface2/50 px-4 py-3 text-xs leading-relaxed text-muted">
              You have {businesses.length} business profiles. Use the switcher in the top bar to move between them.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
