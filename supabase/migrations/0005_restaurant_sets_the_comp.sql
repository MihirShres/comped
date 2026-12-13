-- The restaurant sets the comp, 2026-12-12 (decided by Mihir and Zain).
-- Each offer now lists, per follower level, the menu item(s) the creator gets and their menu price.
-- offers.rewards looks like {"1": {"item": "2 tacos", "cents": 900}, "3": {"item": "Burrito plate", "cents": 1400}}.
-- Keys are follower levels (1 = under 5K, 2 = 5K-10K, 3 = 10K+). A level with no entry can't see or claim the offer.
-- offers.tiers is now filled from those keys. The rate card is kept as a suggested guide and for the tracked fee.
-- The bonus is gone (the restaurant sets the whole comp).
-- The rate card's comp_cents are now only suggested values shown to the restaurant when it makes an offer.

begin;

-- Run on the live database 2026-12-13.
-- Creators need at least 1,000 followers to claim (decided 2026-12-13).
-- Pricing decided 2026-12-12: creators pay $9.99 a month (first month free), restaurants pay nothing. No per-post fee any more.
-- (Payments are not built, so nothing is charged yet.)
update public.rate_card set fee_cents = 0;
-- Instagram Reel becomes its own post type. Suggested values match a TikTok.
insert into public.rate_card (package, label, tier, comp_cents, fee_cents, sort) values
  ('reel','1 Instagram Reel',1,1500,0,2),
  ('reel','1 Instagram Reel',2,1800,0,2),
  ('reel','1 Instagram Reel',3,2200,0,2)
on conflict (package, tier) do nothing;
update public.rate_card set sort = 3 where package = 'video';
update public.rate_card set sort = 4 where package = 'video_stories';
update public.claims set fee_cents = 0 where status in ('booked','redeemed','submitted','changes_requested');

alter table public.offers add column if not exists rewards jsonb not null default '{}'::jsonb;
alter table public.claims add column if not exists comp_item text not null default '';

-- Offers made before this change: carry over the old dollar amount as the comp.
alter table public.offers disable trigger user;
update public.offers o
   set rewards = (select jsonb_object_agg(r.tier::text, jsonb_build_object('item', 'Food up to $' || trim(to_char((r.comp_cents + o.bonus_cents) / 100.0, 'FM999990.00')), 'cents', r.comp_cents + o.bonus_cents))
                    from public.rate_card r where r.package = o.package and r.tier = any (o.tiers)),
       bonus_cents = 0
 where o.package is not null and o.rewards = '{}'::jsonb
   and exists (select 1 from public.rate_card r where r.package = o.package and r.tier = any (o.tiers));

-- The 8 made-up sample restaurants get made-up menu items.
update public.offers o set rewards = s.rewards::jsonb, comp_cents = s.top
  from public.businesses b, (values
    ('Desert Bloom Café',      '{"1":{"item":"Lavender latte","cents":600},"2":{"item":"Lavender latte and an almond croissant","cents":1100},"3":{"item":"Two drinks and an almond croissant","cents":1700}}', 1700),
    ('Ironwood Ramen',         '{"1":{"item":"Tonkotsu ramen","cents":1600},"2":{"item":"Any ramen and pork gyoza","cents":2300},"3":{"item":"Two bowls of ramen","cents":3200}}', 3200),
    ('Mill & Mesa Kitchen',    '{"1":{"item":"Smash burger","cents":1500},"2":{"item":"Smash burger and charred broccolini","cents":2300},"3":{"item":"Two smash burgers and a side","cents":3600}}', 3600),
    ('Monsoon Thai Kitchen',   '{"1":{"item":"Khao soi","cents":1700},"2":{"item":"Khao soi and mango sticky rice","cents":2600},"3":{"item":"Two entrees and mango sticky rice","cents":4200}}', 4200),
    ('Ocotillo Pizza Works',   '{"1":{"item":"Margherita pizza","cents":1600},"2":{"item":"Any pizza and wood-fired wings","cents":2900},"3":{"item":"Two pizzas and wings","cents":4500}}', 4500),
    ('Old Town Birria Co.',    '{"1":{"item":"Quesabirria plate","cents":1600},"2":{"item":"Quesabirria plate, consomé and horchata","cents":2400},"3":{"item":"Two quesabirria plates and two horchatas","cents":3900}}', 3900),
    ('Prickly Pear Bakehouse', '{"1":{"item":"Butter croissant and a coffee","cents":800},"2":{"item":"Prickly pear tart and a coffee","cents":1200},"3":{"item":"Two pastries and two coffees","cents":2000}}', 2000),
    ('Sunline Smoothie Bar',   '{"1":{"item":"Any smoothie","cents":900},"2":{"item":"Acai bowl","cents":1400},"3":{"item":"Acai bowl and a smoothie","cents":2300}}', 2300)
  ) as s(name, rewards, top)
 where b.id = o.business_id and b.is_demo and b.name = s.name and o.package is not null;
alter table public.offers enable trigger user;

CREATE OR REPLACE FUNCTION public.fill_offer()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_rate public.rate_card; v_key text; v_val jsonb; v_item text; v_cents int;
  v_max int := 0; v_tiers int[] := '{}'; v_clean jsonb := '{}'::jsonb;
begin
  if new.package is null then
    if tg_op = 'INSERT' and current_user in ('authenticated', 'anon') then
      raise exception 'Pick what the creator posts';
    end if;
    return new;
  end if;
  select * into v_rate from public.rate_card r where r.package = new.package and r.tier = 1;
  if not found then raise exception 'Unknown package'; end if;
  if new.rewards is null or jsonb_typeof(new.rewards) <> 'object' then
    raise exception 'Say what creators get';
  end if;
  for v_key, v_val in select e.key, e.value from jsonb_each(new.rewards) e order by e.key loop
    if v_key not in ('1', '2', '3') then raise exception 'Unknown follower level'; end if;
    v_item := btrim(coalesce(v_val ->> 'item', ''));
    if char_length(v_item) < 2 or char_length(v_item) > 60 then
      raise exception 'Say what the creator gets in 60 characters or less';
    end if;
    if coalesce(v_val ->> 'cents', '') !~ '^[0-9]{1,6}$' then raise exception 'Enter the menu price'; end if;
    v_cents := (v_val ->> 'cents')::int;
    if v_cents < 300 or v_cents > 20000 then raise exception 'The menu price must be between $3 and $200'; end if;
    v_clean := v_clean || jsonb_build_object(v_key, jsonb_build_object('item', v_item, 'cents', v_cents));
    v_tiers := v_tiers || v_key::int;
    v_max := greatest(v_max, v_cents);
  end loop;
  if array_length(v_tiers, 1) is null then
    raise exception 'Say what at least one follower level gets';
  end if;
  new.rewards := v_clean;
  new.tiers := v_tiers;
  new.deliverables := v_rate.label;
  new.comp_cents := greatest(v_max, 500);
  new.bonus_cents := 0;
  new.min_followers := 0;
  new.post_window_hours := 48;
  return new;
end $function$
;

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
    v_reward := v_offer.rewards -> (v_prof.tier::text);
    if v_reward is null then raise exception 'This offer is not open to your follower level'; end if;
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

commit;
