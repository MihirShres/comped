-- 0017: creator memberships paid through Stripe.
--
-- Stripe holds the card, Apple Pay and Google Pay details and does the charging. This database only keeps
-- a copy of where each creator's membership stands. Only the "billing" edge function writes that copy
-- (with the service key), after reading it from Stripe. Nobody can write it from the app.
--
-- Claiming does NOT need a membership until billing_settings.membership_required is turned on.
-- It starts off, so this migration changes nothing for creators on its own.

create table public.memberships (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  -- Stripe's own word for the subscription: trialing, active, past_due, canceled, unpaid, incomplete,
  -- incomplete_expired, paused. 'none' = a Stripe customer with no subscription yet.
  status text not null default 'none',
  plan text check (plan in ('monthly','yearly')),
  price_cents int,
  started_at timestamptz,
  trial_end timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  past_due_since timestamptz,
  had_trial boolean not null default false,
  payment_label text,
  livemode boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.memberships enable row level security;
create policy memberships_read_own on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
revoke all on public.memberships from anon, authenticated;
grant select on public.memberships to authenticated;

-- One row of switches. membership_required = claim_offer refuses creators without a membership.
create table public.billing_settings (
  id boolean primary key default true check (id),
  membership_required boolean not null default false,
  grace_days int not null default 7
);
insert into public.billing_settings default values;
alter table public.billing_settings enable row level security;
create policy billing_settings_read on public.billing_settings for select to anon, authenticated using (true);
create policy billing_settings_admin on public.billing_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.billing_settings from anon, authenticated;
grant select on public.billing_settings to anon, authenticated;
grant update (membership_required, grace_days) on public.billing_settings to authenticated;

-- A creator can claim while in the free month, while paid up, and for grace_days after a failed charge.
create or replace function public.has_membership(p_user uuid)
 returns boolean
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select exists (
    select 1 from public.memberships m, public.billing_settings s
     where m.user_id = p_user
       and (m.status in ('trialing','active')
            or (m.status = 'past_due' and coalesce(m.past_due_since, now()) > now() - make_interval(days => s.grace_days)))
  );
$function$;
revoke all on function public.has_membership(uuid) from public, anon, authenticated;

-- claim_offer: same as before, plus the membership check (admins still skip every limit).
create or replace function public.claim_offer(p_offer_id uuid)
 returns public.claims
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_offer public.offers; v_biz public.businesses; v_prof public.profiles; v_claim public.claims;
  v_code text; v_comp int; v_fee int := 0; v_item text := ''; v_reward jsonb; v_admin boolean;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into v_prof from public.profiles where id = v_uid;
  v_admin := coalesce(v_prof.is_admin, false);
  if v_prof.role <> 'creator' then raise exception 'Only creators can claim offers'; end if;
  if not v_admin then
    if v_prof.status = 'removed' then raise exception 'Your account was removed after two strikes'; end if;
    if v_prof.status = 'suspended' and (v_prof.suspended_until is null or v_prof.suspended_until > now()) then
      raise exception 'Your account is suspended until %', to_char(v_prof.suspended_until, 'Mon DD');
    end if;
    if v_prof.handle is null or v_prof.handle = '' then raise exception 'Add your social handle to your profile first'; end if;
    if v_prof.followers < 1000 then raise exception 'You need at least 1,000 followers to claim offers'; end if;
    if (select s.membership_required from public.billing_settings s) and not public.has_membership(v_uid) then
      raise exception 'Start your membership to claim offers';
    end if;
  end if;

  select * into v_offer from public.offers where id = p_offer_id for update;
  if not found or not v_offer.active then raise exception 'This offer is no longer available'; end if;
  select * into v_biz from public.businesses where id = v_offer.business_id;
  if v_biz.paused then raise exception 'This offer is no longer available'; end if;
  if not v_admin and exists (select 1 from public.blocks b where b.business_id = v_biz.id and b.creator_id = v_uid) then
    raise exception 'This offer is not available to you';
  end if;

  if v_offer.package is not null then
    -- the item for the highest follower level this creator reaches (an admin below every level gets the lowest one)
    select e.value into v_reward from jsonb_each(v_offer.rewards) e
     where e.key::int <= v_prof.tier order by e.key::int desc limit 1;
    if v_reward is null and v_admin then
      select e.value into v_reward from jsonb_each(v_offer.rewards) e order by e.key::int limit 1;
    end if;
    if v_reward is null then raise exception 'This offer needs more followers than you have'; end if;
    v_comp := (v_reward ->> 'cents')::int;
    v_item := v_reward ->> 'item';
    select coalesce(max(r.fee_cents), 0) into v_fee from public.rate_card r where r.package = v_offer.package and r.tier = v_prof.tier;
  else
    if not v_admin and v_prof.followers < v_offer.min_followers then raise exception 'This offer needs % followers or more', v_offer.min_followers; end if;
    v_comp := v_offer.comp_cents;
  end if;

  if not v_admin then
    if v_offer.spots_claimed >= v_offer.spots_total then raise exception 'All spots are taken'; end if;
    if not exists (select 1 from public.claims c where c.creator_id = v_uid and c.status = 'approved')
       and exists (select 1 from public.claims c where c.creator_id = v_uid and c.status in ('booked','redeemed','submitted','changes_requested')) then
      raise exception 'Finish your first visit and get the post approved before claiming another';
    end if;
    if exists (select 1 from public.claims c where c.business_id = v_biz.id and c.creator_id = v_uid
               and c.status not in ('cancelled','expired') and c.visit_at > now() - interval '30 days') then
      raise exception 'You can claim at the same restaurant once every 30 days';
    end if;
  end if;

  loop
    v_code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.claims where code = v_code);
  end loop;
  insert into public.claims (code, offer_id, business_id, creator_id, visit_at, comp_cents, comp_item, package, tier, fee_cents)
  values (v_code, v_offer.id, v_offer.business_id, v_uid, now() + interval '7 days', v_comp, v_item, v_offer.package, v_prof.tier, v_fee)
  returning * into v_claim;
  perform set_config('comped.internal', '1', true);
  update public.offers set spots_claimed = spots_claimed + 1 where id = v_offer.id;
  perform set_config('comped.internal', '0', true);
  return v_claim;
end $function$;
