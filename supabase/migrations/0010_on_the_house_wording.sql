-- Message text only: notifications and error messages say On the House / free meal instead of Comped / comp.
-- Rewrites the text inside the functions that hold those messages. No rule changes.
do $$
declare r record; d text; n text;
begin
  for r in
    select p.oid from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.prokind = 'f'
      and (p.prosrc like '%Comped%' or p.prosrc like '%comped meal%' or p.prosrc like '%''Comp: ''%' or p.prosrc like '%New comp at %')
  loop
    d := pg_get_functiondef(r.oid);
    n := replace(d, 'a Comped check-in code', 'an On the House check-in code');
    n := replace(n, 'Comped', 'On the House');
    n := replace(n, ' for a comped meal.', ' for a free meal.');
    n := replace(n, '''Comp: ''', '''On the house: ''');
    n := replace(n, 'New comp at ', 'New free meal at ');
    if n <> d then execute n; end if;
  end loop;
end $$;
