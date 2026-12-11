import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase, money, errMsg, loadRates, offerComp, galleryOf, mapsUrl, TIER_LABEL, type Offer, type Claim, type RateRow } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Logo, Photo, Rating, Spinner, Verified } from '../../ui';
import { Heart, useSaved } from './Discover';

interface PastPost { handle: string | null; post_url: string; approved_at: string | null }

const TIMES = ['11:30', '12:30', '17:30', '18:30', '19:30', '20:30'];

function nextDays(allowed: number[]) {
  const out: Date[] = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 14 && out.length < 5; i++) {
    const day = new Date(d);
    day.setDate(d.getDate() + i);
    if (allowed.includes(day.getDay())) out.push(day);
  }
  return out;
}

const label12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? ' AM' : ' PM'}`;
};

export default function OfferDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { profile } = useAuth();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [rates, setRates] = useState<RateRow[]>([]);
  const [existing, setExisting] = useState<Claim | null>(null);
  const [dayIdx, setDayIdx] = useState(0);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<PastPost[]>([]);
  const [invited, setInvited] = useState(false);
  const { saved, toggle } = useSaved(profile?.id);

  useEffect(() => {
    if (!offer) return;
    supabase.rpc('business_posts', { p_business: offer.business_id }).then(({ data }) => setPosts((data as PastPost[]) ?? []));
  }, [offer]);

  useEffect(() => {
    if (!id || !profile) return;
    supabase.from('invites').select('id').eq('offer_id', id).eq('creator_id', profile.id).limit(1)
      .then(({ data }) => setInvited(!!data?.length));
    loadRates().then(setRates);
    supabase.from('offers').select('*, businesses(*)').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (error) setError(error.message);
      setOffer(data as Offer);
    });
    supabase
      .from('claims')
      .select('*')
      .eq('offer_id', id)
      .eq('creator_id', profile.id)
      .in('status', ['booked', 'redeemed', 'submitted', 'changes_requested', 'approved'])
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setExisting((data as Claim) ?? null));
  }, [id, profile]);

  const days = useMemo(() => (offer ? nextDays(offer.visit_days) : []), [offer]);
  const day = days[dayIdx];
  const slotDate = (t: string) => {
    const d = new Date(day);
    const [h, m] = t.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  };

  async function claim() {
    if (!offer || !day || !time) return;
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('claim_offer', { p_offer_id: offer.id, p_visit_at: slotDate(time).toISOString() });
    setBusy(false);
    if (error) return setError(errMsg(error));
    nav(`/visits/${(data as Claim).id}`, { replace: true });
  }

  if (!offer) return <div className="page"><Header title="" back="/" />{error ? <ErrorNote msg={error} /> : <Spinner />}</div>;
  const b = offer.businesses!;
  const tier = profile?.tier ?? 1;
  const left = offer.spots_total - offer.spots_claimed;
  const eligible = (offer.tiers ?? [1, 2, 3]).includes(tier);
  const blocked = profile?.status !== 'active';
  const tag = b.instagram_handle ? '@' + b.instagram_handle.replace(/^@/, '') : b.name;
  const photos = galleryOf(b);
  const menu = (b.menu_highlights ?? '').split('\n').map((m) => m.trim()).filter(Boolean).slice(0, 8);
  const pastPosts = posts.filter((p) => p.post_url.startsWith('https://'));

  return (
    <div className="page no-pad-top">
      <div className="hero" style={{ background: b.brand_color + '33' }}>
        <div className="hero-gallery" aria-label={`Photos, ${photos.length}`}>
          {photos.map((src) => <Photo key={src} src={src} />)}
        </div>
        <button className="circle-btn" aria-label="Back" onClick={() => nav(-1)}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16130F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <Heart on={saved.has(offer.id)} onToggle={() => toggle(offer.id)} />
        {photos.length > 1 && <span className="photo-count" aria-hidden="true">Swipe · {photos.length} photos</span>}
      </div>
      <div className="hero-logo"><Logo business={b} size={68} /></div>
      <h1 className="title">{b.name} <Verified on={b.verified} /></h1>
      <p className="muted">
        {!b.is_demo && <><Rating avg={b.rating_avg} count={b.rating_count} /> · </>}
        {[b.category, b.neighborhood].filter(Boolean).join(' · ')}
      </p>
      {invited && <p className="note good">{b.name} invited you to this offer.</p>}
      {b.description && <p className="body-text">{b.description}</p>}
      {b.is_demo && <p className="note warn">Sample listing. This is a made-up place that shows how an offer works. It can't be claimed.</p>}

      {(b.hours || b.address || b.website || b.instagram_handle) && (
        <div className="card table">
          {b.hours && <div className="tr"><span>Hours</span><strong>{b.hours}</strong></div>}
          {b.address && !b.is_demo && <div className="tr"><span>Address</span><a className="inline-link" href={mapsUrl(b)} target="_blank" rel="noreferrer">{b.address} ↗</a></div>}
          {b.website.startsWith('https://') && <div className="tr"><span>Website</span><a className="inline-link" href={b.website} target="_blank" rel="noreferrer">{b.website.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')} ↗</a></div>}
          {b.instagram_handle && <div className="tr"><span>Instagram</span><strong>{tag}</strong></div>}
        </div>
      )}
      {menu.length > 0 && (
        <>
          <h2 className="section-title">Worth ordering</h2>
          <div className="tags">{menu.map((m) => <span key={m}>{m}</span>)}</div>
        </>
      )}

      <h2 className="section-title">The offer</h2>

      <div className="card table">
        <div className="tr"><span>Your comp</span><strong>{money(offerComp(offer, tier, rates))} of food</strong></div>
        <div className="tr"><span>You post</span><strong>{offer.deliverables}</strong></div>
        <div className="tr"><span>Post within</span><strong>{offer.post_window_hours} hours of visit</strong></div>
        <div className="tr"><span>Tag and disclose</span><strong>Free meal from {tag} #ad</strong></div>
        <div className="tr"><span>Your tier</span><strong>{TIER_LABEL[tier]}</strong></div>
      </div>
      {offer.notes && <p className="note">{offer.notes}</p>}
      <p className="small muted">The comp covers your bill up to that amount. Extra, alcohol and tip are on you. <Link className="inline-link" to="/rules">All rules</Link></p>

      {pastPosts.length > 0 && (
        <>
          <h2 className="section-title">Posts from creators</h2>
          <div className="list">
            {pastPosts.map((p) => (
              <a key={p.post_url} className="row" href={p.post_url} target="_blank" rel="noreferrer">
                <div className="avatar" aria-hidden="true">{(p.handle ?? '?').slice(0, 1).toUpperCase()}</div>
                <div className="row-main"><div className="row-title">@{p.handle}</div><div className="row-meta">{p.approved_at ? new Date(p.approved_at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''}</div></div>
                <div className="row-meta">View ↗</div>
              </a>
            ))}
          </div>
        </>
      )}

      {existing ? (
        <div className="sticky-cta">
          <button className="btn primary" onClick={() => nav(`/visits/${existing.id}`)}>View your visit</button>
        </div>
      ) : (
        <>
          <h2 className="section-title">Pick a visit time</h2>
          {days.length === 0 ? (
            <p className="muted">No visit days open right now.</p>
          ) : (
            <>
              <div className="tabs-line" role="tablist">
                {days.map((d, i) => (
                  <button key={d.toISOString()} role="tab" aria-selected={i === dayIdx} className={i === dayIdx ? 'on' : ''} onClick={() => { setDayIdx(i); setTime(null); }}>
                    {i === 0 && d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
                  </button>
                ))}
              </div>
              <div className="time-grid">
                {TIMES.map((t) => {
                  const past = day && slotDate(t) < new Date();
                  return (
                    <button key={t} disabled={past} aria-pressed={time === t} className={'time' + (time === t ? ' on' : '')} onClick={() => setTime(t)}>
                      {label12(t)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <p className="muted small">{left} of {offer.spots_total} creator spots left</p>
          {!eligible && <p className="note warn">This offer isn't open to your tier.</p>}
          {blocked && <p className="note warn">Your account can't claim offers right now. See your profile.</p>}
          <ErrorNote msg={error} />
          <div className="sticky-cta">
            <button className="btn dark" disabled={!time || busy || left <= 0 || b.is_demo || !eligible || blocked} onClick={claim}>
              {busy ? 'Claiming…' : time && day ? `Claim for ${slotDate(time).toLocaleDateString([], { weekday: 'short' })}, ${label12(time)}` : 'Pick a time'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
