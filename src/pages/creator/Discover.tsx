import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PaymentBanner } from './Membership';
import { payPreview } from '../../membership';
import { Link } from 'react-router-dom';
import { supabase, money, expiresLabel, offerComp, offerOpenTo, MIN_FOLLOWERS, offerReward, postDeadline, type Offer, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Bell, Cover, Empty, ErrorNote, InstallHint, Logo, Rating, Spinner, Thumb, Verified } from '../../ui';
import { fmtLeft, readRecent, useNow } from '../../components/creator/shared';

type Sort = 'new' | 'comp' | 'rating';

// The map and its drawing library load only when someone switches to it.
const OfferMap = lazy(() => import('../../components/creator/OfferMap'));

const spotsLeft = (o: Offer) => o.spots_total - o.spots_claimed;
// Tags only go on real listings: a sample can't be booked, so it can't be "almost gone".
const almostGone = (o: Offer) => !o.businesses?.is_demo && spotsLeft(o) === 1;
const isNew = (o: Offer) => !o.businesses?.is_demo && Date.now() - new Date(o.created_at).getTime() < 3 * 86400_000;

function OfferTags({ o, className = 'cr-tags' }: { o: Offer; className?: string }) {
  if (!almostGone(o) && !isNew(o)) return null;
  return (
    <span className={className}>
      {almostGone(o) && <span className="cr-tag warn">Almost gone</span>}
      {isNew(o) && <span className="cr-tag">New</span>}
    </span>
  );
}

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
  const [hood, setHood] = useState('');
  const [todayOnly, setTodayOnly] = useState(false);
  const [view, setView] = useState<'list' | 'map'>('list');
  const page = useRef<HTMLDivElement>(null);
  // The map page is one fixed screen. Tell the styles how far down it starts, so it ends at the tab bar.
  useLayoutEffect(() => {
    if (view !== 'map' || !page.current) return;
    window.scrollTo(0, 0);
    page.current.style.setProperty('--cr-top', `${Math.max(0, Math.round(page.current.getBoundingClientRect().top))}px`);
  }, [view]);
  const [mine, setMine] = useState<Claim[]>([]);
  const [recentIds] = useState<string[]>(() => readRecent());
  const now = useNow();
  const { saved, toggle } = useSaved(profile?.id);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());
  const tier = profile?.tier ?? 1;

  useEffect(() => {
    if (!profile) return;
    supabase.from('invites').select('offer_id').eq('creator_id', profile.id)
      .then(({ data }) => setInvitedIds(new Set(((data as { offer_id: string }[]) ?? []).map((i) => i.offer_id))));
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    supabase.from('claims').select('*, offers(*), businesses(*)').eq('creator_id', profile.id)
      .in('status', ['booked', 'redeemed', 'changes_requested'])
      .then(({ data }) => setMine((data as Claim[]) ?? []));
  }, [profile]);

  useEffect(() => {
    supabase
      .from('offers')
      .select('*, businesses(*)')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        // Only offers this creator's follower level can claim. The rest are left out completely.
        setOffers(((data as Offer[]) ?? []).filter((o) => o.spots_claimed < o.spots_total && !o.businesses?.paused && offerOpenTo(o, tier)));
      });
  }, [tier]);

  const categories = useMemo(() => {
    const set = new Set((offers ?? []).map((o) => o.businesses?.category).filter(Boolean) as string[]);
    return ['All', ...(saved.size ? ['Saved'] : []), ...Array.from(set).sort()];
  }, [offers, saved.size]);

  const hoods = useMemo(() => {
    const set = new Set((offers ?? []).map((o) => o.businesses?.neighborhood?.trim()).filter(Boolean) as string[]);
    return Array.from(set).sort();
  }, [offers]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const weekday = new Date().getDay();
    const list = (offers ?? []).filter((o) => {
      if (hood && o.businesses?.neighborhood?.trim() !== hood) return false;
      if (todayOnly && !(o.visit_days ?? []).includes(weekday)) return false;
      if (cat === 'Saved' ? !saved.has(o.id) : cat !== 'All' && o.businesses?.category !== cat) return false;
      if (!s) return true;
      return [o.businesses?.name, o.businesses?.category, o.businesses?.neighborhood, o.deliverables, offerReward(o, tier)?.item, o.businesses?.menu_highlights].join(' ').toLowerCase().includes(s);
    });
    const comp = (o: Offer) => offerComp(o, tier);
    // Real listings always come before samples; the chosen sort applies inside each group.
    return [...list].sort((a, b) =>
      Number(a.businesses?.is_demo) - Number(b.businesses?.is_demo) ||
      (sort === 'comp' ? comp(b) - comp(a) : sort === 'rating' ? Number(b.businesses?.rating_avg ?? 0) - Number(a.businesses?.rating_avg ?? 0) : 0));
  }, [offers, q, cat, sort, saved, tier, hood, todayOnly]);

  const invites = (offers ?? []).filter((o) => invitedIds.has(o.id));
  const featured = shown.slice(0, 4);
  const rest = shown.slice(4);
  const anyDemo = shown.some((o) => o.businesses?.is_demo);
  const filtering = !!q || cat !== 'All' || !!hood || todayOnly;
  const clearFilters = () => { setQ(''); setCat('All'); setHood(''); setTodayOnly(false); };
  const recent = recentIds.map((rid) => (offers ?? []).find((o) => o.id === rid)).filter((o): o is Offer => !!o);

  // The post that is due soonest, and the next booked visit.
  const due = mine
    .filter((c) => c.status === 'redeemed' || c.status === 'changes_requested')
    .sort((a, b) => (postDeadline(a)?.getTime() ?? Infinity) - (postDeadline(b)?.getTime() ?? Infinity))[0];
  const booked = mine
    .filter((c) => c.status === 'booked')
    .sort((a, b) => new Date(a.visit_at).getTime() - new Date(b.visit_at).getTime())[0];
  const dueAt = due ? postDeadline(due) : null;
  const dueLeft = dueAt ? fmtLeft(dueAt.getTime() - now) : null;

  return (
    <div ref={page} className={'page' + (view === 'map' ? ' cr-map-page' : '')}>
      <header className="header">
        <div className="header-row">
          <div>
            <div className="kicker">Hi {profile?.full_name.split(' ')[0] || 'there'}{profile?.city ? ` · ${profile.city}` : ''}</div>
            <h1>Discover</h1>
          </div>
          <div className="header-actions">
            <div className="segmented cr-view" role="group" aria-label="Show offers as">
              <button type="button" className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}>
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></svg>
                List
              </button>
              <button type="button" className={view === 'map' ? 'on' : ''} aria-pressed={view === 'map'} onClick={() => setView('map')}>
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4 3 6.5v13.5L9 17.5l6 2.5 6-2.5V4L15 6.5 9 4Z" /><path d="M9 4v13.5M15 6.5V20" /></svg>
                Map
              </button>
            </div>
            <Bell />
          </div>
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
        {view === 'list' && offers !== null && offers.length > 0 && (
          <div className="cr-filters">
            {hoods.length > 1 && (
              <label className="cr-select">
                <span className="sr-only">Neighborhood</span>
                <select value={hood} onChange={(e) => setHood(e.target.value)}>
                  <option value="">All neighborhoods</option>
                  {hoods.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
            )}
            <button type="button" className={'cr-toggle' + (todayOnly ? ' on' : '')} aria-pressed={todayOnly} onClick={() => setTodayOnly(!todayOnly)}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{todayOnly ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>}</svg>
              Open today
            </button>
          </div>
        )}
      </header>
      {payPreview() && profile && <PaymentBanner userId={profile.id} />}

      {view === 'map' ? (
        <Suspense fallback={<div className="cr-map"><Spinner /></div>}>
          <OfferMap offers={shown} tier={tier} admin={!!profile?.is_admin} />
        </Suspense>
      ) : (<>
      {profile?.status === 'suspended' && (
        <Link to="/profile" className="note warn">Your account is suspended{profile.suspended_until ? ` until ${new Date(profile.suspended_until).toLocaleDateString()}` : ''}. You can browse but not claim.</Link>
      )}
      {profile?.status === 'removed' && <p className="note warn">Your account was removed after two strikes. Contact Shake On It if you think this is a mistake.</p>}
      {!!profile?.handle && profile.followers < MIN_FOLLOWERS && (
        <Link to="/profile" className="note warn">You need at least 1,000 followers to claim offers. Update your follower count on your profile when you get there.</Link>
      )}

      {(due || booked) && (
        <section className="cr-next" aria-label="Your next visit">
          {due && due.businesses && (
            <Link to={`/visits/${due.id}`} className="cr-next-card due">
              <Thumb business={due.businesses} size={48} />
              <span className="cr-next-main">
                <span className="cr-next-kicker">{due.status === 'changes_requested' ? 'Fix requested' : 'Post due'}</span>
                <span className="cr-next-title">{due.businesses.name}</span>
                <span className="cr-next-meta">{!dueAt ? 'Submit your post link' : dueLeft ? `${dueLeft} left to submit` : 'The deadline has passed. Submit now'}</span>
              </span>
              <span className="cr-next-go" aria-hidden="true">›</span>
            </Link>
          )}
          {booked && booked.businesses && (
            <Link to={`/visits/${booked.id}`} className="cr-next-card">
              <Thumb business={booked.businesses} size={48} />
              <span className="cr-next-main">
                <span className="cr-next-kicker">Your active claim</span>
                <span className="cr-next-title">{booked.businesses.name}</span>
                <span className="cr-next-meta">{expiresLabel(booked.visit_at)} · Walk in any open day</span>
              </span>
              <span className="cr-next-go" aria-hidden="true">›</span>
            </Link>
          )}
        </section>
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
                  <div className="row-meta cr-get">{getLine(o, tier)}</div>
                </div>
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
        <Empty
          title={filtering ? 'No offers match' : 'Nothing here yet'}
          body={filtering ? (todayOnly ? 'No matching offers take visits today. Try another filter.' : 'Try a different search or filter.') : 'New free meals from local spots show up here. Check back soon.'}
          action={filtering ? <button type="button" className="btn secondary inline" onClick={clearFilters}>Clear filters</button> : undefined}
        />
      ) : (
        <>
          <div className="row-between">
            <h2 className="section-title tight">Open offers <span className="cr-count">{shown.length}</span></h2>
            <label className="sort">
              <span className="sr-only">Sort by</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="new">Newest</option>
                <option value="comp">Highest menu value</option>
                <option value="rating">Top rated</option>
              </select>
            </label>
          </div>
          <div className="carousel">
            {featured.map((o) => (
              <Link key={o.id} to={`/offer/${o.id}`} className="feature-card">
                <div className="feature-img" style={{ background: tint(o.businesses?.brand_color) }}>
                  {o.businesses && <Cover business={o.businesses} />}
                  <span className="chip-white cr-get-chip">{offerReward(o, tier)?.item ?? money(offerComp(o, tier)) + ' free'}</span>
                  <Heart on={saved.has(o.id)} onToggle={() => toggle(o.id)} />
                  {o.businesses && <div className="feature-logo"><Logo business={o.businesses} size={44} /></div>}
                  <OfferTags o={o} className="cr-tags on-img" />
                </div>
                <div className="card-title">{o.businesses?.name} <Verified on={o.businesses?.verified} /></div>
                <div className="card-meta">
                  {o.businesses?.is_demo ? 'Sample · ' : <><Rating avg={o.businesses?.rating_avg ?? null} count={o.businesses?.rating_count ?? 0} /> · </>}
                  {[o.businesses?.category, o.businesses?.neighborhood].filter(Boolean).join(' · ')}
                </div>
                <div className="card-meta">{o.deliverables} · {spotsLeft(o)} spot{spotsLeft(o) === 1 ? '' : 's'} left</div>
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
                      <div className="row-meta cr-get">{getLine(o, tier)}</div>
                      <OfferTags o={o} />
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}
          {anyDemo && <p className="small muted">Listings marked Sample are made-up places that show how Shake On It works. They can’t be claimed. Real restaurants appear first as they join.</p>}
        </>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="section-title">Recently viewed</h2>
          <div className="carousel cr-recent">
            {recent.map((o) => (
              <Link key={o.id} to={`/offer/${o.id}`} className="cr-recent-card">
                {o.businesses && <Thumb business={o.businesses} size={44} />}
                <span className="cr-recent-main">
                  <span className="cr-recent-title">{o.businesses?.name}</span>
                  <span className="cr-recent-meta">{offerReward(o, tier)?.item ?? money(offerComp(o, tier)) + ' free'}{o.businesses?.is_demo ? ' · Sample' : ''}</span>
                </span>
              </Link>
            ))}
          </div>
        </>
      )}

      <Link to="/request" className="card pad request-cta">
        <strong>Don’t see your favorite spot?</strong>
        <span className="muted small">Request it. We invite the most-requested restaurants first. →</span>
      </Link>
      </>)}
    </div>
  );
}

// "You get 2 tacos" for this creator's follower level.
function getLine(o: Offer, tier: number) {
  const r = offerReward(o, tier);
  return r ? `You get ${r.item}` : `${money(offerComp(o, tier))} free`;
}

function tint(hex?: string) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return '#D9CBB8';
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.72);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}
