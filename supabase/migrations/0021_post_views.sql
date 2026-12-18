-- 0021: restaurants see how many views each post about them got.
-- The post check (0020) saves the view count from the creator's linked TikTok or Instagram when it finds
-- the post, and updates it each time it checks the post is still up (twice a day for 30 days).
-- Views only: Mihir decided restaurants see views, not likes or comments, so nothing else is stored.
-- Creators agree to this when they link (see SocialLinks and the privacy policy).

alter table public.post_checks add column views integer check (views >= 0), add column views_at timestamptz;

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
