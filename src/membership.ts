import { useEffect, useState } from 'react';
import { DEMO } from './demo';

// PAYMENT PREVIEW. Nothing in this file charges anyone or talks to a payment company.
// It keeps a pretend membership in this browser only, so the founders can walk through the
// screens before real billing (Stripe) is connected. It is off for everyone unless the app
// is opened once with ?pay=preview (turn it off again with ?pay=off).

const FLAG = 'soi-pay-preview';

export function readPreviewFlagFromUrl() {
  try {
    const v = new URLSearchParams(window.location.search).get('pay');
    if (v === 'preview') localStorage.setItem(FLAG, '1');
    if (v === 'off') localStorage.removeItem(FLAG);
  } catch { /* storage unavailable: preview stays off */ }
}

export const payPreview = () => {
  if (DEMO) return true;
  try { return localStorage.getItem(FLAG) === '1'; } catch { return false; }
};

export type Plan = 'monthly' | 'yearly';
export type Method = 'wallet' | 'card';

export const PLAN: Record<Plan, { cents: number; name: string; per: string }> = {
  monthly: { cents: 999, name: 'Monthly', per: 'month' },
  yearly: { cents: 7900, name: 'Yearly', per: 'year' },
};
export const YEARLY_SAVING = Math.round((1 - PLAN.yearly.cents / (PLAN.monthly.cents * 12)) * 100);
export const GRACE_DAYS = 7;

export const price = (cents: number) => '$' + (cents / 100).toFixed(2).replace(/\.00$/, '');
export const shortDate = (iso: string | Date) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
export const longDate = (iso: string | Date) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

// The phone's own wallet, as the real checkout would offer it.
export const walletName = () => (/iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent) ? 'Apple Pay' : 'Google Pay');
export const methodLabel = (m: Method) => (m === 'wallet' ? walletName() : 'Visa ending 4242');

export interface Receipt { at: string; cents: number; plan: Plan }

export interface Membership {
  plan: Plan;
  method: Method;
  startedAt: string;
  freeUntil: string | null;     // end of the free first month, null if there was none
  renewsAt: string;             // next charge, or the last day of access once cancelled
  cancelled: boolean;           // stays active until renewsAt, then ends
  failedAt: string | null;      // when a charge last failed
  receipts: Receipt[];
}

export type Status = 'none' | 'free' | 'active' | 'ending' | 'failed' | 'ended';

const addMonths = (from: Date, n: number) => { const d = new Date(from); d.setMonth(d.getMonth() + n); return d; };
const addDays = (from: Date, n: number) => new Date(from.getTime() + n * 86400_000);
const nextPeriod = (from: Date, plan: Plan) => addMonths(from, plan === 'yearly' ? 12 : 1);

export function statusOf(m: Membership | null, now = new Date()): Status {
  if (!m) return 'none';
  if (m.cancelled) return now > new Date(m.renewsAt) ? 'ended' : 'ending';
  if (m.failedAt) return now > addDays(new Date(m.failedAt), GRACE_DAYS) ? 'ended' : 'failed';
  if (m.freeUntil && now < new Date(m.freeUntil)) return 'free';
  return 'active';
}
export const graceEnds = (m: Membership) => addDays(new Date(m.failedAt ?? Date.now()), GRACE_DAYS);
export const canClaim = (s: Status) => s === 'free' || s === 'active' || s === 'ending' || s === 'failed';

// ---- storage (this browser only) ----
const key = (userId: string) => 'soi-membership-' + userId;
const listeners = new Set<() => void>();

function read(userId: string): Membership | null {
  try {
    const raw = localStorage.getItem(key(userId));
    return raw ? (JSON.parse(raw) as Membership) : null;
  } catch { return null; }
}
function write(userId: string, m: Membership | null) {
  try {
    if (m) localStorage.setItem(key(userId), JSON.stringify(m));
    else localStorage.removeItem(key(userId));
  } catch { /* ignore */ }
  listeners.forEach((fn) => fn());
}

export function useMembership(userId: string | undefined) {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
  const m = userId && payPreview() ? read(userId) : null;
  const status = statusOf(m);
  const save = (next: Membership | null) => { if (userId) write(userId, next); };

  return {
    m,
    status,
    canClaim: canClaim(status),
    // A first membership starts with a free month. Coming back after it ended is charged straight away.
    firstTime: !m,
    start(plan: Plan, method: Method) {
      const now = new Date();
      if (!m) {
        const free = addMonths(now, 1);
        save({ plan, method, startedAt: now.toISOString(), freeUntil: free.toISOString(), renewsAt: free.toISOString(), cancelled: false, failedAt: null, receipts: [] });
      } else {
        save({ ...m, plan, method, cancelled: false, failedAt: null, renewsAt: nextPeriod(now, plan).toISOString(), receipts: [{ at: now.toISOString(), cents: PLAN[plan].cents, plan }, ...m.receipts] });
      }
    },
    cancel() { if (m) save({ ...m, cancelled: true }); },
    resume() { if (m) save({ ...m, cancelled: false }); },
    switchPlan(plan: Plan) { if (m) save({ ...m, plan }); },
    // A new payment method also retries a failed charge.
    setMethod(method: Method) {
      if (!m) return;
      if (!m.failedAt) return save({ ...m, method });
      const now = new Date();
      save({ ...m, method, failedAt: null, renewsAt: nextPeriod(now, m.plan).toISOString(), receipts: [{ at: now.toISOString(), cents: PLAN[m.plan].cents, plan: m.plan }, ...m.receipts] });
    },
    // Preview controls
    skipFreeMonth() {
      if (!m) return;
      const charged = addDays(new Date(), -1);
      save({ ...m, cancelled: false, failedAt: null, startedAt: addMonths(charged, -1).toISOString(), freeUntil: charged.toISOString(), renewsAt: nextPeriod(charged, m.plan).toISOString(), receipts: [{ at: charged.toISOString(), cents: PLAN[m.plan].cents, plan: m.plan }, ...m.receipts] });
    },
    failCard() { if (m) save({ ...m, cancelled: false, failedAt: new Date().toISOString() }); },
    reset() { save(null); },
  };
}
