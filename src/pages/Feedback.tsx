import { useState, type FormEvent } from 'react';
import { supabase, errMsg } from '../lib';
import { useAuth } from '../auth';
import { ErrorNote, Header } from '../ui';

const MAX = 2000;

export default function Feedback() {
  const { session } = useAuth();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (body.trim().length < 5) return setError('Tell us a bit more.');
    setBusy(true);
    const { error } = await supabase.rpc('contact_support', { p_body: body });
    setBusy(false);
    if (error) return setError(errMsg(error));
    setBody('');
    setSent(true);
  }

  return (
    <div className="page">
      <Header title="Feedback" back />
      {sent ? (
        <div className="stack" role="status">
          <p>Thanks, we got it. If it needs an answer, we’ll reply to {session?.user.email ?? 'your email'}.</p>
          <button type="button" className="btn secondary" onClick={() => setSent(false)}>Send another</button>
        </div>
      ) : (
        <form className="form" onSubmit={send}>
          <label className="field">
            <span>Ideas, questions or concerns. Both founders read every message.</span>
            <textarea rows={6} maxLength={MAX} value={body} onChange={(e) => setBody(e.target.value)} required />
          </label>
          <ErrorNote msg={error} />
          <button className="btn brand-btn" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
        </form>
      )}
    </div>
  );
}
