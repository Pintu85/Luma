import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, CheckCircle2, ImagePlus, PauseCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Select';
import { MediaPicker } from '@/components/media/MediaPicker';
import { MediaThumb } from '@/components/media/MediaThumb';
import { MetaAdsShell, type MetaAdsContext } from '@/components/metaAds/MetaAdsShell';
import { cn, errorMessage, formatDateTime, fromDateTimeLocal } from '@/lib/utils';
import { getMedia, type MediaAsset } from '@/services/mediaLibraryApi';
import {
  createMetaAdsCampaign,
  fetchMetaAdsCreateOptions,
  formatAdMoney,
  parseCountries,
  reviewMetaAdsCampaign,
  validateBudget,
  type MetaAdsCampaignDraft,
  type MetaAdsCampaignReview,
  type MetaAdsCreateOptions,
  type MetaAdsCreateResult,
} from '@/services/metaAdsApi';
import { useAppStore } from '@/store/useAppStore';

/** Filled in by the AI Ads Assistant ("Use in a new campaign"). */
export const DRAFT_STORAGE_KEY = 'luma.metaAds.draft';

export interface AssistantDraft {
  objective?: string;
  headline?: string;
  primaryText?: string;
  callToAction?: string;
  countries?: string[];
  ageMin?: number;
  ageMax?: number;
  gender?: 'all' | 'male' | 'female';
  mediaAssetId?: string;
  campaignName?: string;
}

const STEPS = ['Campaign', 'Budget & schedule', 'Audience', 'Ad', 'Review'] as const;

export function MetaAdsCreate() {
  return (
    <MetaAdsShell title="New campaign" description="Set up a campaign step by step. It is created paused, so nothing is spent until you turn it on." feature="meta_ads_manage">
      {(ctx) => <Wizard ctx={ctx} />}
    </MetaAdsShell>
  );
}

function readAssistantDraft(): AssistantDraft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    return JSON.parse(raw) as AssistantDraft;
  } catch {
    return null;
  }
}

function Wizard({ ctx }: { ctx: MetaAdsContext }) {
  const account = ctx.account!;
  const toast = useAppStore((s) => s.toast);
  const [options, setOptions] = useState<MetaAdsCreateOptions | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState('');
  const [asset, setAsset] = useState<MediaAsset | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [countriesText, setCountriesText] = useState('IN');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [review, setReview] = useState<MetaAdsCampaignReview | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [creating, setCreating] = useState(false);
  const [result, setResult] = useState<MetaAdsCreateResult | null>(null);
  const [fromAssistant, setFromAssistant] = useState(false);
  const [draft, setDraft] = useState<MetaAdsCampaignDraft>({
    accountId: account.id, campaignName: '', objective: 'OUTCOME_TRAFFIC', adSetName: '', budgetType: 'daily', budgetAmount: 0,
    startTime: null, endTime: null, countries: ['IN'], ageMin: 18, ageMax: 65, gender: 'all', specialAdCategories: [],
    facebookPageAccountId: '', useInstagram: false, mediaAssetId: '', primaryText: '', headline: '', description: '',
    destinationUrl: '', callToAction: 'LEARN_MORE', adName: '',
  });
  const set = <K extends keyof MetaAdsCampaignDraft>(key: K, value: MetaAdsCampaignDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setReview(null);
  };

  useEffect(() => setDraft((d) => ({ ...d, accountId: account.id })), [account.id]);

  useEffect(() => {
    let alive = true;
    fetchMetaAdsCreateOptions(account.id)
      .then((o) => {
        if (!alive) return;
        setOptions(o);
        setDraft((d) => ({ ...d, facebookPageAccountId: d.facebookPageAccountId || o.pages[0]?.id || '' }));
      })
      .catch((err) => alive && setOptionsError(errorMessage(err)));
    return () => { alive = false; };
  }, [account.id]);

  // Content prepared by the AI Ads Assistant.
  useEffect(() => {
    const prepared = readAssistantDraft();
    if (!prepared) return;
    setFromAssistant(true);
    setDraft((d) => ({
      ...d,
      campaignName: prepared.campaignName ?? d.campaignName,
      objective: prepared.objective ?? d.objective,
      headline: prepared.headline ?? d.headline,
      primaryText: prepared.primaryText ?? d.primaryText,
      callToAction: prepared.callToAction ?? d.callToAction,
      countries: prepared.countries?.length ? prepared.countries : d.countries,
      ageMin: prepared.ageMin ?? d.ageMin,
      ageMax: prepared.ageMax ?? d.ageMax,
      gender: prepared.gender ?? d.gender,
      mediaAssetId: prepared.mediaAssetId ?? d.mediaAssetId,
    }));
    if (prepared.countries?.length) setCountriesText(prepared.countries.join(', '));
    if (prepared.mediaAssetId) getMedia(prepared.mediaAssetId).then((m) => setAsset(m.asset)).catch(() => undefined);
  }, []);

  const currency = account.currency;
  const startIso = startLocal ? fromDateTimeLocal(startLocal) : null;
  const endIso = endLocal ? fromDateTimeLocal(endLocal) : null;

  const checkStep = (i: number): string | null => {
    switch (i) {
      case 0:
        if (!draft.campaignName.trim()) return 'Enter a campaign name.';
        if (!draft.objective) return 'Choose an objective.';
        return null;
      case 1:
        return validateBudget(draft.budgetAmount, draft.budgetType, startIso, endIso, currency);
      case 2: {
        const countries = parseCountries(countriesText);
        if (countries.length === 0) return 'Add at least one two-letter country code, such as IN or US.';
        if (draft.ageMax < draft.ageMin) return 'The maximum age must be at least the minimum age.';
        return null;
      }
      case 3:
        if (!draft.facebookPageAccountId) return 'Connect a Facebook Page to this business first (Social Accounts).';
        if (!draft.mediaAssetId) return 'Choose an image from your Media Library.';
        if (!draft.primaryText.trim()) return 'Enter the primary text.';
        if (!draft.headline.trim()) return 'Enter a headline.';
        if (!/^https?:\/\/[^\s/]+\.[^\s]+/.test(draft.destinationUrl.trim())) return 'Enter a full website address, such as https://example.com.';
        return null;
      default:
        return null;
    }
  };

  const payload = (): MetaAdsCampaignDraft => ({
    ...draft,
    countries: parseCountries(countriesText),
    startTime: startIso,
    endTime: endIso,
    budgetAmount: Number(draft.budgetAmount),
  });

  const next = async () => {
    const problem = checkStep(step);
    if (problem) { setStepError(problem); return; }
    setStepError('');
    if (step === 3) {
      setReviewing(true);
      try {
        setReview(await reviewMetaAdsCampaign(payload()));
        setUnderstood(false);
        setStep(4);
      } catch (err) {
        setStepError(errorMessage(err));
      } finally {
        setReviewing(false);
      }
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const create = async () => {
    setCreating(true);
    setStepError('');
    try {
      const created = await createMetaAdsCampaign(payload());
      setResult(created);
      toast('Campaign created in Meta. It is paused.', 'success');
    } catch (err) {
      setStepError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const objective = useMemo(() => options?.objectives.find((o) => o.value === draft.objective), [options, draft.objective]);

  if (optionsError) {
    return <div className="card"><EmptyState icon={AlertTriangle} title="Could not prepare the campaign form" description={optionsError} /></div>;
  }
  if (!options) return <div className="card h-80 animate-pulse bg-surface2/60" aria-busy="true" />;
  if (!account.canManage || !options.canManage) {
    return (
      <div className="card">
        <EmptyState icon={AlertTriangle} title="Campaign management is not allowed for this connection"
          description="This ad account was connected without the ads_management permission. Reconnect it and allow campaign management."
          action={<Button onClick={() => void ctx.reconnect()}>Reconnect Meta Ads</Button>} />
      </div>
    );
  }

  if (result) {
    return (
      <div className="card p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 text-emerald-600" aria-hidden="true" />
          <div className="space-y-2 text-sm">
            <h2 className="text-lg font-bold text-ink">“{result.review.campaignName}” was created in Meta, paused</h2>
            <p>Meta confirmed the campaign (ID {result.campaignId}), ad set (ID {result.adSetId}) and ad (ID {result.adId}). Nothing is being spent. Meta will review the ad when the campaign is turned on.</p>
            <p className="text-muted">When you're ready, turn it on from Campaigns. Luma will ask you to confirm the spend first.</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link to={`/meta-ads/campaigns?open=${result.campaignId}`} className="btn-primary inline-flex h-10 items-center rounded-xl px-4">Open campaign</Link>
              <Button variant="secondary" onClick={() => { setResult(null); setStep(0); setReview(null); }}>Create another</Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[220px_1fr]">
      <ol className="card flex gap-2 overflow-x-auto p-3 lg:flex-col lg:p-4" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button type="button" disabled={i > step}
              onClick={() => { if (i < step) { setStep(i); setStepError(''); } }}
              className={cn('flex w-full items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm font-semibold',
                i === step ? 'bg-brand-500/10 text-brand-700 dark:text-brand-300' : i < step ? 'text-ink hover:bg-surface2' : 'text-muted')}>
              <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs', i < step ? 'bg-emerald-500 text-white' : 'bg-surface2')}>
                {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="card p-5 sm:p-6">
        {fromAssistant && step < 4 && (
          <p className="mb-4 flex items-center gap-2 rounded-xl bg-brand-500/10 p-3 text-sm text-brand-800 dark:text-brand-200">
            <Sparkles className="h-4 w-4" aria-hidden="true" />Filled in from the AI Ads Assistant. Check every field before you continue.
          </p>
        )}

        {step === 0 && (
          <div className="space-y-4">
            <label className="label block">Campaign name
              <input className="input mt-1 w-full" maxLength={400} value={draft.campaignName} onChange={(e) => set('campaignName', e.target.value)} placeholder="Winter collection – December" />
            </label>
            <fieldset>
              <legend className="label">Objective</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {options.objectives.map((o) => (
                  <label key={o.value} className={cn('cursor-pointer rounded-xl border p-3 text-sm', draft.objective === o.value ? 'border-brand-500 bg-brand-500/5' : 'border-line')}>
                    <input type="radio" className="sr-only" name="objective" checked={draft.objective === o.value} onChange={() => set('objective', o.value)} />
                    <span className="font-semibold text-ink">{o.label}</span>
                    <span className="mt-1 block text-xs text-muted">{o.hint}</span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Leads and Sales campaigns need extra setup (forms, pixel). Create those in Meta Ads Manager; Luma can still report on them and pause them.</p>
            </fieldset>
            <fieldset>
              <legend className="label">Special ad category</legend>
              <p className="mb-2 text-xs text-muted">Meta requires this if your ad is about housing, jobs, credit or politics. Leave all unticked otherwise.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {options.specialAdCategories.map((c) => (
                  <label key={c.value} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={draft.specialAdCategories.includes(c.value)}
                      onChange={(e) => set('specialAdCategories', e.target.checked ? [...draft.specialAdCategories, c.value] : draft.specialAdCategories.filter((v) => v !== c.value))} />
                    <span><span className="font-semibold text-ink">{c.label}</span><span className="block text-xs text-muted">{c.hint}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <label className="label block">Ad set name (optional)
              <input className="input mt-1 w-full" maxLength={400} value={draft.adSetName} onChange={(e) => set('adSetName', e.target.value)} placeholder={`${draft.campaignName || 'Campaign'} – ad set`} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="label block">Budget type
                <Select className="mt-1" value={draft.budgetType} onChange={(e) => set('budgetType', e.target.value as 'daily' | 'lifetime')}>
                  <option value="daily">Daily budget</option>
                  <option value="lifetime">Lifetime budget</option>
                </Select>
              </label>
              <label className="label block">Amount ({currency})
                <input className="input mt-1 w-full" type="number" min={1} step="0.01" inputMode="decimal"
                  value={draft.budgetAmount || ''} onChange={(e) => set('budgetAmount', Number(e.target.value))} />
              </label>
              <label className="label block">Start (optional)
                <input className="input mt-1 w-full" type="datetime-local" value={startLocal} onChange={(e) => { setStartLocal(e.target.value); setReview(null); }} />
                <span className="mt-1 block text-xs font-normal text-muted">Empty: about 10 minutes after it is turned on.</span>
              </label>
              <label className="label block">End {draft.budgetType === 'lifetime' ? '(required)' : '(optional)'}
                <input className="input mt-1 w-full" type="datetime-local" value={endLocal} onChange={(e) => { setEndLocal(e.target.value); setReview(null); }} />
              </label>
            </div>
            <p className="rounded-xl border border-line bg-surface2/50 p-3 text-xs text-muted">
              Ad spend is charged by Meta to the payment method on your ad account. It is separate from your Luma plan and credits. Luma never changes your Meta billing settings.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <label className="label block">Countries
              <input className="input mt-1 w-full" value={countriesText} onChange={(e) => { setCountriesText(e.target.value); setReview(null); }} placeholder="IN, AE, US" />
              <span className="mt-1 block text-xs font-normal text-muted">Two-letter codes separated by commas. Recognised: {parseCountries(countriesText).join(', ') || 'none yet'}.</span>
            </label>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="label block">Minimum age
                <input className="input mt-1 w-full" type="number" min={18} max={65} value={draft.ageMin} onChange={(e) => set('ageMin', Math.max(18, Math.min(65, Number(e.target.value) || 18)))} />
              </label>
              <label className="label block">Maximum age
                <input className="input mt-1 w-full" type="number" min={18} max={65} value={draft.ageMax} onChange={(e) => set('ageMax', Math.max(18, Math.min(65, Number(e.target.value) || 65)))} />
              </label>
              <label className="label block">Gender
                <Select className="mt-1" value={draft.gender} onChange={(e) => set('gender', e.target.value as 'all' | 'male' | 'female')}>
                  <option value="all">All</option><option value="female">Women</option><option value="male">Men</option>
                </Select>
              </label>
            </div>
            <p className="text-xs text-muted">Placements are automatic: Meta chooses where to show the ad on Facebook, Instagram and its other apps. Special ad categories can limit age and gender targeting.</p>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            {options.pages.length === 0 ? (
              <p className="rounded-xl border border-amber-300/60 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                Ads run from a Facebook Page. <Link to="/social-accounts" className="font-semibold underline">Connect a Facebook Page</Link> to this business first.
              </p>
            ) : (
              <label className="label block">Facebook Page
                <Select className="mt-1" value={draft.facebookPageAccountId} onChange={(e) => set('facebookPageAccountId', e.target.value)}>
                  {options.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </label>
            )}
            <label className={cn('flex items-start gap-2 text-sm', !options.instagramAccount && 'opacity-60')}>
              <input type="checkbox" className="mt-1" disabled={!options.instagramAccount} checked={draft.useInstagram} onChange={(e) => set('useInstagram', e.target.checked)} />
              <span>Use the connected Instagram account as the ad's Instagram identity{!options.instagramAccount && ' (connect Instagram to this business first)'}</span>
            </label>
            <div>
              <span className="label">Image</span>
              <div className="mt-1 flex items-center gap-3">
                {asset ? <MediaThumb asset={asset} className="h-20 w-20 rounded-xl object-cover" /> : <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-line text-muted"><ImagePlus className="h-6 w-6" /></div>}
                <div className="space-y-1">
                  <Button variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>{asset ? 'Change image' : 'Choose from Media Library'}</Button>
                  <p className="text-xs text-muted">JPG or PNG up to 30 MB. Videos are not supported for ads in Luma yet.</p>
                </div>
              </div>
            </div>
            <label className="label block">Primary text
              <textarea className="input mt-1 min-h-[96px] w-full" maxLength={2000} value={draft.primaryText} onChange={(e) => set('primaryText', e.target.value)} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="label block">Headline
                <input className="input mt-1 w-full" maxLength={255} value={draft.headline} onChange={(e) => set('headline', e.target.value)} />
              </label>
              <label className="label block">Description (optional)
                <input className="input mt-1 w-full" maxLength={255} value={draft.description} onChange={(e) => set('description', e.target.value)} />
              </label>
              <label className="label block">Website address
                <input className="input mt-1 w-full" type="url" maxLength={1000} value={draft.destinationUrl} onChange={(e) => set('destinationUrl', e.target.value)} placeholder="https://" />
              </label>
              <label className="label block">Call to action
                <Select className="mt-1" value={draft.callToAction} onChange={(e) => set('callToAction', e.target.value)}>
                  {options.callsToAction.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </Select>
              </label>
            </div>
            <MediaPicker open={pickerOpen} onClose={() => setPickerOpen(false)} kinds={['image', 'design']} businessId={ctx.businessId}
              onPick={(a) => { setAsset(a); set('mediaAssetId', a.id); setPickerOpen(false); }} title="Choose the ad image" />
          </div>
        )}

        {step === 4 && review && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-2 rounded-xl border border-emerald-300/60 bg-emerald-50 p-3 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
              <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Everything below is created <strong className="mx-1">paused</strong>. Nothing is spent until you turn the campaign on from Campaigns and confirm.
            </div>
            <ReviewSection title="Campaign" rows={[
              ['Ad account', `${review.accountName} (${review.currency})`], ['Name', review.campaignName], ['Objective', review.objectiveLabel],
              ['Special ad category', review.specialAdCategories.length ? review.specialAdCategories.join(', ') : 'None'],
            ]} />
            <ReviewSection title="Budget and schedule" rows={[
              ['Budget', `${formatAdMoney(review.budgetAmount, review.currency)} ${review.budgetType === 'daily' ? 'per day' : 'in total'}`],
              ['Most it can spend', review.maxTotalSpend !== null ? formatAdMoney(review.maxTotalSpend, review.currency) : 'No limit until you pause it (no end date)'],
              ['Schedule', `${formatDateTime(review.startTime)} – ${review.endTime ? formatDateTime(review.endTime) : 'no end date'}`],
            ]} note={review.spendNote} />
            <ReviewSection title="Audience and placements" rows={[
              ['Countries', review.countries.join(', ')], ['Ages', `${review.ageMin}–${review.ageMax}`],
              ['Gender', review.gender === 'all' ? 'All' : review.gender === 'female' ? 'Women' : 'Men'], ['Placements', review.placements],
            ]} />
            <ReviewSection title="Ad" rows={[
              ['Facebook Page', review.pageName], ['Instagram', review.instagramAccount ?? 'Not used'], ['Image', review.mediaName],
              ['Primary text', review.primaryText], ['Headline', review.headline], ['Description', review.description ?? '—'],
              ['Website', review.destinationUrl], ['Call to action', review.callToAction], ['Ad set / ad names', `${review.adSetName} / ${review.adName}`],
            ]} />
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
              <span>I have checked the details. Create this campaign in my Meta ad account, <strong>paused</strong>.</span>
            </label>
          </div>
        )}

        {stepError && <p className="mt-4 flex items-start gap-2 text-sm text-rose-600 dark:text-rose-300" role="alert"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{stepError}</p>}

        <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-line pt-4">
          <Button variant="ghost" disabled={step === 0 || creating} onClick={() => { setStep((s) => Math.max(0, s - 1)); setStepError(''); }}>Back</Button>
          {step < 4 ? (
            <Button loading={reviewing} onClick={() => void next()}>{step === 3 ? 'Review campaign' : 'Continue'}</Button>
          ) : (
            <Button loading={creating} disabled={!understood || !review} onClick={() => void create()}>Create paused campaign</Button>
          )}
        </div>
        {objective && step === 0 && <p className="mt-3 text-xs text-muted">{objective.label}: {objective.hint}</p>}
      </div>
    </div>
  );
}

function ReviewSection({ title, rows, note }: { title: string; rows: Array<[string, string]>; note?: string }) {
  return (
    <section className="rounded-xl border border-line">
      <h3 className="border-b border-line px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted">{title}</h3>
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-1 gap-1 px-4 py-2 sm:grid-cols-[180px_1fr]">
            <dt className="text-muted">{k}</dt><dd className="whitespace-pre-wrap break-words text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="border-t border-line px-4 py-2 text-xs text-muted">{note}</p>}
    </section>
  );
}
