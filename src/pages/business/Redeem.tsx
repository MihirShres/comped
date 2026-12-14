import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { compText, supabase, money2, errMsg, timeAgo, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header } from '../../ui';
import { cleanMoneyInput, parseCents } from '../../components/business/shared';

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
  const [mode, setMode] = useState<'visit' | 'promo'>('visit');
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
      <Header title="Redeem" />
      <div className="segmented" role="radiogroup" aria-label="What are you entering">
        <button type="button" role="radio" aria-checked={mode === 'visit'} className={mode === 'visit' ? 'on' : ''} onClick={() => setMode('visit')}>Creator’s meal</button>
        <button type="button" role="radio" aria-checked={mode === 'promo'} className={mode === 'promo' ? 'on' : ''} onClick={() => setMode('promo')}>Customer’s code</button>
      </div>

      {mode === 'visit' && (done ? (
        <div className="biz-result" role="status">
          <div className="biz-result-label">Visit redeemed{done.handle ? ` for @${done.handle}` : ''}</div>
          <div className="biz-takeoff">Take {money2(done.covered)} off</div>
          <p>The guest pays {money2(done.bill - done.covered)}, plus tip and any alcohol.</p>
          <button type="button" className="btn" onClick={another}>Done</button>
        </div>
      ) : (
        <form className="form" onSubmit={redeem} noValidate>
          <label className="field"><span>The creator’s 6-character code</span>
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
          {code.length === 6 && (
            <p id="code-help" className={'small biz-help ' + (match ? 'biz-ok' : 'muted')} aria-live="polite">
              {match
                ? `@${match.profiles?.handle ?? 'creator'} gets ${compText(match)}.`
                : 'No open code matches. Check each character. O and 0, or I and 1, are easy to mix up.'}
            </p>
          )}
          <label className="field"><span>Bill before tip</span>
            <span className="biz-money">
              <span aria-hidden="true">$</span>
              <input
                inputMode="decimal" value={bill} placeholder="0.00" autoComplete="off" enterKeyHint="done"
                onChange={(e) => setBill(cleanMoneyInput(e.target.value))}
                onBlur={() => { const c = parseCents(bill); if (c != null) setBill((c / 100).toFixed(2)); }}
              />
            </span>
          </label>
          {previewOff != null && billCents != null && (
            <div className="biz-preview ready" aria-live="polite">
              <strong>Take {money2(previewOff)} off.</strong>
              <span>Guest pays {money2(billCents - previewOff)} plus tip.</span>
            </div>
          )}
          <ErrorNote msg={error} />
          <button className="btn brand-btn" disabled={busy}>{busy ? 'Checking…' : 'Redeem'}</button>
        </form>
      ))}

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
                    <div className="row-meta">{timeAgo(r.created_at) === 'now' ? 'Just now' : timeAgo(r.created_at) + ' ago'}</div>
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
