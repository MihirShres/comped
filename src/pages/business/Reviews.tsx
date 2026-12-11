import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { supabase, money, money2, fmtWhen, fmtFollowers, errMsg, postDeadline, disclosureLine, type Business, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Empty, ErrorNote, Header, Spinner, StatusPill } from '../../ui';
import { Avatar, autoApproveAt, timeLeft } from '../../components/business/shared';

type Tab = 'review' | 'approved' | 'nopost';

export default function Reviews() {
  const { business } = useAuth();
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('review');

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

  if (!business) return null;
  const pending = (claims ?? []).filter((c) => c.status === 'submitted')
    .sort((a, b) => +new Date(a.submitted_at ?? 0) - +new Date(b.submitted_at ?? 0));
  const waiting = (claims ?? []).filter((c) => c.status === 'redeemed' || c.status === 'changes_requested');
  const done = (claims ?? []).filter((c) => c.status === 'approved');
  const missed = (claims ?? []).filter((c) => c.status === 'no_post');
  const tabs: [Tab, string, number][] = [['review', 'To review', pending.length], ['approved', 'Approved', done.length], ['nopost', 'No post', missed.length]];

  return (
    <div className="page">
      <Header title="Reviews" />
      <ErrorNote msg={error} />
      {claims === null ? (
        <Spinner />
      ) : (
        <>
          <div className="tabs-line biz-tabs" role="tablist" aria-label="Filter posts">
            {tabs.map(([k, l, n]) => (
              <button type="button" key={k} role="tab" id={'rv-tab-' + k} aria-selected={tab === k} aria-controls="rv-panel" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l} ({n})</button>
            ))}
          </div>
          <div id="rv-panel" role="tabpanel" aria-labelledby={'rv-tab-' + tab} className="stack">
            {tab === 'review' && (
              <>
                {pending.length === 0 && (
                  <Empty title="Nothing to review" body={waiting.length ? 'No posts are waiting on you. Creators below still have time to post.' : 'After a creator’s visit is redeemed and they post, it shows up here.'} />
                )}
                {pending.map((c) => <ReviewCard key={c.id} c={c} business={business} onDone={load} />)}
                {waiting.length > 0 && (
                  <>
                    <h2 className="section-title">Waiting on creator</h2>
                    <div className="list">
                      {waiting.map((c) => {
                        const d = postDeadline(c);
                        return (
                          <Link className="row" key={c.id} to={'/visit/' + c.id}>
                            <Avatar handle={c.profiles?.handle} />
                            <div className="row-main">
                              <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                              <div className="row-meta">{c.status === 'changes_requested' ? 'You asked for a fix. ' : ''}{d ? 'Due ' + fmtWhen(d.toISOString()) : ''}</div>
                            </div>
                            <StatusPill status={c.status} />
                          </Link>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}
            {tab === 'approved' && (done.length === 0 ? (
              <Empty title="No approved posts yet" body="Posts you approve, and posts that auto-approve after 72 hours, are listed here." />
            ) : (
              <>
                <div className="list">
                  {done.map((c) => (
                    <div className="row" key={c.id}>
                      <Avatar handle={c.profiles?.handle} />
                      <Link className="row-main" to={'/visit/' + c.id}>
                        <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                        <div className="row-meta wrap">{c.offers?.deliverables} · fee {money(c.fee_cents)}{c.auto_approved ? ' · auto-approved' : ''}{c.approved_at ? ' · ' + fmtWhen(c.approved_at) : ''}</div>
                      </Link>
                      {c.post_url?.startsWith('https://') && <a className="link-btn" href={c.post_url} target="_blank" rel="noreferrer" aria-label={`View post by @${c.profiles?.handle ?? 'creator'} (opens in a new tab)`}>View ↗</a>}
                    </div>
                  ))}
                </div>
                <p className="small muted">Fees are tracked, not charged, during the pilot.</p>
              </>
            ))}
            {tab === 'nopost' && (missed.length === 0 ? (
              <Empty title="No missed posts" body="If a creator visits and doesn’t post in time, the visit is listed here. You owe no fee for those." />
            ) : (
              <>
                <div className="list">
                  {missed.map((c) => (
                    <Link className="row" key={c.id} to={'/visit/' + c.id}>
                      <Avatar handle={c.profiles?.handle} />
                      <div className="row-main">
                        <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                        <div className="row-meta">Got a strike · {money2(Math.min(c.bill_cents ?? 0, c.comp_cents))} comped · no fee</div>
                      </div>
                      <StatusPill status={c.status} />
                    </Link>
                  ))}
                </div>
                <p className="small muted">Something else went wrong with a visit? Open it and tap “Report a problem with this visit”.</p>
              </>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const CHECKS = ['Tags you', 'Says the meal was free', 'Shows what the package asked for'];

function ReviewCard({ c, business, onDone }: { c: Claim; business: Business; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [ticks, setTicks] = useState<boolean[]>(CHECKS.map(() => false));
  const tag = business.instagram_handle ? '@' + business.instagram_handle.replace(/^@/, '') : business.name;
  const reasons = [
    { label: 'Missing tag', text: `Please tag ${tag} in the post.` },
    { label: 'Missing disclosure', text: `Please start the caption with "${disclosureLine(business)}".` },
    { label: 'Missing Story', text: `A Story is missing. The package was ${c.offers?.deliverables ?? 'set by the offer'}. Please add it.` },
    { label: 'Wrong restaurant tagged', text: `The post tags a different restaurant. Please tag ${tag} instead.` },
  ];
  const pick = (text: string) => setNote((cur) => (cur.includes(text) ? cur.replace(text, '').replace(/\s+/g, ' ').trim() : (cur.trim() ? cur.trim() + ' ' : '') + text).slice(0, 500));
  const d = postDeadline(c);
  const onTime = d && c.submitted_at ? new Date(c.submitted_at) <= d : null;
  const canAskFix = (c.changes_count ?? 0) === 0;
  const autoAt = autoApproveAt(c.submitted_at);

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
        <Link className="row-title inline-link" to={'/creator/' + c.creator_id}>@{c.profiles?.handle ?? 'creator'}</Link>
        <div className="row-meta">
          {c.profiles?.platform === 'tiktok' ? 'TikTok' : 'Instagram'} · {fmtFollowers(c.profiles?.followers ?? 0)} followers · Tier {c.tier ?? c.profiles?.tier} · {money2(Math.min(c.bill_cents ?? 0, c.comp_cents))} comped
        </div>
      </div>
      <div className="table">
        <div className="tr"><span>Asked for</span><strong>{c.offers?.deliverables}</strong></div>
        <div className="tr"><span>Posted</span><strong>{onTime === null ? '—' : onTime ? 'On time' : 'Late'}</strong></div>
        <div className="tr"><span>Fee if approved</span><strong>{money(c.fee_cents)}</strong></div>
        {autoAt && <div className="tr"><span>Auto-approves</span><strong>in {timeLeft(autoAt)} ({fmtWhen(autoAt.toISOString())})</strong></div>}
      </div>
      {c.post_url?.startsWith('https://') && (
        <a className="btn secondary" href={c.post_url} target="_blank" rel="noreferrer">Open post ↗</a>
      )}
      <fieldset className="biz-checklist">
        <legend>Check the post</legend>
        {CHECKS.map((label, i) => (
          <label className="check" key={label}>
            <input type="checkbox" checked={ticks[i]} onChange={() => setTicks((cur) => cur.map((v, j) => (j === i ? !v : v)))} />
            <span>{i === 0 ? <strong>Required: </strong> : null}{label}{i === 0 ? ` (${tag})` : i === 1 ? ` (caption starts “${disclosureLine(business)}”)` : c.offers?.deliverables ? ` (${c.offers.deliverables})` : ''}</span>
          </label>
        ))}
        <p className="small muted">Confirm the tag before you approve: tags show up in your Instagram notifications, or open the post. If it's missing, ask for a fix. Ask for a fix when something is missing, not for a nicer review.</p>
      </fieldset>
      {asking && (
        <>
          <div className="biz-chip-row" role="group" aria-label="Common reasons">
            {reasons.map((r) => (
              <button type="button" key={r.label} aria-pressed={note.includes(r.text)} className={'chip' + (note.includes(r.text) ? ' on' : '')} onClick={() => pick(r.text)}>{r.label}</button>
            ))}
          </div>
          <label className="field"><span>What's missing?</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} placeholder="Tap a reason above or write your own." />
            <span className="biz-counter">{note.length}/500</span>
          </label>
        </>
      )}
      <ErrorNote msg={error} />
      {!canAskFix && <p className="small muted">You already asked for one fix on this post, so you can approve it now, or it auto-approves. If something is still wrong, report a problem from the visit page.</p>}
      <div className="btn-row">
        {canAskFix && <button className="btn secondary" disabled={busy} onClick={() => (asking ? review(false) : setAsking(true))}>{asking ? 'Send request' : 'Ask for one fix'}</button>}
        <button className="btn brand-btn" disabled={busy || !ticks[0]} onClick={() => review(true)}>{ticks[0] ? 'Approve' : 'Confirm the tag to approve'}</button>
      </div>
      {asking && <button type="button" className="link-btn" onClick={() => { setAsking(false); setNote(''); setError(null); }}>Never mind, don't ask for a fix</button>}
      {blocked ? <p className="small muted">This creator can't claim your offers anymore.</p> : <button className="link-btn" onClick={block}>Don't show my offers to this creator again</button>}
    </div>
  );
}
