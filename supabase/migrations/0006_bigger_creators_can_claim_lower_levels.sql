-- Bigger creators can claim offers set for smaller follower levels, 2026-12-13 (Mihir's choice).
-- A creator sees an offer if it lists their level or any level below, and gets the item for the highest level they reach.
-- Example: an offer lists 1K-5K and 5K-10K. A 10K+ creator sees it and gets the 5K-10K item.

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
             and c.status not in ('cancelled','expired') and c.visit_at > now() - interval '60 days') then
    raise exception 'You can visit the same restaurant once every 60 days';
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

CREATE OR REPLACE FUNCTION public.invite_creator(p_offer_id uuid, p_creator_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_offer public.offers; v_biz public.businesses; v_creator public.profiles;
begin
  select * into v_offer from public.offers where id = p_offer_id;
  if not found then raise exception 'Offer not found'; end if;
  select * into v_biz from public.businesses where id = v_offer.business_id;
  if v_biz.owner_id is distinct from auth.uid() then raise exception 'Offer not found'; end if;
  if not v_offer.active or v_offer.spots_claimed >= v_offer.spots_total then raise exception 'That offer is paused or full'; end if;
  if v_biz.paused then raise exception 'Your listing is paused'; end if;
  select * into v_creator from public.profiles where id = p_creator_id and role = 'creator';
  if not found or v_creator.status <> 'active' then raise exception 'That creator can''t take offers right now'; end if;
  if v_creator.followers < 1000 or v_creator.tier < (select min(t) from unnest(v_offer.tiers) t) then raise exception 'That offer needs more followers than this creator has'; end if;
  if exists (select 1 from public.blocks b where b.business_id = v_biz.id and b.creator_id = p_creator_id) then raise exception 'You blocked this creator'; end if;
  if exists (select 1 from public.invites i where i.offer_id = p_offer_id and i.creator_id = p_creator_id) then raise exception 'Already invited to this offer'; end if;
  if (select count(*) from public.invites i where i.business_id = v_biz.id and i.created_at > now() - interval '1 day') >= 10 then
    raise exception 'You can send 10 invites a day';
  end if;
  insert into public.invites (offer_id, business_id, creator_id) values (p_offer_id, v_biz.id, p_creator_id);
  perform public.notify(p_creator_id, v_biz.name || ' invited you', v_offer.deliverables || ' for a comped meal. Tap to see the offer.', '/offer/' || p_offer_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.on_offer_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_biz public.businesses;
begin
  select * into v_biz from public.businesses where id = new.business_id;
  if v_biz.is_demo or v_biz.paused or not new.active then return null; end if;
  insert into public.notifications (user_id, title, body, link)
  select p.id, 'New comp at ' || v_biz.name, new.deliverables || coalesce(' · ' || nullif(v_biz.neighborhood, ''), ''), '/offer/' || new.id
    from public.profiles p
   where p.role = 'creator' and p.status = 'active' and coalesce(p.handle, '') <> '' and p.followers >= 1000 and p.tier >= (select min(t) from unnest(new.tiers) t)
   order by p.created_at desc limit 1000;
  return null;
end $function$
;

commit;
