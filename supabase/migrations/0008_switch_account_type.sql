-- 0008: let a brand new account switch between creator and restaurant.
-- Why: someone taps "I own a restaurant", continues with Google, and Google signs them
-- into an account that was already made as a creator (or the other way round).
-- Only allowed while the account is unused: no handle, no claims, no restaurant listed.
-- After that the account type is locked, same as before.

CREATE OR REPLACE FUNCTION public.switch_account_type(p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_prof public.profiles;
begin
  select * into v_prof from public.profiles where id = auth.uid();
  if not found then raise exception 'Sign in first'; end if;
  if v_prof.agreed_at is null then raise exception 'Finish signing up first'; end if;
  if p_role not in ('creator', 'business') then raise exception 'Pick creator or business'; end if;
  if v_prof.role = p_role then return; end if;
  if v_prof.status <> 'active' then raise exception 'This account can''t be switched'; end if;
  if coalesce(v_prof.handle, '') <> ''
     or exists (select 1 from public.claims c where c.creator_id = v_prof.id) then
    raise exception 'This account is already in use as a creator account. Use a different email for your restaurant.';
  end if;
  if exists (select 1 from public.businesses b where b.owner_id = v_prof.id) then
    raise exception 'This account already has a restaurant listed. Use a different email for your creator account.';
  end if;
  perform set_config('comped.signup', '1', true);
  update public.profiles set role = p_role where id = auth.uid();
  perform set_config('comped.signup', '0', true);
end $function$
;

revoke all on function public.switch_account_type(text) from public, anon;
grant execute on function public.switch_account_type(text) to authenticated;
