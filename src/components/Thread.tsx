import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase, errMsg, timeAgo, type Message } from '../lib';
import { ErrorNote } from '../ui';

// Message thread between the creator and the restaurant for one visit.
export default function Thread({ claimId, me, otherName }: { claimId: string; me: string; otherName: string }) {
  const [msgs, setMsgs] = useState<Message[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const count = useRef(0);

  const load = useCallback(() => {
    supabase.from('messages').select('*').eq('claim_id', claimId).order('created_at').then(({ data }) => {
      const list = (data as Message[]) ?? [];
      setMsgs(list);
      if (list.length > count.current && count.current > 0) end.current?.scrollIntoView({ block: 'nearest' });
      count.current = list.length;
    });
  }, [claimId]);

  useEffect(() => {
    load();
    const t = setInterval(load, 12000);
    return () => clearInterval(t);
  }, [load]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('send_message', { p_claim_id: claimId, p_body: body });
    setBusy(false);
    if (error) return setError(errMsg(error));
    setText('');
    load();
  }

  return (
    <section className="thread" aria-label={'Messages with ' + otherName}>
      <h2 className="section-title tight">Messages</h2>
      {msgs && msgs.length === 0 && <p className="small muted">Running late, allergy, a question about the post? Message {otherName} here.</p>}
      {msgs && msgs.length > 0 && (
        <div className="bubbles">
          {msgs.map((m) => (
            <div key={m.id} className={'bubble' + (m.sender_id === me ? ' mine' : '')}>
              <span className="sr-only">{m.sender_id === me ? 'You: ' : otherName + ': '}</span>
              {m.body}
              <time>{timeAgo(m.created_at)}</time>
            </div>
          ))}
          <div ref={end} />
        </div>
      )}
      <ErrorNote msg={error} />
      <form className="send-row" onSubmit={send}>
        <label className="sr-only" htmlFor={'msg-' + claimId}>Message</label>
        <input id={'msg-' + claimId} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder={'Message ' + otherName} autoComplete="off" />
        <button className="btn small dark" disabled={busy || !text.trim()}>Send</button>
      </form>
    </section>
  );
}
