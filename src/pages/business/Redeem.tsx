import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { compText, supabase, timeAgo, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Header } from '../../ui';
import { Avatar } from '../../components/business/shared';


export default function Redeem() {
  const { business } = useAuth();
  const [checkedIn, setCheckedIn] = useState<Claim[] | null>(null);

  const load = useCallback(() => {
    if (!business) return;
    // Creators who scanned the QR card in the last day.
    supabase.from('claims').select('*, profiles(*), offers(*)').eq('business_id', business.id)
      .gte('redeemed_at', new Date(Date.now() - 24 * 3600_000).toISOString()).order('redeemed_at', { ascending: false })
      .then(({ data }) => setCheckedIn((data as Claim[]) ?? []));
  }, [business]);
  useEffect(load, [load]);
  // Keep the list fresh while the tab is open at the register.
  useEffect(() => {
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="page">
      <Header title="Check-ins" />
      {checkedIn !== null && checkedIn.length > 0 ? (
        <div className="card list-card">
          {checkedIn.map((c) => (
            <Link className="row" key={c.id} to={`/visit/${c.id}`}>
              <Avatar handle={c.profiles?.handle} />
              <div className="row-main">
                <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                <div className="row-meta wrap">Take off: {compText(c)}</div>
              </div>
              <span className="row-meta">{c.redeemed_at ? (timeAgo(c.redeemed_at) === 'now' ? 'just now' : timeAgo(c.redeemed_at) + ' ago') : ''}</span>
            </Link>
          ))}
        </div>
      ) : checkedIn !== null && (
        <div className="biz-calm">
          <strong>Nothing to type</strong>
          <p>A creator scans your QR code when they order. Their phone shows a green pass with the item to take off the bill. They show up here once they scan.</p>
        </div>
      )}
      <Link to="/table-card" className="btn brand-btn">Show my QR code</Link>
      <Link className="link-btn" to="/staff-guide">Staff guide</Link>
    </div>
  );
}
