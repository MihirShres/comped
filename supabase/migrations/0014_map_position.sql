-- 0014: a map position for each restaurant, so Discover can show a map of nearby places.
-- lat/lng are filled in by the app from the address the restaurant picks (free OpenStreetMap search).
-- Both empty = the restaurant is left off the map, it still shows in the list.

alter table public.businesses
  add column if not exists lat double precision,
  add column if not exists lng double precision;

alter table public.businesses drop constraint if exists businesses_lat_lng_check;
alter table public.businesses add constraint businesses_lat_lng_check
  check ((lat is null and lng is null) or (lat between -90 and 90 and lng between -180 and 180));

-- The made-up sample places get made-up spots on the streets their listing names.
update public.businesses b set lat = s.lat, lng = s.lng
from (values
  ('Ironwood Ramen',         33.4237, -111.9400),
  ('Desert Bloom Café',      33.4218, -111.9285),
  ('Mill & Mesa Kitchen',    33.4278, -111.9412),
  ('Ocotillo Pizza Works',   33.4148, -111.9190),
  ('Monsoon Thai Kitchen',   33.4080, -111.9262),
  ('Old Town Birria Co.',    33.4925, -111.9257),
  ('Prickly Pear Bakehouse', 33.3528, -111.7890),
  ('Sunline Smoothie Bar',   33.4660, -111.9262)
) as s(name, lat, lng)
where b.is_demo and b.name = s.name;
