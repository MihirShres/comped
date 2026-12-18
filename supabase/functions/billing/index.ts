// Creator membership billing through Stripe.
//
// Stripe's own checkout page takes the card, Apple Pay or Google Pay. No card detail ever touches this
// app or this database. This function only asks Stripe for a checkout or billing page, and keeps a copy
// of where each membership stands in public.memberships.
//
// GET  /billing/status     is billing switched on, and is it test or live
// POST /billing/checkout   signed-in creator: the address of Stripe's checkout page   { plan, offer? }
// POST /billing/portal     signed-in creator: Stripe's page to change the card or see receipts
// POST /billing/cancel     signed-in creator: stop renewing (keeps access to the end of the paid period)
// POST /billing/resume     signed-in creator: undo cancel
// POST /billing/sync       signed-in creator: re-read the membership from Stripe
// POST /billing/webhook    Stripe tells us something changed
//
// Keys live in Supabase edge function secrets, never in the repo:
//   STRIPE_SECRET_KEY       sk_test_... while testing, sk_live_... for real money. Without it billing is off.
//   STRIPE_WEBHOOK_SECRET   optional (whsec_...). When set, webhook calls must carry Stripe's signature.
//                           Without it a webhook call is only a nudge: we re-read the truth from Stripe
//                           with the secret key and never trust what the call itself says.
// Optional: APP_URL, MEMBERSHIP_TRIAL_DAYS (default 30).
//
// Nothing to set up by hand in Stripe: the product, the prices, the billing page settings and the webhook
// are created on first use.
//
// Deployed with verify_jwt off because Stripe's webhook has no sign-in. The other routes check the sign-in themselves.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://app.onthehouseapp.com').replace(/\/$/, '');
const FN_URL = `${SUPABASE_URL}/functions/v1/billing`;
const KEY = (Deno.env.get('STRIPE_SECRET_KEY') ?? '').trim();
const WEBHOOK_SECRET = (Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '').trim();
const LIVE = KEY.startsWith('sk_live_') || KEY.startsWith('rk_live_');
const TRIAL_DAYS = Math.max(0, Math.round(Number(Deno.env.get('MEMBERSHIP_TRIAL_DAYS') ?? 30)) || 0);
// Pinned so a change to the Stripe account's default version can't change what we read.
const STRIPE_VERSION = '2025-03-31.basil';

type Plan = 'monthly' | 'yearly';
const PLANS: Record<Plan, { cents: number; interval: 'month' | 'year'; lookup: string; name: string }> = {
  monthly: { cents: 999, interval: 'month', lookup: 'soi_membership_monthly_999', name: 'Monthly' },
  yearly: { cents: 7900, interval: 'year', lookup: 'soi_membership_yearly_7900', name: 'Yearly' },
};
const isPlan = (p: unknown): p is Plan => p === 'monthly' || p === 'yearly';
const WEBHOOK_EVENTS = [
  'checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated',
  'customer.subscription.deleted', 'customer.subscription.paused', 'customer.subscription.resumed',
  'invoice.paid', 'invoice.payment_failed', 'customer.deleted',
];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---------- Stripe ----------
// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
class StripeError extends Error { constructor(msg: string, public code: string, public status: number) { super(msg); } }

function flatten(obj: Obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') flatten(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}
async function stripe(method: 'GET' | 'POST', path: string, params?: Obj): Promise<Obj> {
  const qs = params ? flatten(params) : null;
  const res = await fetch(`https://api.stripe.com/v1/${path}${method === 'GET' && qs ? `?${qs}` : ''}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, 'Stripe-Version': STRIPE_VERSION, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'POST' ? qs ?? '' : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new StripeError(body?.error?.message ?? `Stripe answered ${res.status}`, body?.error?.code ?? '', res.status);
  return body;
}

// The price for a plan, made the first time it is needed.
const priceIds: Partial<Record<Plan, string>> = {};
async function priceFor(plan: Plan): Promise<string> {
  if (priceIds[plan]) return priceIds[plan]!;
  const p = PLANS[plan];
  const found = await stripe('GET', 'prices', { lookup_keys: [p.lookup], active: true, limit: 1 });
  if (found.data?.[0]) return (priceIds[plan] = found.data[0].id);
  const products = await stripe('GET', 'products', { ids: ['soi_membership'], limit: 1 }).catch(() => ({ data: [] }));
  if (!products.data?.[0]) {
    await stripe('POST', 'products', { id: 'soi_membership', name: 'Shake On It membership', description: 'Every offer you qualify for. Cancel any time.' })
      .catch((e) => { if (!(e instanceof StripeError && e.code === 'resource_already_exists')) throw e; });
  }
  const made = await stripe('POST', 'prices', {
    product: 'soi_membership', currency: 'usd', unit_amount: p.cents, recurring: { interval: p.interval },
    lookup_key: p.lookup, nickname: p.name,
  });
  return (priceIds[plan] = made.id);
}

// Stripe calls our webhook when a membership changes. Registered the first time someone checks out.
let webhookReady = false;
async function ensureWebhook() {
  if (webhookReady) return;
  try {
    const url = `${FN_URL}/webhook`;
    const list = await stripe('GET', 'webhook_endpoints', { limit: 100 });
    if (!list.data?.some((w: Obj) => w.url === url && w.status === 'enabled')) {
      await stripe('POST', 'webhook_endpoints', { url, enabled_events: WEBHOOK_EVENTS, description: 'Shake On It memberships', api_version: STRIPE_VERSION });
    }
    webhookReady = true;
  } catch (e) {
    // Checkout still works without it: the app re-reads the membership when the creator comes back.
    console.error('webhook setup failed', (e as Error).message);
  }
}

// Stripe's billing page needs its settings saved once. Make them if nobody has.
async function portalUrl(customer: string, returnPath: string): Promise<string> {
  const args = { customer, return_url: `${APP_URL}${returnPath}` };
  try {
    return (await stripe('POST', 'billing_portal/sessions', args)).url;
  } catch (e) {
    if (!/configuration/i.test((e as Error).message)) throw e;
    const cfg = await stripe('POST', 'billing_portal/configurations', {
      business_profile: { headline: 'Shake On It membership' },
      features: {
        payment_method_update: { enabled: true },
        invoice_history: { enabled: true },
        subscription_cancel: { enabled: true, mode: 'at_period_end' },
      },
    });
    return (await stripe('POST', 'billing_portal/sessions', { ...args, configuration: cfg.id })).url;
  }
}

// ---------- Our copy of the membership ----------
const iso = (t: unknown) => (typeof t === 'number' && t > 0 ? new Date(t * 1000).toISOString() : null);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function paymentLabel(pm: Obj | null | undefined): string | null {
  if (!pm || typeof pm !== 'object') return null;
  if (pm.type === 'card' && pm.card) {
    const w = pm.card.wallet?.type;
    if (w === 'apple_pay') return 'Apple Pay';
    if (w === 'google_pay') return 'Google Pay';
    return `${cap(String(pm.card.brand ?? 'card'))} ending ${pm.card.last4}`;
  }
  if (pm.type === 'link') return 'Link';
  return pm.type ? cap(String(pm.type).replace(/_/g, ' ')) : null;
}
const OPEN = ['trialing', 'active', 'past_due', 'unpaid', 'paused', 'incomplete'];

// Read the customer's subscriptions from Stripe and write what we find. Stripe is the only source.
async function syncCustomer(customerId: string, knownUser?: string) {
  const customer = await stripe('GET', `customers/${customerId}`, { expand: ['invoice_settings.default_payment_method'] });
  const { data: row } = await admin.from('memberships').select('*').eq('stripe_customer_id', customerId).maybeSingle();
  const userId = knownUser ?? row?.user_id ?? customer.metadata?.user_id;
  if (!userId) return null;
  if (customer.deleted) {
    await admin.from('memberships').delete().eq('stripe_customer_id', customerId);
    return null;
  }
  const subs = (await stripe('GET', 'subscriptions', { customer: customerId, status: 'all', limit: 20, expand: ['data.default_payment_method'] })).data as Obj[];
  subs.sort((a, b) => b.created - a.created);
  const sub = subs.find((s) => OPEN.includes(s.status)) ?? subs.find((s) => s.status === 'canceled') ?? null;
  const item = sub?.items?.data?.[0];
  const price = item?.price;
  const plan: Plan | null = price?.recurring?.interval === 'year' ? 'yearly' : price ? 'monthly' : null;
  const status: string = sub ? sub.status : 'none';
  const next = {
    user_id: userId,
    stripe_customer_id: customerId,
    stripe_subscription_id: sub?.id ?? null,
    status,
    plan,
    price_cents: price?.unit_amount ?? null,
    started_at: iso(sub?.start_date ?? sub?.created),
    trial_end: iso(sub?.trial_end),
    current_period_end: iso(item?.current_period_end ?? sub?.current_period_end ?? sub?.ended_at),
    cancel_at_period_end: !!sub && (sub.cancel_at_period_end === true || (sub.cancel_at != null && sub.status !== 'canceled')),
    past_due_since: status === 'past_due' || status === 'unpaid' ? row?.past_due_since ?? new Date().toISOString() : null,
    had_trial: !!row?.had_trial || subs.some((s) => s.trial_start != null),
    payment_label: paymentLabel(sub?.default_payment_method) ?? paymentLabel(customer.invoice_settings?.default_payment_method) ?? row?.payment_label ?? null,
    livemode: !!customer.livemode,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await admin.from('memberships').upsert(next, { onConflict: 'user_id' }).select().single();
  if (error) throw new Error(error.message);
  return data;
}

async function signedInUser(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error || !data.user ? null : data.user;
}

// The creator's Stripe customer, made the first time. A customer saved under test keys is not reused with live keys.
async function customerFor(user: { id: string; email?: string }): Promise<string> {
  const { data: row } = await admin.from('memberships').select('stripe_customer_id, livemode').eq('user_id', user.id).maybeSingle();
  if (row?.stripe_customer_id && row.livemode === LIVE) return row.stripe_customer_id;
  const { data: prof } = await admin.from('profiles').select('full_name').eq('id', user.id).maybeSingle();
  const c = await stripe('POST', 'customers', { email: user.email, name: prof?.full_name || undefined, metadata: { user_id: user.id } });
  const { error } = await admin.from('memberships').upsert({
    user_id: user.id, stripe_customer_id: c.id, stripe_subscription_id: null, status: 'none', plan: null, price_cents: null,
    started_at: null, trial_end: null, current_period_end: null, cancel_at_period_end: false, past_due_since: null,
    payment_label: null, livemode: LIVE, updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
  return c.id;
}

// ---------- Webhook ----------
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function signatureOk(payload: string, header: string): Promise<boolean> {
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`)));
  return sigs.some((s) => {
    if (s.length !== want.length) return false;
    let diff = 0;
    for (let i = 0; i < s.length; i++) diff |= s.charCodeAt(i) ^ want.charCodeAt(i);
    return diff === 0;
  });
}
async function webhook(req: Request) {
  const payload = await req.text();
  if (WEBHOOK_SECRET && !(await signatureOk(payload, req.headers.get('stripe-signature') ?? ''))) return json({ error: 'bad signature' }, 400);
  let event: Obj;
  try { event = JSON.parse(payload); } catch { return json({ error: 'bad body' }, 400); }
  const o = event?.data?.object ?? {};
  const customerId = o.object === 'customer' ? o.id : typeof o.customer === 'string' ? o.customer : o.customer?.id;
  // Only the customer id is taken from the call. Everything else is read back from Stripe with our key.
  if (typeof customerId !== 'string' || !/^cus_[A-Za-z0-9]+$/.test(customerId)) return json({ received: true });
  try {
    await syncCustomer(customerId);
  } catch (e) {
    if (e instanceof StripeError && e.status === 404) return json({ received: true });
    console.error('webhook sync failed', customerId, (e as Error).message);
    return json({ error: 'try again' }, 500);
  }
  return json({ received: true });
}

// ---------- Routes ----------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const route = new URL(req.url).pathname.replace(/^.*\/billing/, '').replace(/\/$/, '') || '/';
  try {
    if (route === '/status') return json({ enabled: !!KEY, mode: !KEY ? 'off' : LIVE ? 'live' : 'test', trialDays: TRIAL_DAYS });
    if (!KEY) return json({ error: 'Billing is not set up yet' }, 503);
    if (req.method !== 'POST') return json({ error: 'Not found' }, 404);
    if (route === '/webhook') return await webhook(req);

    const user = await signedInUser(req);
    if (!user) return json({ error: 'Sign in first' }, 401);
    const body = await req.json().catch(() => ({}));
    const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (prof?.role !== 'creator') return json({ error: 'Memberships are for creators' }, 403);

    if (route === '/checkout') {
      const plan: Plan = isPlan(body.plan) ? body.plan : 'monthly';
      const offer = typeof body.offer === 'string' && /^[0-9a-f-]{36}$/i.test(body.offer) ? body.offer : '';
      const customer = await customerFor(user);
      const current = await syncCustomer(customer, user.id);
      if (current && ['trialing', 'active', 'past_due', 'unpaid', 'paused'].includes(current.status)) {
        return json({ error: 'You already have a membership', membership: current }, 409);
      }
      await ensureWebhook();
      const q = offer ? `&offer=${offer}` : '';
      const trial = TRIAL_DAYS > 0 && !current?.had_trial;
      const session = await stripe('POST', 'checkout/sessions', {
        mode: 'subscription',
        customer,
        client_reference_id: user.id,
        line_items: [{ price: await priceFor(plan), quantity: 1 }],
        subscription_data: { metadata: { user_id: user.id }, ...(trial ? { trial_period_days: TRIAL_DAYS } : {}) },
        success_url: `${APP_URL}/membership?paid=1${q}`,
        cancel_url: `${APP_URL}/membership?${offer ? `offer=${offer}` : ''}`,
      });
      return json({ url: session.url });
    }

    const { data: row } = await admin.from('memberships').select('*').eq('user_id', user.id).maybeSingle();
    if (!row?.stripe_customer_id || row.livemode !== LIVE) return json({ membership: null });

    if (route === '/sync') return json({ membership: await syncCustomer(row.stripe_customer_id, user.id) });
    if (route === '/portal') return json({ url: await portalUrl(row.stripe_customer_id, '/membership?back=1') });
    if (route === '/cancel' || route === '/resume') {
      const fresh = await syncCustomer(row.stripe_customer_id, user.id);
      if (!fresh?.stripe_subscription_id || fresh.status === 'canceled') return json({ membership: fresh });
      await stripe('POST', `subscriptions/${fresh.stripe_subscription_id}`, { cancel_at_period_end: route === '/cancel' });
      return json({ membership: await syncCustomer(row.stripe_customer_id, user.id) });
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('billing', route, (e as Error).message);
    return json({ error: e instanceof StripeError ? 'The payment company could not do that. Try again in a minute.' : 'Something went wrong. Try again.' }, 502);
  }
});
