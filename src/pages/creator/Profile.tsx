import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg } from '../../lib';
import { startTour } from '../../tour';
import { Bell, ErrorNote, Header, InstallHint, Rating, Verified } from '../../ui';
import { useAuth } from '../../auth';
import { SocialLinks, useSocialAccounts } from '../../components/creator/SocialLinks';
import { MembershipRow } from './Membership';
import { usePayMode } from '../../membership';
import { Milestones, ShareButton, milestonesFor, siteUrl } from '../../components/creator/shared';

interface Strike { id: string; reason: string | null; created_at: string }

// Follower count where each tier starts.
const TIER_START: Record<number, number> = { 1: 0, 2: 5000, 3: 10000 };

export default function CreatorProfile() {
  const { profile, refresh } = useAuth();
  const payOn = usePayMode() !== 'off';
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [platform, setPlatform] = useState<'instagram' | 'tiktok'>('instagram');
  const [followers, setFollowers] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [strikes, setStrikes] = useState<Strike[]>([]);
  const creatorId = profile?.id;
  const social = useSocialAccounts(creatorId);
  const linked = social.accounts.length > 0;
  const [typing, setTyping] = useState(false);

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
        ...(typing && !linked ? {
          handle: handle.trim().replace(/^@/, '') || null,
          platform,
          followers: Math.max(0, parseInt(followers.replace(/[^0-9]/g, '') || '0', 10)),
        } : {}),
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

  const earned = milestonesFor(profile).filter((m) => m.earned).length;
  const totalBadges = milestonesFor(profile).length;

  // Tier progress uses the saved follower count, not what is typed in the form below.
  const nextTier = profile.tier < 3 ? profile.tier + 1 : null;
  const from = TIER_START[profile.tier] ?? 0;
  const to = nextTier ? TIER_START[nextTier] : null;
  const toGo = to != null ? Math.max(0, to - profile.followers) : 0;
  const pct = to != null ? Math.min(100, Math.max(0, Math.round(((profile.followers - from) / (to - from)) * 100))) : 100;

  const parts = [
    { label: 'Name', ok: !!profile.full_name?.trim() },
    { label: 'Handle', ok: !!profile.handle },
    { label: 'Followers', ok: profile.followers > 0 },
    { label: 'City', ok: !!profile.city?.trim() },
    { label: 'About your content', ok: !!profile.bio?.trim() },
  ];
  const filled = parts.filter((x) => x.ok).length;
  const missing = parts.filter((x) => !x.ok).map((x) => x.label);
  const inviteLine = 'I use Shake On It to get free meals at local restaurants in return for posts. It is a pilot in Tempe and Scottsdale.';
  const initials = (profile.full_name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const mainAccount = social.accounts[0];
  const shownHandle = mainAccount ? mainAccount.username : profile.handle;
  const shownPlatform = mainAccount ? mainAccount.platform : profile.platform;
  const firstTime = profile.posts_approved ? Math.round((profile.posts_on_time / profile.posts_approved) * 100) + '%' : '—';
  const openEdit = () => { const d = document.getElementById('pf-edit') as HTMLDetailsElement | null; if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };

  return (
    <div className="page">
      <Header title="Profile" right={<Bell />} />

      <section className="pf-head">
        <div className="pf-avatar" aria-hidden="true">{initials}</div>
        <div className="pf-who">
          <div className="pf-name">{profile.full_name} <Verified on={profile.verified} /></div>
          <div className="pf-meta">
            {shownHandle ? `@${shownHandle} · ${shownPlatform === 'tiktok' ? 'TikTok' : 'Instagram'}` : 'No handle yet'}
            {profile.city ? ` · ${profile.city}` : ''}
          </div>
          <Rating avg={profile.rating_avg} count={profile.rating_count} />
        </div>
      </section>

      <div className="pf-stats">
        <div><strong>{profile.posts_approved}</strong><span>Posts approved</span></div>
        <div><strong>{firstTime}</strong><span>First time</span></div>
        <div><strong>{profile.strikes}</strong><span>Strikes</span></div>
      </div>

      <div className="pf-tier">
        <div className="row-between"><strong>Tier {profile.tier}</strong><span className="small muted">{profile.followers.toLocaleString()} followers</span></div>
        <div className="bar cr-bar" role="progressbar" aria-label={nextTier ? `Followers toward Tier ${nextTier}` : 'Top tier reached'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div style={{ width: pct + '%' }} /></div>
        <p className="small muted">
          {!nextTier || to == null ? 'Top tier. You see every offer.'
            : toGo > 0 ? `${toGo.toLocaleString()} more to reach Tier ${nextTier}.`
            : `In the Tier ${nextTier} range. Shake On It is checking it.`}
        </p>
      </div>

      {profile.status === 'suspended' && (
        <p className="note warn">Suspended{profile.suspended_until ? ` until ${new Date(profile.suspended_until).toLocaleDateString()}` : ''} after a missed post.</p>
      )}
      {profile.status === 'removed' && <p className="note warn">Removed after two strikes.</p>}

      {filled < parts.length && (
        <button type="button" className="pf-nudge" onClick={openEdit}>
          <span className="pf-dot" aria-hidden="true" />Add your {missing.join(', ').toLowerCase()} so restaurants know who you are
        </button>
      )}

      {payOn && <MembershipRow userId={profile.id} />}

      <div className="pf-group">
        <details className="pf-fold" id="pf-edit">
          <summary>Edit your details</summary>
          <form className="form pf-fold-body" onSubmit={save}>
            <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>
            <label className="field"><span>City</span><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Tempe" maxLength={60} /></label>
            <label className="field"><span>About your content</span><textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={2} maxLength={200} placeholder="e.g. Cheap eats around ASU" /></label>
            {!linked && (typing ? (
              <>
                <div className="field">
                  <span>Main platform</span>
                  <div className="segmented" role="radiogroup" aria-label="Main platform">
                    <button type="button" role="radio" aria-checked={platform === 'instagram'} className={platform === 'instagram' ? 'on' : ''} onClick={() => setPlatform('instagram')}>Instagram</button>
                    <button type="button" role="radio" aria-checked={platform === 'tiktok'} className={platform === 'tiktok' ? 'on' : ''} onClick={() => setPlatform('tiktok')}>TikTok</button>
                  </div>
                </div>
                <label className="field"><span>Handle</span><input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourhandle" maxLength={40} required autoCapitalize="none" autoCorrect="off" /></label>
                <label className="field"><span>Followers</span><input inputMode="numeric" value={followers} onChange={(e) => setFollowers(e.target.value)} placeholder="e.g. 4200" required /></label>
                <p className="small muted">Shake On It checks typed handles and follower counts by hand. Changing them resets the verified badge. Your follower count sets your tier.</p>
              </>
            ) : (
              <button type="button" className="link-btn" onClick={() => setTyping(true)}>{profile.handle ? `Change handle or followers (@${profile.handle}, ${profile.followers.toLocaleString()})` : 'Add your handle and followers'}</button>
            ))}
            {linked && <p className="small muted">Your handle and follower count come from your linked account.</p>}
            <ErrorNote msg={error} />
            {saved && <p className="note good">Saved.</p>}
            <button className="btn dark" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </form>
        </details>

        <details className="pf-fold">
          <summary>Instagram and TikTok<span className="pf-sum">{linked ? 'Linked' : profile.verified ? 'Verified' : 'Not linked'}</span></summary>
          <div className="pf-fold-body">
            <SocialLinks accounts={social.accounts} reload={social.reload} bare />
          </div>
        </details>

        <details className="pf-fold">
          <summary>Milestones<span className="pf-sum">{earned} of {totalBadges}</span></summary>
          <div className="pf-fold-body">
            <Milestones p={profile} />
            <p className="small muted">Earned ones show on your public profile.</p>
          </div>
        </details>

        {strikes.length > 0 && (
          <details className="pf-fold">
            <summary>Strike history<span className="pf-sum">{strikes.length}</span></summary>
            <div className="pf-fold-body">
              <ul className="cr-strikes">
                {strikes.map((x) => (
                  <li key={x.id}>
                    <span>{x.reason || 'Strike'}</span>
                    <span className="small muted">{new Date(x.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  </li>
                ))}
              </ul>
              <p className="small muted">1 strike is a 30-day pause, 2 is removal. Think one is a mistake? <Link className="inline-link" to="/feedback">Tell us</Link></p>
            </div>
          </details>
        )}

        <Link className="pf-row" to={'/creator/' + profile.id}>See your profile as restaurants see it</Link>
      </div>

      <div className="pf-group">
        <ShareButton className="pf-row" title="Shake On It" text={inviteLine} url={siteUrl()} label="Invite a creator friend" copiedLabel="Link copied" />
        <Link className="pf-row" to="/request">Request a restaurant</Link>
        <Link className="pf-row" to="/guide">Creator guide</Link>
        <Link className="pf-row" to="/rules">How it works and the rules</Link>
        <button type="button" className="pf-row" onClick={startTour}>Take the tour again</button>
        <Link className="pf-row" to="/feedback">Send feedback or a question</Link>
      </div>

      <div className="pf-group">
        <Link className="pf-row" to="/account">Account and password</Link>
        <button type="button" className="pf-row danger" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>

      <InstallHint />
    </div>
  );
}
