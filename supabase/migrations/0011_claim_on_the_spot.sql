-- Claim on the spot. A creator standing in the restaurant picks an offer, scans the
-- restaurant's QR code, and that one scan both claims the offer and checks them in.
-- claim_offer does the claiming, so every existing limit still applies: creator
-- account with 1,000+ followers, spots left on the offer, once per restaurant every
-- 30 days, no sample restaurants. The scan must be of this restaurant's own code.
create or replace function public.claim_and_check_in(p_offer_id uuid, p_token text)
 returns public.claims
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_biz uuid; v_offer_biz uuid; v_hours int; v_claim public.claims;
begin
  if v_uid is null then raise exception 'Sign in to On the House first'; end if;
  select t.business_id into v_biz from public.business_checkin t where t.token = trim(coalesce(p_token, ''));
  if v_biz is null then raise exception 'That is not an On the House check-in code'; end if;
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
end $function$;

revoke all on function public.claim_and_check_in(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_and_check_in(uuid, text) to authenticated;

-- On the spot is the only way to claim (decided Dec 13, 2026). Creators can no longer
-- call claim_offer on its own to hold a spot for 7 days; claim_and_check_in still uses it.
revoke execute on function public.claim_offer(uuid) from public, anon, authenticated;

-- A claim and its check-in now happen together, so the separate "New claim" notice
-- (which said the creator had 7 days to come in) is dropped. The restaurant still
-- gets the "checked in" notice.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.on_claim_change()'::regprocedure);
  n := replace(d,
    'perform public.notify(v_owner, ''New claim'', v_handle || '' claimed your offer. They have 7 days to come in.'', v_b);',
    'null;');
  if n = d then raise exception 'on_claim_change: the New claim line was not found'; end if;
  execute n;
end $$;
