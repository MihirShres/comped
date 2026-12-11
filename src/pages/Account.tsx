import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg } from '../lib';
import { useAuth } from '../auth';
import { ErrorNote, Header } from '../ui';

export default function Account() {
  const { session, profile } = useAuth();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(false);
  const [supErr, setSupErr] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteAsked, setDeleteAsked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    if (pw.length < 8) return setPwErr('Use at least 8 characters.');
    if (pw !== pw2) return setPwErr('The two passwords don’t match.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setPwErr(errMsg(error));
    setPw('');
    setPw2('');
    setPwMsg('Password changed.');
  }

  async function contact(e: FormEvent) {
    e.preventDefault();
    setSupErr(null);
    const { error } = await supabase.rpc('contact_support', { p_body: body });
    if (error) return setSupErr(errMsg(error));
    setBody('');
    setSent(true);
  }

  async function askDelete() {
    setSupErr(null);
    const { error } = await supabase.rpc('contact_support', { p_body: '[Delete my account] Please delete my account and data.' });
    if (error) return setSupErr(errMsg(error));
    setDeleteAsked(true);
    setConfirmDelete(false);
  }

  return (
    <div className="page">
      <Header title="Account" back kicker={session?.user.email} />

      <form className="form card pad" onSubmit={changePassword}>
        <h2 className="section-title tight">Change password</h2>
        <label className="field"><span>New password</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} autoComplete="new-password" required /></label>
        <label className="field"><span>Repeat it</span><input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} minLength={8} autoComplete="new-password" required /></label>
        <ErrorNote msg={pwErr} />
        {pwMsg && <p className="note good" role="status">{pwMsg}</p>}
        <button className="btn secondary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
      </form>

      <form className="form card pad" onSubmit={contact}>
        <h2 className="section-title tight">Contact Comped</h2>
        <p className="small muted">Questions, bugs, or a problem that isn’t about one visit. For a specific visit, use “Report a problem” on that visit.</p>
        <label className="field"><span>Your message</span><textarea rows={3} maxLength={600} value={body} onChange={(e) => { setBody(e.target.value); setSent(false); }} required /></label>
        <ErrorNote msg={supErr} />
        {sent && <p className="note good" role="status">Sent. We’ll reply to {session?.user.email}.</p>}
        <button className="btn secondary">Send</button>
      </form>

      <div className="list">
        <Link className="row" to="/rules"><div className="row-main"><div className="row-title">How Comped works and the rules</div></div><div className="row-meta">→</div></Link>
        <Link className="row" to="/terms"><div className="row-main"><div className="row-title">Terms of use</div></div><div className="row-meta">→</div></Link>
        <Link className="row" to="/privacy"><div className="row-main"><div className="row-title">Privacy</div></div><div className="row-meta">→</div></Link>
      </div>

      <button className="btn secondary" onClick={() => supabase.auth.signOut()}>Sign out</button>

      {deleteAsked ? (
        <p className="note">Deletion requested. We’ll remove your account{profile?.role === 'business' ? ' and listing' : ''} within 30 days and email you when it’s done.</p>
      ) : confirmDelete ? (
        <div className="card pad">
          <strong>Delete your account?</strong>
          <p className="small muted">This removes your profile{profile?.role === 'business' ? ', listing and offers' : ', track record and follower code'}. It can’t be undone. Open visits should be finished or cancelled first.</p>
          <div className="btn-row">
            <button className="btn secondary" onClick={() => setConfirmDelete(false)}>Keep my account</button>
            <button className="btn danger-btn" onClick={askDelete}>Request deletion</button>
          </div>
        </div>
      ) : (
        <button className="link-btn danger" onClick={() => setConfirmDelete(true)}>Delete my account</button>
      )}
    </div>
  );
}
