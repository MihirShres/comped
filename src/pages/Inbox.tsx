import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, timeAgo, type Notice } from '../lib';
import { Empty, Header, Spinner } from '../ui';

export default function Inbox() {
  const [items, setItems] = useState<Notice[] | null>(null);

  useEffect(() => {
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(60).then(({ data }) => {
      setItems((data as Notice[]) ?? []);
      // Mark as read after showing which ones were new.
      if ((data ?? []).some((n) => !(n as Notice).read)) supabase.rpc('mark_notifications_read').then(() => {});
    });
  }, []);

  return (
    <div className="page">
      <Header title="Inbox" back />
      {items === null ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty title="Nothing yet" body="Bookings, approvals, messages and deadline reminders show up here." />
      ) : (
        <div className="list">
          {items.map((n) => {
            const inner = (
              <>
                <span className={'unread-dot' + (n.read ? ' read' : '')} aria-hidden="true" />
                <div className="row-main">
                  <div className="row-title">{n.title}{!n.read && <span className="sr-only"> (new)</span>}</div>
                  {n.body && <div className="row-meta wrap">{n.body}</div>}
                </div>
                <div className="row-meta">{timeAgo(n.created_at)}</div>
              </>
            );
            return n.link.startsWith('/') ? <Link key={n.id} to={n.link} className="row">{inner}</Link> : <div key={n.id} className="row">{inner}</div>;
          })}
        </div>
      )}
    </div>
  );
}
