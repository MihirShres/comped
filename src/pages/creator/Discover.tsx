import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, loadRates, offerComp, type Offer, type RateRow } from '../../lib';
import { useAuth } from '../../auth';
import { Bell, Cover, Empty, ErrorNote, InstallHint, Logo, Rating, Spinner, Thumb, Verified } from '../../ui';

type Sort = 'new' | 'comp' | 'rating';

export function Heart({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={'heart' + (on ? ' on' : '')} aria-pressed={on} aria-label={on ? 'Remove from saved' : 'Save offer'}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggle(); }}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill={on ? '#B4322A' : 'none'} stroke={on ? '#B4322A' : '#16130F'} strokeWidth="2" strokeLinejoin="round"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" /></svg>
    </button>
  );
}

export function useSaved(userId: string | undefined) {
  const [saved, setSaved] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!userId) return;
    supabase.from('saved_offers').select('offer_id').eq('creator_id', userId)
      .then(({ data }) => setSaved(new Set(((data as { offer_id: string }[]) ?? []).map((r) => r.offer_id))));
  }, [userId]);
  const toggle = (offerId: string) => {
    if (!userId) return;
    const next = new Set(saved);
    if (next.has(offerId)) {
      next.delete(offerId);
      supabase.from('saved_offers').delete().eq('creator_id', userId).eq('offer_id', offerId).then(() => {});
    } else {
      next.add(offerId);
      supabase.from('saved_offers').insert({ creator_id: userId, offer_id: offerId }).then(() => {});
    }
    setSaved(next);
  };
  return { saved, toggle };
}

export default function Discover() {
  const { profile } = useAuth();
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [sort, setSort] = useState<Sort>('new');
  const [rates, setRates] = useState<RateRow[]>([]);
  const { saved, toggle } = useSaved(profile?.id);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());
  const tier = profile?.tier ?? 1;

  useEffect(() => {
    if (!profile) return;
    supabase.from('invites').select('offer_id').eq('creator_id', profile.id)
      .then(({ data }) => setInvitedIds(new Set(((data as { offer_id: string }[]) ?? []).map((i) => i.offer_id))));
  }, [profile]);

  useEffect(() => {
    loadRates().then(setRates);
    supabase
      .from('offers')
      .select('*, businesses(*)')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setOffers(((data as Offer[]) ?? []).filter((o) => o.spots_claimed < o.spots_total && !o.businesses?.paused && (o.tiers ?? [1, 2, 3]).includes(tier)));
      });
  }, [tier]);

  const categories = useMemo(() => {
    const set = new Set((offers ?? []).map((o) => o.businesses?.category).filter(Boolean) as string[]);
    return ['All', ...(saved.size ? ['Saved'] : []), ...Array.from(set).sort()];
  }, [offers, saved.size]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = (offers ?? []).filter((o) => {
      if (cat === 'Saved' ? !saved.has(o.id) : cat !== 'All' && o.businesses?.category !== cat) return false;
      if (!s) return true;
      return [o.businesses?.name, o.businesses?.category, o.businesses?.neighborhood, o.deliverables, o.businesses?.menu_highlights].join(' ').toLowerCase().includes(s);
    });
    const comp = (o: Offer) => offerComp(o, tier, rates);
    // Real listings always come before samples; the chosen sort applies inside each group.
    return [...list].sort((a, b) =>
      Number(a.businesses?.is_demo) - Number(b.businesses?.is_demo) ||
      (sort === 'comp' ? comp(b) - comp(a) : sort === 'rating' ? Number(b.businesses?.rating_avg ?? 0) - Number(a.businesses?.rating_avg ?? 0) : 0));
  }, [offers, q, cat, sort, saved, tier, rates]);

  const invites = (offers ?? []).filter((o) => invitedIds.has(o.id));
  const featured = shown.slice(0, 4);
  const rest = shown.slice(4);
  const anyDemo = shown.some((o) => o.businesses?.is_demo);

  return (
    <div className="page">
      <header className="header">
        <div className="header-row">
          <div>
            <div className="kicker">Hi {profile?.full_name.split(' ')[0] || 'there'}{profile?.city ? ` · ${profile.city}` : ''}</div>
            <h1>Discover</h1>
          </div>
          <Bell />
        </div>
        <label className="search">
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#6B655C" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <span className="sr-only">Search offers</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Restaurants, dishes, neighborhoods" />
        </label>
        {categories.length > 2 && (
          <div className="chips" role="tablist" aria-label="Categories">
            {categories.map((c) => (
              <button key={c} role="tab" aria-selected={cat === c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>
            ))}
          </div>
        )}
      </header>

      {profile?.status === 'suspended' && (
        <Link to="/profile" className="note warn">Your account is suspended{profile.suspended_until ? ` until ${new Date(profile.suspended_until).toLocaleDateString()}` : ''}. You can browse but not claim.</Link>
      )}
      {profile?.status === 'removed' && <p className="note warn">Your account was removed after two strikes. Contact Comped if you think this is a mistake.</p>}
      {!profile?.handle && (
        <Link to="/profile" className="banner">Add your Instagram or TikTok handle to start claiming offers →</Link>
      )}

      {invites.length > 0 && (
        <>
          <h2 className="section-title tight">You’re invited</h2>
          <div className="list">
            {invites.map((o) => (
              <Link key={o.id} to={`/offer/${o.id}`} className="row invite-row">
                {o.businesses && <Thumb business={o.businesses} size={56} />}
                <div className="row-main">
                  <div className="row-title">{o.businesses?.name} <Verified on={o.businesses?.verified} /></div>
                  <div className="row-meta">Asked for you · {o.deliverables}</div>
                </div>
                <div className="row-value">{money(offerComp(o, tier, rates))}</div>
              </Link>
            ))}
          </div>
        </>
      )}
      <InstallHint />

      <ErrorNote msg={error} />
      {offers === null ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <Empty title="Nothing here yet" body={q || cat !== 'All' ? 'Try a different search or category.' : 'New comps from local spots show up here. Check back soon.'} />
      ) : (
        <>
          <div className="row-between">
            <h2 className="section-title tight">Open comps</h2>
            <label className="sort">
              <span className="sr-only">Sort by</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="new">Newest</option>
                <option value="comp">Biggest comp</option>
                <option value="rating">Top rated</option>
              </select>
            </label>
          </div>
          <div className="carousel">
            {featured.map((o) => (
              <Link key={o.id} to={`/offer/${o.id}`} className="feature-card">
                <div className="feature-img" style={{ background: tint(o.businesses?.brand_color) }}>
                  {o.businesses && <Cover business={o.businesses} />}
                  <span className="chip-white">{money(offerComp(o, tier, rates))} comp</span>
                  <Heart on={saved.has(o.id)} onToggle={() => toggle(o.id)} />
                  {o.businesses && <div className="feature-logo"><Logo business={o.businesses} size={44} /></div>}
                </div>
                <div className="card-title">{o.businesses?.name} <Verified on={o.businesses?.verified} /></div>
                <div className="card-meta">
                  {o.businesses?.is_demo ? 'Sample · ' : <><Rating avg={o.businesses?.rating_avg ?? null} count={o.businesses?.rating_count ?? 0} /> · </>}
                  {[o.businesses?.category, o.businesses?.neighborhood].filter(Boolean).join(' · ')}
                </div>
                <div className="card-meta">{o.deliverables} · {o.spots_total - o.spots_claimed} spot{o.spots_total - o.spots_claimed === 1 ? '' : 's'} left</div>
              </Link>
            ))}
          </div>
          {rest.length > 0 && (
            <>
              <h2 className="section-title">More near you</h2>
              <div className="list">
                {rest.map((o) => (
                  <Link key={o.id} to={`/offer/${o.id}`} className="row">
                    {o.businesses && <Thumb business={o.businesses} size={56} />}
                    <div className="row-main">
                      <div className="row-title">{o.businesses?.name}</div>
                      <div className="row-meta">{[o.businesses?.neighborhood, o.deliverables].filter(Boolean).join(' · ')}{o.businesses?.is_demo ? ' · Sample' : ''}</div>
                    </div>
                    <div className="row-value">{money(offerComp(o, tier, rates))}</div>
                  </Link>
                ))}
              </div>
            </>
          )}
          {anyDemo && <p className="small muted">Listings marked Sample are made-up places that show how Comped works. They can’t be booked. Real restaurants appear first as they join.</p>}
        </>
      )}

      <Link to="/request" className="card pad request-cta">
        <strong>Don’t see your favorite spot?</strong>
        <span className="muted small">Request it. We invite the most-requested restaurants first. →</span>
      </Link>
    </div>
  );
}

function tint(hex?: string) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return '#D9CBB8';
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.72);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}
