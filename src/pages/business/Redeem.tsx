import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { compText, supabase, errMsg, timeAgo, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header } from '../../ui';
import { Avatar } from '../../components/business/shared';

interface Redemption { id: string; creator_id: string; created_at: string; profiles?: { handle: string | null } | null }

const ago = (iso: string) => (timeAgo(iso) === 'now' ? 'just now' : timeAgo(iso) + ' ago');

export default function Redeem() {
  const { business } = useAuth();
  const [mode, setMode] = useState<'visit' | 'promo'>('visit');
  const [checkedIn, setCheckedIn] = useState<Claim[] | null>(null);
  const [recent, setRecent] = useState<Redemption[] | null>(null);
  const [promo, setPromo] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoErr, setPromoErr] = useState<string | null>(null);
  const [promoOk, setPromoOk] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!business) return;
    // Creators who scanned the QR code in the last day.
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
      <Header title="Redeem" />
      <div className="segmented" role="radiogroup" aria-label="What are you doing">
        <button type="button" role="radio" aria-checked={mode === 'visit'} className={mode === 'visit' ? 'on' : ''} onClick={() => setMode('visit')}>Creator check-ins</button>
        <button type="button" role="radio" aria-checked={mode === 'promo'} className={mode === 'promo' ? 'on' : ''} onClick={() => setMode('promo')}>Customer’s code</button>
      </div>

      {mode === 'visit' && (
        <>
          {checkedIn !== null && checkedIn.length > 0 ? (
            <div className="card list-card">
              {checkedIn.map((c) => (
                <Link className="row" key={c.id} to={`/visit/${c.id}`}>
                  <Avatar handle={c.profiles?.handle} />
                  <div className="row-main">
                    <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                    <div className="row-meta wrap">Take off: {compText(c)}</div>
                  </div>
                  <span className="row-meta">{c.redeemed_at ? ago(c.redeemed_at) : ''}</span>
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
        </>
      )}

      {mode === 'promo' && (
        <>
          <form className="form" onSubmit={logPromo}>
            <label className="field"><span>The code a customer says a creator gave them</span>
              <input className="biz-promo" value={promo} onChange={(e) => setPromo(e.target.value.toUpperCase().replace(/\s/g, '').slice(0, 12))} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} required placeholder="MIA10" />
            </label>
            <ErrorNote msg={promoErr} />
            {promoOk && <p className="note good" role="status">{promoOk}</p>}
            <button className="btn brand-btn" disabled={promoBusy}>{promoBusy ? 'Saving…' : 'Count this customer'}</button>
          </form>
          <p className="small muted">This is how you see which creators bring in customers.</p>
          {recent !== null && recent.length > 0 && (
            <details className="biz-fold plain">
              <summary>Recent codes ({recent.length})</summary>
              <div className="biz-fold-body">
                {recent.map((r) => (
                  <div className="row biz-row-slim" key={r.id}>
                    <div className="row-main"><div className="row-title">@{r.profiles?.handle ?? 'creator'}</div></div>
                    <div className="row-meta">{ago(r.created_at)}</div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}

      <Link className="link-btn" to="/staff-guide">Staff guide</Link>
    </div>
  );
}
