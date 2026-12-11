import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg, type Role } from '../lib';
import { useAuth } from '../auth';
import { ErrorNote } from '../ui';
import { pendingRole, clearPendingRole } from '../components/OAuthButtons';

// Shown once to someone who joined with Google or Apple, since those skip the sign-up form.
export default function FinishSignup() {
  const { session, profile, refresh } = useAuth();
  const [role, setRole] = useState<Role>(pendingRole() ?? profile?.role ?? 'creator');
  const [name, setName] = useState(profile?.full_name ?? '');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!agree) return setError('Please confirm you are 18 or older and agree to the rules.');
    setBusy(true);
    const { error } = await supabase.rpc('finish_signup', { p_role: role, p_full_name: name.trim() });
    if (error) {
      setBusy(false);
      return setError(errMsg(error));
    }
    clearPendingRole();
    await refresh();
  }

  return (
    <div className="page auth">
      <div className="auth-top">
        <button className="link-btn back" onClick={() => supabase.auth.signOut()}>Sign out</button>
        <Link to="/help" className="link-btn">Help</Link>
      </div>
      <div className="auth-head">
        <div className="wordmark">comped</div>
        <h1 className="display">Finish signing up</h1>
        <p className="muted">{session?.user.email ? `Signed in as ${session.user.email}. ` : ''}One more step and you're in.</p>
      </div>
      <form onSubmit={submit} className="form">
        <div className="segmented" role="radiogroup" aria-label="I am a">
          <button type="button" role="radio" aria-checked={role === 'creator'} className={role === 'creator' ? 'on' : ''} onClick={() => setRole('creator')}>I'm a creator</button>
          <button type="button" role="radio" aria-checked={role === 'business'} className={role === 'business' ? 'on' : ''} onClick={() => setRole('business')}>I own a business</button>
        </div>
        <label className="field">
          <span>{role === 'business' ? 'Your name' : 'Full name'}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" />
        </label>
        <label className="check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I'm 18 or older and agree to the <Link to="/rules" className="inline-link">rules</Link>, <Link to="/terms" className="inline-link">terms</Link> and <Link to="/privacy" className="inline-link">privacy notice</Link>.</span>
        </label>
        <ErrorNote msg={error} />
        <button className="btn primary" disabled={busy}>{busy ? 'One sec…' : 'Continue'}</button>
      </form>
    </div>
  );
}
