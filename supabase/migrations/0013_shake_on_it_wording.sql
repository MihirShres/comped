-- The app is now called Shake On It (was On the House). This rewrites the name in
-- every message the database sends or raises. No rule, table or column changes.
do $$
declare
  r record;
  v_def text;
begin
  for r in
    select p.oid, pg_get_functiondef(p.oid) as def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and pg_get_functiondef(p.oid) ~* 'on the house'
  loop
    v_def := r.def;
    v_def := replace(v_def, 'an On the House', 'a Shake On It');
    v_def := replace(v_def, 'On the House', 'Shake On It');
    v_def := replace(v_def, 'On the house: ', 'Free item: ');
    execute v_def;
  end loop;
end $$;

update public.notifications
set title = replace(replace(title, 'an On the House', 'a Shake On It'), 'On the House', 'Shake On It'),
    body  = replace(replace(replace(body, 'an On the House', 'a Shake On It'), 'On the House', 'Shake On It'), 'On the house: ', 'Free item: ')
where title ~* 'on the house' or body ~* 'on the house';
