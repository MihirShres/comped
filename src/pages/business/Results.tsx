import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Empty, Header, Spinner, Verified } from '../../ui';
import { TrendLine, countByWeek, downloadCsv, lastWeeks } from '../../components/business/shared';

interface Redemption { creator_id: string; created_at: string }
interface Row { id: string; handle: string; verified: boolean; visits: number; posts: number; comped: number; customers: number }

// What the comped meals actually produced: posts and customers, per creator.
export default function Results() {
  const { business } = useAuth();
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [codes, setCodes] = useState<Redemption[]>([]);
  const [range, setRange] = useState<'30' | '90' | 'all'>('all');

  useEffect(() => {
    if (!business) return;
    supabase.from('claims').select('*, profiles(*)').eq('business_id', business.id).not('redeemed_at', 'is', null)
      .then(({ data }) => setClaims((data as Claim[]) ?? []));
    supabase.from('code_redemptions').select('creator_id, created_at').eq('business_id', business.id)
      .then(({ data }) => setCodes((data as Redemption[]) ?? []));
  }, [business]);

  if (!business) return null;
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
    const rowsOut: (string | number)[][] = [['creator', 'visits', 'posts approved', 'food comped', 'customers']];
    list.forEach((r) => rowsOut.push([r.handle, r.visits, r.posts, (r.comped / 100).toFixed(2), r.customers]));
    downloadCsv(`comped-results-${range === 'all' ? 'all-time' : range + '-days'}-${new Date().toISOString().slice(0, 10)}.csv`, rowsOut);
  }

  return (
    <div className="page">
      <Header title="Results" back="/" kicker={business.name} />
      <div className="segmented three" role="radiogroup" aria-label="Time range">
        {([['30', '30 days'], ['90', '90 days'], ['all', 'All time']] as const).map(([k, l]) => (
          <button type="button" key={k} role="radio" aria-checked={range === k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{l}</button>
        ))}
      </div>

      {claims === null ? <Spinner /> : (
        <>
          {summary && <p className="biz-summary" role="status">{summary}</p>}
          <div className="stat-grid two">
            <div className="stat"><strong>{money(comped)}</strong><span>Food comped</span></div>
            <div className="stat"><strong>{posts}</strong><span>Posts approved</span></div>
            <div className="stat"><strong>{customers}</strong><span>Customers who showed a code</span></div>
            <div className="stat"><strong>{customers ? money(Math.round(comped / customers)) : '—'}</strong><span>Food comped per customer</span></div>
          </div>
          {noPost > 0 && <p className="note warn">{noPost} visit{noPost === 1 ? '' : 's'} ended with no post. Those creators got a strike and no fee is tracked for those visits.</p>}
          <p className="small muted">Customers are counted only when a follower shows a creator’s code and you log it on the Redeem tab, so the real number is likely higher. Ask every table “did a creator send you?”</p>

          <h2 className="section-title">Customers per week</h2>
          <div className="card pad">
            <TrendLine weeks={weeks} values={perWeek} label="Customers" caption="Customers who showed a creator code, per week, for the last 8 weeks" />
            <p className="small muted">Always the last 8 weeks, whatever range is picked above.</p>
          </div>

          <div className="row-between biz-section-row">
            <h2 className="section-title">By creator</h2>
            {list.length > 0 && <button type="button" className="btn small secondary biz-tap" onClick={exportCsv}>Download CSV</button>}
          </div>
          {list.length === 0 ? (
            <Empty title="No visits in this range" body="Once creators visit and post, you’ll see who brought customers in." />
          ) : (
            <div className="card table results-table">
              <div className="tr head"><span>Creator</span><span>Posts</span><span>Comped</span><span>Customers</span></div>
              {list.map((r) => (
                <Link className="tr" key={r.id} to={'/creator/' + r.id}>
                  <span>@{r.handle} <Verified on={r.verified} /></span>
                  <strong>{r.posts}/{r.visits}</strong>
                  <strong>{money(r.comped)}</strong>
                  <strong className="brand">{r.customers}</strong>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
