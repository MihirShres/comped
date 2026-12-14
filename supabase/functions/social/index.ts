// Links a creator's Instagram or TikTok account to their On the House profile.
//
// POST /social/start            signed-in creator asks for the Instagram or TikTok sign-in address
// GET  /social/callback/:platform   Instagram or TikTok sends the creator back here with a code
// POST /social/refresh          signed-in creator re-reads their follower counts
// GET  /social/status           which platforms are switched on (keys present)
//
// Keys live in Supabase edge function secrets, never in the repo:
//   INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET
// Optional: APP_URL (where to send the creator afterwards), TIKTOK_SCOPES,
//   TIKTOK_VERIFY_NAME + TIKTOK_VERIFY_CONTENT (the file TikTok asks for to prove we own this address).
//
// Deployed with verify_jwt off because the callback has no sign-in. start and refresh check the sign-in themselves.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://app.onthehouseapp.com').replace(/\/$/, '');
const FN_URL = `${SUPABASE_URL}/functions/v1/social`;

const IG_ID = (Deno.env.get('INSTAGRAM_APP_ID') ?? '').trim();
const IG_SECRET = (Deno.env.get('INSTAGRAM_APP_SECRET') ?? '').trim();
const TT_KEY = (Deno.env.get('TIKTOK_CLIENT_KEY') ?? '').trim();
const TT_SECRET = (Deno.env.get('TIKTOK_CLIENT_SECRET') ?? '').trim();
const TT_SCOPES = Deno.env.get('TIKTOK_SCOPES') ?? 'user.info.basic,user.info.profile,user.info.stats';
const IG_SCOPES = 'instagram_business_basic';

type Platform = 'instagram' | 'tiktok';
const isPlatform = (p: unknown): p is Platform => p === 'instagram' || p === 'tiktok';
const enabled = (p: Platform) => (p === 'instagram' ? !!IG_ID && !!IG_SECRET : !!TT_KEY && !!TT_SECRET);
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
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return body;
}

// ---------- Instagram (Instagram API with Instagram Login) ----------
async function instagramProfile(access: string): Promise<Account> {
  const me = await get(`https://graph.instagram.com/me?fields=user_id,username,account_type,followers_count&access_token=${encodeURIComponent(access)}`);
  if (!me.username) throw new Error('instagram profile empty');
  return { uid: String(me.user_id ?? me.id), username: me.username, followers: Number(me.followers_count ?? 0), accountType: String(me.account_type ?? '') };
}
async function instagramExchange(code: string): Promise<{ tokens: Tokens; account: Account }> {
  const first = await form('https://api.instagram.com/oauth/access_token', {
    client_id: IG_ID, client_secret: IG_SECRET, grant_type: 'authorization_code', redirect_uri: redirectUri('instagram'), code,
  });
  const short = first.data?.[0]?.access_token ?? first.access_token;
  if (!short) throw new Error('instagram token missing');
  // Swap the 1 hour token for one that lasts about 60 days.
  const long = await get(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(IG_SECRET)}&access_token=${encodeURIComponent(short)}`);
  const access = long.access_token ?? short;
  return { tokens: { access, refresh: null, expiresIn: long.expires_in ?? 3600, scopes: IG_SCOPES }, account: await instagramProfile(access) };
}

// ---------- TikTok (Login Kit for Web + Display API) ----------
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
    ? new URLSearchParams({ client_id: IG_ID, redirect_uri: redirectUri(platform), response_type: 'code', scope: IG_SCOPES, state })
    : new URLSearchParams({ client_key: TT_KEY, redirect_uri: redirectUri(platform), response_type: 'code', scope: TT_SCOPES, state });
  const base = platform === 'instagram' ? 'https://www.instagram.com/oauth/authorize' : 'https://www.tiktok.com/v2/auth/authorize/';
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
      await save(ticket.user_id, platform, tokens, account);
    } else {
      const tokens = await tiktokToken({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(platform) });
      await save(ticket.user_id, platform, tokens, await tiktokProfile(tokens.access));
    }
  } catch (e) {
    const msg = (e as Error).message;
    console.error('link failed', platform, msg);
    return back('link_error=' + (msg.includes('already_linked') ? 'already_linked' : 'failed'));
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
        let tokens: Tokens = { access: row.access_token, refresh: null, expiresIn: null, scopes: row.scopes };
        // Instagram tokens last about 60 days and can be renewed once they are a day old.
        if (Date.now() - new Date(row.updated_at).getTime() > 24 * 3600_000) {
          const r = await get(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(row.access_token)}`);
          if (r.access_token) tokens = { access: r.access_token, refresh: null, expiresIn: r.expires_in ?? null, scopes: row.scopes };
        }
        const account = await instagramProfile(tokens.access);
        if (tokens.expiresIn) await save(userId, platform, tokens, account);
        else {
          const { error } = await admin.rpc('apply_social_link', { p_user: userId, p_platform: platform, p_uid: account.uid, p_username: account.username, p_followers: account.followers, p_account_type: account.accountType });
          if (error) throw new Error(error.message);
        }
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
