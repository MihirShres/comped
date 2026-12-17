// Links a creator's Instagram or TikTok account to their On the House profile.
//
// POST /social/start            signed-in creator asks for the Instagram or TikTok sign-in address
// GET  /social/callback/:platform   Instagram or TikTok sends the creator back here with a code
// POST /social/refresh          signed-in creator re-reads their follower counts
// GET  /social/status           which platforms are switched on (keys present)
//
// Keys live in Supabase edge function secrets, never in the repo:
//   INSTAGRAM_APP_SECRET (the Meta app secret from App settings > Basic), TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET
// Not secret, so they have defaults here: INSTAGRAM_APP_ID (the Meta app ID) and INSTAGRAM_CONFIG_ID (the Unified login configuration).
// Optional: APP_URL (where to send the creator afterwards), TIKTOK_SCOPES, MIN_FOLLOWERS_TO_CHECK,
//   MIN_POSTS, TIKTOK_MIN_VIEW_RATE, INSTAGRAM_MIN_ENGAGEMENT (the bought-followers check, see looksReal),
//   TIKTOK_VERIFY_NAME + TIKTOK_VERIFY_CONTENT (the file TikTok asks for to prove we own this address).
//
// Deployed with verify_jwt off because the callback has no sign-in. start and refresh check the sign-in themselves.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://app.onthehouseapp.com').replace(/\/$/, '');
const FN_URL = `${SUPABASE_URL}/functions/v1/social`;

// Meta app "Shake On It". Meta's Unified login (new apps can't use Instagram login any more) signs people in
// through facebook.com with a configuration id instead of a list of scopes.
const IG_ID = (Deno.env.get('INSTAGRAM_APP_ID') ?? '').trim() || '1035461796275868';
const IG_CONFIG = (Deno.env.get('INSTAGRAM_CONFIG_ID') ?? '').trim() || '936307412903550';
const GRAPH = 'https://graph.facebook.com';
const IG_SECRET = (Deno.env.get('INSTAGRAM_APP_SECRET') ?? '').trim();
const TT_KEY = (Deno.env.get('TIKTOK_CLIENT_KEY') ?? '').trim();
const TT_SECRET = (Deno.env.get('TIKTOK_CLIENT_SECRET') ?? '').trim();
const TT_SCOPES = Deno.env.get('TIKTOK_SCOPES') ?? 'user.info.basic,user.info.profile,user.info.stats,video.list';
const IG_SCOPES = 'unified_login';

type Platform = 'instagram' | 'tiktok';
const isPlatform = (p: unknown): p is Platform => p === 'instagram' || p === 'tiktok';
const enabled = (p: Platform) => (p === 'instagram' ? !!IG_SECRET : !!TT_KEY && !!TT_SECRET);
const redirectUri = (p: Platform) => `${FN_URL}/callback/${p}`;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const back = (query: string) => Response.redirect(`${APP_URL}/profile?${query}`, 302);

interface Account { uid: string; username: string; followers: number; accountType: string }

// ---------- Bought-followers check ----------
// An account that bought followers has a big follower count and almost no activity on its posts.
// At link time we read the last 20 public posts and compare the middle (median) post with the follower count.
//   TikTok: views on the median post must be at least 2% of followers.
//   Instagram: likes plus comments on the median post must be at least 0.3% of followers.
// The account also needs at least 3 public posts. Accounts under 1,000 followers are not checked (they can't claim anyway).
const num = (name: string, fallback: number) => { const n = Number(Deno.env.get(name)); return Number.isFinite(n) && n > 0 ? n : fallback; };
const CHECK_FROM = num('MIN_FOLLOWERS_TO_CHECK', 1000);
const MIN_POSTS = num('MIN_POSTS', 3);
const MIN_RATE: Record<Platform, number> = { tiktok: num('TIKTOK_MIN_VIEW_RATE', 0.02), instagram: num('INSTAGRAM_MIN_ENGAGEMENT', 0.003) };
interface Post { at: number; activity: number }

export function looksReal(platform: Platform, followers: number, posts: Post[], now = Date.now()): { ok: boolean; reason: '' | 'few_posts' | 'low_activity'; median: number; rate: number; counted: number } {
  if (followers < CHECK_FROM) return { ok: true, reason: '', median: 0, rate: 0, counted: posts.length };
  // A post from the last day has not had time to be seen, so leave it out when there are enough older ones.
  const settled = posts.filter((p) => now - p.at > 24 * 3600_000);
  const use = settled.length >= MIN_POSTS ? settled : posts;
  if (use.length < MIN_POSTS) return { ok: false, reason: 'few_posts', median: 0, rate: 0, counted: use.length };
  const sorted = use.map((p) => p.activity).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const rate = median / followers;
  return { ok: rate >= MIN_RATE[platform], reason: rate >= MIN_RATE[platform] ? '' : 'low_activity', median, rate, counted: use.length };
}
function assertReal(platform: Platform, account: Account, posts: Post[]) {
  const r = looksReal(platform, account.followers, posts);
  console.log('activity check', platform, account.username, `followers=${account.followers} posts=${r.counted} median=${r.median} rate=${(r.rate * 100).toFixed(2)}% ok=${r.ok}`);
  if (!r.ok) throw new Error(r.reason);
}
interface Tokens { access: string; refresh: string | null; expiresIn: number | null; scopes: string }

async function signedInUser(req: Request): Promise<string | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}

async function form(url: string, fields: Record<string, string>) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return body;
}
async function get(url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, { headers });
  const body = await res.json().catch(() => ({}));
  // Host, path and the platform's own reason. Never the query, which carries the token.
  if (!res.ok) throw new Error(`${new URL(url).host}${new URL(url).pathname} ${res.status} ${body?.error?.message ?? ''}`);
  return body;
}

// ---------- Instagram (Instagram API with Unified login) ----------
// The token is a business system-user token that does not expire. It reaches the Instagram accounts the person picked at sign-in.
async function instagramProfile(access: string, wantId?: string): Promise<Account> {
  const tok = `access_token=${encodeURIComponent(access)}`;
  const list = await get(`${GRAPH}/me/assigned_instagram_accounts?${tok}`);
  const ids = ((list.data ?? []) as Record<string, unknown>[]).map((a) => String(a.id ?? '')).filter(Boolean);
  if (!ids.length) throw new Error('instagram no account shared');
  const accounts: Account[] = [];
  for (const id of wantId && ids.includes(wantId) ? [wantId] : ids.slice(0, 5)) {
    const me = await get(`${GRAPH}/${id}?fields=username,followers_count&${tok}`);
    if (me.username) accounts.push({ uid: id, username: String(me.username), followers: Number(me.followers_count ?? 0), accountType: 'professional' });
  }
  if (!accounts.length) throw new Error('instagram profile empty');
  // More than one shared: take the biggest.
  return accounts.sort((x, y) => y.followers - x.followers)[0];
}
async function instagramExchange(code: string): Promise<{ tokens: Tokens; account: Account }> {
  const q = new URLSearchParams({ client_id: IG_ID, client_secret: IG_SECRET, redirect_uri: redirectUri('instagram'), code });
  const res = await fetch(`${GRAPH}/oauth/access_token?${q}`);
  const t = await res.json().catch(() => ({}));
  // Lengths only, never the values.
  if (!t.access_token) throw new Error(`instagram token refused: ${t.error?.message ?? res.status} (app id ${IG_ID.length} chars, secret ${IG_SECRET.length} chars)`);
  return { tokens: { access: t.access_token, refresh: null, expiresIn: t.expires_in ?? null, scopes: IG_SCOPES }, account: await instagramProfile(t.access_token) };
}

async function instagramPosts(access: string, id: string): Promise<Post[]> {
  const res = await get(`${GRAPH}/${id}/media?fields=timestamp,like_count,comments_count&limit=20&access_token=${encodeURIComponent(access)}`);
  return ((res.data ?? []) as Record<string, unknown>[]).map((m) => ({ at: new Date(String(m.timestamp)).getTime(), activity: Number(m.like_count ?? 0) + Number(m.comments_count ?? 0) }));
}

// ---------- TikTok (Login Kit for Web + Display API) ----------
async function tiktokPosts(access: string): Promise<Post[]> {
  const res = await fetch('https://open.tiktokapis.com/v2/video/list/?fields=id,create_time,view_count,like_count,comment_count,share_count', {
    method: 'POST', headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ max_count: 20 }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`tiktok video list ${res.status} ${body?.error?.code ?? ''} ${body?.error?.message ?? ''}`);
  return ((body.data?.videos ?? []) as Record<string, unknown>[]).map((v) => ({ at: Number(v.create_time ?? 0) * 1000, activity: Number(v.view_count ?? 0) }));
}
async function tiktokProfile(access: string): Promise<Account> {
  const res = await get('https://open.tiktokapis.com/v2/user/info/?fields=open_id,username,display_name,follower_count,is_verified', { Authorization: `Bearer ${access}` });
  const u = res.data?.user;
  if (!u?.open_id) throw new Error('tiktok profile empty');
  return { uid: String(u.open_id), username: u.username ?? u.display_name ?? '', followers: Number(u.follower_count ?? 0), accountType: u.is_verified ? 'verified' : '' };
}
async function tiktokToken(fields: Record<string, string>): Promise<Tokens> {
  const t = await form('https://open.tiktokapis.com/v2/oauth/token/', { client_key: TT_KEY, client_secret: TT_SECRET, ...fields });
  // TikTok answers 200 even when it refuses, with the reason in the body.
  // Lengths only, never the values: a cut-off or doubled paste shows up as a wrong length.
  if (!t.access_token) throw new Error(`tiktok token refused: ${t.error ?? 'unknown'} ${t.error_description ?? ''} (key ${TT_KEY.length} chars, secret ${TT_SECRET.length} chars, same=${TT_KEY === TT_SECRET})`);
  return { access: t.access_token, refresh: t.refresh_token ?? null, expiresIn: t.expires_in ?? null, scopes: t.scope ?? TT_SCOPES };
}

async function save(userId: string, platform: Platform, tokens: Tokens, account: Account) {
  const { error } = await admin.rpc('apply_social_link', {
    p_user: userId, p_platform: platform, p_uid: account.uid, p_username: account.username,
    p_followers: account.followers, p_account_type: account.accountType,
  });
  if (error) throw new Error(error.message);
  const { error: tokenError } = await admin.from('social_tokens').upsert({
    creator_id: userId, platform, access_token: tokens.access, refresh_token: tokens.refresh, scopes: tokens.scopes,
    expires_at: tokens.expiresIn ? new Date(Date.now() + tokens.expiresIn * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
  });
  if (tokenError) throw new Error(tokenError.message);
}

async function start(req: Request) {
  const userId = await signedInUser(req);
  if (!userId) return json({ error: 'Sign in first' }, 401);
  const { platform } = await req.json().catch(() => ({}));
  if (!isPlatform(platform)) return json({ error: 'Pick Instagram or TikTok' }, 400);
  if (!enabled(platform)) return json({ error: 'Linking is not switched on yet' }, 400);
  const { data: prof } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
  if (prof?.role !== 'creator') return json({ error: 'Only creator accounts link Instagram or TikTok' }, 400);

  await admin.from('social_oauth_states').delete().lt('created_at', new Date(Date.now() - 3600_000).toISOString());
  const state = crypto.randomUUID() + crypto.randomUUID().replaceAll('-', '');
  const { error } = await admin.from('social_oauth_states').insert({ state, user_id: userId, platform });
  if (error) return json({ error: 'Could not start. Try again.' }, 500);

  const q = platform === 'instagram'
    ? new URLSearchParams({ client_id: IG_ID, config_id: IG_CONFIG, redirect_uri: redirectUri(platform), response_type: 'code', override_default_response_type: 'true', state })
    : new URLSearchParams({ client_key: TT_KEY, redirect_uri: redirectUri(platform), response_type: 'code', scope: TT_SCOPES, state });
  const base = platform === 'instagram' ? 'https://www.facebook.com/dialog/oauth' : 'https://www.tiktok.com/v2/auth/authorize/';
  return json({ url: `${base}?${q}` });
}

async function callback(platform: Platform, url: URL) {
  const state = url.searchParams.get('state') ?? '';
  const code = (url.searchParams.get('code') ?? '').replace(/#_$/, '');
  // The ticket works once. It is deleted whether or not the rest succeeds.
  const { data: ticket } = await admin.from('social_oauth_states').delete().eq('state', state).select().maybeSingle();
  if (!ticket || ticket.platform !== platform || Date.now() - new Date(ticket.created_at).getTime() > 15 * 60_000) return back('link_error=expired');
  if (url.searchParams.get('error') || !code) return back('link_error=cancelled');
  try {
    if (platform === 'instagram') {
      const { tokens, account } = await instagramExchange(code);
      assertReal(platform, account, await instagramPosts(tokens.access, account.uid));
      await save(ticket.user_id, platform, tokens, account);
    } else {
      const tokens = await tiktokToken({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(platform) });
      const account = await tiktokProfile(tokens.access);
      assertReal(platform, account, await tiktokPosts(tokens.access));
      await save(ticket.user_id, platform, tokens, account);
    }
  } catch (e) {
    const msg = (e as Error).message;
    console.error('link failed', platform, msg);
    return back('link_error=' + (['already_linked', 'low_activity', 'few_posts'].find((k) => msg.includes(k)) ?? 'failed'));
  }
  return back('linked=' + platform);
}

async function refresh(req: Request) {
  const userId = await signedInUser(req);
  if (!userId) return json({ error: 'Sign in first' }, 401);
  const { data: rows } = await admin.from('social_tokens').select('*').eq('creator_id', userId);
  const failed: Platform[] = [];
  for (const row of rows ?? []) {
    const platform = row.platform as Platform;
    try {
      if (!enabled(platform)) throw new Error('off');
      if (platform === 'tiktok') {
        // TikTok access tokens last a day, so get a new one each time.
        const tokens = row.refresh_token ? await tiktokToken({ grant_type: 'refresh_token', refresh_token: row.refresh_token }) : { access: row.access_token, refresh: null, expiresIn: null, scopes: row.scopes };
        await save(userId, platform, tokens, await tiktokProfile(tokens.access));
      } else {
        // The Instagram token does not expire. Re-read the same account that was linked.
        const { data: was } = await admin.from('social_accounts').select('platform_user_id').eq('creator_id', userId).eq('platform', 'instagram').maybeSingle();
        const account = await instagramProfile(row.access_token, was?.platform_user_id ?? undefined);
        const { error } = await admin.rpc('apply_social_link', { p_user: userId, p_platform: platform, p_uid: account.uid, p_username: account.username, p_followers: account.followers, p_account_type: account.accountType });
        if (error) throw new Error(error.message);
      }
    } catch (e) {
      console.error('refresh failed', platform, (e as Error).message);
      failed.push(platform);
    }
  }
  return json({ failed });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^.*?\/social/, '').replace(/\/$/, '') || '/';
  try {
    if (req.method === 'GET' && path === '/status') return json({ instagram: enabled('instagram'), tiktok: enabled('tiktok') });
    if (req.method === 'POST' && path === '/start') return await start(req);
    if (req.method === 'POST' && path === '/refresh') return await refresh(req);
    const cb = path.match(/^\/callback\/(instagram|tiktok)$/);
    if (req.method === 'GET' && cb) return await callback(cb[1] as Platform, url);
    // TikTok checks we own this address by fetching a small text file from it.
    const verifyName = Deno.env.get('TIKTOK_VERIFY_NAME');
    if (req.method === 'GET' && verifyName && path === '/' + verifyName) {
      return new Response(Deno.env.get('TIKTOK_VERIFY_CONTENT') ?? '', { headers: { 'Content-Type': 'text/plain' } });
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('social error', (e as Error).message);
    return json({ error: 'Something went wrong' }, 500);
  }
});
