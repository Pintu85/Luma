import { useEffect, useState, type ComponentType, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bell,
  Check,
  Clock,
  Gift,
  KeyRound,
  Monitor,
  Moon,
  Palette,
  Plug,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Store,
  Sun,
  UserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { Toggle } from '@/components/ui/Toggle';
import { ShopifyIntegrationsTab } from '@/components/shopify/ShopifyIntegrationsTab';
import { MetaAdsIntegrationCard } from '@/components/metaAds/MetaAdsIntegrationCard';
import { AccountProfile } from '@/components/account/AccountProfile';
import { AccountSecurity } from '@/components/account/AccountSecurity';
import { NotificationSettings } from '@/components/notifications/NotificationSettings';
import {
  BRAND_TONES,
  OBJECTIVES,
  TONES,
  type AppSettings,
  type Objective,
  type ThemeMode,
  type Tone,
} from '@/lib/settingsConstants';
import { cn, isValidEmail } from '@/lib/utils';
import { DEFAULT_ACCENT, THEMES } from '@/lib/themes';
import { useAppStore } from '@/store/useAppStore';

type TabId = 'profile' | 'security' | 'business' | 'brand' | 'notifications' | 'ai' | 'appearance' | 'integrations';

const TABS: Array<{ id: TabId; label: string; description: string; icon: ComponentType<{ className?: string }> }> = [
  { id: 'profile', label: 'Profile', description: 'Your name, picture and email', icon: UserRound },
  { id: 'security', label: 'Security', description: 'Password, devices and account', icon: KeyRound },
  { id: 'business', label: 'Business', description: 'Timezone and week settings', icon: Store },
  { id: 'brand', label: 'Brand', description: 'Defaults for new content', icon: Palette },
  { id: 'notifications', label: 'Notifications', description: 'Choose what you hear about', icon: Bell },
  { id: 'ai', label: 'AI preferences', description: 'Creativity, emoji and credits', icon: Sparkles },
  { id: 'integrations', label: 'Integrations', description: 'Shopify and Meta Ads connections', icon: Plug },
  { id: 'appearance', label: 'Appearance', description: 'Theme and demo data', icon: Sun },
];

const TIMEZONES = [
  'Asia/Kolkata (GMT+5:30)',
  'Asia/Dubai (GMT+4)',
  'Asia/Singapore (GMT+8)',
  'Europe/London (GMT+0)',
  'Europe/Berlin (GMT+2)',
  'America/New_York (GMT-4)',
  'America/Los_Angeles (GMT-7)',
  'Australia/Sydney (GMT+10)',
];

const CREATIVITY_OPTIONS: Array<{ id: AppSettings['ai']['creativity']; hint: string }> = [
  { id: 'Balanced', hint: 'Clear and on-brand' },
  { id: 'Creative', hint: 'More playful angles' },
  { id: 'Bold', hint: 'Strong hooks and claims' },
];

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string; hint: string; icon: ComponentType<{ className?: string }> }> = [
  { id: 'light', label: 'Light', hint: 'Bright and clean', icon: Sun },
  { id: 'dark', label: 'Dark', hint: 'Easy on the eyes', icon: Moon },
  { id: 'system', label: 'System', hint: 'Match this device', icon: Monitor },
];

const NOTIFICATION_ROWS: Array<{ key: keyof AppSettings['notifications']; label: string; hint: string }> = [
  { key: 'weeklyDigest', label: 'Weekly digest', hint: 'A short Monday summary of your content plan.' },
  { key: 'publishingConfirmations', label: 'Publishing confirmations', hint: 'Know when a scheduled item is due.' },
  { key: 'aiCreditAlerts', label: 'AI credit alerts', hint: 'A heads-up when demo credits run low.' },
  { key: 'productUpdates', label: 'Product updates', hint: 'Occasional notes about new Luma features.' },
];

const MAX_CREDITS = 50;

function isTabId(value: string | null): value is TabId {
  return Boolean(value && TABS.some((tab) => tab.id === value));
}

export function Settings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const toast = useAppStore((state) => state.toast);
  const resetWorkspace = useAppStore((state) => state.resetWorkspace);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const setDataMode = useAppStore((state) => state.setDataMode);
  const apiMode = authMode === 'api';

  const requestedTab = searchParams.get('tab');
  const activeTab: TabId = isTabId(requestedTab) ? requestedTab : 'profile';

  const [profile, setProfile] = useState(settings.profile);
  const [profileErrors, setProfileErrors] = useState<{ fullName?: string; email?: string }>({});
  const [business, setBusiness] = useState(settings.business);
  const [brand, setBrand] = useState(settings.brand);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Keep local form drafts in sync when saved settings change elsewhere.
  useEffect(() => setProfile(settings.profile), [settings.profile]);
  useEffect(() => setBusiness(settings.business), [settings.business]);
  useEffect(() => setBrand(settings.brand), [settings.brand]);

  const selectTab = (id: TabId) => {
    setSearchParams(id === 'profile' ? {} : { tab: id }, { replace: true });
  };

  const credits = settings.ai.credits;
  const profileDirty =
    profile.fullName !== settings.profile.fullName ||
    profile.email !== settings.profile.email ||
    profile.role !== settings.profile.role;

  const saveProfile = (event: FormEvent) => {
    event.preventDefault();
    const errors: { fullName?: string; email?: string } = {};
    if (!profile.fullName.trim()) errors.fullName = 'Enter your full name.';
    else if (profile.fullName.trim().length < 2) errors.fullName = 'Name must be at least 2 characters.';
    if (!profile.email.trim()) errors.email = 'Enter your email address.';
    else if (!isValidEmail(profile.email)) errors.email = 'Enter a valid email address, like you@business.com.';
    setProfileErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const ok = updateSettings({
      profile: { fullName: profile.fullName.trim(), email: profile.email.trim(), role: profile.role.trim() },
    });
    if (ok) toast('Profile saved.', 'success');
  };

  const toggleNotification = (key: keyof AppSettings['notifications'], value: boolean) => {
    const ok = updateSettings({ notifications: { ...settings.notifications, [key]: value } });
    if (ok) toast('Notification preference saved.', 'success');
  };

  const topUp = (amount: number) => {
    if (authMode === 'api') {
      toast('Credits are kept on the server in this workspace.', 'info');
      return;
    }
    const next = Math.min(MAX_CREDITS, credits + amount);
    if (next === credits) {
      toast('Your demo credits are already full.', 'info');
      return;
    }
    const ok = updateSettings({ ai: { ...settings.ai, credits: next } });
    if (ok) toast(`Added ${next - credits} demo AI credits.`, 'success');
  };

  const confirmReset = () => {
    setResetting(true);
    resetWorkspace();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        icon={Sparkles}
        title="Settings"
        description="Manage your profile, brand defaults, AI preferences, data source and theme."
      />

      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Section nav */}
        <nav aria-label="Settings sections" className="card h-fit p-2 lg:sticky lg:top-[96px]">
          <div className="flex gap-1 overflow-x-auto no-scrollbar lg:flex-col">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 lg:w-full',
                    active ? 'bg-brand-600 text-white shadow-glow' : 'text-muted hover:bg-ink/[0.045] hover:text-ink',
                  )}
                >
                  <Icon className="h-[17px] w-[17px] shrink-0" />
                  <span className="whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="min-w-0 space-y-5">
          {/* Profile */}
          {activeTab === 'profile' && apiMode && <AccountProfile />}

          {activeTab === 'security' && (apiMode ? <AccountSecurity /> : (
            <div className="card p-5 sm:p-6 text-sm text-muted">Password, devices and account deletion are available when you sign in with the Luma server. The browser-only demo has no account.</div>
          ))}

          {activeTab === 'profile' && !apiMode && (
            <form onSubmit={saveProfile} noValidate className="card p-5 sm:p-6">
              <SectionTitle icon={UserRound} title="Profile" description="This name appears in the top bar and on your workspace." />
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="settings-name" className="label">Full name</label>
                  <input
                    id="settings-name"
                    value={profile.fullName}
                    onChange={(event) => {
                      setProfile((p) => ({ ...p, fullName: event.target.value }));
                      if (profileErrors.fullName) setProfileErrors((e) => ({ ...e, fullName: undefined }));
                    }}
                    maxLength={60}
                    aria-invalid={Boolean(profileErrors.fullName)}
                    className={cn('input', profileErrors.fullName && 'input-error')}
                    placeholder="e.g. Aarav Mehta"
                  />
                  {profileErrors.fullName && <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{profileErrors.fullName}</p>}
                </div>
                <div>
                  <label htmlFor="settings-role" className="label">Role <span className="font-normal text-muted">(optional)</span></label>
                  <input
                    id="settings-role"
                    value={profile.role}
                    onChange={(event) => setProfile((p) => ({ ...p, role: event.target.value }))}
                    maxLength={60}
                    className="input"
                    placeholder="e.g. Founder & social lead"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="settings-email" className="label">Email address</label>
                  <input
                    id="settings-email"
                    type="email"
                    value={profile.email}
                    onChange={(event) => {
                      setProfile((p) => ({ ...p, email: event.target.value }));
                      if (profileErrors.email) setProfileErrors((e) => ({ ...e, email: undefined }));
                    }}
                    aria-invalid={Boolean(profileErrors.email)}
                    className={cn('input', profileErrors.email && 'input-error')}
                    placeholder="you@business.com"
                  />
                  {profileErrors.email && <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{profileErrors.email}</p>}
                  <p className="help">In the browser-only demo this email is only stored in your browser.</p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
                {profileDirty && <span className="mr-auto text-xs font-medium text-amber-600 dark:text-amber-400">You have unsaved changes.</span>}
                <Button type="submit" disabled={!profileDirty}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save profile
                </Button>
              </div>
            </form>
          )}

          {/* Business */}
          {activeTab === 'business' && (
            <div className="card p-5 sm:p-6">
              <SectionTitle icon={Store} title="Business defaults" description="Used for scheduling times and calendar layout." />
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="settings-timezone" className="label">Timezone</label>
                  <Select
                    id="settings-timezone"
                    value={business.timezone}
                    onChange={(event) => setBusiness((b) => ({ ...b, timezone: event.target.value }))}
                    wrapperClassName="w-full"
                  >
                    {TIMEZONES.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                  </Select>
                  <p className="help">Scheduled times in this demo are shown in your device time.</p>
                </div>
                <div>
                  <label htmlFor="settings-week" className="label">Week starts on</label>
                  <Select
                    id="settings-week"
                    value={business.weekStartsOn}
                    onChange={(event) => setBusiness((b) => ({ ...b, weekStartsOn: event.target.value as 'monday' | 'sunday' }))}
                    wrapperClassName="w-full"
                  >
                    <option value="monday">Monday</option>
                    <option value="sunday">Sunday</option>
                  </Select>
                  <p className="help">Changes how the calendar grid is laid out.</p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
                <span className="mr-auto flex items-center gap-1.5 text-xs text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {business.timezone}
                </span>
                <Button
                  disabled={business.timezone === settings.business.timezone && business.weekStartsOn === settings.business.weekStartsOn}
                  onClick={() => {
                    if (updateSettings({ business })) toast('Business defaults saved.', 'success');
                  }}
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save changes
                </Button>
              </div>
            </div>
          )}

          {/* Brand */}
          {activeTab === 'brand' && (
            <div className="card p-5 sm:p-6">
              <SectionTitle icon={Palette} title="Brand preferences" description="New posts and Reels start with these values." />
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="settings-tone" className="label">Default tone of voice</label>
                  <Select
                    id="settings-tone"
                    value={brand.defaultTone}
                    onChange={(event) => setBrand((b) => ({ ...b, defaultTone: event.target.value as Tone }))}
                    wrapperClassName="w-full"
                  >
                    {TONES.map((tone) => <option key={tone} value={tone}>{tone}</option>)}
                  </Select>
                </div>
                <div>
                  <label htmlFor="settings-objective" className="label">Default objective</label>
                  <Select
                    id="settings-objective"
                    value={brand.defaultObjective}
                    onChange={(event) => setBrand((b) => ({ ...b, defaultObjective: event.target.value as Objective }))}
                    wrapperClassName="w-full"
                  >
                    {OBJECTIVES.map((objective) => <option key={objective} value={objective}>{objective}</option>)}
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="settings-hashtags" className="label mb-0">Hashtags per post</label>
                    <span className="rounded-lg bg-brand-500/10 px-2.5 py-1 text-xs font-bold text-brand-700 dark:text-brand-200">{brand.hashtagCount} hashtags</span>
                  </div>
                  <input
                    id="settings-hashtags"
                    type="range"
                    min={5}
                    max={30}
                    step={1}
                    value={brand.hashtagCount}
                    onChange={(event) => setBrand((b) => ({ ...b, hashtagCount: Number(event.target.value) }))}
                    className="mt-3 w-full accent-[#6d4aff]"
                  />
                  <p className="help">Instagram allows up to 30 hashtags per post. 10 to 15 works well for most small businesses.</p>
                </div>
                <div className="sm:col-span-2 rounded-2xl border border-line bg-surface2/50 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Brand tones from your business profile</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {BRAND_TONES.map((tone) => <span key={tone} className="chip cursor-default">{tone}</span>)}
                  </div>
                  <p className="help">Set these for each business on the My Business page.</p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
                <Button
                  disabled={
                    brand.defaultTone === settings.brand.defaultTone &&
                    brand.defaultObjective === settings.brand.defaultObjective &&
                    brand.hashtagCount === settings.brand.hashtagCount
                  }
                  onClick={() => {
                    if (updateSettings({ brand })) toast('Brand preferences saved.', 'success');
                  }}
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save preferences
                </Button>
              </div>
            </div>
          )}

          {/* Notifications */}
          {activeTab === 'notifications' && apiMode && <NotificationSettings />}

          {activeTab === 'notifications' && !apiMode && (
            <div className="card p-5 sm:p-6">
              <SectionTitle icon={Bell} title="Notifications" description="Pick the updates you want. Changes save straight away." />
              <div className="mt-5 divide-y divide-line">
                {NOTIFICATION_ROWS.map((row) => (
                  <div key={row.key} className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-ink">{row.label}</div>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">{row.hint}</p>
                    </div>
                    <Toggle
                      checked={settings.notifications[row.key]}
                      onChange={(next) => toggleNotification(row.key, next)}
                      label={row.label}
                    />
                  </div>
                ))}
              </div>
              <p className="mt-5 rounded-xl border border-line bg-surface2/50 px-3.5 py-3 text-xs leading-relaxed text-muted">
                These preferences are stored in this browser. The demo does not send emails or push notifications.
              </p>
            </div>
          )}

          {/* AI preferences */}
          {activeTab === 'ai' && (
            <>
              <div className="card p-5 sm:p-6">
                <SectionTitle icon={Sparkles} title="AI preferences" description="Tune how Luma AI writes captions, Reels and replies." />
                <div className="mt-5">
                  <div className="label">Creativity level</div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {CREATIVITY_OPTIONS.map((option) => {
                      const active = settings.ai.creativity === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            if (active) return;
                            if (updateSettings({ ai: { ...settings.ai, creativity: option.id } })) toast(`Creativity set to ${option.id}.`, 'success');
                          }}
                          aria-pressed={active}
                          className={cn(
                            'rounded-2xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                            active
                              ? 'border-brand-400 bg-brand-50 shadow-soft dark:border-brand-500/50 dark:bg-brand-500/10'
                              : 'border-line bg-surface hover:border-brand-200 dark:hover:border-brand-500/30',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-bold text-ink">{option.id}</span>
                            {active && <Check className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden="true" />}
                          </div>
                          <p className="mt-1 text-[11.5px] text-muted">{option.hint}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-5 flex items-start justify-between gap-4 border-t border-line pt-4">
                  <div>
                    <div className="text-[13.5px] font-bold text-ink">Use emoji in captions</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">Adds light, on-brand emoji to generated captions and replies.</p>
                  </div>
                  <Toggle
                    checked={settings.ai.emojiUsage}
                    onChange={(next) => {
                      if (updateSettings({ ai: { ...settings.ai, emojiUsage: next } })) toast('AI preference saved.', 'success');
                    }}
                    label="Use emoji in captions"
                  />
                </div>
                <div className="mt-4 flex items-start justify-between gap-4 border-t border-line pt-4">
                  <div>
                    <div className="text-[13.5px] font-bold text-ink">Learn my brand voice</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">Luma studies the captions you schedule or publish and writes new ones in the same style. Drafts are never used.</p>
                  </div>
                  <Toggle
                    checked={settings.ai.brandVoice !== false}
                    onChange={(next) => {
                      if (updateSettings({ ai: { ...settings.ai, brandVoice: next } })) toast('AI preference saved.', 'success');
                    }}
                    label="Learn my brand voice"
                  />
                </div>
              </div>

              <div className="card overflow-hidden">
                <div className="relative overflow-hidden bg-gradient-to-br from-[#2b1f66] via-[#4a2bb8] to-[#6d4aff] p-5 text-white sm:p-6">
                  <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
                  <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.15em]">
                        <Sparkles className="h-3 w-3" aria-hidden="true" /> {authMode === 'api' ? 'AI credits' : 'Demo credits'}
                      </span>
                      <div className="mt-3 flex items-baseline gap-2">
                        <span className="text-[40px] font-extrabold leading-none tracking-tight">{credits}</span>
                        <span className="text-sm font-medium text-white/65">of {MAX_CREDITS} AI credits left</span>
                      </div>
                      <p className="mt-2 max-w-md text-xs leading-relaxed text-white/70">
                        {authMode === 'api'
                          ? 'Every post caption, Reel script or assistant reply uses 1 credit. Credits are stored on the server for your account, and a failed generation does not use a credit.'
                          : 'Every post caption, Reel script or assistant reply uses 1 credit. Credits are simulated and reset when you reset the demo workspace.'}
                      </p>
                    </div>
                    {authMode !== 'api' && (
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <Button variant="secondary" onClick={() => topUp(10)} disabled={credits >= MAX_CREDITS} className="!bg-white !text-[#2b1f66] hover:!bg-white/90">
                          <Gift className="h-4 w-4" aria-hidden="true" /> +10 credits
                        </Button>
                        <Button variant="secondary" onClick={() => topUp(25)} disabled={credits >= MAX_CREDITS} className="!bg-white/15 !text-white hover:!bg-white/25">
                          <Gift className="h-4 w-4" aria-hidden="true" /> +25 credits
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="relative mt-5 h-2 overflow-hidden rounded-full bg-white/20">
                    <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${Math.round((credits / MAX_CREDITS) * 100)}%` }} />
                  </div>
                </div>
                <p className="px-5 py-3.5 text-xs leading-relaxed text-muted sm:px-6">
                  {authMode === 'api'
                    ? 'Credits are kept on the server. A failed generation does not use a credit.'
                    : 'No payment is taken. Top-ups are a demo of how real AI credits would work.'}
                </p>
              </div>
            </>
          )}

          {/* Integrations */}
          {activeTab === 'integrations' && (
            <div className="space-y-5">
              <ShopifyIntegrationsTab />
              <MetaAdsIntegrationCard />
            </div>
          )}

          {/* Appearance */}
          {activeTab === 'appearance' && (
            <>
              <div className="card p-5 sm:p-6">
                <SectionTitle icon={Sun} title="Appearance" description="Choose how Luma looks on this device." />
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {THEME_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const active = settings.theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          if (active) return;
                          if (updateSettings({ theme: option.id })) toast(`Theme set to ${option.label}.`, 'success');
                        }}
                        aria-pressed={active}
                        className={cn(
                          'group relative overflow-hidden rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                          active ? 'border-brand-400 bg-brand-50/60 dark:border-brand-500/50 dark:bg-brand-500/10' : 'border-line hover:border-brand-200 dark:hover:border-brand-500/30',
                        )}
                      >
                        <div
                          className={cn(
                            'mb-3 flex h-20 items-end gap-1.5 rounded-xl border p-2.5',
                            option.id === 'dark'
                              ? 'border-white/10 bg-[#14122a]'
                              : option.id === 'light'
                                ? 'border-black/5 bg-[#f6f5fb]'
                                : 'border-line bg-gradient-to-r from-[#f6f5fb] to-[#14122a]',
                          )}
                          aria-hidden="true"
                        >
                          <span className={cn('h-6 w-6 rounded-md', option.id === 'dark' ? 'bg-brand-500' : 'bg-brand-600')} />
                          <span className={cn('h-3 flex-1 rounded-full', option.id === 'dark' ? 'bg-white/20' : 'bg-black/10')} />
                          <span className={cn('h-3 w-6 rounded-full', option.id === 'dark' ? 'bg-white/20' : 'bg-black/10')} />
                        </div>
                        <div className="flex items-center justify-between gap-2 px-1 pb-1">
                          <div className="flex items-center gap-2">
                            <Icon className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden="true" />
                            <span className="text-[13px] font-bold text-ink">{option.label}</span>
                          </div>
                          {active && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white">
                              <Check className="h-3 w-3" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <p className="px-1 pb-1 text-[11.5px] text-muted">{option.hint}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="card p-5 sm:p-6">
                <SectionTitle icon={Sun} title="Accent colour" description="Pick the colour used for buttons, highlights and charts across Luma." />
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" role="group" aria-label="Accent colour">
                  {THEMES.map((option) => {
                    const active = (settings.accent ?? DEFAULT_ACCENT) === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          if (active) return;
                          if (updateSettings({ accent: option.id })) toast(`Accent set to ${option.label}.`, 'success');
                        }}
                        aria-pressed={active}
                        className={cn(
                          'rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                          active ? 'border-brand-400 bg-brand-50/60 dark:border-brand-500/50 dark:bg-brand-500/10' : 'border-line hover:border-brand-200 dark:hover:border-brand-500/30',
                        )}
                      >
                        <span
                          className="mb-3 flex h-14 items-center justify-center rounded-xl text-white shadow-soft"
                          style={{ background: `linear-gradient(135deg, ${option.from}, ${option.to})` }}
                          aria-hidden="true"
                        >
                          {active && <Check className="h-5 w-5" />}
                        </span>
                        <span className="block px-1 text-[13px] font-bold text-ink">{option.label}</span>
                        <span className="block px-1 pb-1 text-[11.5px] text-muted">{option.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="card p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-[15px] font-bold text-ink">Data source</h2>
                    <p className="mt-1 text-xs text-muted">
                      Switch between your live API &amp; Instagram data and the built-in sample demo data. Demo files are kept safe and never overwrite your database.
                    </p>
                  </div>
                  <div className="inline-flex w-fit shrink-0 rounded-xl border border-line bg-surface2 p-1" role="tablist" aria-label="Data source">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={dataMode === 'real'}
                      disabled={!apiMode}
                      onClick={() => setDataMode('real')}
                      className={cn(
                        'rounded-lg px-3.5 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50',
                        dataMode === 'real' ? 'bg-surface text-emerald-700 shadow-soft dark:text-emerald-300' : 'text-muted hover:text-ink',
                      )}
                    >
                      Real data
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={dataMode === 'demo'}
                      onClick={() => setDataMode('demo')}
                      className={cn(
                        'rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
                        dataMode === 'demo' ? 'bg-surface text-amber-700 shadow-soft dark:text-amber-300' : 'text-muted hover:text-ink',
                      )}
                    >
                      Demo data
                    </button>
                  </div>
                </div>
              </div>

              <div className="card border-rose-200/70 p-5 sm:p-6 dark:border-rose-500/25">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                      <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-[15px] font-bold text-ink">Clear local browser cache</h2>
                      <p className="mt-1 max-w-lg text-xs leading-relaxed text-muted">
                        Clears locally cached businesses, posts, Reels, settings and demo state in this browser. Your SQL Server database and Meta connection are not deleted.
                      </p>
                    </div>
                  </div>
                  <Button variant="danger" onClick={() => setResetOpen(true)} className="shrink-0">
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Reset workspace
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => {
          if (!resetting) setResetOpen(false);
        }}
        onConfirm={confirmReset}
        title="Clear local browser cache?"
        description="Locally cached items, settings and demo state in this browser will be removed. Server data and your Meta connection stay safe."
        confirmLabel="Reset everything"
        cancelLabel="Keep my data"
        loading={resetting}
      />
    </div>
  );
}

function SectionTitle({
  icon: Icon,
  title,
  description,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-[16px] font-bold tracking-tight text-ink">{title}</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  );
}
