import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  Eye,
  EyeOff,
  Film,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { DEMO_CREDENTIALS } from '@/lib/constants';
import { isValidEmail } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { ResendForm } from '@/pages/VerifyEmail';

const FEATURES = [
  { icon: Sparkles, title: 'Captions & hashtags', text: 'On-brand copy in seconds, not hours.' },
  { icon: Film, title: 'Reel storyboards', text: 'Hooks, scripts and scenes ready to film.' },
  { icon: CalendarDays, title: 'A calmer calendar', text: 'Every post planned, previewed and on time.' },
];

export function Login() {
  const location = useLocation();
  const authed = useAppStore((state) => state.authed);
  const login = useAppStore((state) => state.login);
  const loginDemo = useAppStore((state) => state.loginDemo);

  const [email, setEmail] = useState(DEMO_CREDENTIALS?.email ?? '');
  const [password, setPassword] = useState(DEMO_CREDENTIALS?.password ?? '');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState('');
  const [unverified, setUnverified] = useState(false);

  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  if (authed) {
    return <Navigate to={from === '/login' ? '/dashboard' : from} replace />;
  }

  const fillDemo = () => {
    if (!DEMO_CREDENTIALS) return;
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    setFieldErrors({});
    setFormError('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) errors.email = 'Enter your email address.';
    else if (!isValidEmail(email)) errors.email = 'Enter a valid email address, like you@business.com.';
    if (!password) errors.password = 'Enter your password.';
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    setLoading(true);
    const result = await login(email, password, remember);
    if (!result.ok) {
      setFormError(result.error ?? 'Could not sign you in. Try the demo details below.');
      setUnverified(result.code === 'email_unverified');
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setDemoLoading(true);
    try {
      await loginDemo();
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[1.04fr_1fr]">
      {/* Brand panel */}
      <section className="relative hidden overflow-hidden bg-[#100d2a] text-white lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <div
          className="pointer-events-none absolute -right-44 -top-44 h-[600px] w-[600px] rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(122,84,255,0.62) 0%, rgba(122,84,255,0) 68%)' }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-56 -left-36 h-[620px] w-[620px] rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(255,145,186,0.3) 0%, rgba(255,145,186,0) 68%)' }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.7) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            maskImage: 'radial-gradient(ellipse at 42% 42%, black 12%, transparent 72%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 42% 42%, black 12%, transparent 72%)',
          }}
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute right-[12%] top-[16%] hidden h-40 w-40 rotate-12 rounded-[36px] border border-white/10 bg-white/[0.035] xl:block" aria-hidden="true" />
        <div className="pointer-events-none absolute right-[7%] top-[46%] hidden h-24 w-24 -rotate-12 rounded-full border border-brand-300/25 xl:block" aria-hidden="true" />

        <Logo inverted className="relative z-10" />

        <div className="relative z-10 max-w-[560px] py-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.17em] text-white/80 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-brand-300" aria-hidden="true" />
            AI social media studio
          </div>
          <h1 className="mt-6 font-display text-[52px] leading-[0.98] tracking-[-0.015em] text-white xl:text-[68px]">
            Big ideas. <span className="italic text-brand-300">Beautiful</span> posts. Less busywork.
          </h1>
          <p className="mt-5 max-w-[460px] text-[15px] leading-relaxed text-white/65">
            Luma helps small businesses plan, create and organise Instagram content that feels like them — with an AI studio that takes
            the fear out of the blank page.
          </p>

          <div className="mt-9 grid max-w-[540px] gap-3 sm:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="rounded-2xl border border-white/10 bg-white/[0.055] p-3.5 backdrop-blur-sm">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-brand-500/25 text-brand-200">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="mt-3 text-[13px] font-bold text-white">{feature.title}</div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-white/55">{feature.text}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex max-w-[540px] items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#f0b7b1] to-[#7c3a5a] text-xs font-extrabold text-white">
            PS
          </span>
          <div className="min-w-0">
            <div className="flex gap-0.5 text-amber-300" aria-label="5 out of 5 stars">
              {Array.from({ length: 5 }).map((_, index) => (
                <Star key={index} className="h-3 w-3 fill-current" aria-hidden="true" />
              ))}
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-white/80">
              “We went from posting twice a month to five times a week — and it finally looks like our brand.”
            </p>
            <p className="mt-2 text-[11px] font-semibold text-white/50">Priya Sharma · Founder, Bloom & Co. Florals</p>
          </div>
        </div>
      </section>

      {/* Sign in panel */}
      <section className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-9 sm:px-8">
        <div
          className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full bg-brand-500/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative z-10 w-full max-w-[430px]">
          <div className="mb-7 flex justify-center lg:hidden">
            <Logo />
          </div>

          <div className="rounded-3xl border border-line bg-surface p-6 shadow-soft sm:p-8">
            <div className="mb-6">
              <span className="eyebrow">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Welcome back
              </span>
              <h2 className="mt-2.5 text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-ink">Sign in to your studio</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">Open your demo workspace and pick up where you left off.</p>
            </div>

            {DEMO_CREDENTIALS && (
            <div className="rounded-2xl border border-brand-100 bg-brand-50/70 p-3.5 dark:border-brand-500/25 dark:bg-brand-500/10">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-200">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Demo access
                </span>
                <button
                  type="button"
                  onClick={fillDemo}
                  className="rounded-md text-[11px] font-bold text-brand-700 underline-offset-2 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30 dark:text-brand-200"
                >
                  Use demo details
                </button>
              </div>
              <dl className="mt-2.5 grid grid-cols-[52px_1fr] gap-x-2 gap-y-1.5 text-xs">
                <dt className="text-muted">Email</dt>
                <dd className="font-mono font-semibold text-ink">{DEMO_CREDENTIALS.email}</dd>
                <dt className="text-muted">Password</dt>
                <dd className="font-mono font-semibold text-ink">{DEMO_CREDENTIALS.password}</dd>
              </dl>
            </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium leading-relaxed text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}
              {unverified && <ResendForm initialEmail={email} />}

              <div>
                <label htmlFor="login-email" className="label">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (fieldErrors.email) setFieldErrors((previous) => ({ ...previous, email: undefined }));
                      if (formError) setFormError('');
                    }}
                    placeholder="you@yourbusiness.com"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                    className={`input h-11 pl-10 ${fieldErrors.email ? 'input-error' : ''}`}
                  />
                </div>
                {fieldErrors.email && (
                  <p id="login-email-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (fieldErrors.password) setFieldErrors((previous) => ({ ...previous, password: undefined }));
                      if (formError) setFormError('');
                    }}
                    placeholder="Enter your password"
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    className={`input h-11 pl-10 pr-11 ${fieldErrors.password ? 'input-error' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((previous) => !previous)}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p id="login-password-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <label htmlFor="remember-me" className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-muted">
                  <input
                    id="remember-me"
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    className="h-4 w-4 cursor-pointer rounded border-line accent-[#6d4aff]"
                  />
                  Keep me signed in
                </label>
                <Link to="/forgot-password" className="text-[13px] font-semibold text-brand-600 hover:underline dark:text-brand-300">
                  Forgot password?
                </Link>
              </div>

              <Button type="submit" size="lg" className="w-full" loading={loading} disabled={demoLoading}>
                {loading ? 'Signing in…' : 'Sign in to workspace'}
                {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </Button>
            </form>

            <div className="my-4 flex items-center gap-3">
              <span className="h-px flex-1 bg-line" />
              <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">or skip the form</span>
              <span className="h-px flex-1 bg-line" />
            </div>

            <Button variant="secondary" size="lg" className="w-full" onClick={handleDemo} loading={demoLoading} disabled={loading}>
              {!demoLoading && <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden="true" />}
              {demoLoading ? 'Opening demo…' : 'Explore the demo instantly'}
            </Button>

            <p className="mt-4 text-center text-sm text-muted">
              New to Luma?{' '}
              <Link to="/signup" className="font-bold text-brand-600 hover:underline dark:text-brand-300">Create an account</Link>
            </p>

            <p className="mt-3 text-center text-[11.5px] leading-relaxed text-muted">
              Sign-in uses the Luma API account. If the server is offline, the demo details open a local workspace in your browser.
            </p>
          </div>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11.5px] text-muted">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Posts and reels stay in this browser until later phases move them to the server.
          </p>
        </div>
      </section>
    </div>
  );
}
