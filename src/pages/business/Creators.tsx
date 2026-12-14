import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { offerOpenTo, MIN_FOLLOWERS, supabase, errMsg, fmtFollowers, timeAgo, STATUS_LABEL, type ClaimStatus, type Offer, type Profile } from '../../lib';
import { useAuth } from '../../auth';
import { Empty, ErrorNote, Header, Rating, Spinner, Verified } from '../../ui';

type Sort = 'customers' | 'rating' | 'followers';
type Platform = 'all' | 'instagram' | 'tiktok';
interface Invite { offer_id: string; creator_id: string; created_at: string }
interface ClaimLite { offer_id: string; creator_id: string; status: ClaimStatus }

// Browse creators by track record and invite them to an offer.
export default function Creators() {
  const { business } = useAuth();
  const [creators, setCreators] = useState<Profile[] | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [allOffers, setAllOffers] = useState<Offer[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [claims, setClaims] = useState<ClaimLite[]>([]);
  const [tier, setTier] = useState(0);
  const [platform, setPlatform] = useState<Platform>('all');
  const [offerId, setOfferId] = useState('');
  const [sort, setSort] = useState<Sort>('customers');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!business) return;
    supabase.from('profiles').select('*').eq('role', 'creator').eq('status', 'active').not('handle', 'is', null).limit(200)
      .then(({ data, error }) => { if (error) setError(error.message); setCreators(((data as Profile[]) ?? []).filter((p) => p.handle)); });
    supabase.from('offers').select('*').eq('business_id', business.id).then(({ data }) => {
      const all = (data as Offer[]) ?? [];
      const open = all.filter((o) => o.active && o.spots_claimed < o.spots_total);
      setAllOffers(all);
      setOffers(open);
      setOfferId((cur) => cur || open[0]?.id || '');
    });
    supabase.from('invites').select('offer_id, creator_id, created_at').eq('business_id', business.id).order('created_at', { ascending: false })
      .then(({ data }) => setInvites((data as Invite[]) ?? []));
    supabase.from('claims').select('offer_id, creator_id, status').eq('business_id', business.id)
      .then(({ data }) => setClaims((data as ClaimLite[]) ?? []));
  }, [business]);

  const invited = useMemo(() => new Set(invites.map((i) => i.offer_id + ':' + i.creator_id)), [invites]);
  // Creators with at least one approved post at this business.
  const postedBefore = useMemo(() => new Set(claims.filter((c) => c.status === 'approved').map((c) => c.creator_id)), [claims]);

  const offer = offers.find((o) => o.id === offerId);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^@/, '');
    const list = (creators ?? [])
      .filter((p) => !s || [p.handle, p.full_name, p.city, p.bio].join(' ').toLowerCase().includes(s))
      .filter((p) => !tier || p.tier === tier)
      .filter((p) => platform === 'all' || (p.platform ?? 'instagram') === platform);
    const key = (p: Profile) => (sort === 'customers' ? p.customers_sent : sort === 'rating' ? Number(p.rating_avg ?? 0) : p.followers);
    return [...list].sort((a, b) => key(b) - key(a) || b.posts_approved - a.posts_approved);
  }, [creators, q, sort, tier, platform]);

  async function invite(p: Profile) {
    if (!offer) return;
    setError(null);
    const { error } = await supabase.rpc('invite_creator', { p_offer_id: offer.id, p_creator_id: p.id });
    if (error) return setError(errMsg(error));
    setInvites((cur) => [{ offer_id: offer.id, creator_id: p.id, created_at: new Date().toISOString() }, ...cur]);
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

      <div className="biz-filters">
        <label className="inline-field"><span>Tier</span>
          <select value={tier} onChange={(e) => setTier(Number(e.target.value))}>
            <option value={0}>All tiers</option>
            <option value={1}>Tier 1 · 1K–5K</option>
            <option value={2}>Tier 2 · 5K–10K</option>
            <option value={3}>Tier 3 · 10K+</option>
          </select>
        </label>
        <label className="inline-field"><span>Platform</span>
          <select value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
            <option value="all">All</option>
            <option value="instagram">Instagram</option>
            <option value="tiktok">TikTok</option>
          </select>
        </label>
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
        <Empty
          title="No creators found"
          body={q || tier || platform !== 'all' ? 'Try a different search or clear the filters.' : 'Creators appear here once they finish their profile.'}
          action={tier || platform !== 'all' ? <button type="button" className="btn secondary inline" onClick={() => { setTier(0); setPlatform('all'); }}>Clear filters</button> : undefined}
        />
      ) : (
        <div className="stack">
          <p className="small muted" role="status">{shown.length} creator{shown.length === 1 ? '' : 's'}</p>
          {shown.map((p) => {
            const eligible = !!offer && p.followers >= MIN_FOLLOWERS && offerOpenTo(offer, p.tier);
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
                {postedBefore.has(p.id) && <div><span className="pill pill-approved">Posted for you before</span></div>}
                {p.bio && <div className="small">{p.bio}</div>}
                <div className="row-between">
                  <span className="small muted">{p.customers_sent} customers sent · {p.posts_approved} posts approved</span>
                  {offer && (
                    <button className="btn small dark biz-tap" disabled={done || !eligible} onClick={() => invite(p)}>
                      {done ? 'Invited' : eligible ? 'Invite' : 'Too few followers'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <h2 className="section-title">Past invites</h2>
      {invites.length === 0 ? (
        <p className="small muted">No invites sent yet. When you invite a creator, you can see here whether they came in.</p>
      ) : (
        <div className="card list-card">
          {invites.slice(0, 30).map((i) => {
            const who = (creators ?? []).find((p) => p.id === i.creator_id);
            const what = allOffers.find((o) => o.id === i.offer_id);
            const theirs = claims.filter((c) => c.offer_id === i.offer_id && c.creator_id === i.creator_id);
            const claim = theirs.find((c) => c.status !== 'cancelled') ?? theirs[0];
            const ago = timeAgo(i.created_at);
            return (
              <div className="row" key={i.offer_id + ':' + i.creator_id + ':' + i.created_at}>
                <Link to={'/creator/' + i.creator_id} className="row-main">
                  <div className="row-title">{who?.handle ? '@' + who.handle : 'Creator'}</div>
                  <div className="row-meta wrap">{what?.deliverables ?? 'Offer'} · invited {ago === 'now' ? 'just now' : ago + ' ago'}</div>
                </Link>
                {!claim ? <span className="pill">Not claimed yet</span>
                  : claim.status === 'cancelled' ? <span className="pill pill-cancelled">Booked, then cancelled</span>
                  : <span className="pill pill-approved">{claim.status === 'booked' ? 'Booked' : 'Booked · ' + STATUS_LABEL[claim.status]}</span>}
              </div>
            );
          })}
        </div>
      )}
      {invites.length > 30 && <p className="small muted">Showing the latest 30 of {invites.length} invites.</p>}
      <p className="small muted">You can send 10 invites a day. An invite is a notification with a link to your offer; the creator still books like anyone else.</p>
    </div>
  );
}
