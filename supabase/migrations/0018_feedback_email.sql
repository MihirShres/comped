-- 0018: feedback form, and an email to the founders for every message.
--
-- Feedback and support messages already land in public.reports (claim_id null) through contact_support.
-- This adds a topic (idea, question, problem, other), allows longer messages, and emails each new
-- message (and each visit report) to the shared founders inbox.
--
-- Email goes through FormSubmit (formsubmit.co), a free form-to-email relay, called from the database
-- with pg_net so the address never ships in the app. The very first message makes FormSubmit send an
-- "Activate form" email to the inbox; once someone clicks it, every later message is delivered.
-- Messages are always saved here first, so a failed email never loses one: Admin > Reports shows them all.
-- To stop the emails: update public.support_settings set email_on = false;

create extension if not exists pg_net;

alter table public.reports add column if not exists topic text
  check (topic is null or topic in ('idea','question','problem','other'));
alter table public.reports drop constraint if exists reports_body_check;
alter table public.reports add constraint reports_body_check CHECK (char_length(body) >= 1 AND char_length(body) <= 2000);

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

-- The old one-argument version is replaced by one with an optional topic.
drop function if exists public.contact_support(text);
create or replace function public.contact_support(p_body text, p_topic text default null)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_text text := left(trim(coalesce(p_body, '')), 2000);
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if char_length(v_text) < 5 then raise exception 'Tell us a bit more'; end if;
  if p_topic is not null and p_topic not in ('idea','question','problem','other') then raise exception 'Pick a topic'; end if;
  if (select count(*) from public.reports r where r.reporter_id = auth.uid() and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'You''ve sent a lot today. We''ll get back to you.';
  end if;
  insert into public.reports (claim_id, reporter_id, body, topic) values (null, auth.uid(), v_text, p_topic);
end $function$;
revoke all on function public.contact_support(text, text) from public, anon, authenticated;
grant execute on function public.contact_support(text, text) to authenticated;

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
    )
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
