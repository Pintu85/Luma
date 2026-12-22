import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AuthCard, AuthNotice, takeTokenFromUrl } from '@/components/layout/AuthCard';
import { PasswordRules, passwordChecks } from '@/components/ui/PasswordRules';
import { checkResetToken, resetPassword } from '@/services/authService';

type Stage = 'checking' | 'ready' | 'invalid' | 'done';

export function ResetPassword() {
  const tokenRef = useRef<string | null>(null);
  const [stage, setStage] = useState<Stage>('checking');
  const [problem, setProblem] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const checks = useMemo(() => passwordChecks(password), [password]);

  useEffect(() => {
    if (tokenRef.current !== null) return;
    const token = takeTokenFromUrl();
    tokenRef.current = token;
    if (!token) {
      setProblem('This page needs the link from your password reset email.');
      setStage('invalid');
      return;
    }
    checkResetToken(token)
      .then(() => setStage('ready'))
      .catch((err: unknown) => {
        setProblem(err instanceof Error ? err.message : 'This link is not valid.');
        setStage('invalid');
      });
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (checks.some((c) => !c.ok)) { setError('Choose a password that meets all the rules.'); return; }
    if (password !== confirm) { setError("The two passwords don't match."); return; }
    setError('');
    setSaving(true);
    try {
      const result = await resetPassword(tokenRef.current ?? '', password, confirm);
      setDone(result.message);
      setStage('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset the password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthCard title="Choose a new password">
      {stage === 'checking' && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Checking your link…</p>}
      {stage === 'invalid' && (
        <div className="space-y-4">
          <AuthNotice tone="error">{problem}</AuthNotice>
          <Link to="/forgot-password" className="btn btn-primary h-11 w-full px-5">Request a new link</Link>
        </div>
      )}
      {stage === 'done' && (
        <div className="space-y-4">
          <AuthNotice tone="success">{done}</AuthNotice>
          <p className="text-xs text-muted">For your security, every device that was signed in has been signed out.</p>
          <Link to="/login" className="btn btn-primary h-11 w-full px-5">Sign in</Link>
        </div>
      )}
      {stage === 'ready' && (
        <form onSubmit={submit} noValidate className="space-y-4">
          {error && <AuthNotice tone="error">{error}</AuthNotice>}
          <div>
            <label htmlFor="rp-password" className="label">New password</label>
            <input id="rp-password" type="password" autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} className="input h-11 w-full" />
            <PasswordRules password={password} />
          </div>
          <div>
            <label htmlFor="rp-confirm" className="label">Confirm new password</label>
            <input id="rp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => { setConfirm(e.target.value); setError(''); }} className="input h-11 w-full" />
          </div>
          <Button type="submit" size="lg" className="w-full" loading={saving}>{saving ? 'Saving…' : 'Reset password'}</Button>
        </form>
      )}
    </AuthCard>
  );
}
