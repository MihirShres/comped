-- New rate card, approved by Zain on 2026-12-12 (option B). For Mihir to run in Supabase; the website reads rates from this table.
-- Tiers: 1 = under 5K, 2 = 5K-10K, 3 = 10K+ followers on the platform posted to.
-- Package keys stay the same so existing offers keep working; 'full' is removed.

-- Run first: offers still on the 'full' package must be changed or closed before its rows go.
-- select id, business_id, active from public.offers where package = 'full';

begin;
delete from public.rate_card where package = 'full';
insert into public.rate_card (package, label, tier, comp_cents, fee_cents, sort) values
  ('stories','1 Instagram Story',1,800,1000,1),
  ('stories','1 Instagram Story',2,1000,1000,1),
  ('stories','1 Instagram Story',3,1200,1000,1),
  ('video','1 TikTok (30s+)',1,1500,2000,2),
  ('video','1 TikTok (30s+)',2,1800,2000,2),
  ('video','1 TikTok (30s+)',3,2200,2000,2),
  ('video_stories','1 TikTok + 1 Story',1,2000,2000,3),
  ('video_stories','1 TikTok + 1 Story',2,2500,2000,3),
  ('video_stories','1 TikTok + 1 Story',3,3000,2000,3)
on conflict (package, tier) do update
  set label = excluded.label, comp_cents = excluded.comp_cents, fee_cents = excluded.fee_cents, sort = excluded.sort;
commit;
