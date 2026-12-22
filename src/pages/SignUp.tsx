import { useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, MailCheck, Phone, Sparkles, User } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { isValidEmail } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { passwordChecks } from '@/components/ui/PasswordRules';
import { AuthCard, AuthNotice } from '@/components/layout/AuthCard';
import { ResendForm } from '@/pages/VerifyEmail';
import type { RegisterPending } from '@/services/authService';

type Errors = Partial<Record<'fullName' | 'email' | 'password' | 'confirm' | 'phone' | 'terms', string>>;

export function SignUp() {
  const authed = useAppStore((state) => state.authed);
  const register = useAppStore((state) => state.register);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pending, setPending] = useState<RegisterPending | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [terms, setTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const checks = useMemo(() => passwordChecks(password), [password]);

  if (authed) return <Navigate to="/dashboard" replace />;

  if (pending) {
    return (
      <AuthCard title="Check your email" description={<>We sent a verification link to <span className="font-semibold text-ink">{pending.email}</span>. Open it to finish creating your account, then sign in.</>}>
        <div className="space-y-5">
          <AuthNotice tone={pending.emailSent ? 'success' : 'error'}>
            <span className="inline-flex items-center gap-1.5"><MailCheck className="h-4 w-4" aria-hidden="true" />{pending.message}</span>
          </AuthNotice>
          <ResendForm initialEmail={pending.email} />
          <p className="text-center text-sm text-muted">Already verified? <Link to="/login" className="font-bold text-brand-600 hover:underline dark:text-brand-300">Sign in</Link></p>
        </div>
      </AuthCard>
    );
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next: Errors = {};
    if (fullName.trim().length < 2) next.fullName = 'Enter your full name.';
    if (!isValidEmail(email)) next.email = 'Enter a valid email address.';
    if (phone.trim() && !/^\+?[0-9 ()-]{7,20}$/.test(phone.trim())) next.phone = 'Enter a valid phone number or leave it empty.';
    if (checks.some((check) => !check.ok)) next.password = 'Choose a password that meets all the rules below.';
    if (confirm !== password) next.confirm = "The two passwords don't match.";
    if (!terms) next.terms = 'Please accept the Terms and Privacy Policy.';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const result = await register({ fullName: fullName.trim(), email, password, confirmPassword: confirm, phone: phone.trim() || undefined, acceptTerms: terms });
    if (!result.ok) {
      setFormError(result.error ?? 'Could not create your account.');
      setLoading(false);
    } else if (result.pending) {
      setPending(result.pending);
      setLoading(false);
    }
  };

  const clear = (key: keyof Errors) => {
    if (errors[key]) setErrors((previous) => ({ ...previous, [key]: undefined }));
    if (formError) setFormError('');
  };

  const fieldError = (key: keyof Errors) =>
    errors[key] ? <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{errors[key]}</p> : null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-9">
      <div className="w-full max-w-[460px]">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <div className="rounded-3xl border border-line bg-surface p-6 shadow-soft sm:p-8">
          <span className="eyebrow"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" />Free to start</span>
          <h1 className="mt-2.5 text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-ink">Create your studio</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">Takes under a minute. You'll add your business details next.</p>

          <form onSubmit={submit} noValidate className="mt-5 space-y-4">
            {formError && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium leading-relaxed text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{formError}</span>
              </div>
            )}

            <div>
              <label htmlFor="su-name" className="label">Full name</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input id="su-name" autoComplete="name" value={fullName} onChange={(e) => { setFullName(e.target.value); clear('fullName'); }}
                  placeholder="Priya Sharma" className={`input h-11 pl-10 ${errors.fullName ? 'input-error' : ''}`} />
              </div>
              {fieldError('fullName')}
            </div>

            <div>
              <label htmlFor="su-email" className="label">Work email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input id="su-email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); clear('email'); }}
                  placeholder="you@yourbusiness.com" className={`input h-11 pl-10 ${errors.email ? 'input-error' : ''}`} />
              </div>
              {fieldError('email')}
            </div>

            <div>
              <label htmlFor="su-phone" className="label">Phone <span className="font-normal text-muted">(optional)</span></label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input id="su-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => { setPhone(e.target.value); clear('phone'); }}
                  placeholder="+91 98765 43210" className={`input h-11 pl-10 ${errors.phone ? 'input-error' : ''}`} />
              </div>
              {fieldError('phone')}
            </div>

            <div>
              <label htmlFor="su-password" className="label">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input id="su-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password}
                  onChange={(e) => { setPassword(e.target.value); clear('password'); }} placeholder="Create a password"
                  className={`input h-11 pl-10 pr-11 ${errors.password ? 'input-error' : ''}`} />
                <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition hover:bg-ink/5 hover:text-ink">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px]">
                {checks.map((check) => (
                  <li key={check.label} className={check.ok ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'text-muted'}>{check.ok ? '✓' : '•'} {check.label}</li>
                ))}
              </ul>
              {fieldError('password')}
            </div>

            <div>
              <label htmlFor="su-confirm" className="label">Confirm password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input id="su-confirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirm}
                  onChange={(e) => { setConfirm(e.target.value); clear('confirm'); }} placeholder="Type it again"
                  className={`input h-11 pl-10 ${errors.confirm ? 'input-error' : ''}`} />
              </div>
              {fieldError('confirm')}
            </div>

            <div>
              <label htmlFor="su-terms" className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-muted">
                <input id="su-terms" type="checkbox" checked={terms} onChange={(e) => { setTerms(e.target.checked); clear('terms'); }}
                  className="mt-0.5 h-4 w-4 cursor-pointer rounded border-line accent-[#6d4aff]" />
                <span>I agree to the <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-brand-600 hover:underline">Terms</a> and <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-brand-600 hover:underline">Privacy Policy</a>.</span>
              </label>
              {fieldError('terms')}
            </div>

            <Button type="submit" size="lg" className="w-full" loading={loading}>
              {loading ? 'Creating account…' : 'Create account'}
              {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-muted">
            Already have an account? <Link to="/login" className="font-bold text-brand-600 hover:underline dark:text-brand-300">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
