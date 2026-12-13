-- A creator can claim at the same restaurant once every 30 days (was 60), 2026-12-13 (Mihir's choice).
-- There is no monthly cap on comps.

begin;

CREATE OR REPLACE FUNCTION public.claim_offer(p_offer_id uuid)
 RETURNS claims
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_offer public.offers; v_biz public.businesses; v_prof public.profiles; v_claim public.claims;
  v_code text; v_comp int; v_fee int := 0; v_item text := ''; v_reward jsonb;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into v_prof from public.profiles where id = v_uid;
  if v_prof.role <> 'creator' then raise exception 'Only creators can claim offers'; end if;
  if v_prof.status = 'removed' then raise exception 'Your account was removed after two strikes'; end if;
  if v_prof.status = 'suspended' and (v_prof.suspended_until is null or v_prof.suspended_until > now()) then
    raise exception 'Your account is suspended until %', to_char(v_prof.suspended_until, 'Mon DD');
  end if;
  if v_prof.handle is null or v_prof.handle = '' then raise exception 'Add your social handle to your profile first'; end if;
  if v_prof.followers < 1000 then raise exception 'You need at least 1,000 followers to claim offers'; end if;

  select * into v_offer from public.offers where id = p_offer_id for update;
  if not found or not v_offer.active then raise exception 'This offer is no longer available'; end if;
  select * into v_biz from public.businesses where id = v_offer.business_id;
  if v_biz.paused then raise exception 'This offer is no longer available'; end if;
  if exists (select 1 from public.blocks b where b.business_id = v_biz.id and b.creator_id = v_uid) then
    raise exception 'This offer is not available to you';
  end if;

  if v_offer.package is not null then
    -- the item for the highest follower level this creator reaches
    select e.value into v_reward from jsonb_each(v_offer.rewards) e
     where e.key::int <= v_prof.tier order by e.key::int desc limit 1;
    if v_reward is null then raise exception 'This offer needs more followers than you have'; end if;
    v_comp := (v_reward ->> 'cents')::int;
    v_item := v_reward ->> 'item';
    select coalesce(max(r.fee_cents), 0) into v_fee from public.rate_card r where r.package = v_offer.package and r.tier = v_prof.tier;
  else
    if v_prof.followers < v_offer.min_followers then raise exception 'This offer needs % followers or more', v_offer.min_followers; end if;
    v_comp := v_offer.comp_cents;
  end if;

  if v_offer.spots_claimed >= v_offer.spots_total then raise exception 'All spots are taken'; end if;

  if not exists (select 1 from public.claims c where c.creator_id = v_uid and c.status = 'approved')
     and exists (select 1 from public.claims c where c.creator_id = v_uid and c.status in ('booked','redeemed','submitted','changes_requested')) then
    raise exception 'Finish your first visit and get the post approved before claiming another';
  end if;
  if exists (select 1 from public.claims c where c.business_id = v_biz.id and c.creator_id = v_uid
             and c.status not in ('cancelled','expired') and c.visit_at > now() - interval '30 days') then
    raise exception 'You can claim at the same restaurant once every 30 days';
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
end $function$
;

commit;
