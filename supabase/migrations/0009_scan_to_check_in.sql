-- Check-in by scanning. Each restaurant has one printed QR code. A creator with an
-- open claim scans it in the app, which redeems the visit and starts the post clock.
-- Staff no longer type a visit code or a bill: the creator's phone shows a live pass
-- with the item to comp. redeem_claim (typed code + bill) is left in place but the
-- app no longer calls it.

-- The token lives in its own table because every signed-in user can read businesses.
create table if not exists public.business_checkin (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  token text not null unique,
  created_at timestamp with time zone not null default now()
);
alter table public.business_checkin enable row level security;
-- No policies on purpose: only the two functions below touch it.

-- The owner's check-in token, made the first time it is asked for.
create or replace function public.my_checkin_token()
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
end $function$;

-- A creator scans the restaurant's QR code. Redeems their open claim there.
create or replace function public.check_in(p_token text)
 returns public.claims
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_biz uuid; v_name text; v_claim public.claims; v_hours int;
begin
  if v_uid is null then raise exception 'Sign in to Comped first'; end if;
  select t.business_id, b.name into v_biz, v_name
    from public.business_checkin t join public.businesses b on b.id = t.business_id
   where t.token = trim(coalesce(p_token, ''));
  if v_biz is null then raise exception 'That is not a Comped check-in code'; end if;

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
end $function$;

revoke all on function public.my_checkin_token() from public, anon, authenticated;
grant execute on function public.my_checkin_token() to authenticated;
revoke all on function public.check_in(text) from public, anon, authenticated;
grant execute on function public.check_in(text) to authenticated;

-- Wording: the visit code is gone, so messages talk about claims and checking in.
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
  perform public.notify(v_owner, v_handle || ' is coming in today', coalesce(nullif(v_note, ''), 'They''ll scan your Comped QR code and show you their pass.'), '/visit/' || p_claim_id);
end $function$;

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
end $function$;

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
    perform public.notify(v_owner, 'New claim', v_handle || ' claimed your offer. They have 7 days to come in.', v_b);
  elsif new.status is distinct from old.status then
    if new.status = 'cancelled' then
      perform public.notify(v_owner, 'Claim given up', v_handle || ' gave up their claim. The spot is open again.', v_b);
    elsif new.status = 'redeemed' then
      perform public.notify(new.creator_id, 'Checked in at ' || v_biz, 'Post within 48 hours and submit your link.', v_c);
      perform public.notify(v_owner, v_handle || ' checked in',
        case when coalesce(new.comp_item, '') <> '' then 'Comp: ' || new.comp_item || '. ' else '' end || 'They have 48 hours to post.', v_b);
    elsif new.status = 'submitted' then
      perform public.notify(v_owner, 'A post is ready to review', v_handle || ' submitted their post. It auto-approves in 72 hours.', '/reviews');
    elsif new.status = 'approved' then
      perform public.notify(new.creator_id, 'Post approved', v_biz || ' approved your post.', v_c);
      if new.auto_approved then perform public.notify(v_owner, 'Post auto-approved', v_handle || '''s post was approved automatically after 72 hours.', v_b); end if;
    elsif new.status = 'changes_requested' then
      perform public.notify(new.creator_id, 'One fix requested', v_biz || ' asked for a change to your post.', v_c);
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
end $function$;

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

  for r in select id, creator_id from public.claims
            where status in ('redeemed','changes_requested') and deadline_at is not null and deadline_at < now() loop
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
