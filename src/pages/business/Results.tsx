import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, fmtViews, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Header, Spinner, Verified } from '../../ui';
import { TrendLine, countByWeek, downloadCsv, lastWeeks } from '../../components/business/shared';

interface Row { id: string; handle: string; verified: boolean; visits: number; posts: number; comped: number; views: number }

// What the free meals produced: visits and posts, per creator.
export default function Results() {
  const { business } = useAuth();
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [range, setRange] = useState<'30' | '90' | 'all'>('all');

  useEffect(() => {
    if (!business) return;
    supabase.from('claims').select('*, profiles(*), post_checks(views)').eq('business_id', business.id).not('redeemed_at', 'is', null)
      .then(({ data }) => setClaims((data as Claim[]) ?? []));
  }, [business]);

  if (!business) return null;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const usedMonth = (claims ?? []).filter((c) => new Date(c.redeemed_at!) >= monthStart).reduce((s, c) => s + Math.min(c.bill_cents ?? 0, c.comp_cents), 0);
  const budget = business.monthly_budget_cents;
  const pct = budget > 0 ? Math.min(100, Math.round((usedMonth / budget) * 100)) : 0;
  const since = range === 'all' ? 0 : Date.now() - Number(range) * 86400_000;
  const visits = (claims ?? []).filter((c) => new Date(c.redeemed_at!).getTime() >= since);

  const rows = new Map<string, Row>();
  const row = (id: string, handle: string, verified: boolean) => {
    if (!rows.has(id)) rows.set(id, { id, handle, verified, visits: 0, posts: 0, comped: 0, views: 0 });
    return rows.get(id)!;
  };
  visits.forEach((c) => {
    const r = row(c.creator_id, c.profiles?.handle ?? 'creator', !!c.profiles?.verified);
    r.visits += 1;
    r.comped += Math.min(c.bill_cents ?? 0, c.comp_cents);
    if (c.status === 'approved') r.posts += 1;
    r.views += c.post_checks?.views ?? 0;
  });
  const list = Array.from(rows.values()).sort((a, b) => b.posts - a.posts || b.visits - a.visits);

  const comped = list.reduce((s, r) => s + r.comped, 0);
  const posts = list.reduce((s, r) => s + r.posts, 0);
  const views = list.reduce((s, r) => s + r.views, 0);
  const noPost = visits.filter((c) => c.status === 'no_post').length;
  const posted = list.filter((r) => r.posts > 0).length;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const rangeText = range === 'all' ? 'so far' : `in the last ${range} days`;
  const summary = visits.length === 0
    ? null
    : `${plural(visits.length, 'creator visit', 'creator visits')} ${rangeText}. ${plural(posted, 'creator', 'creators')} posted, for ${money(comped)} of food at menu price.`;
  const weeks = lastWeeks(8);
  const perWeek = countByWeek((claims ?? []).filter((c) => c.status === 'approved').map((c) => c.approved_at), weeks);

  function exportCsv() {
    const rowsOut: (string | number)[][] = [['creator', 'visits', 'posts approved', 'views', 'free food']];
    list.forEach((r) => rowsOut.push([r.handle, r.visits, r.posts, r.views, (r.comped / 100).toFixed(2)]));
    downloadCsv(`shakeonit-results-${range === 'all' ? 'all-time' : range + '-days'}-${new Date().toISOString().slice(0, 10)}.csv`, rowsOut);
  }

  return (
    <div className="page">
      <Header title="Results" back="/" />
      {claims === null ? <Spinner /> : (
        <>
          <p className="biz-summary" role="status">{summary ?? 'Nothing yet. Once a creator eats and posts, you’ll see it here.'}</p>
          <div className="biz-nums four">
            <div><strong>{visits.length}</strong><span>Visits</span></div>
            <div><strong>{posts}</strong><span>Posts</span></div>
            <div><strong>{views.toLocaleString('en-US')}</strong><span>Views</span></div>
            <div><strong>{money(comped)}</strong><span>Food given</span></div>
          </div>
          <p className="small muted">Views come from the creator’s linked TikTok or Instagram and update twice a day for 30 days after the post.</p>

          {list.length > 0 && (
            <>
              <h2 className="section-title">By creator</h2>
              <div className="card list-card">
                {list.map((r) => (
                  <Link className="row" key={r.id} to={'/creator/' + r.id}>
                    <div className="row-main">
                      <div className="row-title">@{r.handle} <Verified on={r.verified} /></div>
                      <div className="row-meta">{plural(r.visits, 'visit', 'visits')} · {money(r.comped)} of food{r.views ? ' · ' + fmtViews(r.views) : ''}</div>
                    </div>
                    <div className="biz-row-num"><strong>{r.posts}</strong><span>{r.posts === 1 ? 'post' : 'posts'}</span></div>
                  </Link>
                ))}
              </div>
            </>
          )}

          <details className="biz-fold plain">
            <summary>More detail</summary>
            <div className="biz-fold-body">
              <div className="segmented three" role="radiogroup" aria-label="Time range">
                {([['30', '30 days'], ['90', '90 days'], ['all', 'All time']] as const).map(([k, l]) => (
                  <button type="button" key={k} role="radio" aria-checked={range === k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{l}</button>
                ))}
              </div>
              <div className="card table">
                <div className="tr"><span>Food given per post</span><strong>{posts ? money(Math.round(comped / posts)) : '—'}</strong></div>
                <div className="tr"><span>Visits with no post</span><strong>{noPost}</strong></div>
              </div>
              {noPost > 0 && <p className="small muted">A creator who doesn’t post gets a strike.</p>}

              <h3 className="biz-card-title">Posts per week</h3>
              <TrendLine weeks={weeks} values={perWeek} label="Posts" caption="Posts approved per week, for the last 8 weeks" />
              <p className="small muted">Always the last 8 weeks.</p>

              <h3 className="biz-card-title">Food budget this month</h3>
              <div className="big-number dark">{money(Math.max(0, budget - usedMonth))} <span className="muted unit">left of {money(budget)}</span></div>
              <div className="biz-budget-bar" role="img" aria-label={`${money(usedMonth)} given out of a ${money(budget)} monthly budget`}>
                <div className="biz-used" style={{ width: pct + '%' }} />
              </div>

              {list.length > 0 && <button type="button" className="btn secondary" onClick={exportCsv}>Download as a spreadsheet</button>}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
