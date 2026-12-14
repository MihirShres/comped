import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { compText, supabase, errMsg, timeAgo, type Claim, comingToday } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header } from '../../ui';
import { Avatar } from '../../components/business/shared';

interface Redemption { id: string; creator_id: string; created_at: string; profiles?: { handle: string | null } | null }

export default function Redeem() {
  const { business } = useAuth();
  const [booked, setBooked] = useState<Claim[]>([]);
  const [checkedIn, setCheckedIn] = useState<Claim[] | null>(null);
  const [recent, setRecent] = useState<Redemption[] | null>(null);
  const [promo, setPromo] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoErr, setPromoErr] = useState<string | null>(null);
  const [promoOk, setPromoOk] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!business) return;
    supabase.from('claims').select('*, profiles(*), offers(*)').eq('business_id', business.id).eq('status', 'booked').order('visit_at')
      .then(({ data }) => setBooked((data as Claim[]) ?? []));
    // Creators who scanned the QR card in the last day.
    supabase.from('claims').select('*, profiles(*), offers(*)').eq('business_id', business.id)
      .gte('redeemed_at', new Date(Date.now() - 24 * 3600_000).toISOString()).order('redeemed_at', { ascending: false })
      .then(({ data }) => setCheckedIn((data as Claim[]) ?? []));
    supabase.from('code_redemptions').select('id, creator_id, created_at, profiles(handle)').eq('business_id', business.id)
      .order('created_at', { ascending: false }).limit(10)
      .then(({ data }) => setRecent((data as unknown as Redemption[]) ?? []));
  }, [business]);
  useEffect(load, [load]);
  // Keep the list fresh while the tab is open at the register.
  useEffect(() => {
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const today = booked.filter((c) => comingToday(c));
  const others = booked.filter((c) => !comingToday(c));

  async function logPromo(e: FormEvent) {
    e.preventDefault();
    setPromoErr(null);
    setPromoOk(null);
    if (!promo.trim()) return;
    setPromoBusy(true);
    const { data, error } = await supabase.rpc('log_follower_code', { p_code: promo.trim() });
    setPromoBusy(false);
    if (error) return setPromoErr(errMsg(error));
    setPromoOk(`Logged. Sent by @${data as string}.${business?.follower_perk ? ' Give the perk: ' + business.follower_perk : ''}`);
    setPromo('');
    load();
  }

  return (
    <div className="page">
      <Header title="Redeem" kicker="At the table" right={<Link to="/staff-guide" className="btn small secondary">Staff guide</Link>} />

      <h2 className="section-title tight">Creator check-ins</h2>
      <p className="muted small">Nothing to enter. A creator scans your QR card when they order, and their phone shows a green pass with the item that is on the house. Take that item off the bill. Each check-in is listed here.</p>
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

      <h2 className="section-title">Who might come in</h2>
      {today.length === 0 ? (
        <p className="small muted">{others.length === 0 ? 'No creators have an active claim right now.' : `Nobody has said they’re coming today. ${others.length} creator${others.length === 1 ? ' has' : 's have'} an active claim and can walk in any open day.`}</p>
      ) : (
        <>
          <div className="card list-card">
            {today.map((c) => (
              <div className="row" key={c.id}>
                <Avatar handle={c.profiles?.handle} />
                <div className="row-main">
                  <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                  <div className="row-meta">Coming today{c.coming_note ? ` · ${c.coming_note}` : ''} · on the house: {compText(c)}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">A follower's code</h2>
      <p className="muted small">When a customer says a creator sent them and gives a code (like MIA10), log it here. This is how you see which creators bring in customers.</p>
      <form className="form" onSubmit={logPromo}>
        <label className="field"><span>Follower code</span>
          <input className="biz-promo" value={promo} onChange={(e) => setPromo(e.target.value.toUpperCase().replace(/\s/g, '').slice(0, 12))} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} required placeholder="MIA10" />
        </label>
        <ErrorNote msg={promoErr} />
        {promoOk && <p className="note good" role="status">{promoOk}</p>}
        <button className="btn secondary" disabled={promoBusy}>{promoBusy ? 'Logging…' : 'Log customer'}</button>
      </form>

      <h2 className="section-title">Recent follower codes</h2>
      {recent === null ? null : recent.length === 0 ? (
        <p className="small muted">None logged yet. Each code you log shows up here and in your results.</p>
      ) : (
        <div className="card list-card">
          {recent.map((r) => (
            <div className="row biz-row-slim" key={r.id}>
              <div className="row-main"><div className="row-title">@{r.profiles?.handle ?? 'creator'}</div></div>
              <div className="row-meta">{timeAgo(r.created_at) === 'now' ? 'Just now' : timeAgo(r.created_at) + ' ago'}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
