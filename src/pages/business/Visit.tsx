import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase, money, money2, fmtWhen, fmtFollowers, errMsg, postDeadline, type Claim, expiresLabel, visitWhen, comingToday } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Rating, Spinner, StarInput, StatusPill } from '../../ui';
import Thread from '../../components/Thread';
import { autoApproveAt, fmtDateTime } from '../../components/business/shared';

interface Step { label: string; at: string | null; state: 'done' | 'next' | 'todo' | 'bad'; note?: string }

// The visit as a list of steps, with times where the database has them.
function timeline(c: Claim, deadline: Date | null): Step[] {
  const steps: Step[] = [{ label: 'Claimed', at: c.created_at, state: 'done', note: c.status === 'booked' ? expiresLabel(c.visit_at) + '. They can walk in any open day.' : undefined }];
  if (c.status === 'cancelled') return [...steps, { label: 'Code given up', at: null, state: 'bad', note: 'The creator gave the code up. No comp was used.' }];
  if (c.status === 'expired') return [...steps, { label: 'Expired', at: null, state: 'bad', note: c.redeemed_at ? undefined : 'The code wasn’t used within 7 days. The spot reopened.' }];
  if (c.status === 'no_show') return [...steps, { label: 'No-show', at: null, state: 'bad', note: 'The creator got a strike. No comp was used.' }];

  const redeemed = !!c.redeemed_at;
  steps.push({ label: 'Redeemed at the table', at: c.redeemed_at, state: redeemed ? 'done' : 'next', note: redeemed ? undefined : 'Enter their code on the Redeem tab when they arrive.' });

  if (c.status === 'no_post') {
    steps.push({ label: 'No post', at: null, state: 'bad', note: 'The creator did not post in time and got a strike. No fee is tracked.' });
    return steps;
  }

  const submitted = !!c.submitted_at;
  steps.push({
    label: 'Post submitted', at: c.submitted_at,
    state: submitted ? 'done' : redeemed ? 'next' : 'todo',
    note: submitted ? undefined : redeemed && deadline ? 'Due by ' + fmtDateTime(deadline.toISOString()) : 'Within 48 hours of the visit',
  });

  if (c.status === 'changes_requested' || (c.changes_count ?? 0) > 0) {
    steps.push({
      label: 'You asked for a fix', at: c.reviewed_at && c.status === 'changes_requested' ? c.reviewed_at : null,
      state: c.status === 'changes_requested' ? 'next' : 'done',
      note: c.status === 'changes_requested' ? 'Waiting for the creator to fix the post and resubmit.' : undefined,
    });
  }

  const approved = c.status === 'approved';
  const auto = autoApproveAt(c.submitted_at);
  steps.push({
    label: approved ? (c.auto_approved ? 'Approved automatically' : 'Approved') : 'Approved',
    at: approved ? c.approved_at : null,
    state: approved ? 'done' : c.status === 'submitted' ? 'next' : 'todo',
    note: approved ? undefined : c.status === 'submitted' && auto ? 'Approved automatically ' + fmtDateTime(auto.toISOString()) + '. Nothing for you to do.' : 'Comped checks the post. Nothing for you to do.',
  });
  return steps;
}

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
  const covered = c.bill_cents != null ? Math.min(c.bill_cents, c.comp_cents) : null;

  return (
    <div className="page">
      <Header title={handle} back kicker={visitWhen(c)} right={<StatusPill status={c.status} />} />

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
        <div className="tr"><span>Fee if approved (tracked, not charged in the pilot)</span><strong>{money(c.fee_cents)}</strong></div>
      </div>

      <section className="card pad" aria-labelledby="tl-title">
        <h2 id="tl-title" className="biz-card-title">Timeline</h2>
        <ol className="biz-timeline">
          {timeline(c, deadline).map((s) => (
            <li key={s.label} className={'biz-tl-' + s.state}>
              <span className="biz-tl-dot" aria-hidden="true">{s.state === 'done' ? '✓' : s.state === 'bad' ? '×' : ''}</span>
              <div>
                <div className="biz-tl-label">
                  {s.label}
                  <span className="sr-only">{s.state === 'done' ? ' (done)' : s.state === 'next' ? ' (next)' : s.state === 'todo' ? ' (not yet)' : ''}</span>
                </div>
                {s.at && <time className="row-meta" dateTime={s.at}>{fmtDateTime(s.at)}</time>}
                {s.note && <div className="row-meta wrap">{s.note}</div>}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {comingToday(c) && <p className="note good" role="status">{handle} said they’re coming in today{c.coming_note ? `: “${c.coming_note}”` : ''}.</p>}
      {c.status === 'booked' && <Link to="/redeem" className="btn dark">Enter their code when they arrive</Link>}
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
