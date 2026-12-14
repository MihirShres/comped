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
      <Header title="Check-ins" kicker="At the table" right={<Link to="/staff-guide" className="btn small secondary">Staff guide</Link>} />

      <h2 className="section-title tight">Creator check-ins</h2>
      <p className="muted small">Nothing to enter. A creator picks your offer and scans your QR card when they order, and their phone shows a green pass with the item that is on the house. Take that item off the bill. Each check-in is listed here.</p>
      {checkedIn === null ? null : checkedIn.length === 0 ? (
        <p className="small muted">No check-ins in the last 24 hours.</p>
      ) : (
        <div className="card list-card">
          {checkedIn.map((c) => (
            <Link className="row" key={c.id} to={`/visit/${c.id}`}>
              <Avatar handle={c.profiles?.handle} />
              <div className="row-main">
                <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                <div className="row-meta">Checked in {c.redeemed_at ? (timeAgo(c.redeemed_at) === 'now' ? 'just now' : timeAgo(c.redeemed_at) + ' ago') : ''} · on the house: {compText(c)}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
      <Link to="/table-card" className="btn secondary">Show or print your QR code</Link>

    </div>
  );
}
