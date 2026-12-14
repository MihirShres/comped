import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase, fmtFollowers, profileUrl, TIER_LABEL, type Profile } from '../lib';
import { ErrorNote, Header, Rating, Spinner, Verified } from '../ui';
import { Milestones, milestonesFor } from '../components/creator/shared';

interface Post { business_name: string; post_url: string; approved_at: string | null }

// A creator's public track record, as restaurants see it.
export default function CreatorPublic() {
  const { id } = useParams();
  const [p, setP] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    supabase.from('profiles').select('*').eq('id', id).eq('role', 'creator').maybeSingle().then(({ data, error }) => {
      if (error || !data) setError(error?.message ?? 'Creator not found.');
      setP((data as Profile) ?? null);
    });
    supabase.rpc('creator_posts', { p_creator: id }).then(({ data }) => setPosts(((data as Post[]) ?? []).filter((x) => x.post_url.startsWith('https://'))));
  }, [id]);

  if (!p) return <div className="page"><Header title="" back />{error ? <ErrorNote msg={error} /> : <Spinner />}</div>;
  const link = profileUrl(p);
  const joined = (p as Profile & { created_at?: string | null }).created_at;
  const memberSince = joined ? new Date(joined).toLocaleDateString([], { month: 'long', year: 'numeric' }) : null;
  const hasBadges = milestonesFor(p).some((m) => m.earned);
  const firstTime = p.posts_approved ? Math.round((p.posts_on_time / p.posts_approved) * 100) + '%' : '—';

  return (
    <div className="page">
      <Header title={p.handle ? '@' + p.handle : p.full_name} back kicker={[p.platform === 'tiktok' ? 'TikTok' : 'Instagram', p.city].filter(Boolean).join(' · ')} />
      <div className="creator-head">
        <div className="avatar big" aria-hidden="true">{(p.handle ?? p.full_name ?? '?').slice(0, 1).toUpperCase()}</div>
        <div>
          <div className="row-title">{p.full_name} <Verified on={p.verified} /></div>
          <div className="row-meta">{fmtFollowers(p.followers)} followers · {TIER_LABEL[p.tier]?.split(' · ')[0]}</div>
          <Rating avg={p.rating_avg} count={p.rating_count} />
          {memberSince && <div className="row-meta">On On the House since {memberSince}</div>}
        </div>
      </div>
      {p.bio && <p className="body-text">{p.bio}</p>}
      {!p.verified && <p className="small muted">Follower count is self-reported and not yet checked by On the House.</p>}
      {p.status !== 'active' && <p className="note warn">This creator is currently {p.status}.</p>}

      <div className="stat-grid two">
        <div className="stat"><strong>{p.customers_sent}</strong><span>Customers sent (followers who showed their code)</span></div>
        <div className="stat"><strong>{p.posts_approved}</strong><span>Posts approved</span></div>
        <div className="stat"><strong>{firstTime}</strong><span>Approved without a fix</span></div>
        <div className="stat"><strong>{p.strikes}</strong><span>Strikes</span></div>
      </div>

      {hasBadges && (
        <>
          <h2 className="section-title">Milestones</h2>
          <Milestones p={p} earnedOnly />
        </>
      )}

      {link && <a className="btn secondary" href={link} target="_blank" rel="noreferrer">Open their {p.platform === 'tiktok' ? 'TikTok' : 'Instagram'} ↗</a>}

      <h2 className="section-title">Posts through On the House</h2>
      {posts.length === 0 ? (
        <p className="muted">No approved posts yet.</p>
      ) : (
        <div className="list">
          {posts.map((x) => (
            <a key={x.post_url} className="row" href={x.post_url} target="_blank" rel="noreferrer">
              <div className="row-main"><div className="row-title">{x.business_name}</div><div className="row-meta">{x.approved_at ? new Date(x.approved_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</div></div>
              <div className="row-meta">View ↗</div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
