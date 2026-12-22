import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AuthCard, AuthNotice } from '@/components/layout/AuthCard';
import { requestPasswordReset } from '@/services/authService';
import { isValidEmail } from '@/lib/utils';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    setError('');
    setSending(true);
    try {
      const result = await requestPasswordReset(email.trim());
      setSent(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset email.');
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthCard title="Reset your password" description="Enter the email you sign in with. If it has an account, we'll send a link to choose a new password.">
      {sent ? (
        <div className="space-y-4">
          <AuthNotice tone="success">{sent}</AuthNotice>
          <p className="text-xs text-muted">The link works once and expires after an hour. Didn't get it? Check spam, or try again in a minute.</p>
          <Button variant="secondary" className="w-full" onClick={() => setSent('')}>Send again</Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {error && <AuthNotice tone="error">{error}</AuthNotice>}
          <div>
            <label htmlFor="fp-email" className="label">Email address</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input id="fp-email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }}
                placeholder="you@yourbusiness.com" className={`input h-11 w-full pl-10 ${error ? 'input-error' : ''}`} />
            </div>
          </div>
          <Button type="submit" size="lg" className="w-full" loading={sending}>{sending ? 'Sending…' : 'Send reset link'}</Button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-muted">
        Remembered it? <Link to="/login" className="font-bold text-brand-600 hover:underline dark:text-brand-300">Sign in</Link>
      </p>
    </AuthCard>
  );
}
