import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

// First-time tour: a short, skippable walk through the tab bar.
// Shown once per account on this device. Replay from Profile, Settings or Account with startTour().

type Step = { route: string; target?: string; title: string; body: string };

const CREATOR: Step[] = [
  { route: '/', target: 'tab-discover', title: 'Find a free meal', body: 'Browse restaurants near you and claim a free meal. A claim is good for 7 days. No booking, just walk in.' },
  { route: '/visits', target: 'tab-visits', title: 'Your visits', body: 'Your claims live here. When you order, scan the restaurant’s On the House QR code and show staff the pass on your phone. After the meal you have 48 hours to post, then paste the link on the visit.' },
  { route: '/wallet', target: 'tab-wallet', title: 'My free meals', body: 'A record of every free meal you got through On the House, by month.' },
  { route: '/profile', target: 'tab-profile', title: 'Your profile', body: 'Your tier, rating and follower code. Put the code in your posts. Each paying customer who gives it to staff counts as a customer you sent.' },
  { route: '/profile', target: 'bell', title: 'Notifications', body: 'New messages, approvals and reminders show up here.' },
];

const BUSINESS: Step[] = [
  { route: '/', target: 'tab-home', title: 'Home', body: 'Today at a glance: who is coming in, active claims, your budget and how many customers creators sent.' },
  { route: '/offers', target: 'tab-offers', title: 'Offers', body: 'Make an offer so creators can claim a free meal. You pick the post type, what each follower level gets, the days and how many spots.' },
  { route: '/redeem', target: 'tab-redeem', title: 'Redeem', body: 'Creators check themselves in by scanning your QR card and show staff a green pass, so there is nothing to enter. This tab lists who checked in. Log follower codes here when a customer says a creator sent them.' },
  { route: '/reviews', target: 'tab-posts', title: 'Posts', body: 'Approve each post or ask for one fix. If you do nothing, it’s approved after 72 hours.' },
  { route: '/', target: 'settings', title: 'Settings', body: 'Your listing, hours, photos, table card and staff guide.' },
];

const ADMIN: Step = { route: '/admin', target: 'tab-admin', title: 'Admin', body: 'Only On the House admins see this tab. Overview, reports, leads and announcements.' };

const EVENT = 'comped-tour-start';

export function startTour() {
  window.dispatchEvent(new Event(EVENT));
}

function seenKey(userId: string) {
  return 'comped-tour-seen-' + userId;
}

type Rect = { top: number; left: number; width: number; height: number };

export function Tour({ role, userId, admin }: { role: 'creator' | 'business'; userId: string; admin: boolean }) {
  const nav = useNavigate();
  const steps = [...(role === 'creator' ? CREATOR : BUSINESS), ...(admin ? [ADMIN] : [])];
  const replayFrom = role === 'creator' ? 'Profile' : 'Settings';
  // -1 = welcome card, null = closed
  const [step, setStep] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let seen = true;
    try { seen = !!localStorage.getItem(seenKey(userId)); } catch { /* storage blocked: don't nag */ }
    const t = seen ? undefined : window.setTimeout(() => setStep(-1), 600);
    const open = () => { setRect(null); setStep(0); };
    window.addEventListener(EVENT, open);
    return () => { window.removeEventListener(EVENT, open); if (t) window.clearTimeout(t); };
  }, [userId]);

  const close = useCallback(() => {
    try { localStorage.setItem(seenKey(userId), '1'); } catch { /* ignore */ }
    setStep(null);
    setRect(null);
  }, [userId]);

  const go = useCallback((i: number) => {
    if (i >= steps.length) { close(); return; }
    setRect(null);
    setStep(i);
  }, [steps.length, close]);

  // Find the highlighted element after the page renders, and follow it on resize or scroll.
  const current = step !== null && step >= 0 ? steps[step] : undefined;
  useEffect(() => {
    if (current) nav(current.route);
  }, [current, nav]);
  useLayoutEffect(() => {
    if (!current?.target) return;
    let tries = 0;
    let raf = 0;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${current.target}"]`);
      if (!el) {
        if (tries++ < 40) raf = requestAnimationFrame(measure);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) {
        el.scrollIntoView({ block: 'center' });
        raf = requestAnimationFrame(measure);
        return;
      }
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    measure();
    const again = () => { tries = 0; measure(); };
    window.addEventListener('resize', again);
    window.addEventListener('scroll', again, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', again); window.removeEventListener('scroll', again, true); };
  }, [current]);

  useEffect(() => {
    if (step === null) return;
    cardRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight' && step >= 0) go(step + 1);
      if (e.key === 'ArrowLeft' && step > 0) go(step - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, rect, go, close]);

  if (step === null) return null;

  if (step === -1) {
    return (
      <div className="tour-layer">
        <div className="tour-dim" />
        <div ref={cardRef} tabIndex={-1} className="tour-card tour-welcome" role="dialog" aria-modal="true" aria-labelledby="tour-title">
          <div className="tour-kicker">Welcome to On the House</div>
          <h2 id="tour-title">Want a quick look around?</h2>
          <p>{steps.length} short tips on where things are. About 30 seconds. You can replay it anytime from {replayFrom}.</p>
          <div className="tour-actions">
            <button type="button" className="btn secondary" onClick={close}>Skip</button>
            <button type="button" className="btn primary" onClick={() => go(0)}>Show me around</button>
          </div>
        </div>
      </div>
    );
  }

  const last = step === steps.length - 1;
  const pad = 6;
  const vh = window.innerHeight;
  // Put the card on the side of the highlight with more room.
  const below = rect ? rect.top + rect.height / 2 < vh / 2 : false;
  const cardPos: React.CSSProperties = !rect
    ? { top: '50%', transform: 'translate(-50%, -50%)' }
    : below
      ? { top: rect.top + rect.height + pad + 12 }
      : { bottom: vh - rect.top + pad + 12 };

  return (
    <div className="tour-layer">
      {rect ? (
        <div
          key={step}
          className="tour-spot"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
        />
      ) : (
        <div className="tour-dim" />
      )}
      <div ref={cardRef} tabIndex={-1} className="tour-card" style={cardPos} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body">
        <div className="tour-top">
          <span className="tour-kicker">{step + 1} of {steps.length}</span>
          <button type="button" className="link-btn tour-skip" onClick={close}>{last ? 'Close' : 'Skip tour'}</button>
        </div>
        <h2 id="tour-title">{current!.title}</h2>
        <p id="tour-body">{current!.body}</p>
        {last && <p className="tour-hint">Replay this anytime from {replayFrom}.</p>}
        <div className="tour-dots" aria-hidden="true">
          {steps.map((_, i) => <span key={i} className={i === step ? 'on' : ''} />)}
        </div>
        <div className="tour-actions">
          {step > 0 && <button type="button" className="btn secondary" onClick={() => go(step - 1)}>Back</button>}
          <button type="button" className="btn primary" onClick={() => go(step + 1)}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
