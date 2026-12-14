import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, visitWhen, postDeadline, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Empty, ErrorNote, Header, Spinner, StatusPill, Thumb } from '../../ui';
import { nextAction, useNow } from '../../components/creator/shared';

type TabKey = 'upcoming' | 'post' | 'review' | 'past';

const TABS: { key: TabKey; label: string; empty: string }[] = [
  { key: 'upcoming', label: 'Active claims', empty: 'No active claims.' },
  { key: 'post', label: 'To post', empty: 'Nothing to post. After a visit, your post shows here with its deadline.' },
  { key: 'review', label: 'In review', empty: 'No posts waiting on a restaurant.' },
  { key: 'past', label: 'Past', empty: 'Finished visits show here.' },
];

const tabOf = (c: Claim): TabKey =>
  c.status === 'booked' ? 'upcoming' : c.status === 'redeemed' || c.status === 'changes_requested' ? 'post' : c.status === 'submitted' ? 'review' : 'past';

const time = (iso: string) => new Date(iso).getTime();

export default function Visits() {
  const { profile } = useAuth();
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<TabKey | null>(null);
  const now = useNow();

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('claims')
      .select('*, offers(*), businesses(*)')
      .eq('creator_id', profile.id)
      .order('visit_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setClaims((data as Claim[]) ?? []);
      });
  }, [profile]);

  const groups: Record<TabKey, Claim[]> = { upcoming: [], post: [], review: [], past: [] };
  (claims ?? []).forEach((c) => groups[tabOf(c)].push(c));
  // Soonest first where something is coming up; most recent first for the rest.
  groups.upcoming.sort((a, b) => time(a.visit_at) - time(b.visit_at));
  groups.post.sort((a, b) => (postDeadline(a)?.getTime() ?? Infinity) - (postDeadline(b)?.getTime() ?? Infinity));

  // Open on the tab that needs attention first, until the creator picks one.
  const tab: TabKey = picked ?? (groups.post.length ? 'post' : groups.upcoming.length ? 'upcoming' : groups.review.length ? 'review' : 'past');
  const list = groups[tab];
  const current = TABS.find((t) => t.key === tab)!;
  // Offers are claimed at the restaurant now, so the held-claims tab only shows if an old one is still open.
  const tabs = TABS.filter((t) => t.key !== 'upcoming' || groups.upcoming.length > 0);

  return (
    <div className="page">
      <Header title="Visits" />
      <ErrorNote msg={error} />
      {claims === null ? (
        <Spinner />
      ) : claims.length === 0 ? (
        <Empty title="No visits yet" body="Scan a restaurant's QR code from one of its offers and the visit shows up here." action={<Link className="btn secondary inline" to="/">Browse offers</Link>} />
      ) : (
        <>
          <div className="tabs-line cr-tabs" role="tablist" aria-label="Visits by stage">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" id={'visits-tab-' + t.key} aria-selected={tab === t.key} aria-controls="visits-panel" className={tab === t.key ? 'on' : ''} onClick={() => setPicked(t.key)}>
                {t.label} <span className="cr-count" aria-label={`${groups[t.key].length} visits`}>{groups[t.key].length}</span>
              </button>
            ))}
          </div>
          <div id="visits-panel" role="tabpanel" aria-labelledby={'visits-tab-' + tab}>
            {list.length === 0 ? (
              <p className="muted cr-tab-empty">{current.empty}</p>
            ) : (
              <div className="list">{list.map((c) => <VisitRow key={c.id} c={c} now={now} />)}</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function VisitRow({ c, now }: { c: Claim; now: number }) {
  const urgent = c.status === 'redeemed' || c.status === 'changes_requested';
  return (
    <Link to={`/visits/${c.id}`} className="row">
      {c.businesses && <Thumb business={c.businesses} size={52} />}
      <div className="row-main">
        <div className="row-title">{c.businesses?.name}</div>
        <div className="row-meta">{visitWhen(c)} · {c.comp_item || money(c.comp_cents)}</div>
        <div className={'cr-action' + (urgent ? ' urgent' : '')}>{nextAction(c, now)}</div>
      </div>
      <StatusPill status={c.status} />
    </Link>
  );
}
