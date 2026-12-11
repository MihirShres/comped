import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg, fmtFollowers, type Offer, type Profile } from '../../lib';
import { useAuth } from '../../auth';
import { Empty, ErrorNote, Header, Rating, Spinner, Verified } from '../../ui';

type Sort = 'customers' | 'rating' | 'followers';

// Browse creators by track record and invite them to an offer.
export default function Creators() {
  const { business } = useAuth();
  const [creators, setCreators] = useState<Profile[] | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [offerId, setOfferId] = useState('');
  const [sort, setSort] = useState<Sort>('customers');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!business) return;
    supabase.from('profiles').select('*').eq('role', 'creator').eq('status', 'active').not('handle', 'is', null).limit(200)
      .then(({ data, error }) => { if (error) setError(error.message); setCreators(((data as Profile[]) ?? []).filter((p) => p.handle)); });
    supabase.from('offers').select('*').eq('business_id', business.id).eq('active', true).then(({ data }) => {
      const open = ((data as Offer[]) ?? []).filter((o) => o.spots_claimed < o.spots_total);
      setOffers(open);
      setOfferId((cur) => cur || open[0]?.id || '');
    });
    supabase.from('invites').select('offer_id, creator_id').eq('business_id', business.id)
      .then(({ data }) => setInvited(new Set(((data as { offer_id: string; creator_id: string }[]) ?? []).map((i) => i.offer_id + ':' + i.creator_id))));
  }, [business]);

  const offer = offers.find((o) => o.id === offerId);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^@/, '');
    const list = (creators ?? []).filter((p) => !s || [p.handle, p.full_name, p.city, p.bio].join(' ').toLowerCase().includes(s));
    const key = (p: Profile) => (sort === 'customers' ? p.customers_sent : sort === 'rating' ? Number(p.rating_avg ?? 0) : p.followers);
    return [...list].sort((a, b) => key(b) - key(a) || b.posts_approved - a.posts_approved);
  }, [creators, q, sort]);

  async function invite(p: Profile) {
    if (!offer) return;
    setError(null);
    const { error } = await supabase.rpc('invite_creator', { p_offer_id: offer.id, p_creator_id: p.id });
    if (error) return setError(errMsg(error));
    setInvited((cur) => new Set(cur).add(offer.id + ':' + p.id));
  }

  return (
    <div className="page">
      <Header title="Creators" back="/" kicker="Sorted by results, not just followers" />
      <label className="search">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#6B655C" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="sr-only">Search creators</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Handle, city, or what they post" />
      </label>
      <div className="chips" role="tablist" aria-label="Sort creators">
        {([['customers', 'Most customers sent'], ['rating', 'Top rated'], ['followers', 'Most followers']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={sort === k} className={'chip' + (sort === k ? ' on' : '')} onClick={() => setSort(k)}>{l}</button>
        ))}
      </div>

      {offers.length === 0 ? (
        <p className="note">To invite creators you need a live offer with open spots. <Link className="inline-link" to="/offers/new">Create one</Link></p>
      ) : (
        <label className="field"><span>Invite to</span>
          <select value={offerId} onChange={(e) => setOfferId(e.target.value)}>
            {offers.map((o) => <option key={o.id} value={o.id}>{o.deliverables} · {o.spots_total - o.spots_claimed} spots left</option>)}
          </select>
        </label>
      )}
      <ErrorNote msg={error} />

      {creators === null ? <Spinner /> : shown.length === 0 ? (
        <Empty title="No creators found" body={q ? 'Try a different search.' : 'Creators appear here once they finish their profile.'} />
      ) : (
        <div className="stack">
          {shown.map((p) => {
            const eligible = !!offer && (offer.tiers ?? [1, 2, 3]).includes(p.tier);
            const done = !!offer && invited.has(offer.id + ':' + p.id);
            return (
              <div className="card pad" key={p.id}>
                <Link to={'/creator/' + p.id} className="creator-head">
                  <div className="avatar" aria-hidden="true">{p.handle!.slice(0, 1).toUpperCase()}</div>
                  <div className="row-main">
                    <div className="row-title">@{p.handle} <Verified on={p.verified} /></div>
                    <div className="row-meta">{p.platform === 'tiktok' ? 'TikTok' : 'Instagram'} · {fmtFollowers(p.followers)} · Tier {p.tier}{p.city ? ' · ' + p.city : ''}</div>
                  </div>
                  <Rating avg={p.rating_avg} count={p.rating_count} />
                </Link>
                {p.bio && <div className="small">{p.bio}</div>}
                <div className="row-between">
                  <span className="small muted">{p.customers_sent} customers sent · {p.posts_approved} posts approved</span>
                  {offer && (
                    <button className="btn small dark" disabled={done || !eligible} onClick={() => invite(p)}>
                      {done ? 'Invited' : eligible ? 'Invite' : 'Tier not in offer'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="small muted">You can send 10 invites a day. An invite is a notification with a link to your offer; the creator still books like anyone else.</p>
    </div>
  );
}
