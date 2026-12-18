import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase, money, offerComp, offerReward, type Offer } from '../../lib';
import { DEMO } from '../../demo';
import { useAuth } from '../../auth';
import { BackChevron, Logo, Mark, Spinner } from '../../ui';
import {
  GRACE_DAYS, PLAN, YEARLY_SAVING, graceEnds, longDate, methodLabel, price, shortDate, trialDays, useMembership, walletName,
  type Method, type PayMode, type Plan,
} from '../../membership';

const Check = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

// Shown on every payment screen while billing is a preview or a Stripe test. Nothing is shown once billing is live.
export function PreviewTag({ mode = 'preview' }: { mode?: PayMode }) {
  if (mode === 'live' || mode === 'off') return null;
  if (mode === 'test') return <p className="mb-preview"><strong>Test mode.</strong> Stripe is connected with test keys, so no real money moves. On Stripe’s page use card 4242 4242 4242 4242, any future date and any code.</p>;
  return <p className="mb-preview"><strong>Preview.</strong> No card is charged and nothing is saved outside this phone.</p>;
}

// Bottom sheet. Closes on the backdrop, the Escape key, or the close button.
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  // Drawn at the top of the page so it sits over the tab bar.
  return createPortal(
    <div className="mb-backdrop" onClick={onClose}>
      <div ref={ref} className="mb-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="mb-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="mb-x" aria-label="Close" onClick={onClose}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// Stand-in for the payment company's checkout: the phone's wallet first, a card second.
// The card is a filled-in test card that can't be edited, so nobody types a real one into a preview.
function PaySheet({ title, lines, cta, onPaid, onClose }: {
  title: string; lines?: [string, string, boolean?][]; cta: string; onPaid: (m: Method) => void; onClose: () => void;
}) {
  const [card, setCard] = useState(false);
  const [busy, setBusy] = useState<Method | null>(null);
  const pay = (m: Method) => {
    if (busy) return;
    setBusy(m);
    window.setTimeout(() => onPaid(m), 900);
  };
  return (
    <Sheet title={title} onClose={busy ? () => {} : onClose}>
      {lines && (
        <div className="mb-lines">
          {lines.map(([label, value, total]) => (
            <div key={label} className={total ? 'total' : ''}><span>{label}</span><strong>{value}</strong></div>
          ))}
        </div>
      )}
      <button type="button" className="btn mb-wallet" disabled={!!busy} onClick={() => pay('wallet')}>
        {busy === 'wallet' ? <Spinner /> : <>Pay with <strong>{walletName()}</strong></>}
      </button>
      {!card ? (
        <button type="button" className="btn secondary" disabled={!!busy} onClick={() => setCard(true)}>Pay with a card</button>
      ) : (
        <div className="mb-card">
          <div className="mb-card-field wide"><span>Card number</span><strong>4242 4242 4242 4242</strong></div>
          <div className="mb-card-field"><span>Expires</span><strong>12 / 34</strong></div>
          <div className="mb-card-field"><span>Security code</span><strong>123</strong></div>
          <p className="small muted">A test card, filled in for the preview. In the real version you type your own here, or your phone fills it in.</p>
          <button type="button" className="btn dark" disabled={!!busy} onClick={() => pay('card')}>{busy === 'card' ? <Spinner /> : cta}</button>
        </div>
      )}
      <p className="mb-secure">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg>
        Preview only. No card is charged. The real version hands this step to a secure payment page.
      </p>
    </Sheet>
  );
}

export default function Membership() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const offerId = params.get('offer');
  const { profile } = useAuth();
  const mem = useMembership(profile?.id);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [plan, setPlan] = useState<Plan>('monthly');
  const [sheet, setSheet] = useState<'pay' | 'method' | 'cancel' | null>(null);
  const [justJoined, setJustJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const real = mem.real;
  const paid = params.get('paid') === '1';
  const [confirming, setConfirming] = useState(paid);

  // Runs one step with Stripe (checkout, billing page, cancel, keep) and shows a plain message if it fails.
  const run = async (step: () => Promise<void>, leaving = false) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await step(); if (leaving) return; } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  // Back from Stripe's checkout page: read the new membership from Stripe, then say "You're in".
  useEffect(() => {
    if (!paid || !real || !profile?.id) return;
    let off = false;
    mem.sync().catch(() => {}).finally(() => {
      if (off) return;
      setConfirming(false); setJustJoined(true);
      nav(offerId ? `/membership?offer=${offerId}` : '/membership', { replace: true });
    });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paid, real, profile?.id]);

  useEffect(() => {
    if (!offerId) return;
    supabase.from('offers').select('*, businesses(*)').eq('id', offerId).maybeSingle().then(({ data }) => setOffer((data as Offer) ?? null));
  }, [offerId]);

  if (!profile) return null;
  if (real && (mem.loading || (paid && confirming))) return <div className="page mb-page mb-done"><div className="mb-done-main"><Spinner /></div></div>;
  const m = mem.m;
  const st = mem.status;

  // ---------- Just paid ----------
  if (justJoined && m) {
    const b = offer?.businesses;
    // Sample places can't be claimed in the live app, so there is nothing to scan there.
    const toScan = offer && b && (!b.is_demo || DEMO);
    return (
      <div className="page mb-page mb-done">
        <div className="mb-done-main">
          <div className="mb-done-check"><Check /></div>
          <h1 className="display">You’re in</h1>
          <p className="muted">
            {st === 'free'
              ? <>Your first month is free. Nothing is charged until {longDate(m.renewsAt)}.</>
              : <>Your membership is active. It renews on {longDate(m.renewsAt)}.</>}
          </p>
        </div>
        <div className="stack">
          {toScan
            ? <button type="button" className="btn dark" onClick={() => nav(`/scan?offer=${offer.id}`, { replace: true })}>Scan the QR code now</button>
            : <button type="button" className="btn dark" onClick={() => nav(offer ? `/offer/${offer.id}` : '/', { replace: true })}>{offer ? 'Back to the offer' : 'Browse offers'}</button>}
          <button type="button" className="link-btn center-text" onClick={() => setJustJoined(false)}>See your membership</button>
          <PreviewTag mode={mem.mode} />
        </div>
      </div>
    );
  }

  // ---------- Not a member: the one screen that asks for money ----------
  if (st === 'none' || st === 'ended') {
    const free = mem.firstTime;
    // With Stripe connected there is one plan, monthly. The yearly price is still only a preview idea.
    const chosen: Plan = real ? 'monthly' : plan;
    const p = PLAN[chosen];
    const b = offer?.businesses;
    const reward = offer ? offerReward(offer, profile.tier) : null;
    const worth = offer ? offerComp(offer, profile.tier) : 0;
    const firstCharge = new Date();
    if (real) firstCharge.setDate(firstCharge.getDate() + trialDays()); else firstCharge.setMonth(firstCharge.getMonth() + 1);
    const remind = new Date(firstCharge.getTime() - 7 * 86400_000);
    return (
      <div className="page mb-page">
        <button type="button" className="link-btn back" onClick={() => nav(-1)}><BackChevron />Not now</button>
        <div className="mb-hero">
          <span className="mb-mark"><Mark size={34} /></span>
          <h1 className="display">{free ? 'Eat free. First month on us.' : 'Welcome back'}</h1>
          <p className="muted">One membership covers every offer you qualify for. No limit on free meals.</p>
        </div>

        {offer && b && (
          <div className="mb-offer">
            <Logo business={b} size={40} />
            <div>
              <strong>{reward?.item ?? `${money(worth)} of food`}</strong>
              <span>{money(worth)} at {b.name}</span>
            </div>
            <em>Free</em>
          </div>
        )}

        {real ? (
          <div className="mb-plans">
            <div className="mb-plan on">
              <span className="mb-plan-main"><strong>Membership</strong><span>Cancel any time</span></span>
              <span className="mb-plan-price"><strong>{price(p.cents)}</strong><span>a {p.per}</span></span>
            </div>
          </div>
        ) : (
        <div className="mb-plans" role="radiogroup" aria-label="Plan">
          {(['monthly', 'yearly'] as Plan[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={plan === k} className={'mb-plan' + (plan === k ? ' on' : '')} onClick={() => setPlan(k)}>
              <span className="mb-radio" aria-hidden="true" />
              <span className="mb-plan-main">
                <strong>{PLAN[k].name}{k === 'yearly' && <i>Save {YEARLY_SAVING}%</i>}</strong>
                <span>{k === 'yearly' ? `Works out to ${price(Math.round(PLAN.yearly.cents / 12))} a month` : 'Cancel any time'}</span>
              </span>
              <span className="mb-plan-price"><strong>{price(PLAN[k].cents)}</strong><span>a {PLAN[k].per}</span></span>
            </button>
          ))}
        </div>
        )}

        {free ? (
          <ol className="mb-steps">
            <li className="now"><strong>Today</strong><span>Free. Claim your first meal right away.</span></li>
            {!real && <li><strong>{shortDate(remind)}</strong><span>We email you a reminder.</span></li>}
            <li><strong>{shortDate(firstCharge)}</strong><span>First charge, {price(p.cents)}. Cancel before then and you pay nothing.</span></li>
          </ol>
        ) : (
          <ul className="mb-benefits">
            <li><Check /><span>Every offer for your follower count</span></li>
            <li><Check /><span>No limit on free meals</span></li>
            <li><Check /><span>Cancel in two taps, any time</span></li>
          </ul>
        )}

        <PreviewTag mode={mem.mode} />
        {error && <p className="note warn" role="alert">{error}</p>}

        <div className="sticky-cta mb-cta">
          <button type="button" className="btn brand-btn" disabled={busy} onClick={() => (real ? run(() => mem.checkout(chosen, offerId), true) : setSheet('pay'))}>
            {busy ? <Spinner /> : free ? 'Start my free month' : `Join for ${price(p.cents)} a ${p.per}`}
          </button>
          <p className="small muted">
            {real && 'You pay on Stripe’s secure page with a card, Apple Pay or Google Pay. '}
            {free ? `${price(0)} today, then ${price(p.cents)} a ${p.per} from ${shortDate(firstCharge)}.` : `${price(p.cents)} today.`} Renews every {p.per} until you cancel. Cancel any time in Profile, under Membership. <Link className="inline-link" to="/terms">Terms</Link>
          </p>
        </div>

        {sheet === 'pay' && (
          <PaySheet
            title={free ? 'Start your free month' : 'Join Shake On It'}
            lines={free
              ? [[`${p.name} membership`, `${price(p.cents)} a ${p.per}`], ['First month', 'Free'], ['Due today', '$0.00', true]]
              : [[`${p.name} membership`, `${price(p.cents)} a ${p.per}`], ['Due today', price(p.cents), true]]}
            cta={free ? 'Start my free month' : `Pay ${price(p.cents)}`}
            onClose={() => setSheet(null)}
            onPaid={(method) => { mem.start(plan, method); setSheet(null); setJustJoined(true); window.scrollTo(0, 0); }}
          />
        )}
      </div>
    );
  }

  // ---------- Member: everything about the membership on one screen ----------
  if (!m) return null;
  const p = PLAN[m.plan];
  const other: Plan = m.plan === 'monthly' ? 'yearly' : 'monthly';
  const pill = st === 'free' ? 'Free month' : st === 'active' ? 'Active' : st === 'ending' ? 'Ending' : 'Payment failed';
  return (
    <div className="page mb-page">
      <button type="button" className="link-btn back" onClick={() => nav('/profile')}><BackChevron />Profile</button>
      <header className="header"><div className="header-row"><h1>Membership</h1></div></header>

      {st === 'failed' && (
        <div className="note warn mb-alert" role="alert">
          <strong>Your payment didn’t go through.</strong>
          <span>Update how you pay by {shortDate(graceEnds(m))} to keep claiming offers. You can still claim until then.</span>
          <button type="button" className="btn dark" disabled={busy} onClick={() => (real ? run(mem.portal, true) : setSheet('method'))}>Update payment method</button>
        </div>
      )}
      {st === 'ending' && (
        <div className="note mb-alert">
          <strong>Your membership ends on {longDate(m.renewsAt)}.</strong>
          <span>You can claim offers until then. You won’t be charged again.</span>
          <button type="button" className="btn dark" disabled={busy} onClick={() => (real ? run(mem.resumeReal) : mem.resume())}>Keep my membership</button>
        </div>
      )}

      {error && <p className="note warn" role="alert">{error}</p>}

      <div className="mb-pass">
        <div className="mb-pass-top"><span className="mb-pass-brand"><Mark size={20} />Shake On It</span><span className={'mb-pill ' + st}>{pill}</span></div>
        <div className="mb-pass-name">{profile.full_name || 'Member'}</div>
        <div className="mb-pass-meta">Member since {new Date(m.startedAt).toLocaleDateString([], { month: 'long', year: 'numeric' })}</div>
      </div>

      <div className="card table">
        <div className="tr"><span>Plan</span><strong>{p.name} · {price(p.cents)} a {p.per}</strong></div>
        {st === 'ending'
          ? <div className="tr"><span>Ends</span><strong>{longDate(m.renewsAt)}</strong></div>
          : st === 'failed'
            ? <div className="tr"><span>Amount due</span><strong>{price(p.cents)}</strong></div>
            : <div className="tr"><span>{st === 'free' ? 'First charge' : 'Next charge'}</span><strong>{longDate(m.renewsAt)} · {price(p.cents)}</strong></div>}
        <div className="tr mb-tr-action"><span>Paid with</span><strong>{methodLabel(m)}</strong><button type="button" className="inline-link" disabled={busy} onClick={() => (real ? run(mem.portal, true) : setSheet('method'))}>Change</button></div>
      </div>

      {!real && st !== 'ending' && st !== 'failed' && (
        <button type="button" className="btn secondary" onClick={() => mem.switchPlan(other)}>
          {other === 'yearly' ? `Switch to yearly and save ${YEARLY_SAVING}%` : 'Switch to monthly'}
        </button>
      )}
      {!real && st !== 'ending' && st !== 'failed' && (
        <p className="small muted">{other === 'yearly' ? `Yearly is ${price(PLAN.yearly.cents)}, charged on ${shortDate(m.renewsAt)} in place of the monthly charge.` : `Monthly is ${price(PLAN.monthly.cents)}, starting on ${shortDate(m.renewsAt)}.`}</p>
      )}

      <h2 className="section-title">Receipts</h2>
      {real ? (
        <button type="button" className="btn secondary" disabled={busy} onClick={() => run(mem.portal, true)}>See receipts</button>
      ) : m.receipts.length === 0 ? (
        <p className="note">No charges yet. Your first one is on {longDate(m.renewsAt)}.</p>
      ) : (
        <div className="card table">
          {m.receipts.map((r) => (
            <div className="tr" key={r.at}><span>{longDate(r.at)} · {PLAN[r.plan].name}</span><strong>{price(r.cents)} paid</strong></div>
          ))}
        </div>
      )}

      {st !== 'ending' && <button type="button" className="link-btn danger" onClick={() => setSheet('cancel')}>Cancel membership</button>}

      {!real && <details className="mb-tools">
        <summary>Preview controls</summary>
        <div className="stack">
        <p className="small muted">For the founders, to see each state. These go away when real billing is connected.</p>
        <button type="button" className="btn secondary" onClick={mem.skipFreeMonth}>Jump to after the free month</button>
        <button type="button" className="btn secondary" onClick={mem.failCard}>Pretend the card failed</button>
        <button type="button" className="btn secondary" onClick={() => { mem.reset(); window.scrollTo(0, 0); }}>Start over as a non-member</button>
        </div>
      </details>}
      <PreviewTag mode={mem.mode} />

      {sheet === 'method' && (
        <PaySheet
          title={st === 'failed' ? `Pay ${price(p.cents)} another way` : 'Change how you pay'}
          cta={st === 'failed' ? `Pay ${price(p.cents)}` : 'Use this card'}
          onClose={() => setSheet(null)}
          onPaid={(method) => { mem.setMethod(method); setSheet(null); }}
        />
      )}
      {sheet === 'cancel' && (
        <Sheet title="Cancel membership?" onClose={() => setSheet(null)}>
          <p className="mb-sheet-body">You keep your membership until <strong>{longDate(m.renewsAt)}</strong> and can claim offers until then. You won’t be charged again.{st === 'free' ? ' Since you are in your free month, you pay nothing.' : ''}</p>
          <button type="button" className="btn danger-btn" disabled={busy} onClick={async () => { if (real) await run(mem.cancelReal); else mem.cancel(); setSheet(null); window.scrollTo(0, 0); }}>{busy ? <Spinner /> : 'Cancel membership'}</button>
          <button type="button" className="btn secondary" onClick={() => setSheet(null)}>Keep it</button>
        </Sheet>
      )}
    </div>
  );
}

// Profile: one row that says where the membership stands and opens it.
export function MembershipRow({ userId }: { userId: string }) {
  const { m, status } = useMembership(userId);
  const line = !m || status === 'none' ? 'First month free, then $9.99 a month'
    : status === 'free' ? `Free month · first charge ${shortDate(m.renewsAt)}`
    : status === 'active' ? `${PLAN[m.plan].name} · next charge ${shortDate(m.renewsAt)}`
    : status === 'ending' ? `Ends ${shortDate(m.renewsAt)}`
    : status === 'failed' ? 'Payment failed. Update how you pay'
    : 'Ended. Join again any time';
  return (
    <Link to="/membership" className={'mb-row' + (status === 'failed' ? ' warn' : !m || status === 'none' || status === 'ended' ? ' join' : '')}>
      <span className="mb-row-mark"><Mark size={22} /></span>
      <span className="mb-row-main"><strong>Membership</strong><span>{line}</span></span>
      <span className="mb-row-go" aria-hidden="true">{!m || status === 'ended' ? 'Join' : 'Manage'}</span>
    </Link>
  );
}

// Discover: a green bar to join, shown until the creator is a member.
// Founders (admin) always see it, so they can test it even after a pretend join.
export function JoinBar({ userId, always = false }: { userId: string; always?: boolean }) {
  const { m, status } = useMembership(userId);
  const member = !!m && status !== 'none' && status !== 'ended';
  if (member && !always) return null;
  return (
    <Link to="/membership" className="mb-row join mb-join">
      <span className="mb-row-mark"><Mark size={22} /></span>
      <span className="mb-row-main">
        <strong>{member ? 'You’re a member' : status === 'ended' ? 'Join again' : 'Become a member'}</strong>
        <span>{member && m ? (status === 'free' ? `Free month · first charge ${shortDate(m.renewsAt)}` : status === 'failed' ? 'Payment failed' : `Next charge ${shortDate(m.renewsAt)}`) : 'First month free, then $9.99 a month'}</span>
      </span>
      <span className="mb-row-go" aria-hidden="true">{member ? 'Manage' : 'Join'}</span>
    </Link>
  );
}

// Discover: shown only while a payment has failed.
export function PaymentBanner({ userId }: { userId: string }) {
  const { m, status } = useMembership(userId);
  if (!m || status !== 'failed') return null;
  return (
    <Link to="/membership" className="note warn mb-banner">
      <span><strong>Your payment didn’t go through.</strong> Update it by {shortDate(graceEnds(m))} to keep claiming. That is {GRACE_DAYS} days from the failed charge.</span>
      <span className="mb-row-go" aria-hidden="true">Fix</span>
    </Link>
  );
}
