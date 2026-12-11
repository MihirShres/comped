import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errMsg, TIER_LABEL } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header } from '../../ui';

export default function CreatorProfile() {
  const { profile, session, refresh } = useAuth();
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [platform, setPlatform] = useState<'instagram' | 'tiktok'>('instagram');
  const [followers, setFollowers] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.full_name);
    setHandle(profile.handle ?? '');
    setPlatform(profile.platform ?? 'instagram');
    setFollowers(profile.followers ? String(profile.followers) : '');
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
      })
      .eq('id', profile.id);
    setBusy(false);
    if (error) return setError(errMsg(error));
    setSaved(true);
    refresh();
  }

  if (!profile) return null;

  return (
    <div className="page">
      <Header title="Profile" kicker={session?.user.email} />

      <div className="stat-grid three">
        <div className="stat"><strong>Tier {profile.tier}</strong><span>{TIER_LABEL[profile.tier]?.split(' · ')[1]}</span></div>
        <div className="stat"><strong>{profile.strikes}</strong><span>Strikes (2 = removed)</span></div>
        <div className="stat"><strong>{profile.promo_code ?? '—'}</strong><span>Your follower code</span></div>
      </div>
      {profile.status === 'suspended' && (
        <p className="note warn">Suspended{profile.suspended_until ? ` until ${new Date(profile.suspended_until).toLocaleDateString()}` : ''} after a missed post or no-show.</p>
      )}
      {profile.status === 'removed' && <p className="note warn">Removed after two strikes.</p>}
      {profile.promo_code && <p className="small muted">Followers show your code at a restaurant you've posted about. The restaurant logs it, so they can see the customers you sent.</p>}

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
        <p className="small muted">Your follower count sets your tier, and your tier sets your comp. Keep it accurate — Comped checks, and can adjust your tier.</p>
        <ErrorNote msg={error} />
        {saved && <p className="note good">Saved.</p>}
        <button className="btn dark" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
      </form>
      <Link className="link-btn" to="/rules">How Comped works and the rules</Link>
      <button className="link-btn danger" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </div>
  );
}
