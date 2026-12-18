import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg } from '../lib';
import { useAuth } from '../auth';
import { ErrorNote, Header } from '../ui';

type Topic = 'idea' | 'question' | 'problem' | 'other';
const TOPICS: [Topic, string, string][] = [
  ['idea', 'Idea', 'What would make Shake On It better for you?'],
  ['question', 'Question', 'What do you want to know?'],
  ['problem', 'Problem', 'What went wrong, and what were you trying to do?'],
  ['other', 'Something else', 'What’s on your mind?'],
];
const MAX = 2000;

export default function Feedback() {
  const { session } = useAuth();
  const [topic, setTopic] = useState<Topic>('idea');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prompt = TOPICS.find(([t]) => t === topic)?.[2] ?? '';

  async function send(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (body.trim().length < 5) return setError('Tell us a bit more.');
    setBusy(true);
    const { error } = await supabase.rpc('contact_support', { p_body: body, p_topic: topic });
    setBusy(false);
    if (error) return setError(errMsg(error));
    setBody('');
    setSent(true);
  }

  return (
    <div className="page">
      <Header title="Feedback" back kicker="Shake On It" />
      <p className="muted">
        Ideas, questions or anything that bugs you. It goes straight to the two people building Shake On It, and we read every message.
      </p>

      {sent ? (
        <div className="card pad stack" role="status">
          <strong>Thanks, we got it.</strong>
          <p className="small muted">If it needs an answer, we’ll reply to {session?.user.email ?? 'your email'}.</p>
          <button type="button" className="btn secondary" onClick={() => setSent(false)}>Send another</button>
        </div>
      ) : (
        <form className="form card pad" onSubmit={send}>
          <div className="segmented" role="radiogroup" aria-label="What is it about?">
            {TOPICS.map(([t, label]) => (
              <button key={t} type="button" role="radio" aria-checked={topic === t} className={topic === t ? 'on' : ''} onClick={() => setTopic(t)}>
                {label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>{prompt}</span>
            <textarea rows={6} maxLength={MAX} value={body} onChange={(e) => setBody(e.target.value)} required />
          </label>
          {body.length > MAX - 200 && <p className="small muted">{MAX - body.length} characters left.</p>}
          <ErrorNote msg={error} />
          <button className="btn brand-btn" disabled={busy}>{busy ? 'Sending…' : 'Send feedback'}</button>
        </form>
      )}

      <p className="small muted">
        For a problem with one visit, use “Report a problem” on that visit so we can see the details. Answers to common questions are in <Link className="inline-link" to="/help">Help</Link>.
      </p>
    </div>
  );
}
