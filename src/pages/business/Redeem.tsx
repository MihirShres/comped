import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money2, errMsg, timeAgo, type Claim, expiresLabel, comingToday } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header } from '../../ui';
import { Avatar, cleanMoneyInput, parseCents } from '../../components/business/shared';

interface Redemption { id: string; creator_id: string; created_at: string; profiles?: { handle: string | null } | null }
interface Done { bill: number; covered: number; handle: string | null }

const cleanCode = (v: string, max: number) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, max);

export default function Redeem() {
  const { business } = useAuth();
  const [code, setCode] = useState('');
  const [bill, setBill] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [booked, setBooked] = useState<Claim[]>([]);
  const [recent, setRecent] = useState<Redemption[] | null>(null);
  const [promo, setPromo] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoErr, setPromoErr] = useState<string | null>(null);
  const [promoOk, setPromoOk] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    if (!business) return;
    // All booked visits: today's are listed below, and the typed code is matched against them for the preview.
    supabase.from('claims').select('*, profiles(*), offers(*)').eq('business_id', business.id).eq('status', 'booked').order('visit_at')
      .then(({ data }) => setBooked((data as Claim[]) ?? []));
    supabase.from('code_redemptions').select('id, creator_id, created_at, profiles(handle)').eq('business_id', business.id)
      .order('created_at', { ascending: false }).limit(10)
      .then(({ data }) => setRecent((data as unknown as Redemption[]) ?? []));
  }, [business]);
  useEffect(load, [load]);

  const billCents = parseCents(bill);
  const match = code.length === 6 ? booked.find((c) => c.code?.toUpperCase() === code) ?? null : null;
  const previewOff = match && billCents != null ? Math.min(billCents, match.comp_cents) : null;
  const today = booked.filter((c) => comingToday(c));
  const others = booked.filter((c) => !comingToday(c));

  async function redeem(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const cents = parseCents(bill);
    if (code.trim().length < 6) return setError('Enter the 6-character visit code the creator shows you.');
    if (cents == null) return setError('Enter the bill total before tip.');
    setBusy(true);
    const handle = match?.profiles?.handle ?? null;
    const { data, error } = await supabase.rpc('redeem_claim', { p_code: code.trim(), p_bill_cents: cents });
    setBusy(false);
    if (error) return setError(errMsg(error));
    const row = data as Claim | null;
    const billed = row?.bill_cents ?? cents;
    const comp = row?.comp_cents ?? match?.comp_cents ?? 0;
    setDone({ bill: billed, covered: Math.min(billed, comp), handle });
    setCode('');
    setBill('');
    load();
  }

  function another() {
    setDone(null);
    setError(null);
    setTimeout(() => codeRef.current?.focus(), 0);
  }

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

      <h2 className="section-title tight">A creator's visit</h2>
      {done ? (
        <div className="card pad biz-done" role="status">
          <div className="biz-done-head">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#1E4D3B" /><path d="m7 12.4 3.3 3.3L17 8.8" fill="none" stroke="#FFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <strong>Visit redeemed{done.handle ? ` for @${done.handle}` : ''}</strong>
          </div>
          <div className="biz-takeoff">Take {money2(done.covered)} off</div>
          <div className="table">
            <div className="tr"><span>Bill before tip</span><strong>{money2(done.bill)}</strong></div>
            <div className="tr"><span>Comped</span><strong className="brand">−{money2(done.covered)}</strong></div>
            <div className="tr total"><span>Guest pays</span><strong>{money2(done.bill - done.covered)} plus tip</strong></div>
          </div>
          <div>
            <div className="biz-label">At the register</div>
            <ol className="rules tight">
              <li>Apply a {money2(done.covered)} discount or comp to the check.</li>
              <li>Charge the guest {money2(done.bill - done.covered)}. Alcohol and tip are theirs to pay.</li>
              <li>Nothing else to do. The creator now has 48 hours to post.</li>
            </ol>
          </div>
          <button type="button" className="btn dark" onClick={another}>Redeem another</button>
        </div>
      ) : (
        <>
          <p className="muted small">Ask the creator to show their 6-character visit code, then enter the bill total before tip. Alcohol isn't covered.</p>
          <form className="form" onSubmit={redeem} noValidate>
            <label className="field"><span>Visit code</span>
              <input
                ref={codeRef}
                className="code-input biz-code"
                value={code}
                onChange={(e) => setCode(cleanCode(e.target.value, 6))}
                onPaste={(e) => { e.preventDefault(); setCode(cleanCode(e.clipboardData.getData('text'), 6)); }}
                autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="next"
                aria-describedby="code-help" placeholder="A1B2C3"
              />
            </label>
            <p id="code-help" className="small muted biz-help" aria-live="polite">
              {match
                ? `Matches @${match.profiles?.handle ?? 'creator'}. ${expiresLabel(match.visit_at)}. Comp up to ${money2(match.comp_cents)}.`
                : code.length === 6
                  ? 'No active code matches this. Check each character with the creator. O and 0, or I and 1, are easy to mix up.'
                  : 'Letters and numbers only. Capitals and spaces are handled for you.'}
            </p>
            <label className="field"><span>Bill total before tip</span>
              <span className="biz-money">
                <span aria-hidden="true">$</span>
                <input
                  inputMode="decimal" value={bill} placeholder="0.00" autoComplete="off" enterKeyHint="done"
                  onChange={(e) => setBill(cleanMoneyInput(e.target.value))}
                  onBlur={() => { const c = parseCents(bill); if (c != null) setBill((c / 100).toFixed(2)); }}
                />
              </span>
            </label>
            <div className={'biz-preview' + (previewOff != null ? ' ready' : '')} aria-live="polite">
              {previewOff != null && billCents != null ? (
                <>
                  <strong>Take {money2(previewOff)} off.</strong>
                  <span>Guest pays {money2(billCents - previewOff)} plus tip.</span>
                </>
              ) : (
                <span className="muted">{match ? 'Enter the bill to see what to take off.' : 'Enter the code and the bill to see what to take off.'}</span>
              )}
            </div>
            <ErrorNote msg={error} />
            <button className="btn dark" disabled={busy}>{busy ? 'Checking…' : 'Redeem visit'}</button>
          </form>
        </>
      )}

      <h2 className="section-title">Who might come in</h2>
      {today.length === 0 ? (
        <p className="small muted">{others.length === 0 ? 'No creators have an active code right now.' : `Nobody has said they’re coming today. ${others.length} creator${others.length === 1 ? ' has' : 's have'} an active code and can walk in any open day.`}</p>
      ) : (
        <>
          <div className="card list-card">
            {today.map((c) => (
              <div className="row" key={c.id}>
                <Avatar handle={c.profiles?.handle} />
                <div className="row-main">
                  <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                  <div className="row-meta">Coming today{c.coming_note ? ` · ${c.coming_note}` : ''} · comp up to {money2(c.comp_cents)}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="small muted">The code isn't shown here on purpose. The creator shows it to you from their phone.</p>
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
