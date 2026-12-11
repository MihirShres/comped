import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase, money, money2, fmtWhen, fmtFollowers, errMsg, postDeadline, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Rating, Spinner, StarInput, StatusPill } from '../../ui';
import Thread from '../../components/Thread';

// One visit, from the restaurant's side: who is coming, where it stands, messages, rating.
export default function BusinessVisit() {
  const { id } = useParams();
  const { profile } = useAuth();
  const [c, setC] = useState<Claim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [report, setReport] = useState('');
  const [reported, setReported] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    supabase.from('claims').select('*, offers(*), profiles(*)').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (error || !data) setError(error?.message ?? 'Visit not found.');
      setC((data as Claim) ?? null);
    });
  }, [id]);
  useEffect(load, [load]);

  async function call(fn: string, args: Record<string, unknown>) {
    setError(null);
    const { error } = await supabase.rpc(fn, args);
    if (error) return setError(errMsg(error));
    load();
  }

  async function sendReport(e: FormEvent) {
    e.preventDefault();
    if (!c || !report.trim()) return;
    const { error } = await supabase.rpc('report_problem', { p_claim_id: c.id, p_body: report.trim() });
    if (error) return setError(errMsg(error));
    setReported(true);
    setReporting(false);
  }

  if (!c) return <div className="page"><Header title="" back />{error ? <ErrorNote msg={error} /> : <Spinner />}</div>;
  const p = c.profiles;
  const handle = '@' + (p?.handle ?? 'creator');
  const deadline = postDeadline(c);
  const late = c.status === 'booked' && new Date(c.visit_at).getTime() < Date.now() - 3600_000;
  const covered = c.bill_cents != null ? Math.min(c.bill_cents, c.comp_cents) : null;

  return (
    <div className="page">
      <Header title={handle} back kicker={fmtWhen(c.visit_at)} right={<StatusPill status={c.status} />} />

      <Link to={'/creator/' + c.creator_id} className="card pad">
        <div className="row-between">
          <div>
            <div className="row-title">{p?.full_name || handle}</div>
            <div className="row-meta">{p?.platform === 'tiktok' ? 'TikTok' : 'Instagram'} · {fmtFollowers(p?.followers ?? 0)} followers · Tier {c.tier ?? p?.tier}</div>
          </div>
          <Rating avg={p?.rating_avg ?? null} count={p?.rating_count ?? 0} />
        </div>
        <div className="row-meta">{p?.customers_sent ?? 0} customers sent · {p?.posts_approved ?? 0} posts approved · {p?.strikes ?? 0} strikes</div>
        <span className="inline-link small">See full track record →</span>
      </Link>

      <div className="card table">
        <div className="tr"><span>They post</span><strong>{c.offers?.deliverables}</strong></div>
        <div className="tr"><span>Comp</span><strong>up to {money(c.comp_cents)}</strong></div>
        {covered != null && <div className="tr"><span>Bill / comped</span><strong>{money2(c.bill_cents)} / {money2(covered)}</strong></div>}
        {deadline && ['redeemed', 'changes_requested'].includes(c.status) && <div className="tr"><span>Post due</span><strong>{fmtWhen(deadline.toISOString())}</strong></div>}
        <div className="tr"><span>Fee if approved</span><strong>{money(c.fee_cents)}</strong></div>
      </div>

      {c.status === 'booked' && !late && <Link to="/redeem" className="btn dark">Enter their code when they arrive</Link>}
      {late && <button className="btn secondary" onClick={() => call('mark_no_show', { p_claim_id: c.id })}>They never came: mark no-show</button>}
      {c.status === 'submitted' && <Link to="/reviews" className="btn dark">Review their post</Link>}
      {c.post_url?.startsWith('https://') && <a className="btn secondary" href={c.post_url} target="_blank" rel="noreferrer">Open post ↗</a>}

      {c.status === 'approved' && (
        <div className="card pad">
          <div className="row-title">{c.creator_rating ? 'Your rating' : `Rate ${handle}`}</div>
          <StarInput value={c.creator_rating} onPick={(n) => call('rate_creator', { p_claim_id: c.id, p_stars: n })} label={`Rate ${handle}`} />
          <p className="small muted">Other restaurants see the average when this creator books with them.</p>
        </div>
      )}
      <ErrorNote msg={error} />

      {profile && c.status !== 'cancelled' && <Thread claimId={c.id} me={profile.id} otherName={handle} />}

      {reported ? (
        <p className="note">Thanks. Comped will look into it.</p>
      ) : reporting ? (
        <form className="form" onSubmit={sendReport}>
          <label className="field"><span>What went wrong?</span><textarea rows={3} maxLength={600} value={report} onChange={(e) => setReport(e.target.value)} required /></label>
          <button className="btn secondary">Send to Comped</button>
        </form>
      ) : (
        <button className="link-btn" onClick={() => setReporting(true)}>Report a problem with this visit</button>
      )}
    </div>
  );
}
