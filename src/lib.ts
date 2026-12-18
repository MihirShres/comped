import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO, art, demoClient } from './demo';

// The publishable key is meant to ship in browser code; row-level security in the database protects the data.
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || 'https://tyskubktlcajuvbvabsy.supabase.co';
export const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) || 'sb_publishable_AEk8fnSCW5BHG7xKkajxzQ_Cc-e6-qn';

export const supabase: SupabaseClient = DEMO
  ? (demoClient as unknown as SupabaseClient)
  : createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });

export type Role = 'creator' | 'business';

export interface Profile {
  id: string;
  role: Role;
  full_name: string;
  handle: string | null;
  platform: 'instagram' | 'tiktok' | null;
  followers: number;
  tier: number;
  status: 'active' | 'suspended' | 'removed';
  suspended_until: string | null;
  strikes: number;
  promo_code: string | null;
  is_admin: boolean;
  bio: string;
  city: string;
  rating_avg: number | null;
  rating_count: number;
  posts_approved: number;
  posts_on_time: number;
  customers_sent: number;
  verified: boolean;
  created_at: string;
  // null only for a Google or Apple account that hasn't finished signing up
  agreed_at?: string | null;
}

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  neighborhood: string;
  address: string;
  instagram_handle: string;
  brand_color: string;
  monthly_budget_cents: number;
  is_demo: boolean;
  photo_url: string | null;
  description: string;
  follower_perk: string;
  paused: boolean;
  hours: string;
  website: string;
  menu_highlights: string;
  gallery: string[];
  rating_avg: number | null;
  rating_count: number;
  verified: boolean;
  lat: number | null;       // map position, from the picked address; null = not on the map
  lng: number | null;
}

export const safePhoto = (url: string | null | undefined) => (url && (url.startsWith('https://') || (DEMO && url.startsWith('data:image/'))) ? url : null);

// Free-to-use Unsplash photos, used when a business hasn't uploaded its own cover photo.
export const stock = (id: string) => DEMO
  ? art('', Array.from(id).reduce((n, ch) => n + ch.charCodeAt(0), 0))
  : `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=70`;
export const STOCK = {
  tacos: stock('photo-1599974579688-8dbdd335c77f'),
  latte: stock('photo-1511920170033-f8396924c348'),
  burger: stock('photo-1568901346375-23c9450c58cd'),
  pizza: stock('photo-1513104890138-7c749659a591'),
  croissant: stock('photo-1623334044303-241021148842'),
};
const CATEGORY_PHOTO: Record<string, string> = {
  Restaurant: STOCK.burger,
  'Café': STOCK.latte,
  Bakery: STOCK.croissant,
  Dessert: STOCK.croissant,
  'Food truck': STOCK.tacos,
};
export const coverPhoto = (b: { photo_url: string | null; category: string }) => safePhoto(b.photo_url) ?? CATEGORY_PHOTO[b.category] ?? null;

export interface Offer {
  id: string;
  business_id: string;
  comp_cents: number;
  deliverables: string;
  post_window_hours: number;
  min_followers: number;
  spots_total: number;
  spots_claimed: number;
  visit_days: number[];
  notes: string;
  active: boolean;
  created_at: string;
  package: string | null;
  tiers: number[];
  bonus_cents: number;
  visit_note: string;
  // What each follower level gets, set by the restaurant. Keys are '1', '2', '3'. A level with no entry can't see the offer.
  rewards: Record<string, Reward> | null;
  businesses?: Business;
}

export interface Reward { item: string; cents: number }

export interface RateRow {
  package: string;
  label: string;
  tier: number;
  comp_cents: number;
  fee_cents: number;
  sort: number;
}

let rateCache: RateRow[] | null = null;
export async function loadRates(): Promise<RateRow[]> {
  if (rateCache) return rateCache;
  const { data } = await supabase.from('rate_card').select('*').order('sort').order('tier');
  rateCache = (data as RateRow[]) ?? [];
  return rateCache;
}

export const rateFor = (rates: RateRow[], pkg: string | null, tier: number) =>
  rates.find((r) => r.package === pkg && r.tier === tier) ?? null;

// What a creator at this follower level gets for this offer: the item for the highest level they reach.
// Null if every listed level is above them. A bigger creator can claim an offer set for smaller levels.
export const offerReward = (o: Pick<Offer, 'rewards'>, tier: number): Reward | null => {
  for (let t = tier; t >= 1; t--) {
    const r = o.rewards?.[String(t)];
    if (r) return r;
  }
  return null;
};
// The item the restaurant listed for exactly this level, if any.
export const levelReward = (o: Pick<Offer, 'rewards'>, tier: number): Reward | null => o.rewards?.[String(tier)] ?? null;
export const offerOpenTo = (o: Pick<Offer, 'rewards' | 'tiers'>, tier: number) =>
  o.rewards && Object.keys(o.rewards).length ? !!offerReward(o, tier) : tier >= Math.min(...(o.tiers?.length ? o.tiers : [1]));
// Menu price of what this follower level gets.
export const offerComp = (o: Offer, tier: number) => offerReward(o, tier)?.cents ?? o.comp_cents;

export const LEVEL_NAMES = ['1K–5K', '5K–10K', '10K+'];
// Creators need this many followers to claim offers. Also enforced in claim_offer.
export const MIN_FOLLOWERS = 1000;
export const TIER_LABEL: Record<number, string> = { 1: 'Tier 1 · 1K–5K', 2: 'Tier 2 · 5K–10K', 3: 'Tier 3 · 10K+' };

// Pricing, decided Dec 2026. Payments aren't built, so nothing is charged yet.
export const CREATOR_PRICE = '$9.99 a month';

export type ClaimStatus =
  | 'booked'
  | 'redeemed'
  | 'submitted'
  | 'approved'
  | 'changes_requested'
  | 'cancelled'
  | 'expired'
  | 'no_post'
  | 'no_show';

export interface Claim {
  id: string;
  code: string;
  offer_id: string;
  business_id: string;
  creator_id: string;
  visit_at: string;
  status: ClaimStatus;
  comp_cents: number;
  comp_item?: string;
  bill_cents: number | null;
  redeemed_at: string | null;
  post_url: string | null;
  submitted_at: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  package: string | null;
  tier: number | null;
  fee_cents: number;
  deadline_at: string | null;
  changes_count: number;
  auto_approved: boolean;
  approved_at: string | null;
  creator_rating: number | null;
  business_rating: number | null;
  coming_at: string | null;
  coming_note: string;
  offers?: Offer;
  businesses?: Business;
  profiles?: Profile;
  post_checks?: PostCheck | null;
}

// A post Shake On It found by itself on the creator's linked TikTok or Instagram (migration 0020).
export interface PostCheck { claim_id: string; platform: string; kind: 'post' | 'story'; url: string | null; posted_at: string | null; found_at: string; last_seen_at: string; removed_at: string | null; views: number | null; views_at: string | null }
// How long a found post stayed up (or has been up), in plain words.
export function upFor(p: PostCheck) {
  const ms = new Date(p.removed_at ?? Date.now()).getTime() - new Date(p.posted_at ?? p.found_at).getTime();
  const h = Math.max(0, Math.round(ms / 3600_000));
  return h < 48 ? `${h} hour${h === 1 ? '' : 's'}` : `${Math.round(h / 24)} days`;
}
// One line for restaurants and admins: found where, and whether it is still up.
export function postCheckLine(p: PostCheck) {
  const where = (p.platform === 'tiktok' ? 'TikTok' : 'Instagram') + (p.kind === 'story' ? ' Story' : '');
  const views = p.views != null ? ` ${fmtViews(p.views)}.` : '';
  if (p.kind === 'story') return `Found automatically on ${where}. Stories end after 24 hours.${views}`;
  return (p.removed_at ? `Found automatically on ${where}. Taken down after ${upFor(p)}.` : `Found automatically on ${where}. Still up after ${upFor(p)}.`) + views;
}
export const fmtViews = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'view' : 'views'}`;

export const money = (cents: number | null | undefined) =>
  '$' + ((cents ?? 0) / 100).toFixed(2).replace(/\.00$/, '');

// "2 tacos (up to $9)" for a claim, or just "up to $9" for one made before restaurants listed items.
export const compText = (c: Pick<Claim, 'comp_cents' | 'comp_item'>) =>
  c.comp_item ? `${c.comp_item} (up to ${money2(c.comp_cents)})` : `up to ${money2(c.comp_cents)}`;

export const money2 = (cents: number | null | undefined) => '$' + ((cents ?? 0) / 100).toFixed(2);

export const fmtFollowers = (n: number) =>
  n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n);

export const fmtWhen = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}, ${time}`;
};

export const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const STATUS_LABEL: Record<ClaimStatus, string> = {
  booked: 'Claim active',
  redeemed: 'Post due',
  submitted: 'In review',
  approved: 'Approved',
  changes_requested: 'Changes requested',
  cancelled: 'Given up',
  expired: 'Expired',
  no_post: 'No post',
  no_show: 'No-show',
};

export const errMsg = (e: unknown) => {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return 'Something went wrong. Try again.';
};

export const postDeadline = (c: Claim) => {
  if (c.deadline_at) return new Date(c.deadline_at);
  if (!c.redeemed_at || !c.offers) return null;
  return new Date(new Date(c.redeemed_at).getTime() + c.offers.post_window_hours * 3600_000);
};

export const hoursLeft = (d: Date) => Math.round((d.getTime() - Date.now()) / 3600_000);

export interface Notice { id: string; title: string; body: string; link: string; read: boolean; created_at: string }
export interface Message { id: string; claim_id: string; sender_id: string; body: string; created_at: string }

export const mapsUrl = (b: { name: string; address: string; neighborhood: string }) =>
  'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([b.name, b.address || b.neighborhood].filter(Boolean).join(', '));

export const profileUrl = (p: { handle: string | null; platform: string | null }) => {
  const h = (p.handle ?? '').replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '');
  if (!h) return null;
  return p.platform === 'tiktok' ? `https://www.tiktok.com/@${h}` : `https://www.instagram.com/${h}/`;
};

export const galleryOf = (b: { photo_url: string | null; gallery: string[] | null; category: string }) => {
  const list = [...(b.gallery ?? []), b.photo_url].filter((u): u is string => !!safePhoto(u));
  const unique = Array.from(new Set(list));
  if (unique.length) return unique;
  const fallback = coverPhoto(b);
  return fallback ? [fallback] : [];
};

export const timeAgo = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return m + 'm';
  if (m < 1440) return Math.round(m / 60) + 'h';
  return Math.round(m / 1440) + 'd';
};

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// The caption opener every post must start with.
export const disclosureLine = (b: { name: string; instagram_handle: string }) =>
  `Free meal from ${b.instagram_handle ? '@' + b.instagram_handle.replace(/^@/, '') : b.name} #ad #shakeonit`;

// A calendar file for a booked visit, as a link the phone can open.
export const icsHref = (c: { id: string; visit_at: string; code: string }, b: { name: string; address: string }) => {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const start = new Date(c.visit_at);
  const end = new Date(start.getTime() + 90 * 60000);
  const esc = (s: string) => s.replace(/[\\,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Shake On It//EN', 'BEGIN:VEVENT',
    `UID:${c.id}@comped`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc('Shake On It visit: ' + b.name)}`, `LOCATION:${esc(b.address || b.name)}`,
    `DESCRIPTION:${esc('Scan the Shake On It QR code at the restaurant when you order. Post within 48 hours of the visit.')}`,
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(lines.join('\r\n'));
};

// claims.visit_at is the claim's expiry until the creator checks in, then the time of the visit.
const shortDay = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
export const expiresLabel = (iso: string) => {
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400_000);
  if (days <= 0) return 'Claim expires today';
  return `Claim good until ${shortDay(iso)}`;
};
export const visitWhen = (c: Pick<Claim, 'status' | 'visit_at' | 'created_at'>) =>
  c.status === 'booked' ? expiresLabel(c.visit_at)
    : c.status === 'cancelled' || c.status === 'expired' ? `Claimed ${shortDay(c.created_at)}`
    : fmtWhen(c.visit_at);
export const comingToday = (c: Pick<Claim, 'coming_at' | 'status'>) =>
  c.status === 'booked' && !!c.coming_at && new Date(c.coming_at).toDateString() === new Date().toDateString();
