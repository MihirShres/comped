import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { supabase, timeAgo, type Notice } from '../lib';
import { Empty, Header, SkeletonList } from '../ui';

type Kind = 'message' | 'approval' | 'strike' | 'booking' | 'default';

// The notification's title decides its icon. Strikes are checked first so "No post: strike added" never shows a tick.
function kindOf(title: string): Kind {
  const t = title.toLowerCase();
  if (/strike|suspend|removed|no[- ]show|no post|missed/.test(t)) return 'strike';
  if (/message/.test(t)) return 'message';
  if (/approv/.test(t)) return 'approval';
  if (/book|visit|claim|cancel|invit/.test(t)) return 'booking';
  return 'default';
}

const svg = (children: ReactNode) => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);

const ICON: Record<Kind, ReactNode> = {
  message: svg(<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5z" />),
  approval: svg(<><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.7 2.7L16 9.5" /></>),
  strike: svg(<><path d="M12 4 2.8 19.5h18.4z" /><path d="M12 10v4.5" /><path d="M12 17h.01" /></>),
  booking: svg(<><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10.5h17" /></>),
  default: svg(<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>),
};

export default function Inbox() {
  const [items, setItems] = useState<Notice[] | null>(null);

  useEffect(() => {
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(60).then(({ data }) => {
      setItems((data as Notice[]) ?? []);
      // Mark as read after showing which ones were new.
      if ((data ?? []).some((n) => !(n as Notice).read)) supabase.rpc('mark_notifications_read').then(() => {});
    });
  }, []);

  const todayKey = new Date().toDateString();
  const groups = [
    { label: 'Today', list: (items ?? []).filter((n) => new Date(n.created_at).toDateString() === todayKey) },
    { label: 'Earlier', list: (items ?? []).filter((n) => new Date(n.created_at).toDateString() !== todayKey) },
  ].filter((g) => g.list.length > 0);

  return (
    <div className="page">
      <Header title="Inbox" back />
      {items === null ? (
        <SkeletonList rows={5} label="Loading notifications" />
      ) : items.length === 0 ? (
        <Empty title="Nothing yet" body="Bookings, approvals, messages and deadline reminders show up here." icon={ICON.default} />
      ) : (
        groups.map((g) => (
          <section key={g.label} className="stack" aria-label={g.label}>
            <h2 className="list-label">{g.label}</h2>
            <div className="list">
              {g.list.map((n) => {
                const kind = kindOf(n.title);
                const cls = 'row notice-row' + (n.read ? ' is-read' : '');
                const inner = (
                  <>
                    <span className={'notice-icon ' + kind} aria-hidden="true">{ICON[kind]}</span>
                    <div className="row-main">
                      <div className="row-title">{n.title}{!n.read && <span className="sr-only"> (new)</span>}</div>
                      {n.body && <div className="row-meta wrap">{n.body}</div>}
                    </div>
                    <div className="notice-side">
                      <span>{timeAgo(n.created_at)}</span>
                      <span className={'unread-dot' + (n.read ? ' read' : '')} aria-hidden="true" />
                    </div>
                  </>
                );
                return n.link.startsWith('/') ? <Link key={n.id} to={n.link} className={cls}>{inner}</Link> : <div key={n.id} className={cls}>{inner}</div>;
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
