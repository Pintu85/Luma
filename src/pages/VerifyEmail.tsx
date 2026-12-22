import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AuthCard, AuthNotice, takeTokenFromUrl } from '@/components/layout/AuthCard';
import { resendVerification, verifyEmail } from '@/services/authService';
import { isValidEmail } from '@/lib/utils';

type State = { kind: 'checking' } | { kind: 'done'; message: string; emailChanged: boolean } | { kind: 'failed'; message: string } | { kind: 'missing' };

/** Opened from the emailed link: confirms a new account's email or a change of email. */
export function VerifyEmail() {
  const [state, setState] = useState<State>({ kind: 'checking' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // the link works once; don't send it twice in development's double render
    started.current = true;
    const token = takeTokenFromUrl();
    if (!token) {
      setState({ kind: 'missing' });
      return;
    }
    verifyEmail(token)
      .then((result) => setState({ kind: 'done', message: result.message, emailChanged: result.emailChanged }))
      .catch((error: unknown) => setState({ kind: 'failed', message: error instanceof Error ? error.message : 'This link could not be checked.' }));
  }, []);

  return (
    <AuthCard title="Verify your email">
      {state.kind === 'checking' && (
        <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Checking your link…</p>
      )}
      {state.kind === 'done' && (
        <div className="space-y-4">
          <AuthNotice tone="success">{state.message}</AuthNotice>
          <Link to={state.emailChanged ? '/settings' : '/login'} className="btn btn-primary h-11 w-full px-5">
            {state.emailChanged ? 'Back to settings' : 'Sign in'}
          </Link>
        </div>
      )}
      {(state.kind === 'failed' || state.kind === 'missing') && (
        <div className="space-y-5">
          <AuthNotice tone="error">{state.kind === 'failed' ? state.message : 'This page needs the link from your verification email.'}</AuthNotice>
          <ResendForm />
        </div>
      )}
    </AuthCard>
  );
}

export function ResendForm({ initialEmail = '' }: { initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (!isValidEmail(email)) {
      setMessage({ tone: 'error', text: 'Enter a valid email address.' });
      return;
    }
    setSending(true);
    try {
      const result = await resendVerification(email.trim());
      setMessage({ tone: 'success', text: result.message });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Could not send the email.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <label htmlFor="resend-email" className="label">Send a new verification link</label>
      <input id="resend-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@yourbusiness.com" className="input h-11 w-full" />
      {message && <AuthNotice tone={message.tone}>{message.text}</AuthNotice>}
      <Button type="submit" variant="secondary" className="w-full" loading={sending}>Resend verification email</Button>
    </form>
  );
}
