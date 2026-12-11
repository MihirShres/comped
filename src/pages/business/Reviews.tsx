import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { supabase, money, money2, fmtWhen, fmtFollowers, errMsg, postDeadline, type Business, type Claim } from '../../lib';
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
  const tabs: [Tab, string, number][] = [['review', 'New', pending.length], ['approved', 'Approved', done.length], ['nopost', 'No post', missed.length]];

  return (
    <div className="page">
      <Header title="Posts" />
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
                  <Empty title="No new posts" body={waiting.length ? 'Creators below still have time to post.' : 'After a creator visits and posts, it shows up here.'} />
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
                              <div className="row-meta">{c.status === 'changes_requested' ? 'Fix requested. ' : ''}{d ? 'Due ' + fmtWhen(d.toISOString()) : ''}</div>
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
              <Empty title="No approved posts yet" body="Approved posts are listed here. Comped checks each post, and posts are approved automatically." />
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

function ReviewCard({ c, onDone }: { c: Claim; business: Business; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [report, setReport] = useState('');
  const [reported, setReported] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const d = postDeadline(c);
  const onTime = d && c.submitted_at ? new Date(c.submitted_at) <= d : null;
  const autoAt = autoApproveAt(c.submitted_at);

  async function sendReport() {
    if (!report.trim()) return setError('Tell Comped what is wrong.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('report_problem', { p_claim_id: c.id, p_body: report.trim() });
    setBusy(false);
    if (error) return setError(errMsg(error));
    setReported(true);
    setReporting(false);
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
        {autoAt && <div className="tr"><span>Approved automatically</span><strong>in {timeLeft(autoAt)}</strong></div>}
      </div>
      {c.post_url?.startsWith('https://') && (
        <a className="btn secondary" href={c.post_url} target="_blank" rel="noreferrer">See the post ↗</a>
      )}
      <p className="small muted">Nothing for you to do. Comped checks every post, and it's approved automatically.</p>
      {reported && <p className="note good">Thanks. Comped will look into it.</p>}
      {reporting && (
        <label className="field"><span>What's wrong with this post?</span>
          <textarea value={report} onChange={(e) => setReport(e.target.value)} rows={3} maxLength={600} placeholder="For example: we weren't tagged." />
        </label>
      )}
      <ErrorNote msg={error} />
      {!reported && (reporting
        ? <div className="btn-row"><button type="button" className="btn secondary" onClick={() => { setReporting(false); setReport(''); setError(null); }}>Cancel</button><button type="button" className="btn dark" disabled={busy} onClick={sendReport}>{busy ? 'Sending…' : 'Send to Comped'}</button></div>
        : <button type="button" className="link-btn" onClick={() => setReporting(true)}>Something wrong? Tell Comped</button>)}
      {blocked ? <p className="small muted">This creator can't claim your offers anymore.</p> : <button className="link-btn" onClick={block}>Don't show my offers to this creator again</button>}
    </div>
  );
}
