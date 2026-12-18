import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase, money, offerComp, offerOpenTo, offerReward, galleryOf, mapsUrl, LEVEL_NAMES, MIN_FOLLOWERS, type Offer, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Logo, Photo, Rating, Spinner, Verified } from '../../ui';
import { Heart, useSaved } from './Discover';
import { ShareButton, dayRange, pushRecent } from '../../components/creator/shared';
import { useMembership } from '../../membership';

interface PastPost { handle: string | null; post_url: string; approved_at: string | null }

// Turns the package label ("1 Reel + 3 Stories") into concrete things to do.
function postChecklist(label: string, tag: string, hours: number) {
  const text = label.toLowerCase();
  const reel = text.includes('reel');
  const tiktok = text.includes('tiktok');
  const stories = /stor(y|ies)/.test(text);
  const items: string[] = [];
  if (reel) items.push('Reel: 15 to 60 seconds, filmed upright.');
  if (tiktok) items.push('TikTok: 15 to 60 seconds, filmed upright.');
  if (reel || tiktok) items.push('Show the food and the space.');
  if (stories) items.push(`Stories: post each one with the food or the space in frame, and tag ${tag} on every Story.`);
  if (stories) items.push('Put "Free meal #ad #shakeonit" on screen in each Story.');
  if (!reel && !tiktok && !stories) items.push(`Post exactly what the offer lists: ${label}.`);
  items.push(`Start the caption with "Free meal from ${tag} #ad #shakeonit".`);
  if (reel || tiktok) items.push('Say or show in the video that the meal was free.');
  items.push(`Post within ${hours} hours of your visit, then paste the link in Shake On It.`);
  items.push('Keep the post up for 30 days.');
  return items;
}

export default function OfferDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { profile } = useAuth();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [existing, setExisting] = useState<Claim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<PastPost[]>([]);
  const [invited, setInvited] = useState(false);
  const { saved, toggle } = useSaved(profile?.id);
  // When memberships are on, a creator without one sees the membership screen before the scan.
  const membership = useMembership(profile?.id);
  // Admin accounts skip every claim limit so the founders can test (the database allows it too, migration 0015).
  const admin = !!profile?.is_admin;
  // In the preview and in Stripe test mode the button always opens the price screen for a non-member, even on a
  // sample place or when the account can't claim yet, so the founders can see it. With live billing it only does
  // that when the creator could otherwise claim (see the button below), and admins go straight to the scan.
  const payFirst = membership.mode !== 'off' && !membership.loading && !membership.canClaim;
  const needsPay = payFirst && !(membership.mode === 'live' && admin);

  useEffect(() => {
    if (!offer) return;
    supabase.rpc('business_posts', { p_business: offer.business_id }).then(({ data }) => setPosts((data as PastPost[]) ?? []));
  }, [offer]);

  useEffect(() => {
    if (offer?.id) pushRecent(offer.id);
  }, [offer?.id]);

  useEffect(() => {
    if (!id || !profile) return;
    supabase.from('invites').select('id').eq('offer_id', id).eq('creator_id', profile.id).limit(1)
      .then(({ data }) => setInvited(!!data?.length));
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

  if (!offer) return <div className="page"><Header title="" back="/" />{error ? <ErrorNote msg={error} /> : <Spinner />}</div>;
  const b = offer.businesses!;
  const tier = profile?.tier ?? 1;
  const left = offer.spots_total - offer.spots_claimed;
  const eligible = offerOpenTo(offer, tier);
  const reward = offerReward(offer, tier);
  const blocked = profile?.status !== 'active';
  const tooSmall = (profile?.followers ?? 0) < MIN_FOLLOWERS;
  const cantClaim = left <= 0 || b.is_demo || !eligible || blocked || tooSmall;
  // With live billing nobody is sent to pay for an offer they can't claim anyway.
  const goPay = needsPay && !(membership.mode === 'live' && cantClaim);
  const tag = b.instagram_handle ? '@' + b.instagram_handle.replace(/^@/, '') : b.name;
  const photos = galleryOf(b);
  const menu = (b.menu_highlights ?? '').split('\n').map((m) => m.trim()).filter(Boolean).slice(0, 8);
  const pastPosts = posts.filter((p) => p.post_url.startsWith('https://'));
  const comp = offerComp(offer, tier);
  const get = reward?.item ?? `${money(comp)} of food`;
  const openDays = dayRange(offer.visit_days);
  const checklist = postChecklist(offer.deliverables, tag, offer.post_window_hours);
  const shareUrl = window.location.href;
  const summary = <><strong>{eligible ? get : 'Not open to you'}</strong> · {left > 0 ? `${left} spot${left === 1 ? '' : 's'} left` : 'No spots left'}</>;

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
      <div className="cr-title-row">
        <div>
          <h1 className="title">{b.name} <Verified on={b.verified} /></h1>
          <p className="muted">
            {!b.is_demo && <><Rating avg={b.rating_avg} count={b.rating_count} /> · </>}
            {[b.category, b.neighborhood].filter(Boolean).join(' · ')}
          </p>
        </div>
        <ShareButton
          className="cr-share"
          title={b.name + ' on Shake On It'}
          text={`${b.name} on Shake On It`}
          url={shareUrl}
          copiedLabel="Link copied"
          label={<><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M8 7.5 12 3.5l4 4M5 12v6.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V12" /></svg>Share</>}
        />
      </div>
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
        {eligible && <div className="tr"><span>You get</span><strong>{get}</strong></div>}
        {eligible && reward && <div className="tr"><span>Menu price</span><strong>{money(comp)}</strong></div>}
        <div className="tr"><span>You post</span><strong>{offer.deliverables}</strong></div>
        <div className="tr"><span>Post within</span><strong>{offer.post_window_hours} hours of visit</strong></div>
        <div className="tr"><span>Tag and disclose</span><strong>Free meal from {tag} #ad #shakeonit</strong></div>
        <div className="tr"><span>Your followers</span><strong>{tooSmall ? 'Under 1K' : LEVEL_NAMES[tier - 1]}</strong></div>
      </div>
      {offer.notes && <p className="note">{offer.notes}</p>}
      <p className="small muted">The restaurant chose this for your follower count. It comes off your bill, up to its menu price. Anything else you order, alcohol and tip are on you. <Link className="inline-link" to="/rules">All rules</Link></p>


      <h2 className="section-title">What to post</h2>
      <ul className="cr-checklist">
        {checklist.map((item) => (
          <li key={item}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <p className="small muted">New to this? <Link className="inline-link" to="/guide">Read the creator guide</Link></p>

      <div className="cr-fine">
        <details>
          <summary>The fine print</summary>
          <dl>
            <dt>Limit</dt>
            <dd>You get {reward ? reward.item : 'food and non-alcoholic drinks'}, up to {money(comp)} off your bill. Anything over that is on you.</dd>
            <dt>Alcohol and tip</dt>
            <dd>Neither is covered. Bring a card for both.</dd>
            <dt>{offer.post_window_hours} hours to post</dt>
            <dd>The clock starts when you scan the restaurant’s QR code to check in. Submit the link in Shake On It before it runs out.</dd>
            <dt>Approval</dt>
            <dd>With a linked account, Shake On It finds your post and approves it right away. Otherwise paste the link and it's approved within 72 hours.</dd>
            <dt>Strikes</dt>
            <dd>A missed post is a strike. One strike is a 30-day suspension. Two and your account is removed.</dd>
            <dt>No booking</dt>
            <dd>You claim this at the restaurant by scanning its QR code. Nothing is held for you ahead of time, so check the spots left before you go.</dd>
          </dl>
        </details>
      </div>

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
        <div className="sticky-cta cr-claimbar">
          <div className="cr-claimbar-sum">You already claimed this offer</div>
          <button className="btn primary" onClick={() => nav(`/visits/${existing.id}`)}>View your visit</button>
        </div>
      ) : (
        <>
          <h2 className="section-title">When you can go</h2>
          <div className="card table">
            <div className="tr"><span>Walk in</span><strong>{openDays ? openDays : 'Any day they’re open'}</strong></div>
            <div className="tr"><span>How to claim</span><strong>Scan the QR code at the restaurant</strong></div>
            {offer.visit_note && <div className="tr"><span>From the restaurant</span><strong>{offer.visit_note}</strong></div>}
            {b.hours && <div className="tr"><span>Hours</span><strong>{b.hours}</strong></div>}
          </div>
          <p className="small muted">No reservation needed. Walk in on a day above. When you order, tap the button below and scan the restaurant’s Shake On It QR code. That claims the offer and turns your phone into a pass to show your server. It also starts your {offer.post_window_hours} hours to post, so only scan once you are there.</p>
          <p className="muted small">{left} of {offer.spots_total} creator spots left</p>
          {!admin && !eligible && <p className="note warn">This offer needs more followers than you have.</p>}
          {!admin && tooSmall && profile?.handle && <p className="note warn">You need at least 1,000 followers to claim offers.</p>}
          {!admin && tooSmall && !profile?.handle && <p className="small muted">To claim, <Link className="inline-link" to="/profile">add your Instagram or TikTok handle</Link> first.</p>}
          {!admin && blocked && <p className="note warn">Your account can't claim offers right now. See your profile.</p>}
          {admin && <p className="note">Admin account: the follower, sample place and 30-day limits are off for you so you can test.</p>}
          <ErrorNote msg={error} />
          <div className="sticky-cta cr-claimbar">
            <div className="cr-claimbar-sum">{summary}</div>
            <button className="btn dark" disabled={!goPay && !admin && cantClaim} onClick={() => nav(goPay ? `/membership?offer=${offer.id}` : `/scan?offer=${offer.id}`)}>
              I’m here. Scan to get it now
            </button>
          </div>
        </>
      )}
    </div>
  );
}
