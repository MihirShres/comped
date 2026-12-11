-- Google and Apple sign in, 2026-12-11.
-- Email sign up asks for role and the 18+ / rules checkbox before the account exists.
-- Google and Apple create the account first, so those people finish on a one-time screen
-- that calls finish_signup(). agreed_at records when they ticked the box.

begin;

alter table public.profiles add column if not exists agreed_at timestamptz;

-- Everyone who joined before today signed up with email and ticked the box.
update public.profiles set agreed_at = created_at where agreed_at is null;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, role, full_name, agreed_at)
  values (new.id,
          case when new.raw_user_meta_data->>'role' = 'business' then 'business' else 'creator' end,
          coalesce(left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), 80), ''),
          -- email sign up only works with the box ticked; Google and Apple confirm on the next screen
          case when coalesce(new.raw_app_meta_data->>'provider', 'email') = 'email' then now() end);
  return new;
end $function$
;

-- Role is locked except inside finish_signup().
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
    -- changing the handle or follower count drops the verified badge until Comped re-checks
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
end $function$
;

-- One time, for a new Google or Apple account: pick creator or business, confirm 18+ and the rules.
CREATE OR REPLACE FUNCTION public.finish_signup(p_role text, p_full_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_prof public.profiles;
begin
  select * into v_prof from public.profiles where id = auth.uid();
  if not found then raise exception 'Sign in first'; end if;
  if v_prof.agreed_at is not null then raise exception 'Your account is already set up'; end if;
  if p_role not in ('creator', 'business') then raise exception 'Pick creator or business'; end if;
  if length(trim(coalesce(p_full_name, ''))) = 0 then raise exception 'Add your name'; end if;
  perform set_config('comped.signup', '1', true);
  update public.profiles
     set role = p_role, full_name = left(trim(p_full_name), 80), agreed_at = now()
   where id = auth.uid();
  perform set_config('comped.signup', '0', true);
end $function$
;

revoke all on function public.finish_signup(text, text) from public, anon;
grant execute on function public.finish_signup(text, text) to authenticated;

commit;
