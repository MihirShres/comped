import { useEffect, useState } from 'react';
import { DEMO } from './demo';
import { supabase, SUPABASE_KEY, SUPABASE_URL } from './lib';

// CREATOR MEMBERSHIP. Three ways this can run:
//
//   preview  No payment company involved. A pretend membership kept in this browser only, so the
//            founders can walk through the screens. On after opening the app once with ?pay=preview
//            (off again with ?pay=off), and always on in the sample build.
//   test     Stripe is connected with TEST keys. Real Stripe pages, test cards, no money moves.
//            Only shown in browsers that opened ?pay=preview, so creators never see it.
//   live     Stripe is connected with LIVE keys. On for everyone, real charges.
//
// Which one applies comes from the "billing" edge function (supabase/functions/billing): it reports
// whether a Stripe key is saved and which kind. With no key saved, everything behaves as before.
// In test and live the card, Apple Pay and Google Pay step happens on Stripe's own page. No card
// detail is ever typed into, or stored by, this app.

const FLAG = 'soi-pay-preview';

export function readPreviewFlagFromUrl() {
  try {
    const v = new URLSearchParams(window.location.search).get('pay');
    if (v === 'preview') localStorage.setItem(FLAG, '1');
    if (v === 'off') localStorage.removeItem(FLAG);
  } catch { /* storage unavailable: preview stays off */ }
}

// Founder (admin) accounts always see the membership screens, on any phone or browser.
let adminPreview = false;
export function setAdminPreview(on: boolean) {
  if (adminPreview === on) return;
  adminPreview = on;
  notify();
}

const previewFlag = () => {
  if (DEMO || adminPreview) return true;
  try { return localStorage.getItem(FLAG) === '1'; } catch { return false; }
};

// ---- is Stripe connected? ----
export type PayMode = 'off' | 'preview' | 'test' | 'live';
interface Billing { mode: 'off' | 'test' | 'live'; trialDays: number }
const BILLING_CACHE = 'soi-billing';
let billing: Billing = { mode: 'off', trialDays: 30 };
const listeners = new Set<() => void>();
function notify() { listeners.forEach((fn) => fn()); }

// Called once when the app starts. Uses the last answer straight away, then asks again.
export function loadBilling() {
  if (DEMO) return;
  try {
    const c = JSON.parse(sessionStorage.getItem(BILLING_CACHE) ?? 'null');
    if (c && (c.mode === 'test' || c.mode === 'live')) billing = c;
  } catch { /* no cache */ }
  fetch(`${SUPABASE_URL}/functions/v1/billing/status`, { headers: { apikey: SUPABASE_KEY } })
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => {
      if (!s) return;
      billing = { mode: s.mode === 'live' ? 'live' : s.mode === 'test' ? 'test' : 'off', trialDays: Number(s.trialDays) || 30 };
      try { sessionStorage.setItem(BILLING_CACHE, JSON.stringify(billing)); } catch { /* ignore */ }
      notify();
    })
    .catch(() => { /* billing stays as it was */ });
}

export function payMode(): PayMode {
  if (DEMO) return 'preview';
  if (billing.mode === 'live') return 'live';
  if (!previewFlag()) return 'off';
  return billing.mode === 'test' ? 'test' : 'preview';
}
export const isReal = (m: PayMode) => m === 'test' || m === 'live';
export const trialDays = () => billing.trialDays;

function useRerender() {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
}
export function usePayMode(): PayMode {
  useRerender();
  return payMode();
}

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
export const methodLabel = (m: Pick<Membership, 'method' | 'methodText'>) => m.methodText ?? (m.method === 'wallet' ? walletName() : 'Visa ending 4242');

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
  // Only set when the membership comes from Stripe:
  methodText?: string | null;   // "Apple Pay", "Visa ending 4242"
  ended?: boolean;              // Stripe says it is over
}

export type Status = 'none' | 'free' | 'active' | 'ending' | 'failed' | 'ended';

const addMonths = (from: Date, n: number) => { const d = new Date(from); d.setMonth(d.getMonth() + n); return d; };
const addDays = (from: Date, n: number) => new Date(from.getTime() + n * 86400_000);
const nextPeriod = (from: Date, plan: Plan) => addMonths(from, plan === 'yearly' ? 12 : 1);

export function statusOf(m: Membership | null, now = new Date()): Status {
  if (!m) return 'none';
  if (m.ended) return 'ended';
  if (m.cancelled) return now > new Date(m.renewsAt) ? 'ended' : 'ending';
  if (m.failedAt) return now > addDays(new Date(m.failedAt), GRACE_DAYS) ? 'ended' : 'failed';
  if (m.freeUntil && now < new Date(m.freeUntil)) return 'free';
  return 'active';
}
export const graceEnds = (m: Membership) => addDays(new Date(m.failedAt ?? Date.now()), GRACE_DAYS);
export const canClaim = (s: Status) => s === 'free' || s === 'active' || s === 'ending' || s === 'failed';

// ---- storage (this browser only) ----
const key = (userId: string) => 'soi-membership-' + userId;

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
  notify();
}

// ---- the real membership (a copy of what Stripe says, kept in public.memberships) ----
interface Row {
  status: string; plan: Plan | null; started_at: string | null; trial_end: string | null; current_period_end: string | null;
  cancel_at_period_end: boolean; past_due_since: string | null; had_trial: boolean; payment_label: string | null; updated_at: string;
}
const rows = new Map<string, Row | null>();
const asked = new Set<string>();

function fromRow(r: Row | null | undefined): Membership | null {
  if (!r || ['none', 'incomplete', 'incomplete_expired'].includes(r.status)) return null;
  const failed = r.status === 'past_due' || r.status === 'unpaid';
  return {
    plan: r.plan ?? 'monthly',
    method: 'card',
    methodText: r.payment_label ?? 'Saved with Stripe',
    startedAt: r.started_at ?? r.updated_at,
    freeUntil: r.status === 'trialing' ? r.trial_end : null,
    renewsAt: r.current_period_end ?? r.trial_end ?? r.updated_at,
    cancelled: r.cancel_at_period_end,
    failedAt: failed ? r.past_due_since ?? r.updated_at : null,
    ended: r.status === 'canceled' || r.status === 'paused',
    receipts: [],
  };
}
function setRow(userId: string, r: Row | null) { rows.set(userId, r); notify(); }
async function fetchRow(userId: string) {
  const { data, error } = await supabase.from('memberships').select('*').eq('user_id', userId).maybeSingle();
  if (!error) setRow(userId, (data as Row) ?? null);
  else if (!rows.has(userId)) setRow(userId, null);
}
// Ask the billing function. Throws a plain sentence the screen can show.
async function billingCall(route: string, body: Record<string, unknown> = {}): Promise<{ url?: string; membership?: Row | null }> {
  const { data, error } = await supabase.functions.invoke(`billing/${route}`, { body });
  if (!error) return data ?? {};
  let msg = 'Something went wrong. Try again.';
  try {
    const b = await (error as { context?: Response }).context?.json();
    if (b?.error) msg = b.error;
    if (b?.membership !== undefined) return { membership: b.membership };
  } catch { /* keep the plain message */ }
  throw new Error(msg);
}

export function useMembership(userId: string | undefined) {
  useRerender();
  const mode = payMode();
  const real = isReal(mode);
  useEffect(() => {
    if (!real || !userId || asked.has(userId)) return;
    asked.add(userId);
    fetchRow(userId);
  }, [real, userId]);

  const row = userId ? rows.get(userId) : undefined;
  const loading = real && !!userId && row === undefined;
  const m = !userId || mode === 'off' ? null : real ? fromRow(row) : read(userId);
  const status = statusOf(m);
  const save = (next: Membership | null) => { if (userId && !real) write(userId, next); };
  const take = (r: { membership?: Row | null }) => { if (userId && r.membership !== undefined) setRow(userId, r.membership); };

  return {
    m,
    status,
    canClaim: canClaim(status),
    mode,
    real,
    loading,
    // ---- Stripe (test and live) ----
    // Sends the creator to Stripe's checkout page (card, Apple Pay or Google Pay).
    async checkout(plan: Plan, offerId?: string | null) {
      const r = await billingCall('checkout', { plan, offer: offerId ?? undefined });
      take(r);
      if (r.url) window.location.assign(r.url);
    },
    // Stripe's page to change the card or see receipts.
    async portal() {
      const r = await billingCall('portal');
      if (r.url) window.location.assign(r.url);
      else throw new Error('Something went wrong. Try again.');
    },
    async sync() { take(await billingCall('sync')); },
    async cancelReal() { take(await billingCall('cancel')); },
    async resumeReal() { take(await billingCall('resume')); },
    // ---- preview (pretend, this browser only) ----
    // A first membership starts with a free month. Coming back after it ended is charged straight away.
    firstTime: real ? !row?.had_trial : !m,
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
