import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { supabase, money, money2, fmtWhen, fmtFollowers, errMsg, postDeadline, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Empty, ErrorNote, Header, Spinner, StatusPill } from '../../ui';

export default function Reviews() {
  const { business } = useAuth();
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!business) return;
    supabase.from('claims').select('*, profiles(*), offers(*)').eq('business_id', business.id)
      .in('status', ['redeemed', 'submitted', 'approved', 'changes_requested', 'no_post'])
      .order('redeemed_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setClaims((data as Claim[]) ?? []);
      });
  }, [business]);
  useEffect(load, [load]);

  const pending = (claims ?? []).filter((c) => c.status === 'submitted');
  const waiting = (claims ?? []).filter((c) => c.status === 'redeemed' || c.status === 'changes_requested');
  const done = (claims ?? []).filter((c) => c.status === 'approved');
  const missed = (claims ?? []).filter((c) => c.status === 'no_post');

  return (
    <div className="page">
      <Header title="Reviews" />
      <ErrorNote msg={error} />
      {claims === null ? (
        <Spinner />
      ) : claims.length === 0 ? (
        <Empty title="Nothing to review" body="After a creator's visit is redeemed and they post, it shows up here." />
      ) : (
        <>
          {pending.length > 0 && <h2 className="section-title">Needs your review</h2>}
          <div className="stack">{pending.map((c) => <ReviewCard key={c.id} c={c} onDone={load} />)}</div>
          {waiting.length > 0 && <h2 className="section-title">Waiting on creator</h2>}
          <div className="list">
            {waiting.map((c) => {
              const d = postDeadline(c);
              return (
                <div className="row" key={c.id}>
                  <div className="avatar" aria-hidden="true">{(c.profiles?.handle ?? '?').slice(0, 1).toUpperCase()}</div>
                  <div className="row-main">
                    <div className="row-title">@{c.profiles?.handle}</div>
                    <div className="row-meta">{d ? 'Due ' + fmtWhen(d.toISOString()) : ''}</div>
                  </div>
                  <StatusPill status={c.status} />
                </div>
              );
            })}
          </div>
          {done.length > 0 && <h2 className="section-title">Approved</h2>}
          <div className="list">
            {done.map((c) => (
              <div className="row" key={c.id}>
                <div className="avatar" aria-hidden="true">{(c.profiles?.handle ?? '?').slice(0, 1).toUpperCase()}</div>
                <div className="row-main">
                  <div className="row-title">@{c.profiles?.handle}</div>
                  <div className="row-meta">{c.offers?.deliverables} · fee {money(c.fee_cents)}{c.auto_approved ? ' · auto-approved' : ''}</div>
                </div>
                {c.post_url?.startsWith('https://') && <a className="link-btn" href={c.post_url} target="_blank" rel="noreferrer">View ↗</a>}
              </div>
            ))}
          </div>
          {missed.length > 0 && <h2 className="section-title">Never posted (no fee)</h2>}
          <div className="list">
            {missed.map((c) => (
              <div className="row" key={c.id}>
                <div className="avatar" aria-hidden="true">{(c.profiles?.handle ?? '?').slice(0, 1).toUpperCase()}</div>
                <div className="row-main">
                  <div className="row-title">@{c.profiles?.handle}</div>
                  <div className="row-meta">Got a strike · {money2(Math.min(c.bill_cents ?? 0, c.comp_cents))} comped</div>
                </div>
                <StatusPill status={c.status} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ReviewCard({ c, onDone }: { c: Claim; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const d = postDeadline(c);
  const onTime = d && c.submitted_at ? new Date(c.submitted_at) <= d : null;
  const canAskFix = (c.changes_count ?? 0) === 0;
  const autoAt = c.submitted_at ? new Date(new Date(c.submitted_at).getTime() + 72 * 3600_000) : null;

  async function review(approve: boolean) {
    if (!approve && !note.trim()) return setError('Tell the creator what to fix.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('review_claim', { p_claim_id: c.id, p_approve: approve, p_note: note.trim() });
    setBusy(false);
    if (error) return setError(errMsg(error));
    onDone();
  }

  async function block() {
    const { error } = await supabase.rpc('block_creator', { p_creator_id: c.creator_id });
    if (error) return setError(errMsg(error));
    setBlocked(true);
  }

  return (
    <div className="card pad review-card">
      <div>
        <Link className="row-title inline-link" to={'/creator/' + c.creator_id}>@{c.profiles?.handle}</Link>
        <div className="row-meta">
          {c.profiles?.platform === 'tiktok' ? 'TikTok' : 'Instagram'} · {fmtFollowers(c.profiles?.followers ?? 0)} followers · Tier {c.tier ?? c.profiles?.tier} · {money2(Math.min(c.bill_cents ?? 0, c.comp_cents))} comped
        </div>
      </div>
      <div className="table">
        <div className="tr"><span>Asked for</span><strong>{c.offers?.deliverables}</strong></div>
        <div className="tr"><span>Posted</span><strong>{onTime === null ? '—' : onTime ? 'On time' : 'Late'}</strong></div>
        <div className="tr"><span>Fee if approved</span><strong>{money(c.fee_cents)}</strong></div>
        {autoAt && <div className="tr"><span>Auto-approves</span><strong>{fmtWhen(autoAt.toISOString())}</strong></div>}
      </div>
      {c.post_url?.startsWith('https://') && (
        <a className="btn secondary" href={c.post_url} target="_blank" rel="noreferrer">Open post ↗</a>
      )}
      <p className="small muted">Check it tags you, says the meal was free, and shows what the package asked for. You can ask for a fix when something is missing, not for a nicer review.</p>
      {asking && (
        <label className="field"><span>What's missing?</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />
        </label>
      )}
      <ErrorNote msg={error} />
      <div className="btn-row">
        {canAskFix && <button className="btn secondary" disabled={busy} onClick={() => (asking ? review(false) : setAsking(true))}>{asking ? 'Send request' : 'Ask for one fix'}</button>}
        <button className="btn brand-btn" disabled={busy} onClick={() => review(true)}>Approve</button>
      </div>
      {blocked ? <p className="small muted">This creator can't claim your offers anymore.</p> : <button className="link-btn" onClick={block}>Don't show my offers to this creator again</button>}
    </div>
  );
}
