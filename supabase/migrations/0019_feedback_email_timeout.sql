-- 0019: give the feedback email more time.
-- The first message after 0018 timed out: pg_net waits 5 seconds by default and FormSubmit took longer,
-- so no email (not even FormSubmit's activation email) arrived. Wait up to 30 seconds instead.
-- Check what FormSubmit answered with: select status_code, content, error_msg from net._http_response order by created desc limit 5;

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
