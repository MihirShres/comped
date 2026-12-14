import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, DAY_LABELS, errMsg, LEVEL_NAMES, levelReward, type ClaimStatus, type Offer } from '../../lib';
import { useAuth } from '../../auth';
import { Empty, ErrorNote, Header, Spinner } from '../../ui';

interface ClaimLite { offer_id: string; status: ClaimStatus }
interface Counts { booked: number; visited: number; approved: number; cancelled: number }

const VISITED: ClaimStatus[] = ['redeemed', 'submitted', 'changes_requested', 'approved', 'no_post'];

export default function Offers() {
  const { business } = useAuth();
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [claims, setClaims] = useState<ClaimLite[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!business) return;
    supabase.from('offers').select('*').eq('business_id', business.id).order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setOffers((data as Offer[]) ?? []);
      });
    supabase.from('claims').select('offer_id, status').eq('business_id', business.id)
      .then(({ data }) => setClaims((data as ClaimLite[]) ?? []));
  }, [business]);
  useEffect(load, [load]);

  async function toggle(o: Offer) {
    const { error } = await supabase.from('offers').update({ active: !o.active }).eq('id', o.id);
    if (error) return setError(errMsg(error));
    load();
  }

  const counts = new Map<string, Counts>();
  claims.forEach((c) => {
    const n = counts.get(c.offer_id) ?? { booked: 0, visited: 0, approved: 0, cancelled: 0 };
    if (c.status === 'booked') n.booked += 1;
    if (VISITED.includes(c.status)) n.visited += 1;
    if (c.status === 'approved') n.approved += 1;
    if (c.status === 'cancelled') n.cancelled += 1;
    counts.set(c.offer_id, n);
  });

  return (
    <div className="page">
      <Header title="Offers" right={<Link to="/offers/new" className="btn small dark">+ New</Link>} />
      <ErrorNote msg={error} />
      {offers === null ? (
        <Spinner />
      ) : offers.length === 0 ? (
        <Empty title="No offers yet" body="Create one and nearby creators can claim it." action={<Link className="btn dark inline" to="/offers/new">Create an offer</Link>} />
      ) : (
        <div className="stack">
          {offers.map((o) => {
            const tiers = (o.tiers ?? [1, 2, 3]).slice().sort();
            const n = counts.get(o.id) ?? { booked: 0, visited: 0, approved: 0, cancelled: 0 };
            const left = Math.max(0, o.spots_total - o.spots_claimed);
            const pct = o.spots_total > 0 ? Math.min(100, Math.round((o.spots_claimed / o.spots_total) * 100)) : 0;
            return (
              <div key={o.id} className={'card pad offer-card' + (o.active ? '' : ' paused')}>
                <div className="row-between">
                  <div className="row-title">{o.deliverables}</div>
                  <span className={'pill ' + (o.active ? 'pill-approved' : 'pill-cancelled')}>{o.active ? (left === 0 ? 'Full' : 'Live') : 'Paused'}</span>
                </div>
                <dl className="biz-offer-levels">
                  {tiers.map((t) => {
                    const r = levelReward(o, t);
                    return <div key={t}><dt>{LEVEL_NAMES[t - 1]}</dt><dd>{r ? `${r.item} · ${money(r.cents)}` : money(o.comp_cents)}</dd></div>;
                  })}
                </dl>
                <div>
                  <div className="row-between small">
                    <span><strong>{o.spots_claimed} of {o.spots_total}</strong> spots claimed</span>
                    <span className="muted">{left === 0 ? 'No spots left' : `${left} left`}</span>
                  </div>
                  <div className="bar biz-bar" role="progressbar" aria-valuenow={o.spots_claimed} aria-valuemin={0} aria-valuemax={o.spots_total} aria-label="Spots claimed"><div style={{ width: pct + '%' }} /></div>
                </div>
                <dl className="biz-counts">
                  <div><dt>Active claims</dt><dd>{n.booked}</dd></div>
                  <div><dt>Visited</dt><dd>{n.visited}</dd></div>
                  <div><dt>Posts approved</dt><dd>{n.approved}</dd></div>
                </dl>
                {n.cancelled > 0 && <div className="small muted">{n.cancelled} claim{n.cancelled === 1 ? '' : 's'} given up.</div>}
                <div className="row-meta">Creators below these follower levels don’t see this · post within {o.post_window_hours}h</div>
                <div className="days" role="img" aria-label={'Visit days: ' + (['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].filter((_, i) => o.visit_days.includes(i)).join(', ') || 'none')}>
                  {DAY_LABELS.map((d, i) => <span key={i} aria-hidden="true" className={o.visit_days.includes(i) ? 'on' : ''}>{d}</span>)}
                </div>
                {o.notes && <div className="small muted">“{o.notes}”</div>}
                <div className="btn-row wrap">
                  <button className="btn secondary small biz-tap" onClick={() => toggle(o)}>{o.active ? 'Pause offer' : 'Resume offer'}</button>
                  <Link className="btn secondary small biz-tap" to={`/offers/${o.id}/edit`}>Edit</Link>
                  <Link className="btn secondary small biz-tap" to={`/offers/new?from=${o.id}`}>Duplicate</Link>
                  {o.active && left > 0 && <Link className="btn secondary small biz-tap" to="/creators">Invite creators</Link>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
