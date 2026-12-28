import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Copy, Lightbulb, LineChart, Sparkles, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { MetaAdsShell, type MetaAdsContext } from '@/components/metaAds/MetaAdsShell';
import { RangePicker } from '@/components/metaAds/RangePicker';
import { copyToClipboard, errorMessage } from '@/lib/utils';
import { explainMetaAds, suggestMetaAds, type MetaAdsExplanation, type MetaAdsSuggestion, type RangeQuery } from '@/services/metaAdsApi';
import { DRAFT_STORAGE_KEY, type AssistantDraft } from '@/pages/metaAds/MetaAdsCreate';
import { useAppStore } from '@/store/useAppStore';

export function MetaAdsAssistant() {
  return (
    <MetaAdsShell
      title="AI Ads Assistant"
      description="Get campaign ideas and ad copy, or have your results explained in plain words. The assistant prepares content only; it never starts or changes a campaign."
      feature="meta_ads_ai"
      needsAccount={false}
    >
      {(ctx) => <AssistantBody ctx={ctx} />}
    </MetaAdsShell>
  );
}

const EXAMPLES = ['I want to promote my new clothing collection.', 'Get more people to book a table this weekend.', 'Announce our Diwali sale to people nearby.'];

function AssistantBody({ ctx }: { ctx: MetaAdsContext }) {
  const navigate = useNavigate();
  const toast = useAppStore((s) => s.toast);
  const setCredits = useAppStore((s) => s.setAiCredits);
  const [goal, setGoal] = useState('');
  const [suggestion, setSuggestion] = useState<MetaAdsSuggestion | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestError, setSuggestError] = useState('');
  const [headline, setHeadline] = useState(0);
  const [text, setText] = useState(0);
  const [media, setMedia] = useState<string | null>(null);

  const [query, setQuery] = useState<RangeQuery>({ range: '30d' });
  const [explanation, setExplanation] = useState<MetaAdsExplanation | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState('');

  const suggest = async () => {
    if (goal.trim().length < 5) { setSuggestError('Describe what you want to promote.'); return; }
    setSuggesting(true);
    setSuggestError('');
    try {
      const s = await suggestMetaAds(ctx.businessId, goal.trim(), ctx.account?.id);
      setSuggestion(s);
      setHeadline(0);
      setText(0);
      setMedia(s.media[0]?.mediaAssetId ?? null);
      setCredits(s.creditsRemaining);
    } catch (err) {
      setSuggestError(errorMessage(err));
    } finally {
      setSuggesting(false);
    }
  };

  const explain = async () => {
    if (!ctx.account) return;
    setExplaining(true);
    setExplainError('');
    try {
      const e = await explainMetaAds(ctx.account.id, query);
      setExplanation(e);
      setCredits(e.creditsRemaining);
    } catch (err) {
      setExplainError(errorMessage(err));
    } finally {
      setExplaining(false);
    }
  };

  const useInCampaign = () => {
    if (!suggestion) return;
    const draft: AssistantDraft = {
      objective: suggestion.objective,
      headline: suggestion.headlines[headline],
      primaryText: suggestion.primaryTexts[text],
      callToAction: suggestion.callToAction,
      countries: suggestion.audience.countries,
      ageMin: suggestion.audience.ageMin,
      ageMax: suggestion.audience.ageMax,
      gender: (['all', 'male', 'female'] as const).find((g) => g === suggestion.audience.gender) ?? 'all',
      mediaAssetId: media ?? undefined,
      campaignName: goal.trim().slice(0, 80),
    };
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    navigate('/meta-ads/new');
  };

  const copy = async (value: string) => {
    const ok = await copyToClipboard(value);
    toast(ok ? 'Copied.' : 'Could not copy.', ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Wand2 className="h-4 w-4 text-brand-600" />Plan a campaign</h2>
        <p className="mt-1 text-sm text-muted">Tell the assistant what you want to promote. It suggests an objective, an audience, ad copy and images from your Media Library. Costs 1 AI credit.</p>
        <textarea className="input mt-3 min-h-[88px] w-full" maxLength={600} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder={EXAMPLES[0]} />
        <div className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => <button key={ex} type="button" className="chip" onClick={() => setGoal(ex)}>{ex}</button>)}
        </div>
        {suggestError && <p className="mt-3 flex items-start gap-2 text-sm text-rose-600 dark:text-rose-300" role="alert"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{suggestError}</p>}
        <div className="mt-4"><Button loading={suggesting} onClick={() => void suggest()}><Sparkles className="h-4 w-4" />Suggest a campaign</Button></div>

        {suggestion && (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-line p-4 text-sm">
              <div><div className="text-[11px] font-bold uppercase tracking-wide text-muted">Objective</div><div className="font-semibold text-ink">{suggestion.objectiveLabel}</div><p className="text-muted">{suggestion.objectiveReason}</p></div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-muted">Audience idea</div>
                <p className="text-ink">{suggestion.audience.summary || 'No summary given.'}</p>
                <p className="text-muted">{suggestion.audience.countries.join(', ') || 'Countries: choose yourself'} · ages {suggestion.audience.ageMin}–{suggestion.audience.ageMax} · {suggestion.audience.gender === 'all' ? 'all genders' : suggestion.audience.gender === 'female' ? 'women' : 'men'}</p>
                {suggestion.audience.interests.length > 0 && (
                  <p className="mt-1 text-xs text-muted">Interest ideas (add them in Meta Ads Manager if you want detailed targeting): {suggestion.audience.interests.join(', ')}</p>
                )}
              </div>
              <div><div className="text-[11px] font-bold uppercase tracking-wide text-muted">Call to action</div><div className="font-semibold text-ink">{suggestion.callToActionLabel}</div></div>
            </div>
            <div className="space-y-3 rounded-2xl border border-line p-4 text-sm">
              <fieldset>
                <legend className="text-[11px] font-bold uppercase tracking-wide text-muted">Headlines</legend>
                {suggestion.headlines.map((h, i) => (
                  <label key={h} className="mt-1 flex items-center gap-2">
                    <input type="radio" name="headline" checked={headline === i} onChange={() => setHeadline(i)} />
                    <span className="flex-1 text-ink">{h}</span>
                    <button type="button" aria-label="Copy headline" className="text-muted hover:text-ink" onClick={() => void copy(h)}><Copy className="h-3.5 w-3.5" /></button>
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend className="text-[11px] font-bold uppercase tracking-wide text-muted">Primary text</legend>
                {suggestion.primaryTexts.map((t, i) => (
                  <label key={t} className="mt-1 flex items-start gap-2">
                    <input type="radio" name="primary" className="mt-1" checked={text === i} onChange={() => setText(i)} />
                    <span className="flex-1 whitespace-pre-wrap text-ink">{t}</span>
                    <button type="button" aria-label="Copy text" className="text-muted hover:text-ink" onClick={() => void copy(t)}><Copy className="h-3.5 w-3.5" /></button>
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend className="text-[11px] font-bold uppercase tracking-wide text-muted">Recommended images</legend>
                {suggestion.media.length === 0 ? <p className="text-muted">No matching image in your Media Library. You can choose one in the campaign form.</p> : suggestion.media.map((m) => (
                  <label key={m.mediaAssetId} className="mt-1 flex items-start gap-2">
                    <input type="radio" name="media" className="mt-1" checked={media === m.mediaAssetId} onChange={() => setMedia(m.mediaAssetId)} />
                    <span><span className="font-semibold text-ink">{m.name}</span><span className="block text-xs text-muted">{m.reason}</span></span>
                  </label>
                ))}
              </fieldset>
            </div>
            <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
              {ctx.has('meta_ads_manage') && ctx.account ? (
                <Button onClick={useInCampaign}>Use in a new campaign</Button>
              ) : (
                <p className="text-xs text-muted">{ctx.account ? 'Campaign creation is not in your plan; copy the text into Meta Ads Manager.' : 'Connect an ad account to turn this into a campaign.'}</p>
              )}
              <span className="text-xs text-muted">AI suggestions can be wrong. Check facts, prices and claims before using them. {suggestion.creditsRemaining} credits left.</span>
            </div>
          </div>
        )}
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink"><LineChart className="h-4 w-4 text-brand-600" />Explain my results</h2>
        <p className="mt-1 mb-3 text-sm text-muted">Uses only the numbers Meta returned for the selected ad account and period. Costs 1 AI credit.</p>
        {ctx.account ? (
          <>
            <RangePicker value={query} onChange={setQuery} />
            <Button loading={explaining} onClick={() => void explain()} disabled={query.range === 'custom' && (!query.from || !query.to)}>
              <Lightbulb className="h-4 w-4" />Explain {ctx.account.name}
            </Button>
            {explainError && <p className="mt-3 flex items-start gap-2 text-sm text-rose-600 dark:text-rose-300" role="alert"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{explainError}</p>}
            {explanation && (
              <div className="mt-5 space-y-3 text-sm">
                <p className="text-ink">{explanation.summary}</p>
                {explanation.highlights.length > 0 && (
                  <div><div className="text-[11px] font-bold uppercase tracking-wide text-muted">What stands out</div><ul className="mt-1 list-disc space-y-1 pl-5">{explanation.highlights.map((h) => <li key={h}>{h}</li>)}</ul></div>
                )}
                {explanation.suggestions.length > 0 && (
                  <div><div className="text-[11px] font-bold uppercase tracking-wide text-muted">Ideas to try</div><ul className="mt-1 list-disc space-y-1 pl-5">{explanation.suggestions.map((s) => <li key={s}>{s}</li>)}</ul></div>
                )}
                <p className="text-xs text-muted">Based on: {explanation.metricsUsed.join(', ') || 'no metrics (Meta returned none)'}. Suggestions are ideas, not changes; Luma has not changed your campaigns.</p>
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">Connect an ad account to have its results explained.</p>
        )}
      </section>
    </div>
  );
}
