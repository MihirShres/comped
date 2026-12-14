import { useState, type FormEvent } from 'react';
import { supabase, errMsg, TIER_LABEL, MIN_FOLLOWERS } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Wordmark } from '../../ui';
import { SocialLinks, useSocialAccounts } from '../../components/creator/SocialLinks';

// First-run setup for creators: link TikTok or Instagram. Typing a handle and follower count is a fallback until linking is open to everyone.
export default function Onboarding({ onSkip }: { onSkip: () => void }) {
  const { profile, refresh } = useAuth();
  const [platform, setPlatform] = useState<'instagram' | 'tiktok'>('instagram');
  const [handle, setHandle] = useState('');
  const [followers, setFollowers] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const social = useSocialAccounts(profile?.id);

  const count = Math.max(0, parseInt(followers.replace(/[^0-9]/g, '') || '0', 10));
  const tier = count >= 10000 ? 3 : count >= 5000 ? 2 : 1;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError(null);
    const typed = typing ? { handle: handle.trim().replace(/^@/, '') || null, platform, followers: count } : {};
    const { error } = await supabase.from('profiles').update({ ...typed, city: city.trim(), bio: bio.trim() }).eq('id', profile.id);
    setBusy(false);
    if (error) return setError(errMsg(error));
    await refresh();
    // Nothing linked or typed yet: let them in to look around.
    if (!typing) onSkip();
  }

  return (
    <div className="page auth">
      <Wordmark />
      <h1 className="display">Set up your creator profile</h1>
      <p className="muted">Restaurants see this when you claim an offer. It takes a minute.</p>
      <form className="form" onSubmit={save}>
        <SocialLinks accounts={social.accounts} reload={social.reload} />
        {typing ? (
          <>
            <div className="field">
              <span>Where do you post most?</span>
              <div className="segmented" role="radiogroup" aria-label="Main platform">
                <button type="button" role="radio" aria-checked={platform === 'instagram'} className={platform === 'instagram' ? 'on' : ''} onClick={() => setPlatform('instagram')}>Instagram</button>
                <button type="button" role="radio" aria-checked={platform === 'tiktok'} className={platform === 'tiktok' ? 'on' : ''} onClick={() => setPlatform('tiktok')}>TikTok</button>
              </div>
            </div>
            <label className="field"><span>Handle</span><input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourhandle" maxLength={40} required autoCapitalize="none" autoCorrect="off" /></label>
            <label className="field"><span>Followers</span><input inputMode="numeric" value={followers} onChange={(e) => setFollowers(e.target.value)} placeholder="e.g. 4200" required /></label>
            {followers && (count >= MIN_FOLLOWERS
              ? <p className="note good">{TIER_LABEL[tier]}. You see offers set for your follower count or lower.</p>
              : <p className="note warn">You need at least 1,000 followers to claim offers. You can still set up your profile and look around.</p>)}
            <p className="small muted">Keep the follower count honest. On the House checks, and can change your tier. Link your account later to get verified.</p>
          </>
        ) : (
          <button type="button" className="link-btn" onClick={() => setTyping(true)}>Can’t link yet? Type it in</button>
        )}
        <label className="field"><span>City</span><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Tempe" maxLength={60} /></label>
        <label className="field"><span>One line about your content (optional)</span><input value={bio} onChange={(e) => setBio(e.target.value)} placeholder="e.g. Cheap eats around ASU" maxLength={200} /></label>
        {!typing && <p className="small muted">You need a linked account, or a typed handle and follower count, before you can claim an offer. You can look around first.</p>}
        <ErrorNote msg={error} />
        <button className="btn dark" disabled={busy}>{busy ? 'Saving…' : 'Start browsing'}</button>
      </form>
      {typing && <button className="link-btn center-text" onClick={onSkip}>Look around first</button>}
    </div>
  );
}
