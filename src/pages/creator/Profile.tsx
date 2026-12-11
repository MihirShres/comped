import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg, money, loadRates, TIER_LABEL, type RateRow } from '../../lib';
import { startTour } from '../../tour';
import { Bell, CopyButton, ErrorNote, Header, Rating, Verified } from '../../ui';
import { useAuth } from '../../auth';
import { Milestones, ShareButton, milestonesFor, siteUrl } from '../../components/creator/shared';

interface Strike { id: string; reason: string | null; created_at: string }

// Follower count where each tier starts.
const TIER_START: Record<number, number> = { 1: 0, 2: 5000, 3: 10000 };

export default function CreatorProfile() {
  const { profile, session, refresh } = useAuth();
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [platform, setPlatform] = useState<'instagram' | 'tiktok'>('instagram');
  const [followers, setFollowers] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rates, setRates] = useState<RateRow[]>([]);
  const [strikes, setStrikes] = useState<Strike[]>([]);
  const creatorId = profile?.id;

  useEffect(() => {
    loadRates().then(setRates);
  }, []);

  useEffect(() => {
    if (!creatorId) return;
    supabase.from('strikes').select('id, reason, created_at').eq('creator_id', creatorId).order('created_at', { ascending: false })
      .then(({ data }) => setStrikes((data as Strike[]) ?? []));
  }, [creatorId]);

  useEffect(() => {
    if (!profile) return;
    setName(profile.full_name);
    setHandle(profile.handle ?? '');
    setPlatform(profile.platform ?? 'instagram');
    setFollowers(profile.followers ? String(profile.followers) : '');
    setCity(profile.city ?? '');
    setBio(profile.bio ?? '');
  }, [profile]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: name.trim(),
        handle: handle.trim().replace(/^@/, '') || null,
        platform,
        followers: Math.max(0, parseInt(followers.replace(/[^0-9]/g, '') || '0', 10)),
        city: city.trim(),
        bio: bio.trim(),
      })
      .eq('id', profile.id);
    setBusy(false);
    if (error) return setError(errMsg(error));
    setSaved(true);
    refresh();
  }

  if (!profile) return null;

  const code = profile.promo_code;
  const earned = milestonesFor(profile).filter((m) => m.earned).length;
  const totalBadges = milestonesFor(profile).length;

  // Tier progress uses the saved follower count, not what is typed in the form below.
  const nextTier = profile.tier < 3 ? profile.tier + 1 : null;
  const from = TIER_START[profile.tier] ?? 0;
  const to = nextTier ? TIER_START[nextTier] : null;
  const toGo = to != null ? Math.max(0, to - profile.followers) : 0;
  const pct = to != null ? Math.min(100, Math.max(0, Math.round(((profile.followers - from) / (to - from)) * 100))) : 100;
  const nextRates = nextTier ? rates.filter((r) => r.tier === nextTier) : [];
  const nowRate = (pkg: string) => rates.find((r) => r.package === pkg && r.tier === profile.tier);

  const parts = [
    { label: 'Name', ok: !!profile.full_name?.trim() },
    { label: 'Handle', ok: !!profile.handle },
    { label: 'Followers', ok: profile.followers > 0 },
    { label: 'City', ok: !!profile.city?.trim() },
    { label: 'About your content', ok: !!profile.bio?.trim() },
  ];
  const filled = parts.filter((x) => x.ok).length;
  const missing = parts.filter((x) => !x.ok).map((x) => x.label);
  const codeLine = code ? `Show my code ${code} at restaurants I post about through Comped.` : '';
  const inviteLine = 'I use Comped to get free meals at local restaurants in return for posts. It is a pilot in Tempe and Scottsdale.';

  return (
    <div className="page">
      <Header title="Profile" kicker={session?.user.email} right={<Bell />} />

      <div className="card pad track">
        <div className="row-between"><strong>Your track record <Verified on={profile.verified} /></strong><Rating avg={profile.rating_avg} count={profile.rating_count} /></div>
        <div className="stat-grid three">
          <div className="stat"><strong>{profile.customers_sent}</strong><span>Customers sent</span></div>
          <div className="stat"><strong>{profile.posts_approved}</strong><span>Posts approved</span></div>
          <div className="stat"><strong>{profile.posts_approved ? Math.round((profile.posts_on_time / profile.posts_approved) * 100) + '%' : '—'}</strong><span>Approved first time</span></div>
        </div>
        <p className="small muted">Restaurants see this when you book. “Customers sent” counts followers who showed your code.</p>
      </div>

      {filled < parts.length && (
        <div className="card pad">
          <div className="row-between"><strong>Profile {filled} of {parts.length} complete</strong><span className="small muted">{Math.round((filled / parts.length) * 100)}%</span></div>
          <div className="bar cr-bar" role="progressbar" aria-label="Profile completeness" aria-valuemin={0} aria-valuemax={parts.length} aria-valuenow={filled}><div style={{ width: `${(filled / parts.length) * 100}%` }} /></div>
          <p className="small muted">Still to add: {missing.join(', ')}. Restaurants see these when you book.</p>
        </div>
      )}

      <div className="card pad">
        <div className="row-between"><strong>Tier {profile.tier}</strong><span className="small muted">{TIER_LABEL[profile.tier]?.split(' · ')[1]} followers</span></div>
        <div className="bar cr-bar" role="progressbar" aria-label={nextTier ? `Followers toward Tier ${nextTier}` : 'Top tier reached'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div style={{ width: pct + '%' }} /></div>
        {nextTier && to != null ? (
          <>
            <p className="small muted">
              {toGo > 0
                ? `${profile.followers.toLocaleString()} of ${to.toLocaleString()} followers. ${toGo.toLocaleString()} more to reach Tier ${nextTier}.`
                : `Your follower count is in the Tier ${nextTier} range. If your tier still shows Tier ${profile.tier}, Comped is checking it.`}
            </p>
            {nextRates.length > 0 && (
              <div className="cr-rates">
                <div className="small muted">What Tier {nextTier} earns per visit</div>
                {nextRates.map((r) => {
                  const cur = nowRate(r.package);
                  return (
                    <div className="cr-rate" key={r.package}>
                      <span>{r.label}</span>
                      <strong>{cur ? <><span className="sr-only">now </span>{money(cur.comp_cents)}<span aria-hidden="true"> → </span><span className="sr-only"> then </span></> : null}{money(r.comp_cents)}</strong>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <p className="small muted">You are in the top tier. Each post earns the highest comp on the rate card.</p>
        )}
      </div>

      <div className="card pad">
        <div className="row-between"><strong>Milestones</strong><span className="small muted">{earned} of {totalBadges} earned</span></div>
        <Milestones p={profile} />
        <p className="small muted">Worked out from your approved posts, customers sent, ratings and strikes. Earned ones show on your public profile.</p>
      </div>

      {code && (
        <div className="card pad cr-code-card">
          <div className="small muted">Your follower code</div>
          <div className="cr-code" aria-label={'Code ' + code.split('').join(' ')}>{code}</div>
          <p className="small muted">Followers show this code at a restaurant you've posted about. The restaurant logs it, so they can see the customers you sent.</p>
          <div className="btn-row cr-btn-row">
            <CopyButton text={code} label="Copy code" />
            <ShareButton text={codeLine} label="Share" />
          </div>
        </div>
      )}

      <div className="stat-grid two">
        <div className="stat"><strong>{profile.strikes}</strong><span>Strikes (2 = removed)</span></div>
        <div className="stat"><strong>{profile.status === 'active' ? 'Active' : profile.status === 'suspended' ? 'Suspended' : 'Removed'}</strong><span>Account status</span></div>
      </div>
      {profile.status === 'suspended' && (
        <p className="note warn">Suspended{profile.suspended_until ? ` until ${new Date(profile.suspended_until).toLocaleDateString()}` : ''} after a missed post or two expired codes.</p>
      )}
      {profile.status === 'removed' && <p className="note warn">Removed after two strikes.</p>}
      {strikes.length > 0 && (
        <div className="card pad">
          <strong>Strike history</strong>
          <ul className="cr-strikes">
            {strikes.map((x) => (
              <li key={x.id}>
                <span>{x.reason || 'Strike'}</span>
                <span className="small muted">{new Date(x.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              </li>
            ))}
          </ul>
          <p className="small muted">Think one is a mistake? <Link className="inline-link" to="/account">Contact Comped</Link></p>
        </div>
      )}
      {!profile.verified && profile.handle && <p className="note">Not verified yet. Comped checks new accounts and follower counts by hand. Changing your handle or follower count resets the badge.</p>}

      <h2 className="section-title">Your details</h2>
      <form className="form" onSubmit={save}>
        <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>
        <div className="field">
          <span>Main platform</span>
          <div className="segmented" role="radiogroup" aria-label="Main platform">
            <button type="button" role="radio" aria-checked={platform === 'instagram'} className={platform === 'instagram' ? 'on' : ''} onClick={() => setPlatform('instagram')}>Instagram</button>
            <button type="button" role="radio" aria-checked={platform === 'tiktok'} className={platform === 'tiktok' ? 'on' : ''} onClick={() => setPlatform('tiktok')}>TikTok</button>
          </div>
        </div>
        <label className="field"><span>Handle</span><input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourhandle" maxLength={40} required /></label>
        <label className="field"><span>Followers</span><input inputMode="numeric" value={followers} onChange={(e) => setFollowers(e.target.value)} placeholder="e.g. 4200" required /></label>
        <label className="field"><span>City</span><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Tempe" maxLength={60} /></label>
        <label className="field"><span>About your content</span><textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={2} maxLength={200} placeholder="e.g. Cheap eats around ASU" /></label>
        <p className="small muted">Your follower count sets your tier, and your tier sets your comp. Keep it accurate. Comped checks, and can adjust your tier.</p>
        <ErrorNote msg={error} />
        {saved && <p className="note good">Saved.</p>}
        <button className="btn dark" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
      </form>

      <div className="card pad">
        <strong>Invite a creator friend</strong>
        <p className="small muted">Know someone who posts about food around Tempe or Scottsdale? Send them the link. There is no referral reward and invites aren't tracked.</p>
        <div className="btn-row cr-btn-row">
          <ShareButton title="Comped" text={inviteLine} url={siteUrl()} label="Share link" copiedLabel="Link copied" />
          <CopyButton text={siteUrl()} label="Copy link" />
        </div>
      </div>

      <Link className="link-btn" to="/guide">Creator guide: posts that get approved first time</Link>
      <Link className="link-btn" to={'/creator/' + profile.id}>See your profile as restaurants see it</Link>
      <Link className="link-btn" to="/request">Request a restaurant</Link>
      <Link className="link-btn" to="/rules">How Comped works and the rules</Link>
      <button type="button" className="link-btn" onClick={startTour}>Take the tour again</button>
      <Link className="link-btn" to="/account">Account, password and support</Link>
      <button className="link-btn danger" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </div>
  );
}
