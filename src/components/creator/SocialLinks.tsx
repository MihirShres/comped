import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase, errMsg, fmtFollowers, SUPABASE_URL, SUPABASE_KEY } from '../../lib';
import { DEMO } from '../../demo';
import { useAuth } from '../../auth';
import { ErrorNote } from '../../ui';

type Platform = 'instagram' | 'tiktok';
export interface SocialAccount { platform: Platform; username: string; followers: number; checked_at: string }

const NAME: Record<Platform, string> = { instagram: 'Instagram', tiktok: 'TikTok' };
const LINK_ERRORS: Record<string, string> = {
  cancelled: 'Nothing was linked because the sign-in was cancelled.',
  expired: 'That took too long. Try linking again.',
  already_linked: 'That account is already linked to another Shake On It account.',
  failed: 'The account could not be linked. Try again.',
  low_activity: 'That account can’t be linked. The views and likes on its posts are too low for its follower count, so Shake On It can’t verify the followers.',
  few_posts: 'That account can’t be linked yet. It needs at least 3 public posts so Shake On It can check it.',
};

// Which platforms have their keys set on the server. Until then the row says it is not open yet.
let statusCache: Record<Platform, boolean> | null = null;
async function linkStatus(): Promise<Record<Platform, boolean>> {
  if (statusCache) return statusCache;
  const off = { instagram: false, tiktok: false };
  if (DEMO) return (statusCache = off);
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/social/status`, { headers: { apikey: SUPABASE_KEY } });
    if (!res.ok) return off;
    const s = await res.json();
    statusCache = { instagram: s.instagram === true, tiktok: s.tiktok === true };
    return statusCache;
  } catch {
    return off;
  }
}

// The creator's linked accounts. Empty until one is linked.
export function useSocialAccounts(creatorId: string | undefined) {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!creatorId || DEMO) return;
    let live = true;
    supabase.from('social_accounts').select('platform, username, followers, checked_at').eq('creator_id', creatorId)
      .then(({ data }) => { if (live) setAccounts((data as SocialAccount[]) ?? []); });
    return () => { live = false; };
  }, [creatorId, tick]);
  return { accounts, reload: () => setTick((t) => t + 1) };
}

// Card on the creator profile and setup screen: link TikTok and Instagram so Shake On It reads the handle and follower count itself.
// bare: no card or heading, for use inside a fold that already names it.
export function SocialLinks({ accounts, reload, bare = false }: { accounts: SocialAccount[]; reload: () => void; bare?: boolean }) {
  const { refresh } = useAuth();
  const [params, setParams] = useSearchParams();
  const [on, setOn] = useState<Record<Platform, boolean>>(statusCache ?? { instagram: false, tiktok: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    linkStatus().then((s) => { if (live) setOn(s); });
    return () => { live = false; };
  }, []);

  // Back from Instagram or TikTok: show what happened, then clean the address.
  useEffect(() => {
    const linked = params.get('linked');
    const failed = params.get('link_error');
    if (!linked && !failed) return;
    if (linked === 'instagram' || linked === 'tiktok') { setDone(`${NAME[linked]} linked.`); reload(); refresh(); }
    if (failed) setError(LINK_ERRORS[failed] ?? LINK_ERRORS.failed);
    setParams({}, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function link(platform: Platform) {
    setError(null); setDone(null); setBusy(platform);
    const { data, error } = await supabase.functions.invoke('social/start', { body: { platform } });
    if (error || !data?.url) { setBusy(null); return setError(data?.error ?? 'Linking could not start. Try again.'); }
    window.location.assign(data.url as string);
  }

  async function unlink(platform: Platform) {
    setError(null); setDone(null); setBusy(platform);
    const { error } = await supabase.rpc('unlink_social', { p_platform: platform });
    setBusy(null);
    if (error) return setError(errMsg(error));
    setDone(`${NAME[platform]} unlinked.`);
    reload(); refresh();
  }

  async function recheck() {
    setError(null); setDone(null); setBusy('recheck');
    const { data, error } = await supabase.functions.invoke('social/refresh', { body: {} });
    setBusy(null);
    if (error) return setError('Follower counts could not be checked. Try again.');
    const failed = ((data?.failed ?? []) as Platform[]).map((p) => NAME[p]);
    if (failed.length) setError(`${failed.join(' and ')} could not be checked. Unlink and link it again.`);
    else setDone('Follower counts are up to date.');
    reload(); refresh();
  }

  const platforms: Platform[] = ['tiktok', 'instagram'];

  return (
    <div className={bare ? 'social-links bare' : 'card pad social-links'}>
      {!bare && <strong>Link your accounts</strong>}
      <p className="small muted">Link your TikTok or Instagram and Shake On It reads your handle, follower count and the views and likes on your recent posts straight from the platform, and checks that the followers are real. After a visit it finds your post, approves it and checks it stays up. The restaurant you posted about sees how many views that post got, nothing else from your account. Shake On It can’t post, message or change anything on your account.</p>
      {platforms.map((p) => {
        const a = accounts.find((x) => x.platform === p);
        return (
          <div className="row-between social-row" key={p}>
            <div>
              <div className="row-title">{NAME[p]}</div>
              <div className="row-meta">{a ? `@${a.username} · ${fmtFollowers(a.followers)} followers · checked ${new Date(a.checked_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : on[p] ? 'Not linked' : 'Linking is not open yet'}</div>
            </div>
            {a
              ? <button type="button" className="btn small secondary" disabled={busy !== null} onClick={() => unlink(p)}>{busy === p ? 'One sec…' : 'Unlink'}</button>
              : on[p]
                ? <button type="button" className="btn small dark" disabled={busy !== null} onClick={() => link(p)}>{busy === p ? 'One sec…' : `Link ${NAME[p]}`}</button>
                : <span className="small muted">Coming soon</span>}
          </div>
        );
      })}
      {on.instagram && !accounts.some((a) => a.platform === 'instagram') && (
        <p className="small muted">Instagram only lets Creator or Business accounts link. Switching is free in Instagram under Settings, Account type and tools.</p>
      )}
      {accounts.length > 0 && <button type="button" className="link-btn" disabled={busy !== null} onClick={recheck}>{busy === 'recheck' ? 'Checking…' : 'Check follower counts again'}</button>}
      <ErrorNote msg={error} />
      {done && <p className="note good">{done}</p>}
    </div>
  );
}
