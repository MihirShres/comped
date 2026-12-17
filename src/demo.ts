// Preview mode: a stand-in for the database so the app can be shown with made-up sample data
// and no sign-in. Only used when the build sets VITE_DEMO=1. Nothing here talks to Supabase.

export const DEMO = import.meta.env.VITE_DEMO === '1';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const H = 3600_000;
const D = 24 * H;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const ahead = (ms: number) => new Date(Date.now() + ms).toISOString();

// Drawn placeholders in the brand colors: preview pages can't load outside photos.
// One plate on a plain ground. The first argument is kept for callers but the palette is fixed.
export const art = (_bg: string, v: number) => {
  const grounds = [
    { bg: '#1E4D3B', plate: '#FFFFFF', ring: '#DCE8E1', food: '#BFD8C9', dot: '#BFD8C9' },
    { bg: '#E7EFEA', plate: '#FFFFFF', ring: '#D3E2D9', food: '#1E4D3B', dot: '#BFD8C9' },
    { bg: '#F6F5F2', plate: '#FFFFFF', ring: '#E6E3DC', food: '#BFD8C9', dot: '#1E4D3B' },
    { bg: '#BFD8C9', plate: '#FFFFFF', ring: '#DCE8E1', food: '#1E4D3B', dot: '#FFFFFF' },
    { bg: '#173B2D', plate: '#F6F5F2', ring: '#DAD6CD', food: '#F4E3A1', dot: '#BFD8C9' },
  ];
  const g = grounds[Math.abs(v) % grounds.length];
  const spots = [[450, 300, 170, 720, 150], [380, 320, 180, 700, 460], [520, 290, 165, 190, 170]][Math.abs(v) % 3];
  const [x, y, r, dx, dy] = spots;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600"><rect width="900" height="600" fill="${g.bg}"/>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${g.plate}"/><circle cx="${x}" cy="${y}" r="${r * 0.72}" fill="none" stroke="${g.ring}" stroke-width="3"/>` +
    `<circle cx="${x}" cy="${y}" r="${r * 0.42}" fill="${g.food}"/><circle cx="${dx}" cy="${dy}" r="34" fill="${g.dot}"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
};

const CREATOR_ID = 'demo-creator';
const OWNER_ID = 'demo-owner';
const NEW_OWNER_ID = 'demo-new-owner';

const prof = (id: string, full_name: string, handle: string, platform: string, followers: number, extra: Row = {}): Row => ({
  id, role: 'creator', full_name, handle, platform, followers, tier: followers >= 10000 ? 3 : followers >= 5000 ? 2 : 1,
  status: 'active', suspended_until: null, strikes: 0, promo_code: handle.split(/[._]/)[0].toUpperCase().slice(0, 5) + '10', is_admin: false,
  bio: '', city: 'Tempe', rating_avg: 4.8, rating_count: 4, posts_approved: 4, posts_on_time: 4, customers_sent: 9, verified: false,
  created_at: ago(40 * D), agreed_at: ago(40 * D), ...extra,
});

// Made-up map spots for the sample places, same as migration 0014.
const SPOTS = [[33.4925, -111.9257], [33.4237, -111.94], [33.4218, -111.9285], [33.4278, -111.9412], [33.4148, -111.919], [33.408, -111.9262], [33.3528, -111.789], [33.466, -111.9262]];

const biz = (n: number, name: string, category: string, neighborhood: string, brand_color: string, description: string, hours: string, menu: string, ig: string): Row => ({
  id: 'b' + n, owner_id: n === 1 ? OWNER_ID : 'owner' + n, name, category, neighborhood, address: '', instagram_handle: ig, brand_color,
  monthly_budget_cents: 40000, is_demo: true, photo_url: art(brand_color, n), description, follower_perk: n === 1 ? 'Free horchata' : '', paused: false, hours,
  website: '', menu_highlights: menu, gallery: [art(brand_color, n), art(brand_color, n + 1), art(brand_color, n + 2)], rating_avg: 4.6 + (n % 4) / 10, rating_count: 3 + n,
  verified: false, created_at: ago(20 * D),
  lat: SPOTS[n - 1]?.[0] ?? null, lng: SPOTS[n - 1]?.[1] ?? null,
});

const offer = (n: number, pkg: string, deliverables: string, spots: number, claimed: number, days: number[], notes: string, r: [string, number][]): Row => ({
  id: 'o' + n, business_id: 'b' + n, comp_cents: r[2][1], deliverables, post_window_hours: 48, min_followers: 0, spots_total: spots, spots_claimed: claimed,
  visit_days: days, notes, active: true, created_at: ago((n + 1) * D), package: pkg, tiers: [1, 2, 3], bonus_cents: 0, visit_note: '',
  rewards: { '1': { item: r[0][0], cents: r[0][1] }, '2': { item: r[1][0], cents: r[1][1] }, '3': { item: r[2][0], cents: r[2][1] } },
});

const claim = (id: string, n: number, creator: string, status: string, code: string, item: string, cents: number, x: Row = {}): Row => ({
  id, code, offer_id: 'o' + n, business_id: 'b' + n, creator_id: creator, visit_at: ahead(5 * D), status, comp_cents: cents, comp_item: item,
  bill_cents: null, redeemed_at: null, post_url: null, submitted_at: null, review_note: null, reviewed_at: null, created_at: ago(2 * D),
  package: null, tier: 2, fee_cents: 0, deadline_at: null, changes_count: 0, auto_approved: false, approved_at: null, creator_rating: null,
  business_rating: null, coming_at: null, coming_note: '', ...x,
});

const done = (daysAgo: number, bill: number, url: string, x: Row = {}): Row => ({
  status: 'approved', visit_at: ago(daysAgo * D), redeemed_at: ago(daysAgo * D), bill_cents: bill, post_url: url, submitted_at: ago((daysAgo - 1) * D),
  approved_at: ago((daysAgo - 1) * D), auto_approved: true, deadline_at: ago((daysAgo - 2) * D), created_at: ago((daysAgo + 2) * D), ...x,
});

function seed(): Record<string, Row[]> {
  const profiles = [
    prof(CREATOR_ID, 'Maya Torres', 'maya.eats.az', 'instagram', 6400, { bio: 'Tempe food and coffee. Made-up sample account.', posts_approved: 3, posts_on_time: 3, customers_sent: 11 }),
    { ...prof(OWNER_ID, 'Sample owner', 'owner', 'instagram', 0), role: 'business', handle: null },
    { ...prof(NEW_OWNER_ID, 'New owner', 'newowner', 'instagram', 0), role: 'business', handle: null, created_at: new Date().toISOString() },
    prof('c2', 'Devon Park', 'devon.tries.it', 'tiktok', 12800, { verified: true, customers_sent: 23 }),
    prof('c3', 'Priya Nair', 'priya.plates', 'instagram', 3900, { customers_sent: 6 }),
    prof('c4', 'Luis Ortega', 'luis.az.eats', 'tiktok', 8100, { customers_sent: 14 }),
    prof('c5', 'Hana Sato', 'hana.snacks', 'instagram', 2200, { customers_sent: 2 }),
  ];
  const businesses = [
    biz(1, 'Old Town Birria Co.', 'Mexican', 'Old Town Scottsdale', '#8C4A2B', 'Slow-braised birria, quesatacos and consomé.', 'Tue–Sun 11am–10pm', 'Quesabirria plate\nConsomé\nHorchata', 'oldtownbirria.sample'),
    biz(2, 'Ironwood Ramen', 'Ramen', 'Mill Ave, Tempe', '#2B2A26', 'Tonkotsu and spicy miso ramen, open late.', 'Daily 5pm–1am', 'Tonkotsu ramen\nSpicy miso\nPork gyoza', 'ironwoodramen.sample'),
    biz(3, 'Desert Bloom Café', 'Café', 'University Dr, Tempe', '#5B3A21', 'Specialty coffee, lavender lattes and pastries.', 'Mon–Fri 6:30am–4pm', 'Lavender latte\nPrickly pear cold brew\nAlmond croissant', 'desertbloom.sample'),
    biz(4, 'Mill & Mesa Kitchen', 'American', 'Downtown Tempe', '#1E4D3B', 'Seasonal plates, burgers and a big patio.', 'Wed–Sun 4pm–11pm', 'Smash burger\nCharred broccolini', 'millandmesa.sample'),
    biz(5, 'Ocotillo Pizza Works', 'Pizza', 'Apache Blvd, Tempe', '#7A2E22', 'Wood-fired Neapolitan pies.', 'Wed–Sun 12pm–10pm', 'Margherita\nHot honey soppressata\nWood-fired wings', 'ocotillopizza.sample'),
    biz(6, 'Monsoon Thai Kitchen', 'Thai', 'Rural Rd, Tempe', '#6E2340', 'Family recipes: khao soi, pad see ew, mango sticky rice.', 'Mon–Sat 11am–9:30pm', 'Khao soi\nPad see ew\nMango sticky rice', 'monsoonthai.sample'),
    biz(7, 'Prickly Pear Bakehouse', 'Bakery', 'Gilbert', '#3F4A32', 'Sourdough, croissants and desert-fruit tarts.', 'Fri–Sun 7am–2pm', 'Prickly pear tart\nCountry sourdough\nButter croissant', 'pricklypearbake.sample'),
    biz(8, 'Sunline Smoothie Bar', 'Smoothies', 'Scottsdale Rd', '#1F3A5F', 'Acai bowls, protein smoothies and cold-pressed juice.', 'Daily 7am–7pm', 'Acai bowl\nPeanut butter protein smoothie\nGreen juice', 'sunline.sample'),
  ];
  const offers = [
    offer(1, 'video_stories', '1 Reel + 3 Stories', 6, 3, [2, 3, 4, 5], 'Order the quesabirria plate. Golden hour on the patio films best.', [['Quesabirria plate', 1600], ['Quesabirria plate, consomé and horchata', 2400], ['Two quesabirria plates and two horchatas', 3900]]),
    offer(2, 'video', '1 TikTok (30s+)', 8, 2, [0, 1, 2, 3, 4], 'Show the noodle pull. Late-night visits welcome.', [['Tonkotsu ramen', 1600], ['Any ramen and pork gyoza', 2300], ['Two bowls of ramen', 3200]]),
    offer(3, 'stories', '1 Instagram Story', 10, 4, [1, 2, 3, 4, 5], 'Weekday mornings only. Try the prickly pear cold brew.', [['Lavender latte', 600], ['Lavender latte and an almond croissant', 1100], ['Two drinks and an almond croissant', 1700]]),
    offer(4, 'reel', '1 Instagram Reel', 3, 1, [4, 5, 6], 'Feature the patio and the smash burger.', [['Smash burger', 1500], ['Smash burger and charred broccolini', 2300], ['Two smash burgers and a side', 3600]]),
    offer(5, 'video_stories', '1 Reel + 3 Stories', 5, 1, [0, 3, 4, 5, 6], 'Film the oven. Margherita and hot honey pie are the hits.', [['Margherita pizza', 1600], ['Any pizza and wood-fired wings', 2900], ['Two pizzas and wings', 4500]]),
    offer(6, 'video_stories', '1 Reel + 3 Stories', 6, 0, [1, 2, 3, 4, 5, 6], '', [['Khao soi', 1700], ['Khao soi and mango sticky rice', 2600], ['Two entrees and mango sticky rice', 4200]]),
    offer(7, 'stories', '1 Instagram Story', 8, 2, [0, 5, 6], 'Weekend mornings. The prickly pear tart sells out by 11.', [['Butter croissant and a coffee', 800], ['Prickly pear tart and a coffee', 1200], ['Two pastries and two coffees', 2000]]),
    offer(8, 'video', '1 TikTok (30s+)', 10, 3, [0, 1, 2, 3, 4, 5, 6], 'Great for gym-content creators.', [['Any smoothie', 900], ['Acai bowl', 1400], ['Acai bowl and a smoothie', 2300]]),
  ];
  // Not listed anywhere. Only used to show the New offer form filled in (preview link #new-offer).
  offers.push({ ...offer(1, 'video', '1 TikTok (30s+)', 5, 0, [2, 3, 4, 5, 6], 'Film the tacos coming off the grill.', [['2 tacos', 800], ['3 tacos and a drink', 1400], ['Taco plate for two', 2800]]), id: 'example-taco', hidden: true, active: false });
  const claims = [
    // The sample creator's own visits
    claim('v1', 2, CREATOR_ID, 'booked', 'K7M2QX', 'Any ramen and pork gyoza', 2300),
    claim('v2', 3, CREATOR_ID, 'redeemed', 'R4T9BN', 'Lavender latte and an almond croissant', 1100, { visit_at: ago(6 * H), redeemed_at: ago(6 * H), bill_cents: 1450, deadline_at: ahead(42 * H), created_at: ago(3 * D) }),
    claim('v3', 5, CREATOR_ID, 'approved', 'P2W8LD', 'Any pizza and wood-fired wings', 2900, done(16, 3350, 'https://www.instagram.com/', { business_rating: 5, creator_rating: 5 })),
    claim('v4', 7, CREATOR_ID, 'approved', 'H6C3ZA', 'Prickly pear tart and a coffee', 1200, done(33, 1200, 'https://www.instagram.com/', { business_rating: 4 })),
    // Visits at the sample restaurant, as its owner sees them
    claim('r1', 1, 'c2', 'booked', 'D9F4KM', 'Two quesabirria plates and two horchatas', 3900, { tier: 3, coming_at: ago(1 * H), coming_note: 'Coming around 6:30 tonight' }),
    claim('r2', 1, 'c5', 'booked', 'B3N7YT', 'Quesabirria plate', 1600, { tier: 1 }),
    claim('r3', 1, 'c4', 'redeemed', 'M8Q2VC', 'Quesabirria plate, consomé and horchata', 2400, { visit_at: ago(20 * H), redeemed_at: ago(20 * H), bill_cents: 2850, deadline_at: ahead(28 * H) }),
    claim('r4', 1, 'c3', 'submitted', 'T5J6RW', 'Quesabirria plate', 1600, { tier: 1, visit_at: ago(3 * D), redeemed_at: ago(3 * D), bill_cents: 1600, post_url: 'https://www.instagram.com/', submitted_at: ago(2 * D), deadline_at: ago(1 * D) }),
    claim('r5', 1, 'c2', 'approved', 'X1G8HP', 'Two quesabirria plates and two horchatas', 3900, done(12, 4400, 'https://www.tiktok.com/', { tier: 3, creator_rating: 5 })),
    claim('r6', 1, 'c4', 'approved', 'L4S9EU', 'Quesabirria plate, consomé and horchata', 2400, done(24, 2400, 'https://www.tiktok.com/', { creator_rating: 5 })),
    claim('r7', 1, CREATOR_ID, 'approved', 'W7A5NK', 'Quesabirria plate, consomé and horchata', 2400, done(40, 2650, 'https://www.instagram.com/', { creator_rating: 4 })),
  ];
  const redemptions: Row[] = [];
  const add = (creator: string, n: number, spread: number) => {
    for (let i = 0; i < n; i++) redemptions.push({ id: creator + '-' + i, business_id: 'b1', creator_id: creator, created_at: ago(((i * spread) % 26 + 0.3) * D) });
  };
  add('c2', 14, 1.7); add('c4', 8, 2.9); add(CREATOR_ID, 5, 4.1); add('c3', 2, 1.3);
  const rate = (pkg: string, label: string, sort: number, c: number[]) => c.map((cents, i) => ({ package: pkg, label, tier: i + 1, comp_cents: cents, fee_cents: 0, sort }));
  return {
    profiles, businesses, offers, claims,
    code_redemptions: redemptions,
    rate_card: [
      ...rate('stories', '1 Instagram Story', 1, [800, 1000, 1200]), ...rate('reel', '1 Instagram Reel', 2, [1500, 1800, 2200]),
      ...rate('video', '1 TikTok (30s+)', 3, [1500, 1800, 2200]), ...rate('video_stories', '1 TikTok + 1 Instagram Story', 4, [2000, 2500, 3000]),
    ],
    notifications: [
      { id: 'n1', user_id: CREATOR_ID, title: 'Your post is due in 42 hours', body: 'Post about Desert Bloom Café and paste the link on the visit.', link: '/visits/v2', read: false, created_at: ago(6 * H) },
      { id: 'n2', user_id: CREATOR_ID, title: 'Post approved', body: 'Your post about Ocotillo Pizza Works was approved.', link: '/visits/v3', read: true, created_at: ago(15 * D) },
      { id: 'n3', user_id: OWNER_ID, title: '@devon.tries.it is coming today', body: 'Coming around 6:30 tonight.', link: '/visit/r1', read: false, created_at: ago(1 * H) },
    ],
    saved_offers: [{ creator_id: CREATOR_ID, offer_id: 'o6' }],
    invites: [], messages: [], strikes: [], restaurant_requests: [], leads: [], reports: [],
  };
}

const db = seed();
const FK: Record<string, [string, string]> = { offers: ['offers', 'offer_id'], businesses: ['businesses', 'business_id'], profiles: ['profiles', 'creator_id'], claims: ['claims', 'claim_id'] };

// ----- who is "signed in" -----
export type DemoRole = 'visitor' | 'creator' | 'business';
let role: DemoRole = 'visitor';
// Signing up as a restaurant in the preview starts a fresh one with nothing set up.
let ownerId = OWNER_ID;
const listeners = new Set<(evt: string, s: unknown) => void>();
const roleListeners = new Set<(r: DemoRole) => void>();
const uid = () => (role === 'creator' ? CREATOR_ID : role === 'business' ? ownerId : null);
const myBiz = () => db.businesses.find((b) => b.owner_id === ownerId)?.id;
const session = () => (uid() ? { user: { id: uid(), email: 'sample@example.com' } } : null);
export const demoRole = () => role;
export const onDemoRole = (fn: (r: DemoRole) => void) => { roleListeners.add(fn); return () => { roleListeners.delete(fn); }; };
export function setDemoRole(r: DemoRole) {
  role = r;
  listeners.forEach((fn) => fn('SIGNED_IN', session()));
  roleListeners.forEach((fn) => fn(r));
}

// ----- a small query builder with the parts of supabase-js the app uses -----
class Query implements PromiseLike<Row> {
  private filters: ((r: Row) => boolean)[] = [];
  private sorts: [string, boolean][] = [];
  private max = Infinity;
  private one = false;
  private head = false;
  private embeds: string[] = [];
  private byId = false;
  private write: null | { kind: 'insert' | 'update' | 'delete'; values?: Row | Row[] } = null;
  constructor(private table: string) {}
  select(cols = '*', opts?: { head?: boolean }) {
    this.head = !!opts?.head;
    this.embeds = Array.from(cols.matchAll(/(\w+)\s*\(/g)).map((m) => m[1]);
    return this;
  }
  insert(values: Row | Row[]) { this.write = { kind: 'insert', values }; return this; }
  upsert(values: Row | Row[]) { return this.insert(values); }
  update(values: Row) { this.write = { kind: 'update', values }; return this; }
  delete() { this.write = { kind: 'delete' }; return this; }
  eq(c: string, v: unknown) { if (c === 'id') this.byId = true; this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  not(c: string, _op: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) !== v); return this; }
  gte(c: string, v: any) { this.filters.push((r) => r[c] >= v); return this; } // eslint-disable-line @typescript-eslint/no-explicit-any
  lte(c: string, v: any) { this.filters.push((r) => r[c] <= v); return this; } // eslint-disable-line @typescript-eslint/no-explicit-any
  gt(c: string, v: any) { this.filters.push((r) => r[c] > v); return this; } // eslint-disable-line @typescript-eslint/no-explicit-any
  lt(c: string, v: any) { this.filters.push((r) => r[c] < v); return this; } // eslint-disable-line @typescript-eslint/no-explicit-any
  or() { return this; }
  ilike() { return this; }
  order(c: string, o?: { ascending?: boolean }) { this.sorts.push([c, o?.ascending !== false]); return this; }
  limit(n: number) { this.max = n; return this; }
  maybeSingle() { this.one = true; return this; }
  single() { this.one = true; return this; }
  private embed(r: Row, names: string[]): Row {
    const out = { ...r };
    for (const name of names) {
      const fk = FK[name];
      if (!fk || !(fk[1] in r)) continue;
      const hit = (db[fk[0]] ?? []).find((x) => x.id === r[fk[1]]);
      out[name] = hit ? this.embed(hit, name === 'claims' ? ['profiles', 'businesses'] : []) : null;
    }
    return out;
  }
  private run(): Row {
    const rows = (db[this.table] ??= []);
    const scoped = this.table === 'notifications' ? rows.filter((r) => r.user_id === uid()) : rows;
    const match = scoped.filter((r) => (this.byId || !r.hidden) && this.filters.every((f) => f(r)));
    if (this.write?.kind === 'insert') {
      const list = (Array.isArray(this.write.values) ? this.write.values : [this.write.values!]).map((v) => ({ id: 'new' + Math.random().toString(36).slice(2, 8), created_at: new Date().toISOString(), ...defaults(this.table), ...v, ...filled(this.table, v) }));
      rows.push(...list);
      return { data: this.one ? list[0] : list, error: null };
    }
    if (this.write?.kind === 'update') { match.forEach((r) => Object.assign(r, this.write!.values)); return { data: this.one ? match[0] ?? null : match, error: null }; }
    if (this.write?.kind === 'delete') { db[this.table] = rows.filter((r) => !match.includes(r)); return { data: null, error: null }; }
    let list = [...match];
    for (const [c, asc] of [...this.sorts].reverse()) list.sort((a, b) => (a[c] === b[c] ? 0 : (a[c] ?? '') < (b[c] ?? '') ? -1 : 1) * (asc ? 1 : -1));
    const count = list.length;
    if (this.head) return { data: null, count, error: null };
    list = list.slice(0, this.max).map((r) => this.embed(r, this.embeds));
    return { data: this.one ? list[0] ?? null : list, count, error: null };
  }
  then<A = Row, B = never>(ok?: ((v: Row) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return new Promise<Row>((res) => setTimeout(() => res(this.run()), 60)).then(ok, bad);
  }
}

// What the database would fill in on its own for a new restaurant or offer.
function defaults(table: string): Row {
  if (table === 'businesses') return { is_demo: false, paused: false, rating_avg: null, rating_count: 0, verified: false };
  if (table === 'offers') return { spots_claimed: 0, active: true, bonus_cents: 0, post_window_hours: 48, min_followers: 0, visit_note: '', notes: '' };
  return {};
}
function filled(table: string, v: Row): Row {
  if (table === 'businesses') return { photo_url: v.photo_url || art(v.brand_color || '#1E4D3B', 2), gallery: v.gallery?.length ? v.gallery : [art(v.brand_color || '#1E4D3B', 2), art(v.brand_color || '#1E4D3B', 3)] };
  if (table === 'offers') {
    const keys = Object.keys(v.rewards ?? {});
    const label = db.rate_card.find((r) => r.package === v.package)?.label ?? v.deliverables;
    return { tiers: keys.map(Number), deliverables: label, comp_cents: Math.max(0, ...keys.map((k) => v.rewards[k].cents)) };
  }
  return {};
}
const tokenOf = (id: string) => Array.from(id).map((ch) => ch.charCodeAt(0).toString(16)).join('').padStart(32, '0').slice(-32);
const find = (table: string, id: unknown) => (db[table] ?? []).find((r) => r.id === id);
const code6 = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

function rpc(fn: string, a: Row = {}): Row {
  const me = find('profiles', uid());
  switch (fn) {
    case 'claim_offer': {
      const o = find('offers', a.p_offer_id)!;
      const tier = me?.tier ?? 1;
      let r = o.rewards['1'] ?? Object.values(o.rewards)[0];
      for (let t = tier; t >= 1; t--) if (o.rewards[String(t)]) { r = o.rewards[String(t)]; break; }
      const c = claim('v' + Date.now(), Number(String(o.id).slice(1)), uid()!, 'booked', code6(), r.item, r.cents, { tier, visit_at: ahead(7 * D), created_at: new Date().toISOString(), offer_id: o.id, business_id: o.business_id });
      db.claims.push(c); o.spots_claimed += 1;
      return c;
    }
    case 'claim_and_check_in': {
      const o = find('offers', a.p_offer_id)!;
      const tier = me?.tier ?? 1;
      let r = o.rewards['1'] ?? Object.values(o.rewards)[0];
      for (let t = tier; t >= 1; t--) if (o.rewards[String(t)]) { r = o.rewards[String(t)]; break; }
      const now = new Date().toISOString();
      const c = claim('v' + Date.now(), Number(String(o.id).slice(1)), uid()!, 'redeemed', code6(), r.item, r.cents, { tier, visit_at: now, created_at: now, offer_id: o.id, business_id: o.business_id, bill_cents: r.cents, redeemed_at: now, deadline_at: ahead(48 * H) });
      db.claims.push(c); o.spots_claimed += 1;
      return c;
    }
    case 'cancel_claim': { const c = find('claims', a.p_claim_id); if (c) c.status = 'cancelled'; return {}; }
    case 'announce_visit': { const c = find('claims', a.p_claim_id); if (c) { c.coming_at = new Date().toISOString(); c.coming_note = a.p_note ?? ''; } return {}; }
    case 'submit_post': { const c = find('claims', a.p_claim_id); if (c) { c.status = 'submitted'; c.post_url = a.p_url; c.submitted_at = new Date().toISOString(); } return {}; }
    case 'rate_business': { const c = find('claims', a.p_claim_id); if (c) c.business_rating = a.p_stars; return {}; }
    case 'redeem_claim': {
      const c = db.claims.find((x) => x.code === a.p_code && x.status === 'booked' && x.business_id === myBiz());
      if (!c) throw new Error('No active code matches. In this preview, try D9F4KM.');
      Object.assign(c, { status: 'redeemed', bill_cents: a.p_bill_cents, redeemed_at: new Date().toISOString(), visit_at: new Date().toISOString(), deadline_at: ahead(48 * H) });
      return { ...c, profiles: find('profiles', c.creator_id) };
    }
    // Check-in by QR: the token stands for a restaurant. In the preview it is just the restaurant's id, padded.
    case 'my_checkin_token': return tokenOf(String(myBiz())) as unknown as Row;
    case 'demo_scan_token': {
      const c = db.claims.filter((x) => x.creator_id === uid() && x.status === 'booked').sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))[0];
      if (!c) throw new Error('Claim an offer first, then check in.');
      return tokenOf(String(c.business_id)) as unknown as Row;
    }
    case 'check_in': {
      const c = db.claims.find((x) => x.creator_id === uid() && x.status === 'booked' && tokenOf(String(x.business_id)) === a.p_token);
      if (!c) throw new Error('You have no open claim at this restaurant.');
      Object.assign(c, { status: 'redeemed', bill_cents: c.comp_cents, redeemed_at: new Date().toISOString(), visit_at: new Date().toISOString(), deadline_at: ahead(48 * H) });
      return c;
    }
    case 'log_follower_code': {
      const p = db.profiles.find((x) => x.promo_code === String(a.p_code).toUpperCase());
      if (!p) throw new Error('No creator has that code. In this preview, try DEVON10.');
      db.code_redemptions.push({ id: 'cr' + Date.now(), business_id: myBiz(), creator_id: p.id, created_at: new Date().toISOString() });
      return p.handle;
    }
    case 'send_message': db.messages.push({ id: 'm' + Date.now(), claim_id: a.p_claim_id, sender_id: uid(), body: a.p_body, created_at: new Date().toISOString() }); return {};
    case 'mark_notifications_read': db.notifications.forEach((n) => { if (n.user_id === uid()) n.read = true; }); return {};
    case 'business_posts': return db.claims.filter((c) => c.business_id === a.p_business && c.status === 'approved').map((c) => ({ handle: find('profiles', c.creator_id)?.handle ?? null, post_url: c.post_url, approved_at: c.approved_at }));
    case 'creator_posts': return db.claims.filter((c) => c.creator_id === a.p_creator && c.status === 'approved').map((c) => ({ business_name: find('businesses', c.business_id)?.name, post_url: c.post_url, approved_at: c.approved_at }));
    default: return {};
  }
}

const later = <T,>(fn: () => T) => new Promise<T>((res) => setTimeout(() => res(fn()), 80));
const signIn = (r: DemoRole) => later(() => { setDemoRole(r); return { data: { session: session(), user: session()?.user ?? null }, error: null }; });

export const demoClient = {
  from: (table: string) => new Query(table),
  rpc: (fn: string, args?: Row) => later(() => { try { return { data: rpc(fn, args), error: null }; } catch (e) { return { data: null, error: { message: (e as Error).message } }; } }),
  auth: {
    getSession: () => Promise.resolve({ data: { session: session() }, error: null }),
    onAuthStateChange: (fn: (evt: string, s: unknown) => void) => { listeners.add(fn); return { data: { subscription: { unsubscribe: () => listeners.delete(fn) } } }; },
    signOut: () => signIn('visitor'),
    signUp: (x: { options?: { data?: { role?: string; full_name?: string } } }) => {
      const biz = x?.options?.data?.role === 'business';
      if (biz) { ownerId = NEW_OWNER_ID; const p = find('profiles', NEW_OWNER_ID); if (p && x.options?.data?.full_name) p.full_name = x.options.data.full_name; }
      return signIn(biz ? 'business' : 'creator');
    },
    signInWithPassword: () => signIn('creator'),
    signInWithOAuth: () => signIn('creator'),
    updateUser: () => Promise.resolve({ data: {}, error: null }),
  },
  storage: { from: () => ({ upload: () => Promise.resolve({ error: { message: 'Photo upload is off in this preview.' } }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
};
