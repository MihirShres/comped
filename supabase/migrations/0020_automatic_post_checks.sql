-- 0020: Shake On It finds a creator's post by itself and approves it, with no step for the founders.
--
-- Every 30 minutes pg_cron calls the "social" edge function (POST /social/check-posts).
-- For each checked-in visit still waiting on a post, the function reads the creator's linked TikTok
-- and Instagram. A TikTok video, Instagram post or reel made after the check-in whose caption has
-- #shakeonit or @goshakeonit, or any Instagram story made after the check-in (stories have no readable
-- caption), counts as the post. The visit is then approved on the spot (auto_approved = true).
-- After that, the function checks twice a day for 30 days that the post is still up, and records when it
-- was taken down. Stories are not watched, since they end after 24 hours by design.
--
-- Creators with no linked account keep the old path: paste a link, approved after 72 hours.
-- Linked creators get one extra hour after the deadline before a missed post is a strike, so the
-- check always gets a last look after the deadline.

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
  checks integer not null default 1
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

-- The edge function proves the call came from pg_cron with this random token. It is made here and never leaves the database.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'social_cron_token', 'pg_cron -> social/check-posts');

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

select cron.schedule('social-post-checks', '*/30 * * * *', $cron$
  select net.http_post(
    url := 'https://tyskubktlcajuvbvabsy.supabase.co/functions/v1/social/check-posts',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'social_cron_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$cron$);

-- run_timers: same as before, except a linked creator's missed post waits one extra hour past the deadline,
-- so the post check gets a last look first.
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
