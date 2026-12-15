-- 0012: creators link their Instagram and TikTok accounts.
-- The "social" edge function sends the creator to Instagram or TikTok to sign in, then reads
-- the username and follower count straight from the platform and saves them here.
-- A linked account sets the profile's handle, follower count and verified badge, and the
-- creator can no longer type those in by hand.
-- Nothing here is writable from the browser. Only the edge function (service role) writes.

create table public.social_accounts (
  creator_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok')),
  platform_user_id text not null,
  username text not null,
  followers integer not null default 0 check (followers >= 0),
  account_type text not null default '',
  linked_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  primary key (creator_id, platform),
  -- one Instagram or TikTok account can only back one On the House account
  unique (platform, platform_user_id)
);
alter table public.social_accounts enable row level security;
create policy social_accounts_read on public.social_accounts for select to authenticated
  using (creator_id = (select auth.uid()) or public.is_admin());
revoke all on public.social_accounts from anon, authenticated;
grant select on public.social_accounts to authenticated;

-- Access tokens from Instagram and TikTok. Never readable from the browser.
create table public.social_tokens (
  creator_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok')),
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  scopes text not null default '',
  updated_at timestamptz not null default now(),
  primary key (creator_id, platform)
);
alter table public.social_tokens enable row level security;
revoke all on public.social_tokens from anon, authenticated;

-- One-time tickets that tie a trip to Instagram or TikTok back to the signed-in creator.
create table public.social_oauth_states (
  state text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok')),
  created_at timestamptz not null default now()
);
alter table public.social_oauth_states enable row level security;
revoke all on public.social_oauth_states from anon, authenticated;

-- Copy the biggest linked account onto the profile. No linked account = not verified.
create or replace function public.sync_social_profile(p_user uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v public.social_accounts;
begin
  select * into v from public.social_accounts
   where creator_id = p_user order by followers desc, linked_at limit 1;
  if found then
    update public.profiles
       set platform = v.platform, handle = v.username, followers = v.followers, verified = true
     where id = p_user;
  else
    update public.profiles set verified = false where id = p_user;
  end if;
end $function$;

-- Called by the edge function after Instagram or TikTok confirms the account.
create or replace function public.apply_social_link(
  p_user uuid, p_platform text, p_uid text, p_username text, p_followers integer, p_account_type text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if not exists (select 1 from public.profiles where id = p_user and role = 'creator') then
    raise exception 'not_creator';
  end if;
  if exists (select 1 from public.social_accounts
              where platform = p_platform and platform_user_id = p_uid and creator_id <> p_user) then
    raise exception 'already_linked';
  end if;
  insert into public.social_accounts (creator_id, platform, platform_user_id, username, followers, account_type)
  values (p_user, p_platform, p_uid, p_username, greatest(coalesce(p_followers, 0), 0), coalesce(p_account_type, ''))
  on conflict (creator_id, platform) do update
    set platform_user_id = excluded.platform_user_id, username = excluded.username,
        followers = excluded.followers, account_type = excluded.account_type, checked_at = now();
  perform public.sync_social_profile(p_user);
end $function$;

-- The creator removes a link themselves.
create or replace function public.unlink_social(p_platform text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from public.social_tokens where creator_id = auth.uid() and platform = p_platform;
  delete from public.social_accounts where creator_id = auth.uid() and platform = p_platform;
  perform public.sync_social_profile(auth.uid());
end $function$;

revoke all on function public.sync_social_profile(uuid) from public, anon, authenticated;
revoke all on function public.apply_social_link(uuid, text, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.apply_social_link(uuid, text, text, text, integer, text) to service_role;
grant execute on function public.sync_social_profile(uuid) to service_role;
revoke all on function public.unlink_social(text) from public, anon;
grant execute on function public.unlink_social(text) to authenticated;

-- Profile guard: same as before, plus a creator with a linked account can't type over
-- the handle, platform or follower count that came from Instagram or TikTok.
CREATE OR REPLACE FUNCTION public.guard_profile_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_code text; v_base text;
begin
  if current_setting('comped.signup', true) is distinct from '1' then
    new.role := old.role;
  end if;
  new.created_at := old.created_at;
  if current_user in ('authenticated', 'anon') then
    new.agreed_at := old.agreed_at;
    new.tier_locked := old.tier_locked;
    new.status := old.status;
    new.suspended_until := old.suspended_until;
    new.strikes := old.strikes;
    new.promo_code := old.promo_code;
    new.is_admin := old.is_admin;
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;
    new.posts_approved := old.posts_approved;
    new.posts_on_time := old.posts_on_time;
    new.customers_sent := old.customers_sent;
    if exists (select 1 from public.social_accounts s where s.creator_id = new.id) then
      new.handle := old.handle;
      new.followers := old.followers;
      new.platform := old.platform;
    end if;
    -- changing the handle or follower count drops the verified badge until On the House re-checks
    if new.handle is distinct from old.handle or new.followers is distinct from old.followers or new.platform is distinct from old.platform then
      new.verified := false;
    else
      new.verified := old.verified;
    end if;
    if old.tier_locked then new.tier := old.tier; end if;
  end if;
  if not new.tier_locked then
    new.tier := case when new.followers >= 10000 then 3 when new.followers >= 5000 then 2 else 1 end;
  end if;
  if new.role = 'creator' and new.promo_code is null and coalesce(new.handle, '') <> '' then
    v_base := upper(left(regexp_replace(new.handle, '[^a-zA-Z0-9]', '', 'g'), 8));
    if v_base = '' then v_base := 'COMP'; end if;
    loop
      v_code := v_base || (10 + floor(random() * 90))::int::text;
      exit when not exists (select 1 from public.profiles p where p.promo_code = v_code);
    end loop;
    new.promo_code := v_code;
  end if;
  return new;
end $function$;
