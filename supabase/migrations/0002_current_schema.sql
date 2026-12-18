-- Shake On It: full current schema, generated from the live Supabase project on 2026-12-11.
-- Updated by hand on 2026-12-12 to include 0003 (rate card) and 0005 (restaurant sets the comp, no fees).
-- Updated by hand on 2026-12-13 to include 0009 (scan to check in: business_checkin, check_in, my_checkin_token, new wording).
-- Updated by hand on 2026-12-13 to include 0011 (claim on the spot: claim_and_check_in, claim_offer no longer callable by creators).
-- Updated by hand on 2026-12-17 to include 0015 (admins skip claim limits, admin_checkin_token).
-- Updated by hand on 2026-12-17 to include 0017 (Stripe memberships: memberships, billing_settings, has_membership, claim_offer check).
-- Updated by hand on 2026-12-18 to include 0018 (feedback topics, support_settings, email_new_report trigger via pg_net) and 0019 (30 second email timeout).
-- Not folded in yet: 0008 (switch_account_type). For a fresh project, run 0008 after this file.
-- Schema and reference data only (the rate card). No user data, no secrets.
-- For a fresh project, run this instead of 0001_core_schema.sql (it is not incremental on top of 0001).
-- The 8 sample restaurants (is_demo = true) are data, so they are in supabase/seed_sample_restaurants.sql instead.
-- Supabase's default grants on tables for anon/authenticated are assumed; row-level security below is what restricts access.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ===== Tables =====

create table public.blocks (
  business_id uuid not null,
  creator_id uuid not null,
  created_at timestamp with time zone not null default now()
);

create table public.billing_settings (
  id boolean primary key default true check (id),
  membership_required boolean not null default false,
  grace_days int not null default 7
);

create table public.business_checkin (
  business_id uuid not null,
  token text not null,
  created_at timestamp with time zone not null default now()
);

create table public.businesses (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  category text not null default 'Restaurant'::text,
  neighborhood text not null default ''::text,
  address text not null default ''::text,
  instagram_handle text not null default ''::text,
  brand_color text not null default '#B4532A'::text,
  monthly_budget_cents integer not null default 50000,
  created_at timestamp with time zone not null default now(),
  is_demo boolean not null default false,
  photo_url text,
  description text not null default ''::text,
  follower_perk text not null default ''::text,
  paused boolean not null default false,
  hours text not null default ''::text,
  website text not null default ''::text,
  menu_highlights text not null default ''::text,
  gallery text[] not null default '{}'::text[],
  rating_avg numeric(3,2),
  rating_count integer not null default 0,
  verified boolean not null default false,
  lat double precision,
  lng double precision
);

create table public.claims (
  id uuid not null default gen_random_uuid(),
  code text not null,
  offer_id uuid not null,
  business_id uuid not null,
  creator_id uuid not null,
  visit_at timestamp with time zone not null,
  status text not null default 'booked'::text,
  comp_cents integer not null,
  comp_item text not null default ''::text,
  bill_cents integer,
  redeemed_at timestamp with time zone,
  post_url text,
  submitted_at timestamp with time zone,
  review_note text,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  package text,
  tier integer,
  fee_cents integer not null default 0,
  deadline_at timestamp with time zone,
  changes_count integer not null default 0,
  auto_approved boolean not null default false,
  disclosure_ok boolean not null default false,
  approved_at timestamp with time zone,
  creator_rating integer,
  business_rating integer,
  reminded boolean not null default false,
  coming_at timestamp with time zone,
  coming_note text not null default ''::text
);

create table public.code_redemptions (
  id uuid not null default gen_random_uuid(),
  business_id uuid not null,
  creator_id uuid not null,
  created_at timestamp with time zone not null default now()
);

create table public.invites (
  id uuid not null default gen_random_uuid(),
  offer_id uuid not null,
  business_id uuid not null,
  creator_id uuid not null,
  created_at timestamp with time zone not null default now()
);

create table public.leads (
  id uuid not null default gen_random_uuid(),
  kind text not null,
  name text not null,
  business_name text not null default ''::text,
  contact text not null,
  area text not null default ''::text,
  note text not null default ''::text,
  handled boolean not null default false,
  created_at timestamp with time zone not null default now()
);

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

create table public.messages (
  id uuid not null default gen_random_uuid(),
  claim_id uuid not null,
  sender_id uuid not null,
  body text not null,
  created_at timestamp with time zone not null default now()
);

create table public.notifications (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  body text not null default ''::text,
  link text not null default ''::text,
  read boolean not null default false,
  created_at timestamp with time zone not null default now()
);

create table public.offers (
  id uuid not null default gen_random_uuid(),
  business_id uuid not null,
  comp_cents integer not null,
  deliverables text not null,
  post_window_hours integer not null default 48,
  min_followers integer not null default 0,
  spots_total integer not null,
  spots_claimed integer not null default 0,
  visit_days integer[] not null default '{0,1,2,3,4,5,6}'::integer[],
  notes text not null default ''::text,
  active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  package text,
  tiers integer[] not null default '{1,2,3}'::integer[],
  bonus_cents integer not null default 0,
  visit_note text not null default ''::text,
  rewards jsonb not null default '{}'::jsonb
);

create table public.profiles (
  id uuid not null,
  role text not null,
  full_name text not null default ''::text,
  handle text,
  platform text,
  followers integer not null default 0,
  created_at timestamp with time zone not null default now(),
  tier integer not null default 1,
  tier_locked boolean not null default false,
  status text not null default 'active'::text,
  suspended_until timestamp with time zone,
  strikes integer not null default 0,
  promo_code text,
  is_admin boolean not null default false,
  bio text not null default ''::text,
  city text not null default ''::text,
  rating_avg numeric(3,2),
  rating_count integer not null default 0,
  posts_approved integer not null default 0,
  posts_on_time integer not null default 0,
  customers_sent integer not null default 0,
  verified boolean not null default false
);

create table public.rate_card (
  package text not null,
  label text not null,
  tier integer not null,
  comp_cents integer not null,
  fee_cents integer not null,
  sort integer not null
);

create table public.reports (
  id uuid not null default gen_random_uuid(),
  claim_id uuid,
  reporter_id uuid not null,
  body text not null,
  resolved boolean not null default false,
  created_at timestamp with time zone not null default now(),
  topic text check (topic is null or topic in ('idea','question','problem','other'))
);

create table public.restaurant_requests (
  id uuid not null default gen_random_uuid(),
  name text not null,
  area text not null default ''::text,
  requested_by uuid not null,
  created_at timestamp with time zone not null default now()
);

create table public.saved_offers (
  creator_id uuid not null,
  offer_id uuid not null,
  created_at timestamp with time zone not null default now()
);

create table public.strikes (
  id uuid not null default gen_random_uuid(),
  creator_id uuid not null,
  claim_id uuid,
  reason text not null,
  created_at timestamp with time zone not null default now()
);

-- ===== Constraints =====

alter table public.blocks add constraint blocks_pkey PRIMARY KEY (business_id, creator_id);
alter table public.business_checkin add constraint business_checkin_pkey PRIMARY KEY (business_id);
alter table public.business_checkin add constraint business_checkin_token_key UNIQUE (token);
alter table public.businesses add constraint businesses_pkey PRIMARY KEY (id);
alter table public.claims add constraint claims_pkey PRIMARY KEY (id);
alter table public.code_redemptions add constraint code_redemptions_pkey PRIMARY KEY (id);
alter table public.invites add constraint invites_pkey PRIMARY KEY (id);
alter table public.leads add constraint leads_pkey PRIMARY KEY (id);
alter table public.messages add constraint messages_pkey PRIMARY KEY (id);
alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);
alter table public.offers add constraint offers_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.rate_card add constraint rate_card_pkey PRIMARY KEY (package, tier);
alter table public.reports add constraint reports_pkey PRIMARY KEY (id);
alter table public.restaurant_requests add constraint restaurant_requests_pkey PRIMARY KEY (id);
alter table public.saved_offers add constraint saved_offers_pkey PRIMARY KEY (creator_id, offer_id);
alter table public.strikes add constraint strikes_pkey PRIMARY KEY (id);
alter table public.businesses add constraint businesses_owner_id_key UNIQUE (owner_id);
alter table public.claims add constraint claims_code_key UNIQUE (code);
alter table public.invites add constraint invites_offer_id_creator_id_key UNIQUE (offer_id, creator_id);
alter table public.profiles add constraint profiles_promo_code_key UNIQUE (promo_code);
alter table public.businesses add constraint businesses_brand_color_check CHECK ((brand_color ~ '^#[0-9A-Fa-f]{6}$'::text));
alter table public.businesses add constraint businesses_description_check CHECK ((char_length(description) <= 300));
alter table public.businesses add constraint businesses_follower_perk_check CHECK ((char_length(follower_perk) <= 80));
alter table public.businesses add constraint businesses_lat_lng_check CHECK ((((lat IS NULL) AND (lng IS NULL)) OR (((lat >= ('-90'::integer)::double precision) AND (lat <= (90)::double precision)) AND ((lng >= ('-180'::integer)::double precision) AND (lng <= (180)::double precision)))));
alter table public.businesses add constraint businesses_hours_check CHECK ((char_length(hours) <= 200));
alter table public.businesses add constraint businesses_menu_highlights_check CHECK ((char_length(menu_highlights) <= 400));
alter table public.businesses add constraint businesses_monthly_budget_cents_check CHECK ((monthly_budget_cents >= 0));
alter table public.businesses add constraint businesses_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 80)));
alter table public.businesses add constraint businesses_website_check CHECK ((char_length(website) <= 200));
alter table public.claims add constraint claims_business_rating_check CHECK (((business_rating >= 1) AND (business_rating <= 5)));
alter table public.claims add constraint claims_creator_rating_check CHECK (((creator_rating >= 1) AND (creator_rating <= 5)));
alter table public.claims add constraint claims_status_check CHECK ((status = ANY (ARRAY['booked'::text, 'redeemed'::text, 'submitted'::text, 'approved'::text, 'changes_requested'::text, 'cancelled'::text, 'expired'::text, 'no_post'::text, 'no_show'::text])));
alter table public.leads add constraint leads_area_check CHECK ((char_length(area) <= 60));
alter table public.leads add constraint leads_business_name_check CHECK ((char_length(business_name) <= 80));
alter table public.leads add constraint leads_contact_check CHECK (((char_length(contact) >= 5) AND (char_length(contact) <= 120)));
alter table public.leads add constraint leads_kind_check CHECK ((kind = ANY (ARRAY['restaurant'::text, 'creator'::text])));
alter table public.leads add constraint leads_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80)));
alter table public.leads add constraint leads_note_check CHECK ((char_length(note) <= 400));
alter table public.messages add constraint messages_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 600)));
alter table public.offers add constraint offers_bonus_cents_check CHECK (((bonus_cents >= 0) AND (bonus_cents <= 20000)));
alter table public.offers add constraint offers_comp_cents_check CHECK (((comp_cents >= 500) AND (comp_cents <= 50000)));
alter table public.offers add constraint offers_deliverables_check CHECK (((char_length(deliverables) >= 1) AND (char_length(deliverables) <= 200)));
alter table public.offers add constraint offers_min_followers_check CHECK ((min_followers >= 0));
alter table public.offers add constraint offers_post_window_hours_check CHECK (((post_window_hours >= 12) AND (post_window_hours <= 336)));
alter table public.offers add constraint offers_spots_total_check CHECK (((spots_total >= 1) AND (spots_total <= 100)));
alter table public.offers add constraint offers_visit_note_check CHECK ((char_length(visit_note) <= 160));
alter table public.profiles add constraint profiles_bio_check CHECK ((char_length(bio) <= 200));
alter table public.profiles add constraint profiles_city_check CHECK ((char_length(city) <= 60));
alter table public.profiles add constraint profiles_followers_check CHECK ((followers >= 0));
alter table public.profiles add constraint profiles_platform_check CHECK ((platform = ANY (ARRAY['instagram'::text, 'tiktok'::text])));
alter table public.profiles add constraint profiles_role_check CHECK ((role = ANY (ARRAY['creator'::text, 'business'::text])));
alter table public.profiles add constraint profiles_status_check CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text, 'removed'::text])));
alter table public.profiles add constraint profiles_tier_check CHECK (((tier >= 1) AND (tier <= 3)));
alter table public.rate_card add constraint rate_card_tier_check CHECK (((tier >= 1) AND (tier <= 3)));
alter table public.reports add constraint reports_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 2000)));
alter table public.restaurant_requests add constraint restaurant_requests_area_check CHECK ((char_length(area) <= 60));
alter table public.restaurant_requests add constraint restaurant_requests_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80)));
alter table public.blocks add constraint blocks_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table public.blocks add constraint blocks_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.business_checkin add constraint business_checkin_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table public.businesses add constraint businesses_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.claims add constraint claims_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table public.claims add constraint claims_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.claims add constraint claims_offer_id_fkey FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE;
alter table public.code_redemptions add constraint code_redemptions_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table public.code_redemptions add constraint code_redemptions_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.invites add constraint invites_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table public.invites add constraint invites_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.invites add constraint invites_offer_id_fkey FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE;
alter table public.messages add constraint messages_claim_id_fkey FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE;
alter table public.messages add constraint messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.notifications add constraint notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.offers add constraint offers_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.reports add constraint reports_claim_id_fkey FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE;
alter table public.reports add constraint reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.restaurant_requests add constraint restaurant_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.saved_offers add constraint saved_offers_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.saved_offers add constraint saved_offers_offer_id_fkey FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE;
alter table public.strikes add constraint strikes_claim_id_fkey FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE SET NULL;
alter table public.strikes add constraint strikes_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- ===== Indexes =====

CREATE INDEX blocks_creator_id_idx ON public.blocks USING btree (creator_id);
CREATE INDEX claims_business_id_idx ON public.claims USING btree (business_id);
CREATE INDEX claims_creator_id_idx ON public.claims USING btree (creator_id);
CREATE INDEX claims_offer_id_idx ON public.claims USING btree (offer_id);
CREATE INDEX code_redemptions_business_id_idx ON public.code_redemptions USING btree (business_id);
CREATE INDEX code_redemptions_creator_id_idx ON public.code_redemptions USING btree (creator_id);
CREATE INDEX invites_business_id_created_at_idx ON public.invites USING btree (business_id, created_at);
CREATE INDEX invites_creator_id_idx ON public.invites USING btree (creator_id);
CREATE INDEX messages_claim_id_created_at_idx ON public.messages USING btree (claim_id, created_at);
CREATE INDEX messages_sender_id_idx ON public.messages USING btree (sender_id);
CREATE INDEX notifications_user_id_created_at_idx ON public.notifications USING btree (user_id, created_at DESC);
CREATE INDEX offers_business_id_idx ON public.offers USING btree (business_id);
CREATE INDEX reports_claim_id_idx ON public.reports USING btree (claim_id);
CREATE INDEX reports_reporter_id_idx ON public.reports USING btree (reporter_id);
CREATE UNIQUE INDEX restaurant_requests_lower_requested_by_idx ON public.restaurant_requests USING btree (lower(name), requested_by);
CREATE INDEX restaurant_requests_requested_by_idx ON public.restaurant_requests USING btree (requested_by);
CREATE INDEX saved_offers_offer_id_idx ON public.saved_offers USING btree (offer_id);
CREATE INDEX strikes_creator_id_idx ON public.strikes USING btree (creator_id);

-- ===== Functions =====

CREATE OR REPLACE FUNCTION public.add_strike(p_creator uuid, p_claim uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_n int;
begin
  insert into public.strikes (creator_id, claim_id, reason) values (p_creator, p_claim, p_reason);
  update public.profiles set strikes = strikes + 1 where id = p_creator returning strikes into v_n;
  if v_n >= 2 then
    update public.profiles set status = 'removed', suspended_until = null where id = p_creator;
  else
    update public.profiles set status = 'suspended', suspended_until = now() + interval '30 days' where id = p_creator;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_announce(p_title text, p_body text, p_role text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_n int;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if char_length(trim(coalesce(p_title, ''))) < 3 then raise exception 'Add a title'; end if;
  if p_role not in ('creator', 'business', 'all') then raise exception 'Pick who gets it'; end if;
  insert into public.notifications (user_id, title, body, link)
  select p.id, left(trim(p_title), 120), left(trim(coalesce(p_body, '')), 300), ''
    from public.profiles p
   where (p_role = 'all' or p.role = p_role) and p.status <> 'removed'
     and not exists (select 1 from public.businesses b where b.owner_id = p.id and b.is_demo);
  get diagnostics v_n = row_count;
  return v_n;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_decide_claim(p_claim_id uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_claim public.claims;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into v_claim from public.claims where id = p_claim_id for update;
  if not found then raise exception 'Claim not found'; end if;
  if v_claim.status not in ('submitted','changes_requested','redeemed','no_post') then raise exception 'This visit cannot be decided'; end if;
  if p_approve then
    update public.claims set status = 'approved', approved_at = now(), reviewed_at = now() where id = p_claim_id;
  else
    update public.claims set status = 'no_post', reviewed_at = now() where id = p_claim_id;
    if v_claim.status <> 'no_post' then perform public.add_strike(v_claim.creator_id, v_claim.id, 'Post rejected by Shake On It'); end if;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_handle_lead(p_id uuid, p_handled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.leads set handled = p_handled where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_resolve_report(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.reports set resolved = true where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_set_business(p_id uuid, p_paused boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.businesses set paused = p_paused where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_set_creator(p_id uuid, p_tier integer, p_status text, p_clear_strikes boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.profiles set
    tier = coalesce(p_tier, tier),
    tier_locked = case when p_tier is null then tier_locked else true end,
    status = coalesce(p_status, status),
    suspended_until = case when p_status = 'active' then null when p_status = 'suspended' then now() + interval '30 days' else suspended_until end,
    strikes = case when p_clear_strikes then 0 else strikes end
  where id = p_id and role = 'creator';
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_verify(p_kind text, p_id uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_owner uuid;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_kind = 'creator' then
    update public.profiles set verified = p_on where id = p_id and role = 'creator';
    if p_on then perform public.notify(p_id, 'You''re verified', 'Shake On It checked your account and follower count. Restaurants now see a verified badge.', '/profile'); end if;
  elsif p_kind = 'business' then
    update public.businesses set verified = p_on where id = p_id returning owner_id into v_owner;
    if p_on then perform public.notify(v_owner, 'Your restaurant is verified', 'Creators now see a verified badge on your listing.', '/'); end if;
  else
    raise exception 'Unknown kind';
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.announce_visit(p_claim_id uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_claim public.claims; v_owner uuid; v_handle text; v_note text := left(trim(coalesce(p_note, '')), 80);
begin
  select * into v_claim from public.claims where id = p_claim_id for update;
  if not found or v_claim.creator_id <> auth.uid() then raise exception 'Claim not found'; end if;
  if v_claim.status <> 'booked' or v_claim.visit_at < now() then raise exception 'This claim is no longer active'; end if;
  if v_claim.coming_at is not null and v_claim.coming_at > now() - interval '3 hours' then raise exception 'You already told them you''re coming'; end if;
  update public.claims set coming_at = now(), coming_note = v_note where id = p_claim_id;
  select b.owner_id into v_owner from public.businesses b where b.id = v_claim.business_id;
  select '@' || coalesce(nullif(p.handle, ''), p.full_name) into v_handle from public.profiles p where p.id = v_claim.creator_id;
  perform public.notify(v_owner, v_handle || ' is coming in today', coalesce(nullif(v_note, ''), 'They''ll scan your Shake On It QR code and show you their pass.'), '/visit/' || p_claim_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.auto_confirm_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.email_confirmed_at is null then
    new.email_confirmed_at := now();
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.block_creator(p_creator_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_biz uuid;
begin
  select b.id into v_biz from public.businesses b where b.owner_id = auth.uid();
  if v_biz is null then raise exception 'Only a business can do this'; end if;
  insert into public.blocks (business_id, creator_id) values (v_biz, p_creator_id) on conflict do nothing;
end $function$
;

create or replace function public.block_demo_claims()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if exists (select 1 from public.businesses b where b.id = new.business_id and b.is_demo)
     and not exists (select 1 from public.profiles p where p.id = new.creator_id and p.is_admin) then
    raise exception 'This is a sample listing. Real offers appear here as local spots join.';
  end if;
  return new;
end $function$;
;

CREATE OR REPLACE FUNCTION public.business_posts(p_business uuid)
 RETURNS TABLE(handle text, post_url text, approved_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.handle, c.post_url, c.approved_at from public.claims c join public.profiles p on p.id = c.creator_id
   where c.business_id = p_business and c.status = 'approved' and c.post_url is not null
   order by c.approved_at desc nulls last limit 12
$function$
;

CREATE OR REPLACE FUNCTION public.cancel_claim(p_claim_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_claim public.claims;
begin
  select * into v_claim from public.claims where id = p_claim_id for update;
  if not found or v_claim.creator_id <> auth.uid() then raise exception 'Claim not found'; end if;
  if v_claim.status <> 'booked' then raise exception 'Only an unused claim can be given up'; end if;
  update public.claims set status = 'cancelled' where id = p_claim_id;
  perform public.release_spot(v_claim.offer_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.check_in(p_token text)
 returns public.claims
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_biz uuid; v_name text; v_claim public.claims; v_hours int;
begin
  if v_uid is null then raise exception 'Sign in to Shake On It first'; end if;
  select t.business_id, b.name into v_biz, v_name
    from public.business_checkin t join public.businesses b on b.id = t.business_id
   where t.token = trim(coalesce(p_token, ''));
  if v_biz is null then raise exception 'That is not a Shake On It check-in code'; end if;

  select c.* into v_claim from public.claims c
   where c.creator_id = v_uid and c.business_id = v_biz and c.status = 'booked' and c.visit_at >= now()
   order by c.created_at limit 1 for update;
  if not found then
    -- Scanned twice: show the same visit again instead of an error.
    select c.* into v_claim from public.claims c
     where c.creator_id = v_uid and c.business_id = v_biz and c.status = 'redeemed' and c.redeemed_at > now() - interval '3 hours'
     order by c.redeemed_at desc limit 1;
    if found then return v_claim; end if;
    raise exception 'Claim an offer at % first, then scan again', v_name;
  end if;

  select o.post_window_hours into v_hours from public.offers o where o.id = v_claim.offer_id;
  -- bill_cents is set to the item's menu price so comped totals keep adding up.
  update public.claims set status = 'redeemed', bill_cents = comp_cents, redeemed_at = now(), visit_at = now(), reminded = false,
         deadline_at = now() + make_interval(hours => coalesce(v_hours, 48))
   where id = v_claim.id returning * into v_claim;
  return v_claim;
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_and_check_in(p_offer_id uuid, p_token text)
 returns public.claims
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_biz uuid; v_offer_biz uuid; v_hours int; v_claim public.claims;
begin
  if v_uid is null then raise exception 'Sign in to Shake On It first'; end if;
  select t.business_id into v_biz from public.business_checkin t where t.token = trim(coalesce(p_token, ''));
  if v_biz is null then raise exception 'That is not a Shake On It check-in code'; end if;
  select o.business_id, o.post_window_hours into v_offer_biz, v_hours from public.offers o where o.id = p_offer_id;
  if v_offer_biz is null then raise exception 'This offer is no longer available'; end if;
  if v_offer_biz <> v_biz then raise exception 'That QR code is for a different restaurant'; end if;

  -- Already holding a claim here: check that one in. Otherwise claim now.
  select c.* into v_claim from public.claims c
   where c.creator_id = v_uid and c.business_id = v_biz and c.status = 'booked' and c.visit_at >= now()
   order by c.created_at limit 1 for update;
  if not found then
    -- Scanned twice: show the same visit again instead of an error.
    select c.* into v_claim from public.claims c
     where c.creator_id = v_uid and c.business_id = v_biz and c.status = 'redeemed' and c.redeemed_at > now() - interval '3 hours'
     order by c.redeemed_at desc limit 1;
    if found then return v_claim; end if;
    v_claim := public.claim_offer(p_offer_id);
  end if;

  update public.claims set status = 'redeemed', bill_cents = comp_cents, redeemed_at = now(), visit_at = now(), reminded = false,
         deadline_at = now() + make_interval(hours => coalesce(v_hours, 48))
   where id = v_claim.id returning * into v_claim;
  return v_claim;
end $function$
;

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
;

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

;

CREATE OR REPLACE FUNCTION public.contact_support(p_body text, p_topic text default null)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_text text := left(trim(coalesce(p_body, '')), 2000);
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if char_length(v_text) < 5 then raise exception 'Tell us a bit more'; end if;
  if p_topic is not null and p_topic not in ('idea','question','problem','other') then raise exception 'Pick a topic'; end if;
  if (select count(*) from public.reports r where r.reporter_id = auth.uid() and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'You''ve sent a lot today. We''ll get back to you.';
  end if;
  insert into public.reports (claim_id, reporter_id, body, topic) values (null, auth.uid(), v_text, p_topic);
end $function$
;

CREATE OR REPLACE FUNCTION public.creator_posts(p_creator uuid)
 RETURNS TABLE(business_name text, post_url text, approved_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select b.name, c.post_url, c.approved_at from public.claims c join public.businesses b on b.id = c.business_id
   where c.creator_id = p_creator and c.status = 'approved' and c.post_url is not null
   order by c.approved_at desc nulls last limit 12
$function$
;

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

CREATE OR REPLACE FUNCTION public.guard_business_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.is_demo := false; new.paused := false; new.rating_avg := null; new.rating_count := 0; new.verified := false;
    else
      new.is_demo := old.is_demo; new.paused := old.paused; new.rating_avg := old.rating_avg; new.rating_count := old.rating_count; new.verified := old.verified;
    end if;
  end if;
  if new.photo_url is not null and new.photo_url !~ '^https://' then new.photo_url := null; end if;
  if new.website <> '' and new.website !~ '^https://' then new.website := ''; end if;
  new.gallery := coalesce((select array_agg(u) from (select u from unnest(new.gallery) with ordinality t(u, i) where u ~ '^https://' order by i limit 6) s), '{}');
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.guard_offer_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.spots_claimed is distinct from old.spots_claimed and current_setting('comped.internal', true) is distinct from '1' then
    new.spots_claimed := old.spots_claimed;
  end if;
  if new.spots_total < new.spots_claimed then
    raise exception 'Spots cannot go below the number already claimed';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.guard_profile_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_code text; v_base text;
begin
  new.role := old.role;
  new.created_at := old.created_at;
  if current_user in ('authenticated', 'anon') then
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
    -- changing the handle or follower count drops the verified badge until Shake On It re-checks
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

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, role, full_name)
  values (new.id,
          case when new.raw_user_meta_data->>'role' = 'business' then 'business' else 'creator' end,
          coalesce(left(new.raw_user_meta_data->>'full_name', 80), ''));
  return new;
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
  perform public.notify(p_creator_id, v_biz.name || ' invited you', v_offer.deliverables || ' for a free meal. Tap to see the offer.', '/offer/' || p_offer_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)
$function$
;

CREATE OR REPLACE FUNCTION public.log_follower_code(p_code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_biz uuid; v_creator public.profiles;
begin
  select b.id into v_biz from public.businesses b where b.owner_id = auth.uid();
  if v_biz is null then raise exception 'Only a business can log codes'; end if;
  select * into v_creator from public.profiles p where p.promo_code = upper(trim(p_code));
  if not found then raise exception 'No creator has that code'; end if;
  if not exists (select 1 from public.claims c where c.business_id = v_biz and c.creator_id = v_creator.id
                 and c.status in ('redeemed','submitted','changes_requested','approved')) then
    raise exception 'That creator has not visited your business through Shake On It';
  end if;
  insert into public.code_redemptions (business_id, creator_id) values (v_biz, v_creator.id);
  return v_creator.handle;
end $function$
;

CREATE OR REPLACE FUNCTION public.mark_no_show(p_claim_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  raise exception 'No-shows no longer apply. An unused code expires on its own after 7 days.';
end $function$
;

CREATE OR REPLACE FUNCTION public.mark_notifications_read()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.notifications set read = true where user_id = auth.uid() and not read
$function$
;

CREATE OR REPLACE FUNCTION public.my_checkin_token()
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_biz uuid; v_token text;
begin
  select b.id into v_biz from public.businesses b where b.owner_id = auth.uid() limit 1;
  if v_biz is null then raise exception 'Only a business has a check-in code'; end if;
  insert into public.business_checkin (business_id, token)
  values (v_biz, replace(gen_random_uuid()::text, '-', ''))
  on conflict (business_id) do nothing;
  select t.token into v_token from public.business_checkin t where t.business_id = v_biz;
  return v_token;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify(p_user uuid, p_title text, p_body text, p_link text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, title, body, link) values (p_user, left(p_title, 120), left(coalesce(p_body, ''), 300), coalesce(p_link, ''));
end $function$

create or replace function public.admin_checkin_token(p_business uuid)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_token text;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin) then
    raise exception 'Only admins can do this';
  end if;
  if not exists (select 1 from public.businesses b where b.id = p_business) then raise exception 'No such restaurant'; end if;
  insert into public.business_checkin (business_id, token)
  values (p_business, replace(gen_random_uuid()::text, '-', ''))
  on conflict (business_id) do nothing;
  select t.token into v_token from public.business_checkin t where t.business_id = p_business;
  return v_token;
end $function$;
;

CREATE OR REPLACE FUNCTION public.on_claim_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_owner uuid; v_biz text; v_handle text; v_c text; v_b text;
begin
  select b.owner_id, b.name into v_owner, v_biz from public.businesses b where b.id = new.business_id;
  select '@' || coalesce(nullif(p.handle, ''), p.full_name) into v_handle from public.profiles p where p.id = new.creator_id;
  v_c := '/visits/' || new.id;
  v_b := '/visit/' || new.id;
  if tg_op = 'INSERT' then
    null;
  elsif new.status is distinct from old.status then
    if new.status = 'cancelled' then
      perform public.notify(v_owner, 'Claim given up', v_handle || ' gave up their claim. The spot is open again.', v_b);
    elsif new.status = 'redeemed' then
      perform public.notify(new.creator_id, 'Checked in at ' || v_biz, 'Post within 48 hours and submit your link.', v_c);
      perform public.notify(v_owner, v_handle || ' checked in',
        case when coalesce(new.comp_item, '') <> '' then 'Free item: ' || new.comp_item || '. ' else '' end || 'They have 48 hours to post.', v_b);
    elsif new.status = 'submitted' then
      perform public.notify(v_owner, 'New post from ' || v_handle, 'Nothing for you to do. Shake On It checks and approves it.', '/reviews');
    elsif new.status = 'approved' then
      perform public.notify(new.creator_id, 'Post approved', 'Shake On It approved your post about ' || v_biz || '.', v_c);
      perform public.notify(v_owner, 'Post approved', v_handle || '''s post was approved by Shake On It.', v_b);
    elsif new.status = 'changes_requested' then
      perform public.notify(new.creator_id, 'One fix requested', 'Shake On It asked for a change to your post about ' || v_biz || '.', v_c);
    elsif new.status = 'no_post' then
      perform public.notify(v_owner, 'No post, no fee', v_handle || ' did not post in time.', v_b);
    elsif new.status = 'expired' then
      perform public.notify(new.creator_id, 'Claim expired', 'Your claim at ' || v_biz || ' wasn''t used in 7 days. The spot went back to other creators.', v_c);
      perform public.notify(v_owner, 'Claim expired unused', v_handle || ' didn''t come in. The spot is open again.', v_b);
    end if;
  end if;
  if tg_op = 'UPDATE' and (new.status is distinct from old.status
      or new.creator_rating is distinct from old.creator_rating or new.business_rating is distinct from old.business_rating) then
    update public.profiles p set
      posts_approved = s.approved, posts_on_time = s.on_time, rating_count = s.rc, rating_avg = s.ra
    from (select count(*) filter (where c.status = 'approved') approved,
                 count(*) filter (where c.status = 'approved' and c.changes_count = 0) on_time,
                 count(c.creator_rating) rc, round(avg(c.creator_rating), 2) ra
          from public.claims c where c.creator_id = new.creator_id) s
    where p.id = new.creator_id;
    update public.businesses b set rating_count = s.rc, rating_avg = s.ra
    from (select count(c.business_rating) rc, round(avg(c.business_rating), 2) ra from public.claims c where c.business_id = new.business_id) s
    where b.id = new.business_id;
  end if;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.on_code_redemption()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_biz text;
begin
  update public.profiles p set customers_sent = (select count(*) from public.code_redemptions r where r.creator_id = new.creator_id) where p.id = new.creator_id;
  select b.name into v_biz from public.businesses b where b.id = new.business_id;
  perform public.notify(new.creator_id, 'Your code brought in a customer', 'Someone showed your code at ' || coalesce(v_biz, 'a restaurant') || '.', '/profile');
  return null;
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
  select p.id, 'New free meal at ' || v_biz.name, new.deliverables || coalesce(' · ' || nullif(v_biz.neighborhood, ''), ''), '/offer/' || new.id
    from public.profiles p
   where p.role = 'creator' and p.status = 'active' and coalesce(p.handle, '') <> '' and p.followers >= 1000 and p.tier >= (select min(t) from unnest(new.tiers) t)
   order by p.created_at desc limit 1000;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.on_strike()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.notify(new.creator_id, 'You got a strike', new.reason || '. One strike suspends you for 30 days; a second removes you.', '/profile');
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.rate_business(p_claim_id uuid, p_stars integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'Pick 1 to 5 stars'; end if;
  update public.claims c set business_rating = p_stars
   where c.id = p_claim_id and c.creator_id = auth.uid() and c.status in ('redeemed','submitted','changes_requested','approved');
  if not found then raise exception 'You can rate a restaurant after your visit'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.rate_creator(p_claim_id uuid, p_stars integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'Pick 1 to 5 stars'; end if;
  update public.claims c set creator_rating = p_stars
   where c.id = p_claim_id and c.status = 'approved'
     and exists (select 1 from public.businesses b where b.id = c.business_id and b.owner_id = auth.uid());
  if not found then raise exception 'You can rate a creator after approving their post'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.redeem_claim(p_code text, p_bill_cents integer)
 RETURNS claims
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_claim public.claims; v_hours int;
begin
  select c.* into v_claim from public.claims c join public.businesses b on b.id = c.business_id
   where c.code = upper(trim(p_code)) and b.owner_id = auth.uid() for update of c;
  if not found then raise exception 'No visit with that code at your business'; end if;
  if v_claim.status = 'expired' or (v_claim.status = 'booked' and v_claim.visit_at < now()) then raise exception 'This code expired'; end if;
  if v_claim.status = 'cancelled' then raise exception 'The creator gave up this code'; end if;
  if v_claim.status <> 'booked' then raise exception 'This code was already used'; end if;
  if p_bill_cents is null or p_bill_cents < 0 or p_bill_cents > 1000000 then raise exception 'Enter the bill amount'; end if;
  select o.post_window_hours into v_hours from public.offers o where o.id = v_claim.offer_id;
  update public.claims set status = 'redeemed', bill_cents = p_bill_cents, redeemed_at = now(), visit_at = now(), reminded = false,
         deadline_at = now() + make_interval(hours => coalesce(v_hours, 48))
   where id = v_claim.id returning * into v_claim;
  return v_claim;
end $function$
;

CREATE OR REPLACE FUNCTION public.release_spot(p_offer uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_was_full boolean; v_name text;
begin
  select o.spots_claimed >= o.spots_total, b.name into v_was_full, v_name
    from public.offers o join public.businesses b on b.id = o.business_id where o.id = p_offer;
  perform set_config('comped.internal', '1', true);
  update public.offers set spots_claimed = greatest(spots_claimed - 1, 0) where id = p_offer;
  perform set_config('comped.internal', '0', true);
  if v_was_full then
    insert into public.notifications (user_id, title, body, link)
    select s.creator_id, 'A spot opened at ' || v_name, 'An offer you saved has a spot again.', '/offer/' || p_offer
      from public.saved_offers s where s.offer_id = p_offer;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.report_problem(p_claim_id uuid, p_body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from public.claims c left join public.businesses b on b.id = c.business_id
                 where c.id = p_claim_id and (c.creator_id = auth.uid() or b.owner_id = auth.uid())) then
    raise exception 'Claim not found';
  end if;
  insert into public.reports (claim_id, reporter_id, body) values (p_claim_id, auth.uid(), left(trim(p_body), 600));
end $function$
;

CREATE OR REPLACE FUNCTION public.review_claim(p_claim_id uuid, p_approve boolean, p_note text)
 RETURNS claims
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_claim public.claims;
begin
  select c.* into v_claim from public.claims c join public.businesses b on b.id = c.business_id
   where c.id = p_claim_id and b.owner_id = auth.uid() for update of c;
  if not found then raise exception 'Claim not found'; end if;
  if v_claim.status <> 'submitted' then raise exception 'Nothing to review'; end if;
  if p_approve then
    update public.claims set status = 'approved', approved_at = now(), reviewed_at = now(), review_note = left(coalesce(p_note, ''), 500)
     where id = p_claim_id returning * into v_claim;
  else
    if v_claim.changes_count >= 1 then raise exception 'You can ask for one fix. Approve the post or report it to Shake On It.'; end if;
    if coalesce(trim(p_note), '') = '' then raise exception 'Tell the creator what to fix'; end if;
    update public.claims set status = 'changes_requested', changes_count = changes_count + 1, reviewed_at = now(),
           review_note = left(p_note, 500), deadline_at = now() + interval '48 hours'
     where id = p_claim_id returning * into v_claim;
  end if;
  return v_claim;
end $function$
;

CREATE OR REPLACE FUNCTION public.run_timers()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; v_n int;
begin
  update public.claims set status = 'approved', approved_at = now(), reviewed_at = now(), auto_approved = true
   where status = 'submitted' and submitted_at < now() - interval '72 hours';

  -- post due soon
  for r in select id, creator_id from public.claims
            where status in ('redeemed','changes_requested') and not reminded
              and deadline_at is not null and deadline_at > now() and deadline_at < now() + interval '12 hours' loop
    update public.claims set reminded = true where id = r.id;
    perform public.notify(r.creator_id, 'Post due soon', 'Your post is due in under 12 hours. A missed post is a strike.', '/visits/' || r.id);
  end loop;

  -- claim expires tomorrow
  for r in select id, creator_id from public.claims
            where status = 'booked' and not reminded and visit_at > now() and visit_at < now() + interval '24 hours' loop
    update public.claims set reminded = true where id = r.id;
    perform public.notify(r.creator_id, 'Your claim expires tomorrow', 'Use it or give it up so another creator can have the spot.', '/visits/' || r.id);
  end loop;

  for r in select c.id, c.creator_id from public.claims c
            where c.status in ('redeemed','changes_requested') and c.deadline_at is not null
              and c.deadline_at < now() - case when exists (select 1 from public.social_tokens t where t.creator_id = c.creator_id)
                                               then interval '1 hour' else interval '0' end loop
    update public.claims set status = 'no_post' where id = r.id;
    perform public.add_strike(r.creator_id, r.id, 'No post by the deadline');
  end loop;

  -- unused claims expire; every second one within 90 days is a strike
  for r in select id, offer_id, creator_id from public.claims where status = 'booked' and visit_at < now() loop
    update public.claims set status = 'expired' where id = r.id;
    perform public.release_spot(r.offer_id);
    select count(*) into v_n from public.claims c where c.creator_id = r.creator_id and c.status = 'expired' and c.visit_at > now() - interval '90 days';
    if v_n >= 2 and v_n % 2 = 0 then
      perform public.add_strike(r.creator_id, r.id, 'Let two claims expire unused');
    else
      perform public.notify(r.creator_id, 'Heads up', 'Letting a second claim expire within 90 days is a strike. Give up claims you won''t use.', '/visits/' || r.id);
    end if;
  end loop;

  update public.profiles set status = 'active', suspended_until = null
   where status = 'suspended' and suspended_until is not null and suspended_until < now();
end $function$;


CREATE OR REPLACE FUNCTION public.send_message(p_claim_id uuid, p_body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_claim public.claims; v_owner uuid; v_biz text; v_handle text; v_text text := left(trim(coalesce(p_body, '')), 600);
begin
  select * into v_claim from public.claims where id = p_claim_id;
  if not found then raise exception 'Visit not found'; end if;
  select b.owner_id, b.name into v_owner, v_biz from public.businesses b where b.id = v_claim.business_id;
  if auth.uid() is null or auth.uid() not in (v_claim.creator_id, v_owner) then raise exception 'Visit not found'; end if;
  if v_text = '' then raise exception 'Write a message first'; end if;
  insert into public.messages (claim_id, sender_id, body) values (p_claim_id, auth.uid(), v_text);
  if auth.uid() = v_owner then
    perform public.notify(v_claim.creator_id, 'Message from ' || v_biz, left(v_text, 100), '/visits/' || p_claim_id);
  else
    select '@' || coalesce(nullif(p.handle, ''), p.full_name) into v_handle from public.profiles p where p.id = v_claim.creator_id;
    perform public.notify(v_owner, 'Message from ' || v_handle, left(v_text, 100), '/visit/' || p_claim_id);
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.submit_post(p_claim_id uuid, p_url text, p_disclosed boolean)
 RETURNS claims
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_claim public.claims;
begin
  select * into v_claim from public.claims where id = p_claim_id for update;
  if not found or v_claim.creator_id <> auth.uid() then raise exception 'Claim not found'; end if;
  if v_claim.status not in ('redeemed','changes_requested') then raise exception 'You can submit after your visit is redeemed'; end if;
  if not coalesce(p_disclosed, false) then raise exception 'Confirm the disclosure checks first'; end if;
  if p_url !~* '^https://(www\.)?(instagram\.com|tiktok\.com|vm\.tiktok\.com)/' then raise exception 'Paste a link to your Instagram or TikTok post'; end if;
  update public.claims set status = 'submitted', post_url = left(p_url, 500), submitted_at = now(), disclosure_ok = true
   where id = p_claim_id returning * into v_claim;
  return v_claim;
end $function$
;

-- ===== Function permissions =====

revoke all on function add_strike(uuid,uuid,text) from public, anon, authenticated;
revoke all on function admin_announce(text,text,text) from public, anon, authenticated;
grant execute on function admin_announce(text,text,text) to authenticated;
revoke all on function admin_decide_claim(uuid,boolean) from public, anon, authenticated;
grant execute on function admin_decide_claim(uuid,boolean) to authenticated;
revoke all on function admin_handle_lead(uuid,boolean) from public, anon, authenticated;
grant execute on function admin_handle_lead(uuid,boolean) to authenticated;
revoke all on function admin_resolve_report(uuid) from public, anon, authenticated;
grant execute on function admin_resolve_report(uuid) to authenticated;
revoke all on function admin_set_business(uuid,boolean) from public, anon, authenticated;
grant execute on function admin_set_business(uuid,boolean) to authenticated;
revoke all on function admin_set_creator(uuid,integer,text,boolean) from public, anon, authenticated;
grant execute on function admin_set_creator(uuid,integer,text,boolean) to authenticated;
revoke all on function admin_verify(text,uuid,boolean) from public, anon, authenticated;
grant execute on function admin_verify(text,uuid,boolean) to authenticated;
revoke all on function announce_visit(uuid,text) from public, anon, authenticated;
grant execute on function announce_visit(uuid,text) to authenticated;
revoke all on function block_creator(uuid) from public, anon, authenticated;
grant execute on function block_creator(uuid) to authenticated;
revoke all on function business_posts(uuid) from public, anon, authenticated;
grant execute on function business_posts(uuid) to authenticated;
revoke all on function cancel_claim(uuid) from public, anon, authenticated;
grant execute on function cancel_claim(uuid) to authenticated;
revoke all on function check_in(text) from public, anon, authenticated;
grant execute on function check_in(text) to authenticated;
revoke all on function claim_and_check_in(uuid,text) from public, anon, authenticated;
grant execute on function claim_and_check_in(uuid,text) to authenticated;
-- claim_offer is only called by claim_and_check_in: creators claim at the restaurant by scanning.
revoke all on function claim_offer(uuid) from public, anon, authenticated;
revoke all on function contact_support(text,text) from public, anon, authenticated;
grant execute on function contact_support(text,text) to authenticated;
revoke all on function creator_posts(uuid) from public, anon, authenticated;
grant execute on function creator_posts(uuid) to authenticated;
revoke all on function invite_creator(uuid,uuid) from public, anon, authenticated;
grant execute on function invite_creator(uuid,uuid) to authenticated;
revoke all on function is_admin() from public, anon, authenticated;
grant execute on function is_admin() to authenticated;
revoke all on function log_follower_code(text) from public, anon, authenticated;
grant execute on function log_follower_code(text) to authenticated;
revoke all on function my_checkin_token() from public, anon, authenticated;
grant execute on function my_checkin_token() to authenticated;
revoke all on function admin_checkin_token(uuid) from public, anon, authenticated;
grant execute on function admin_checkin_token(uuid) to authenticated;
revoke all on function mark_no_show(uuid) from public, anon, authenticated;
grant execute on function mark_no_show(uuid) to authenticated;
revoke all on function mark_notifications_read() from public, anon, authenticated;
grant execute on function mark_notifications_read() to authenticated;
revoke all on function notify(uuid,text,text,text) from public, anon, authenticated;
revoke all on function rate_business(uuid,integer) from public, anon, authenticated;
grant execute on function rate_business(uuid,integer) to authenticated;
revoke all on function rate_creator(uuid,integer) from public, anon, authenticated;
grant execute on function rate_creator(uuid,integer) to authenticated;
revoke all on function redeem_claim(text,integer) from public, anon, authenticated;
grant execute on function redeem_claim(text,integer) to authenticated;
revoke all on function release_spot(uuid) from public, anon, authenticated;
revoke all on function report_problem(uuid,text) from public, anon, authenticated;
grant execute on function report_problem(uuid,text) to authenticated;
revoke all on function review_claim(uuid,boolean,text) from public, anon, authenticated;
revoke all on function run_timers() from public, anon, authenticated;
revoke all on function send_message(uuid,text) from public, anon, authenticated;
grant execute on function send_message(uuid,text) to authenticated;
revoke all on function submit_post(uuid,text,boolean) from public, anon, authenticated;
grant execute on function submit_post(uuid,text,boolean) to authenticated;

-- ===== Triggers =====

CREATE TRIGGER auto_confirm_before_insert BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION auto_confirm_user();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER businesses_guard BEFORE INSERT OR UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION guard_business_write();
CREATE TRIGGER claims_after_change AFTER INSERT OR UPDATE ON public.claims FOR EACH ROW EXECUTE FUNCTION on_claim_change();
CREATE TRIGGER claims_block_demo BEFORE INSERT ON public.claims FOR EACH ROW EXECUTE FUNCTION block_demo_claims();
CREATE TRIGGER code_redemptions_after_insert AFTER INSERT ON public.code_redemptions FOR EACH ROW EXECUTE FUNCTION on_code_redemption();
CREATE TRIGGER offers_after_insert AFTER INSERT ON public.offers FOR EACH ROW EXECUTE FUNCTION on_offer_insert();
CREATE TRIGGER offers_fill BEFORE INSERT OR UPDATE ON public.offers FOR EACH ROW EXECUTE FUNCTION fill_offer();
CREATE TRIGGER offers_guard BEFORE UPDATE ON public.offers FOR EACH ROW EXECUTE FUNCTION guard_offer_update();
CREATE TRIGGER profiles_guard BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_profile_update();
CREATE TRIGGER strikes_after_insert AFTER INSERT ON public.strikes FOR EACH ROW EXECUTE FUNCTION on_strike();

-- ===== Row-level security =====

alter table public.blocks enable row level security;
-- business_checkin has no policies on purpose: only check_in and my_checkin_token read it.
alter table public.business_checkin enable row level security;
alter table public.businesses enable row level security;
alter table public.claims enable row level security;
alter table public.code_redemptions enable row level security;
alter table public.invites enable row level security;
alter table public.leads enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.offers enable row level security;
alter table public.profiles enable row level security;
alter table public.rate_card enable row level security;
alter table public.reports enable row level security;
alter table public.restaurant_requests enable row level security;
alter table public.saved_offers enable row level security;
alter table public.strikes enable row level security;

create policy "blocks: owner or admin" on public.blocks for select to authenticated
  using ((( SELECT is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = blocks.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "businesses readable" on public.businesses for select to authenticated
  using (true);
create policy "owner inserts business" on public.businesses for insert to authenticated
  with check (((owner_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'business'::text))))));
create policy "owner updates business" on public.businesses for update to authenticated
  using ((owner_id = ( SELECT auth.uid() AS uid)))
  with check ((owner_id = ( SELECT auth.uid() AS uid)));
create policy "admin reads claims" on public.claims for select to authenticated
  using (( SELECT is_admin() AS is_admin));
create policy "claims visible to parties" on public.claims for select to authenticated
  using (((creator_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = claims.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "codes: parties or admin" on public.code_redemptions for select to authenticated
  using (((creator_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = code_redemptions.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "invites for the two parties" on public.invites for select to authenticated
  using (((creator_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = invites.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "admins read leads" on public.leads for select to authenticated
  using (( SELECT is_admin() AS is_admin));
create policy "anyone can send a lead" on public.leads for insert to anon, authenticated
  with check ((handled = false));
create policy "messages for the two parties" on public.messages for select to authenticated
  using ((( SELECT is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM (claims c
     LEFT JOIN businesses b ON ((b.id = c.business_id)))
  WHERE ((c.id = messages.claim_id) AND ((c.creator_id = ( SELECT auth.uid() AS uid)) OR (b.owner_id = ( SELECT auth.uid() AS uid))))))));
create policy "own notifications" on public.notifications for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "offers readable" on public.offers for select to authenticated
  using (true);
create policy "owner inserts offers" on public.offers for insert to authenticated
  with check (((spots_claimed = 0) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "owner updates offers" on public.offers for update to authenticated
  using ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))))
  with check ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "profiles readable by signed-in users" on public.profiles for select to authenticated
  using (true);
create policy "update own profile" on public.profiles for update to authenticated
  using ((id = ( SELECT auth.uid() AS uid)))
  with check ((id = ( SELECT auth.uid() AS uid)));
create policy "rate card readable" on public.rate_card for select to anon, authenticated
  using (true);
create policy "reports: own or admin" on public.reports for select to authenticated
  using (((reporter_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin)));
create policy "add own requests" on public.restaurant_requests for insert to authenticated
  with check ((requested_by = ( SELECT auth.uid() AS uid)));
create policy "read own requests or admin" on public.restaurant_requests for select to authenticated
  using (((requested_by = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin)));
create policy "add own saves" on public.saved_offers for insert to authenticated
  with check ((creator_id = ( SELECT auth.uid() AS uid)));
create policy "read own saves" on public.saved_offers for select to authenticated
  using ((creator_id = ( SELECT auth.uid() AS uid)));
create policy "remove own saves" on public.saved_offers for delete to authenticated
  using ((creator_id = ( SELECT auth.uid() AS uid)));
create policy "strikes: own or admin" on public.strikes for select to authenticated
  using (((creator_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin)));
create policy "owners delete business photos" on storage.objects for delete to authenticated
  using (((bucket_id = 'business-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "owners update business photos" on storage.objects for update to authenticated
  using (((bucket_id = 'business-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "owners upload business photos" on storage.objects for insert to authenticated
  with check (((bucket_id = 'business-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

-- ===== Storage =====
-- Policies on storage.objects are listed with the row-level security policies above.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('business-photos', 'business-photos', true, 5242880, '{image/jpeg,image/png,image/webp}'::text[]) on conflict (id) do nothing;

-- ===== Rate card (reference data) =====

-- comp_cents here are suggested values shown to a restaurant when it makes an offer. The restaurant sets the real comp in offers.rewards.
insert into public.rate_card (package, label, tier, comp_cents, fee_cents, sort) values
  ('stories','1 Instagram Story',1,800,0,1),
  ('stories','1 Instagram Story',2,1000,0,1),
  ('stories','1 Instagram Story',3,1200,0,1),
  ('reel','1 Instagram Reel',1,1500,0,2),
  ('reel','1 Instagram Reel',2,1800,0,2),
  ('reel','1 Instagram Reel',3,2200,0,2),
  ('video','1 TikTok (30s+)',1,1500,0,3),
  ('video','1 TikTok (30s+)',2,1800,0,3),
  ('video','1 TikTok (30s+)',3,2200,0,3),
  ('video_stories','1 TikTok + 1 Story',1,2000,0,4),
  ('video_stories','1 TikTok + 1 Story',2,2500,0,4),
  ('video_stories','1 TikTok + 1 Story',3,3000,0,4);

-- ===== Scheduled jobs =====

select cron.schedule('comped-timers', '*/15 * * * *', 'select public.run_timers()');

-- ===== Memberships (0017) =====
insert into public.billing_settings default values;
alter table public.memberships enable row level security;
alter table public.billing_settings enable row level security;
create policy memberships_read_own on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy billing_settings_read on public.billing_settings for select to anon, authenticated using (true);
create policy billing_settings_admin on public.billing_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.memberships from anon, authenticated;
grant select on public.memberships to authenticated;
revoke all on public.billing_settings from anon, authenticated;
grant select on public.billing_settings to anon, authenticated;
grant update (membership_required, grace_days) on public.billing_settings to authenticated;
revoke all on function public.has_membership(uuid) from public, anon, authenticated;

-- ===== Feedback email (0018) =====
-- Every new report (feedback, support, visit report) is emailed to support_settings.email_to through FormSubmit.

-- One row: where emails go. Only admins can read or change it.
create table if not exists public.support_settings (
  id boolean primary key default true check (id),
  email_to text,
  email_on boolean not null default true
);
insert into public.support_settings (email_to) values ('goshakeonit@gmail.com') on conflict (id) do nothing;
alter table public.support_settings enable row level security;
create policy support_settings_admin_read on public.support_settings for select to authenticated using (public.is_admin());
create policy support_settings_admin_write on public.support_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.support_settings from anon, authenticated;
grant select on public.support_settings to authenticated;
grant update (email_to, email_on) on public.support_settings to authenticated;

-- Emails a new report to the founders. Never blocks saving the message.
create or replace function public.email_new_report()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  s public.support_settings;
  p public.profiles;
  v_email text;
  v_biz text;
  v_who text;
  v_kind text;
  v_visit text;
begin
  select * into s from public.support_settings where id;
  if s.id is null or not s.email_on or coalesce(s.email_to, '') = '' then return new; end if;

  select * into p from public.profiles where id = new.reporter_id;
  select u.email into v_email from auth.users u where u.id = new.reporter_id;
  select b.name into v_biz from public.businesses b where b.owner_id = new.reporter_id and not b.is_demo limit 1;
  v_who := coalesce(nullif(p.full_name, ''), 'Someone')
        || case when p.handle is not null and p.handle <> '' then ' (@' || p.handle || ')' else '' end;

  if new.claim_id is not null then
    v_kind := 'Visit report';
    select coalesce(cp.handle, cp.full_name, 'creator') || ' at ' || coalesce(cb.name, 'unknown restaurant') || ', status ' || c.status
      into v_visit
      from public.claims c
      left join public.profiles cp on cp.id = c.creator_id
      left join public.businesses cb on cb.id = c.business_id
     where c.id = new.claim_id;
  elsif new.body like '[Delete my account]%' then
    v_kind := 'Account deletion request';
  else
    v_kind := case new.topic when 'idea' then 'Idea' when 'question' then 'Question'
                             when 'problem' then 'Problem' else 'Feedback' end;
  end if;

  perform net.http_post(
    url := 'https://formsubmit.co/ajax/' || s.email_to,
    body := jsonb_strip_nulls(jsonb_build_object(
      '_subject', 'Shake On It: ' || v_kind || ' from ' || v_who,
      '_template', 'table',
      '_captcha', 'false',
      '_replyto', v_email,
      'Type', v_kind,
      'From', v_who,
      'Account', case p.role when 'business' then 'Restaurant' || coalesce(': ' || v_biz, '') else 'Creator' end,
      'Email', v_email,
      'Visit', v_visit,
      'Message', new.body,
      'Sent', to_char(new.created_at at time zone 'America/Phoenix', 'Mon DD, YYYY HH12:MI AM') || ' Arizona time'
    )),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Accept', 'application/json',
      'Origin', 'https://app.onthehouseapp.com',
      'Referer', 'https://app.onthehouseapp.com/'
    ),
    timeout_milliseconds := 30000
  );
  return new;
exception when others then
  raise warning 'email_new_report failed: %', sqlerrm;
  return new;
end $function$;
revoke all on function public.email_new_report() from public, anon, authenticated;

drop trigger if exists reports_email on public.reports;
create trigger reports_email after insert on public.reports
  for each row execute function public.email_new_report();

-- ===== Automatic post checks (0020) =====
-- The vault secret social_cron_token and the pg_cron job social-post-checks are created by 0020.
create table public.post_checks (
  claim_id uuid primary key references public.claims(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok')),
  media_id text not null,
  kind text not null default 'post' check (kind in ('post', 'story')),
  url text,
  caption text,
  posted_at timestamptz,
  found_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  removed_at timestamptz,
  checks integer not null default 1,
  views integer check (views >= 0),
  views_at timestamptz
);
create index post_checks_watch on public.post_checks (found_at) where removed_at is null and kind = 'post';
alter table public.post_checks enable row level security;
create policy post_checks_read on public.post_checks for select to authenticated using (
  creator_id = (select auth.uid()) or public.is_admin()
  or exists (select 1 from public.claims c join public.businesses b on b.id = c.business_id
              where c.id = post_checks.claim_id and b.owner_id = (select auth.uid())));
revoke all on public.post_checks from anon, authenticated;
grant select on public.post_checks to authenticated;

-- What the edge function should do this round.
--   find:  visits waiting on a post, from creators with a linked account
--   watch: found posts (not stories) under 30 days old, not seen in the last 11 hours, not yet taken down
create or replace function public.post_check_work()
 returns jsonb
 language sql
 security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
    'find', coalesce((
      select jsonb_agg(jsonb_build_object('claim_id', c.id, 'creator_id', c.creator_id, 'redeemed_at', c.redeemed_at,
                                          'biz_handle', nullif(lower(trim(both '@' from coalesce(b.instagram_handle, ''))), '')))
        from public.claims c join public.businesses b on b.id = c.business_id
       where c.status in ('redeemed', 'changes_requested', 'submitted') and c.redeemed_at is not null
         and not exists (select 1 from public.post_checks p where p.claim_id = c.id)
         and exists (select 1 from public.social_tokens t where t.creator_id = c.creator_id)), '[]'::jsonb),
    'watch', coalesce((
      select jsonb_agg(jsonb_build_object('claim_id', p.claim_id, 'creator_id', p.creator_id, 'platform', p.platform, 'media_id', p.media_id))
        from public.post_checks p
       where p.kind = 'post' and p.removed_at is null and p.found_at > now() - interval '30 days'
         and p.last_seen_at < now() - interval '11 hours'), '[]'::jsonb));
$function$;

-- The function found the post: save it and approve the visit.
create or replace function public.record_post_found(
  p_claim uuid, p_platform text, p_media_id text, p_kind text, p_url text, p_caption text, p_posted_at timestamptz)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v public.claims;
begin
  select * into v from public.claims where id = p_claim for update;
  if not found or v.status not in ('redeemed', 'changes_requested', 'submitted') then return; end if;
  insert into public.post_checks (claim_id, creator_id, platform, media_id, kind, url, caption, posted_at)
  values (p_claim, v.creator_id, p_platform, p_media_id, coalesce(p_kind, 'post'), left(p_url, 500), left(p_caption, 2200), p_posted_at)
  on conflict (claim_id) do nothing;
  update public.claims
     set status = 'approved', post_url = coalesce(nullif(left(p_url, 500), ''), post_url),
         submitted_at = coalesce(submitted_at, now()), approved_at = now(), reviewed_at = now(), auto_approved = true
   where id = p_claim;
end $function$;

-- The function looked again: still up, or gone.
create or replace function public.record_post_seen(p_claim uuid, p_up boolean)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if p_up then
    update public.post_checks set last_seen_at = now(), checks = checks + 1 where claim_id = p_claim;
  else
    update public.post_checks set removed_at = coalesce(removed_at, now()), checks = checks + 1 where claim_id = p_claim;
  end if;
end $function$;

create or replace function public.check_cron_token(p_token text)
 returns boolean
 language sql
 security definer
 set search_path to ''
as $function$
  select coalesce(p_token, '') <> '' and exists (
    select 1 from vault.decrypted_secrets where name = 'social_cron_token' and decrypted_secret = p_token);
$function$;

revoke all on function public.post_check_work() from public, anon, authenticated;
revoke all on function public.record_post_found(uuid, text, text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.record_post_seen(uuid, boolean) from public, anon, authenticated;
revoke all on function public.check_cron_token(text) from public, anon, authenticated;
grant execute on function public.post_check_work() to service_role;
grant execute on function public.record_post_found(uuid, text, text, text, text, text, timestamptz) to service_role;
grant execute on function public.record_post_seen(uuid, boolean) to service_role;
grant execute on function public.check_cron_token(text) to service_role;

create or replace function public.record_post_views(p_claim uuid, p_views integer)
 returns void
 language sql
 security definer
 set search_path to ''
as $function$
  update public.post_checks set views = greatest(p_views, 0), views_at = now() where claim_id = p_claim and p_views is not null;
$function$;
revoke all on function public.record_post_views(uuid, integer) from public, anon, authenticated;
grant execute on function public.record_post_views(uuid, integer) to service_role;
