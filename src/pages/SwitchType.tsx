import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg, type Role } from '../lib';
import { useAuth } from '../auth';
import { ErrorNote } from '../ui';

// Shown when someone picked one side on the sign-up screen (say "I own a business") but
// Google signed them into an account that was already made as the other side.
export default function SwitchType({ want, onDone }: { want: Role; onDone: () => void }) {
  const { session, profile, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wantWord = want === 'business' ? 'restaurant' : 'creator';
  const haveWord = profile?.role === 'business' ? 'restaurant' : 'creator';

  async function change() {
    setError(null);
    setBusy(true);
    const { error } = await supabase.rpc('switch_account_type', { p_role: want });
    if (error) {
      setBusy(false);
      return setError(errMsg(error));
    }
    await refresh();
    onDone();
  }

  return (
    <div className="page auth">
      <div className="auth-top">
        <button className="link-btn back" onClick={() => { onDone(); supabase.auth.signOut(); }}>Sign out</button>
        <Link to="/help" className="link-btn">Help</Link>
      </div>
      <div className="auth-head">
        <div className="wordmark">comped</div>
        <h1 className="display">This is a {haveWord} account</h1>
        <p className="muted">
          {session?.user.email ? `${session.user.email} is` : 'This account is'} already set up as a {haveWord} account, and you picked {want === 'business' ? '“I own a business”' : '“I’m a creator”'}.
          An account can be one or the other, not both.
        </p>
      </div>
      <div className="form">
        <ErrorNote msg={error} />
        <button className="btn primary" disabled={busy} onClick={change}>{busy ? 'One sec…' : `Change it to a ${wantWord} account`}</button>
        <button className="btn secondary" disabled={busy} onClick={onDone}>Keep it as a {haveWord} account</button>
        <p className="note">You can only change a new account that hasn’t been used yet. To have both, sign out and join with a different email.</p>
      </div>
    </div>
  );
}
