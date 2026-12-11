import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase, errMsg, type Role } from '../lib';
import { BackChevron, ErrorNote } from '../ui';
import { OAuthButtons } from '../components/OAuthButtons';

const LAST_EMAIL = 'comped-last-email';
const lastEmail = () => { try { return localStorage.getItem(LAST_EMAIL) ?? ''; } catch { return ''; } };
const rememberEmail = (e: string) => { try { localStorage.setItem(LAST_EMAIL, e); } catch { /* storage unavailable */ } };

export default function AuthPage() {
  const [params] = useSearchParams();
  // Someone who has signed in on this device before lands on Sign in with their email filled in.
  const returning = lastEmail();
  const [mode, setMode] = useState<'signin' | 'signup'>(params.get('mode') === 'signin' || (returning && !params.get('role')) ? 'signin' : 'signup');
  const [role, setRole] = useState<Role>(params.get('role') === 'business' ? 'business' : 'creator');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(returning);
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const longEnough = password.length >= 8;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === 'signup' && !agree) return setError('Please confirm you are 18 or older and agree to the rules.');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { role, full_name: name.trim() }, emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
        });
        if (error) throw error;
        if (!data.session) {
          // Accounts are confirmed automatically, so sign straight in.
          const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
          if (signInError) setCheckEmail(true);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
      rememberEmail(email.trim());
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  if (checkEmail) {
    return (
      <div className="page auth">
        <div className="auth-head">
          <div className="wordmark">comped</div>
          <h1 className="display">Check your email</h1>
          <p className="muted">We sent a confirmation link to {email}. Open it on this device to finish signing up.</p>
        </div>
        <button className="btn secondary" onClick={() => { setCheckEmail(false); setMode('signin'); }}>Back to sign in</button>
      </div>
    );
  }

  return (
    <div className="page auth">
      <div className="auth-top">
        <Link to="/" className="link-btn back"><BackChevron />Back</Link>
        <Link to="/help" className="link-btn">Help</Link>
      </div>
      <div className="auth-head">
        <div className="wordmark">comped</div>
        <h1 className="display">{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
        <p className="muted">
          {mode === 'signin'
            ? 'Sign in the same way you joined.'
            : role === 'business' ? 'List your restaurant and post your first offer in a few minutes.' : 'Add your handle next, then start claiming comps.'}
        </p>
      </div>

      {mode === 'signup' && (
        <div className="segmented" role="radiogroup" aria-label="I am a">
          <button type="button" role="radio" aria-checked={role === 'creator'} className={role === 'creator' ? 'on' : ''} onClick={() => setRole('creator')}>I'm a creator</button>
          <button type="button" role="radio" aria-checked={role === 'business'} className={role === 'business' ? 'on' : ''} onClick={() => setRole('business')}>I own a business</button>
        </div>
      )}
      <OAuthButtons role={mode === 'signup' ? role : null} onError={setError} />

      <form onSubmit={submit} className="form" method="post" action="#">
        {mode === 'signup' && (
          <>
            <label className="field">
              <span>{role === 'business' ? 'Your name' : 'Full name'}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" />
            </label>
          </>
        )}
        <label className="field">
          <span>Email</span>
          <input type="email" name="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
        </label>
        <div className="field">
          <label htmlFor="auth-password">Password</label>
          <div className="pw-wrap">
            <input
              id="auth-password"
              name="password"
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoCapitalize="none"
              spellCheck={false}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              aria-describedby={mode === 'signup' ? 'auth-password-hint' : undefined}
            />
            <button type="button" className="pw-toggle" aria-pressed={showPw} aria-label="Show password" title={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw((v) => !v)}>
              {showPw ? (
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></svg>
              ) : (
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /><path d="m4 4 16 16" /></svg>
              )}
            </button>
          </div>
          {mode === 'signup' && (
            <p id="auth-password-hint" className={'field-hint' + (longEnough ? ' ok' : '')}>
              {longEnough && <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
              <span>Use 8 or more characters.{longEnough && <span className="sr-only"> Long enough.</span>}</span>
            </p>
          )}
        </div>
        {mode === 'signup' && (
          <label className="check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>I'm 18 or older and agree to the <Link to="/rules" className="inline-link">rules</Link>, <Link to="/terms" className="inline-link">terms</Link> and <Link to="/privacy" className="inline-link">privacy notice</Link>.</span>
          </label>
        )}
        <ErrorNote msg={error} />
        <button className="btn primary" disabled={busy}>{busy ? 'One sec…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
      </form>
      {mode === 'signin' && <p className="note">Forgot your password? Email-based reset isn’t on yet during the pilot. Ask whoever invited you to Comped and we’ll reset it.</p>}
      <div className="auth-foot">
        <button className="link-btn center-text" onClick={() => { setError(null); setMode(mode === 'signup' ? 'signin' : 'signup'); }}>
          {mode === 'signup' ? 'Already have an account? ' : 'New here? '}
          <strong>{mode === 'signup' ? 'Sign in' : 'Create an account'}</strong>
        </button>
      </div>
    </div>
  );
}
