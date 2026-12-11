import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg } from '../lib';
import { useAuth } from '../auth';
import { ErrorNote, Header } from '../ui';
import { startTour } from '../tour';

const APP_VERSION = 'v5 pilot';

// What Comped stores, in plain words, for each kind of account.
const STORED = {
  creator: [
    'Your name, email and password. The password is stored hashed by the sign-in provider.',
    'Your handle, platform, follower count, city and bio.',
    'Your tier, follower code, strikes, rating, approved posts and the number of customers who used your code.',
    'Your visits: when you claimed and visited, the bill amount the restaurant entered, your post link, messages, ratings and reports.',
    'Offers you saved, restaurants you asked for, and your in-app notifications.',
  ],
  business: [
    'Your name, email and password. The password is stored hashed by the sign-in provider.',
    'Your listing: business details, hours, menu highlights, photos you uploaded and your monthly budget.',
    'Your offers, invites you sent and creators you blocked.',
    'Visits: when creators claimed and visited, the bill amount you entered, post links, messages, ratings and reports.',
    'Each time you logged a follower code. Nothing about the follower is stored.',
    'Tracked fees (not charged during the pilot) and your in-app notifications.',
  ],
};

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
  const [unread, setUnread] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('read', false)
      .then(({ count, error }) => { if (live && !error) setUnread(count ?? 0); });
    return () => { live = false; };
  }, []);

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

      <Link className="note" to="/inbox">
        <strong>{unread === null ? 'Notifications' : unread === 0 ? 'No unread notifications' : `${unread} unread notification${unread === 1 ? '' : 's'}`}</strong>
        {' · '}Open your inbox →
      </Link>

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

      <section className="card pad" aria-labelledby="your-data">
        <h2 className="section-title tight" id="your-data">Your data</h2>
        <p className="small muted">What Comped stores for your {profile?.role === 'business' ? 'restaurant' : 'creator'} account:</p>
        <ul className="data-list">
          {STORED[profile?.role === 'business' ? 'business' : 'creator'].map((line) => <li key={line}>{line}</li>)}
        </ul>
        <p className="small muted">
          Your email is never shown to other users. Comped doesn’t sell your data or run ads. More in <Link className="inline-link" to="/privacy">Privacy</Link> and <Link className="inline-link" to="/help">Help</Link>. To remove it all, use “Delete my account” below.
        </p>
      </section>

      <div className="list">
        <button type="button" className="row" onClick={startTour}><div className="row-main"><div className="row-title">Take the tour again</div></div><div className="row-meta">→</div></button>
        <Link className="row" to="/help"><div className="row-main"><div className="row-title">Help</div></div><div className="row-meta">→</div></Link>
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
          <p className="small muted">This removes your profile{profile?.role === 'business' ? ', listing and offers' : ', track record and follower code'}. It can’t be undone. Finish open visits or give up unused codes first.</p>
          <div className="btn-row">
            <button className="btn secondary" onClick={() => setConfirmDelete(false)}>Keep my account</button>
            <button className="btn danger-btn" onClick={askDelete}>Request deletion</button>
          </div>
        </div>
      ) : (
        <button className="link-btn danger" onClick={() => setConfirmDelete(true)}>Delete my account</button>
      )}

      <p className="small muted version">Comped {APP_VERSION}</p>
    </div>
  );
}
