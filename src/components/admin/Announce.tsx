import { useState, type FormEvent } from 'react';
import { supabase, errMsg } from '../../lib';
import { ErrorNote } from '../../ui';

type Audience = 'creator' | 'business' | 'all';
const AUDIENCE: Record<Audience, string> = { creator: 'all creators', business: 'all restaurants', all: 'everyone (all creators and all restaurants)' };

export default function Announce() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [role, setRole] = useState<Audience>('creator');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<{ n: number | null; who: string } | null>(null);

  function review(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSentTo(null);
    if (title.trim().length < 2) return setError('Add a title.');
    if (body.trim().length < 2) return setError('Add a message.');
    setConfirming(true);
  }

  async function send() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('admin_announce', { p_title: title.trim(), p_body: body.trim(), p_role: role });
    setBusy(false);
    setConfirming(false);
    if (error) return setError(errMsg(error));
    setSentTo({ n: typeof data === 'number' ? data : null, who: AUDIENCE[role] });
    setTitle('');
    setBody('');
  }

  return (
    <form className="form card pad" onSubmit={review}>
      <p className="small muted">Sends an in-app notification to each person’s inbox. No email or push is sent.</p>
      <label className="field"><span>Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} disabled={confirming} required />
      </label>
      <label className="field"><span>Message</span>
        <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={400} disabled={confirming} required />
      </label>
      <label className="field"><span>Audience</span>
        <select value={role} onChange={(e) => setRole(e.target.value as Audience)} disabled={confirming}>
          <option value="creator">Creators</option>
          <option value="business">Restaurants</option>
          <option value="all">Everyone</option>
        </select>
      </label>
      <ErrorNote msg={error} />
      {sentTo && (
        <p className="note good" role="status">
          {sentTo.n === null ? `Sent to ${sentTo.who}.` : `Sent to ${sentTo.n} ${sentTo.n === 1 ? 'person' : 'people'} (${sentTo.who}).`}
        </p>
      )}
      {confirming ? (
        <div className="confirm-box" role="alertdialog" aria-label="Confirm announcement">
          <span>Send “{title.trim()}” to <strong>{AUDIENCE[role]}</strong>? This can’t be undone.</span>
          <div className="btn-row">
            <button type="button" className="btn small secondary" onClick={() => setConfirming(false)} disabled={busy}>Go back</button>
            <button type="button" className="btn small dark" onClick={send} disabled={busy}>{busy ? 'Sending…' : `Send to ${role === 'all' ? 'everyone' : role === 'creator' ? 'creators' : 'restaurants'}`}</button>
          </div>
        </div>
      ) : (
        <button className="btn secondary">Review before sending</button>
      )}
    </form>
  );
}
