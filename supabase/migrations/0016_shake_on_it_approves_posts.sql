-- 0016: Shake On It approves posts, not the restaurant.
-- Notifications no longer say the restaurant reviews or approves a post,
-- and restaurant owners can no longer call review_claim (the app has no button for it).
-- Approval is by an admin (admin_decide_claim) or the 72 hour timer in run_timers().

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
end $function$;

revoke execute on function public.review_claim(uuid,boolean,text) from public, anon, authenticated;
