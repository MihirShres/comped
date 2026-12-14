import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Header, Spinner, Verified } from '../../ui';
import { TrendLine, countByWeek, downloadCsv, lastWeeks } from '../../components/business/shared';

interface Redemption { creator_id: string; created_at: string }
interface Row { id: string; handle: string; verified: boolean; visits: number; posts: number; comped: number; customers: number }

// What the free meals actually produced: posts and customers, per creator.
export default function Results() {
  const { business } = useAuth();
  const [all, setAll] = useState<Claim[] | null>(null);
  const [codes, setCodes] = useState<Redemption[]>([]);
  const [range, setRange] = useState<'30' | '90' | 'all'>('all');

  useEffect(() => {
    if (!business) return;
    supabase.from('claims').select('*, profiles(*)').eq('business_id', business.id).neq('status', 'cancelled')
      .then(({ data }) => setAll((data as Claim[]) ?? []));
    supabase.from('code_redemptions').select('creator_id, created_at').eq('business_id', business.id)
      .then(({ data }) => setCodes((data as Redemption[]) ?? []));
  }, [business]);

  if (!business) return null;
  const claims = all === null ? null : all.filter((c) => !!c.redeemed_at);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const usedMonth = (claims ?? []).filter((c) => new Date(c.redeemed_at!) >= monthStart).reduce((s, c) => s + Math.min(c.bill_cents ?? 0, c.comp_cents), 0);
  const open = (all ?? []).filter((c) => c.status === 'booked');
  const committed = open.reduce((s, c) => s + c.comp_cents, 0);
  const budget = business.monthly_budget_cents;
  const pct = budget > 0 ? Math.min(100, Math.round((usedMonth / budget) * 100)) : 0;
  const committedPct = budget > 0 ? Math.max(0, Math.min(100 - pct, Math.round((committed / budget) * 100))) : 0;
  const since = range === 'all' ? 0 : Date.now() - Number(range) * 86400_000;
  const visits = (claims ?? []).filter((c) => new Date(c.redeemed_at!).getTime() >= since);
  const used = codes.filter((r) => new Date(r.created_at).getTime() >= since);

  const rows = new Map<string, Row>();
  const row = (id: string, handle: string, verified: boolean) => {
    if (!rows.has(id)) rows.set(id, { id, handle, verified, visits: 0, posts: 0, comped: 0, customers: 0 });
    return rows.get(id)!;
  };
  visits.forEach((c) => {
    const r = row(c.creator_id, c.profiles?.handle ?? 'creator', !!c.profiles?.verified);
    r.visits += 1;
    r.comped += Math.min(c.bill_cents ?? 0, c.comp_cents);
    if (c.status === 'approved') r.posts += 1;
  });
  used.forEach((u) => {
    const known = (claims ?? []).find((c) => c.creator_id === u.creator_id);
    row(u.creator_id, known?.profiles?.handle ?? 'creator', !!known?.profiles?.verified).customers += 1;
  });
  const list = Array.from(rows.values()).sort((a, b) => b.customers - a.customers || b.posts - a.posts);

  const comped = list.reduce((s, r) => s + r.comped, 0);
  const posts = list.reduce((s, r) => s + r.posts, 0);
  const customers = used.length;
  const noPost = visits.filter((c) => c.status === 'no_post').length;
  const posted = list.filter((r) => r.posts > 0).length;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const rangeText = range === 'all' ? 'so far' : `in the last ${range} days`;
  const summary = visits.length === 0 && customers === 0
    ? null
    : `${plural(posted, 'creator', 'creators')} posted ${rangeText}. Creator codes brought in ${plural(customers, 'customer', 'customers')} for ${money(comped)} of food.`;
  const weeks = lastWeeks(8);
  const perWeek = countByWeek(codes.map((r) => r.created_at), weeks);

  function exportCsv() {
    const rowsOut: (string | number)[][] = [['creator', 'visits', 'posts approved', 'food on the house', 'customers']];
    list.forEach((r) => rowsOut.push([r.handle, r.visits, r.posts, (r.comped / 100).toFixed(2), r.customers]));
    downloadCsv(`onthehouse-results-${range === 'all' ? 'all-time' : range + '-days'}-${new Date().toISOString().slice(0, 10)}.csv`, rowsOut);
  }

  return (
    <div className="page">
      <Header title="Results" back="/" />
      {claims === null ? <Spinner /> : (
        <>
          <p className="biz-summary" role="status">{summary ?? 'Nothing yet. Once a creator eats and posts, you’ll see what it brought in.'}</p>
          <div className="biz-nums">
            <div><strong>{customers}</strong><span>Customers</span></div>
            <div><strong>{posts}</strong><span>Posts</span></div>
            <div><strong>{money(comped)}</strong><span>Food given</span></div>
          </div>

          {list.length > 0 && (
            <>
              <h2 className="section-title">By creator</h2>
              <div className="card list-card">
                {list.map((r) => (
                  <Link className="row" key={r.id} to={'/creator/' + r.id}>
                    <div className="row-main">
                      <div className="row-title">@{r.handle} <Verified on={r.verified} /></div>
                      <div className="row-meta">{plural(r.posts, 'post', 'posts')} · {money(r.comped)} of food</div>
                    </div>
                    <div className="biz-row-num"><strong>{r.customers}</strong><span>customers</span></div>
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
                <div className="tr"><span>Visits</span><strong>{visits.length}</strong></div>
                <div className="tr"><span>Food given per customer</span><strong>{customers ? money(Math.round(comped / customers)) : '—'}</strong></div>
                <div className="tr"><span>Visits with no post</span><strong>{noPost}</strong></div>
              </div>
              {noPost > 0 && <p className="small muted">A creator who doesn’t post gets a strike.</p>}

              <h3 className="biz-card-title">Customers per week</h3>
              <TrendLine weeks={weeks} values={perWeek} label="Customers" caption="Customers who showed a creator code, per week, for the last 8 weeks" />
              <p className="small muted">Always the last 8 weeks. A customer is counted only when staff enter their code on Redeem, so the real number is likely higher.</p>

              <h3 className="biz-card-title">Food budget this month</h3>
              <div className="big-number dark">{money(Math.max(0, budget - usedMonth))} <span className="muted unit">left of {money(budget)}</span></div>
              <div className="biz-budget-bar" role="img" aria-label={`${money(usedMonth)} given and ${money(committed)} in open claims, out of a ${money(budget)} monthly budget`}>
                <div className="biz-used" style={{ width: pct + '%' }} />
                <div className="biz-committed" style={{ width: committedPct + '%' }} />
              </div>
              <div className="biz-budget-key">
                <span><i className="biz-key-used" aria-hidden="true" />Given <strong>{money(usedMonth)}</strong></span>
                <span><i className="biz-key-committed" aria-hidden="true" />Open claims, not used yet <strong>{money(committed)}</strong></span>
              </div>

              {list.length > 0 && <button type="button" className="btn secondary" onClick={exportCsv}>Download as a spreadsheet</button>}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
