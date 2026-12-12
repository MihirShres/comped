-- Comped: the 8 made-up sample restaurants (is_demo = true) and their offers.
-- Exported from the old project on 2026-12-11. Run after 0002 and 0004 on a fresh project.
-- Then run the sample-restaurant update in 0005 to give each offer its made-up menu items.
-- Each sample restaurant has a placeholder auth user (sampleN@sample.comped.invalid) with no password, so nobody can sign in as it.

begin;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, '', t.created_at,
       jsonb_build_object('role', 'business', 'full_name', u.full_name), '{}'::jsonb, t.created_at, t.created_at
from (values
  ('7d273afa-8125-459d-9cf9-327bc591a408'::uuid, 'sample1@sample.comped.invalid', 'Old Town Birria Co.'),
  ('58cd405e-719d-4b6d-b4a4-5ac2c21c7257'::uuid, 'sample2@sample.comped.invalid', 'Ironwood Ramen'),
  ('d16fcefa-01cc-4883-a351-b7d9c9888376'::uuid, 'sample3@sample.comped.invalid', 'Desert Bloom Café'),
  ('c33de592-e1bc-481e-a037-f4775af1fbc3'::uuid, 'sample4@sample.comped.invalid', 'Mill & Mesa Kitchen'),
  ('42c9967f-72b5-4c97-a280-94d43ace021e'::uuid, 'sample5@sample.comped.invalid', 'Ocotillo Pizza Works'),
  ('0b1cb36f-a495-4dc7-8b6e-1eed67ae08c6'::uuid, 'sample6@sample.comped.invalid', 'Monsoon Thai Kitchen'),
  ('b46582cb-f022-4933-8688-e2014ec87f68'::uuid, 'sample7@sample.comped.invalid', 'Prickly Pear Bakehouse'),
  ('f6e3aafd-add6-40c4-b163-5aaa636fd6e4'::uuid, 'sample8@sample.comped.invalid', 'Sunline Smoothie Bar')
) as u(id, email, full_name)
cross join (select timestamptz '2026-11-24 18:03:09.497255+00' as created_at) t;

-- handle_new_user made the business profiles; keep the original signup time.
update public.profiles set agreed_at = timestamptz '2026-11-24 18:03:09.497255+00'
where id in (select id from auth.users where email like '%@sample.comped.invalid');

insert into public.businesses (id, owner_id, name, category, neighborhood, brand_color, is_demo, photo_url, description, hours, menu_highlights, gallery, created_at)
values
  ('33635aea-7e3f-4eee-a0b3-8731e36ea1be', '7d273afa-8125-459d-9cf9-327bc591a408', 'Old Town Birria Co.', 'Mexican', 'Old Town Scottsdale', '#B4532A', true,
   'https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=900&q=70',
   'Slow-braised birria, quesatacos and consomé.', 'Tue–Sun 11am–10pm', E'Quesabirria plate\nConsomé\nHorchata',
   array['https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1729394405518-eaf2a0203aa7?auto=format&fit=crop&w=900&q=70'],
   '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('c7a210f6-88e8-4403-9d70-2e49f17ce772', '58cd405e-719d-4b6d-b4a4-5ac2c21c7257', 'Ironwood Ramen', 'Ramen', 'Mill Ave, Tempe', '#1C1A17', true,
   'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=70',
   'Tonkotsu and spicy miso ramen, open late.', 'Daily 5pm–1am', E'Tonkotsu ramen\nSpicy miso\nPork gyoza',
   array['https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1623341214825-9f4f963727da?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1526318896980-cf78c088247c?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1636405189493-181ecf851006?auto=format&fit=crop&w=900&q=70'],
   '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('3ae3ba2d-cf3b-4171-bf4b-b9b162cbef9a', 'd16fcefa-01cc-4883-a351-b7d9c9888376', 'Desert Bloom Café', 'Café', 'University Dr, Tempe', '#5B3A21', true,
   'https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=900&q=70',
   'Specialty coffee, lavender lattes and pastries.', 'Mon–Fri 6:30am–4pm', E'Lavender latte\nPrickly pear cold brew\nAlmond croissant',
   array['https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1613274554329-70f997f5789f?auto=format&fit=crop&w=900&q=70'],
   '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('f16abc0f-4d40-4ce4-96f5-37f5992cab56', 'c33de592-e1bc-481e-a037-f4775af1fbc3', 'Mill & Mesa Kitchen', 'American', 'Downtown Tempe', '#1E4D3B', true,
   'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=70',
   'Seasonal plates, burgers and a big patio.', 'Wed–Sun 4pm–11pm', E'Smash burger\nCharred broccolini\nMesquite old fashioned (not comped)',
   array['https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1586190848861-99aa4a171e90?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1572802419224-296b0aeee0d9?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1776763255189-3c8237aec808?auto=format&fit=crop&w=900&q=70'],
   '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('8ed51f60-6900-4a35-a031-0e3e2b546d49', '42c9967f-72b5-4c97-a280-94d43ace021e', 'Ocotillo Pizza Works', 'Pizza', 'Apache Blvd, Tempe', '#C2410C', true,
   'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=70',
   'Wood-fired Neapolitan pies and natural wine.', 'Wed–Sun 12pm–10pm', E'Margherita\nHot honey soppressata\nWood-fired wings',
   array['https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1765021097487-6da56c1ce412?auto=format&fit=crop&w=900&q=70'],
   '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('956270f7-fe2b-4954-8731-d31a9e6042f1', '0b1cb36f-a495-4dc7-8b6e-1eed67ae08c6', 'Monsoon Thai Kitchen', 'Thai', 'Rural Rd, Tempe', '#8A2846', true,
   'https://images.unsplash.com/photo-1758979690131-11e2aa0b142b?auto=format&fit=crop&w=900&q=70',
   'Family recipes: khao soi, pad see ew, mango sticky rice.', 'Mon–Sat 11am–9:30pm', E'Khao soi\nPad see ew\nMango sticky rice',
   array['https://images.unsplash.com/photo-1758979690131-11e2aa0b142b?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1772729219154-2f5d5ddd732b?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1783447036642-90a65ff85a0f?auto=format&fit=crop&w=900&q=70'],
   '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('fdeb46be-3a33-4ea2-a8fb-a8d5e9e290b9', 'b46582cb-f022-4933-8688-e2014ec87f68', 'Prickly Pear Bakehouse', 'Bakery', 'Gilbert', '#3F4A32', true,
   'https://images.unsplash.com/photo-1623334044303-241021148842?auto=format&fit=crop&w=900&q=70',
   'Sourdough, croissants and desert-fruit tarts.', 'Fri–Sun 7am–2pm', E'Prickly pear tart\nCountry sourdough\nButter croissant',
   array['https://images.unsplash.com/photo-1623334044303-241021148842?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1691480162735-9b91238080f6?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1681218079567-35aef7c8e7e4?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1765360773028-6affda725695?auto=format&fit=crop&w=900&q=70'],
   '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('2ea2b045-d403-4d68-ae02-15e8790c6997', 'f6e3aafd-add6-40c4-b163-5aaa636fd6e4', 'Sunline Smoothie Bar', 'Smoothies', 'Scottsdale Rd', '#1F3A5F', true,
   'https://images.unsplash.com/photo-1627308594190-a057cd4bfac8?auto=format&fit=crop&w=900&q=70',
   'Acai bowls, protein smoothies and cold-pressed juice.', 'Daily 7am–7pm', E'Acai bowl\nPeanut butter protein smoothie\nGreen juice',
   array['https://images.unsplash.com/photo-1627308594190-a057cd4bfac8?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1757592797141-d41e1bfe6b0e?auto=format&fit=crop&w=900&q=70','https://images.unsplash.com/photo-1786209677036-1580ca1b280d?auto=format&fit=crop&w=900&q=70'],
   '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}');

insert into public.offers (id, business_id, comp_cents, deliverables, post_window_hours, min_followers, spots_total, visit_days, notes, active, package, tiers, created_at, rewards)
values
  ('9049be3f-d0e3-4828-b31a-0d290b08775e', '33635aea-7e3f-4eee-a0b3-8731e36ea1be', 4000, '1 Reel + 3 Stories', 48, 0, 6, '{2,3,4,5}', 'Order the quesabirria plate. Golden hour on the patio films best.', true, 'video_stories', '{1,2,3}', '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('467a3f26-5a50-4f21-86e9-5006f72ffec5', 'c7a210f6-88e8-4403-9d70-2e49f17ce772', 3000, '1 Reel or TikTok', 48, 0, 8, '{0,1,2,3,4}', 'Show the noodle pull. Late-night visits welcome.', true, 'video', '{1,2,3}', '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('fbf4b160-deaf-49b7-9e56-d8f59ae3bd00', '3ae3ba2d-cf3b-4171-bf4b-b9b162cbef9a', 1500, '3 Stories', 48, 0, 10, '{1,2,3,4,5}', 'Weekday mornings only. Try the prickly pear cold brew.', true, 'stories', '{1,2,3}', '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('221f436d-1d1f-4e45-8d57-ce2fd48e994a', 'f16abc0f-4d40-4ce4-96f5-37f5992cab56', 3000, '1 Reel or TikTok', 48, 0, 3, '{4,5,6}', 'Dinner for two covered. Feature the patio and the smash burger.', true, 'video', '{1,2,3}', '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('e5c85424-99d1-4d1f-a139-75e3d25ab9bd', '8ed51f60-6900-4a35-a031-0e3e2b546d49', 4000, '1 Reel + 3 Stories', 48, 0, 5, '{0,3,4,5,6}', 'Film the oven. Margherita and hot honey pie are the hits.', true, 'video_stories', '{1,2,3}', '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('8d898313-37af-4b2b-981b-eafbd5783cca', '956270f7-fe2b-4954-8731-d31a9e6042f1', 4000, '1 Reel + 3 Stories', 48, 0, 6, '{1,2,3,4,5,6}', '', true, 'video_stories', '{1,2,3}', '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('0ac0ea10-2cc1-419b-ad4f-929f36373fd2', 'fdeb46be-3a33-4ea2-a8fb-a8d5e9e290b9', 1500, '3 Stories', 48, 0, 8, '{0,5,6}', 'Weekend mornings. The prickly pear tart sells out by 11.', true, 'stories', '{1,2,3}', '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}'),
  ('ed57ec14-bc7b-48ab-876d-9de949da9671', '2ea2b045-d403-4d68-ae02-15e8790c6997', 3000, '1 Reel or TikTok', 48, 0, 10, '{0,1,2,3,4,5,6}', 'Great for gym-content creators.', true, 'video', '{1,2,3}', '2026-11-24 18:03:09.497255+00', '{"1":{"item":"Sample item","cents":1000},"2":{"item":"Sample item","cents":1500},"3":{"item":"Sample item","cents":2000}}');

commit;
