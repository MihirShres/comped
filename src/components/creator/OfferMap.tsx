import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Map as GlMap, Marker, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { money, offerComp, offerReward, type Offer } from '../../lib';
import { Logo, Rating, Thumb } from '../../ui';
import type { TestPlace } from './testPlaces';

// The map on Discover: one pin per restaurant, a card for the tapped pin, and the creator's own dot.
// Map drawing is MapLibre, street tiles are OpenFreeMap (free, no key, OpenStreetMap data).
// The creator's location stays on their phone: it is only used to centre the map and work out distances.
// This file is loaded only when someone opens the map, so the list stays fast.

setWorkerUrl(workerUrl);

const STREETS = 'https://tiles.openfreemap.org/styles/liberty';
// Satellite and terrain come from the US Geological Survey's National Map: public domain, no key, US only.
const usgs = (name: string): StyleSpecification => ({
  version: 8,
  sources: { usgs: { type: 'raster', tiles: [`https://basemap.nationalmap.gov/arcgis/rest/services/${name}/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 16, attribution: 'USGS The National Map' } },
  layers: [{ id: 'usgs', type: 'raster', source: 'usgs' }],
});
// Satellite photo with the street and place names from the standard map drawn over it in white.
async function satellite(): Promise<StyleSpecification> {
  const photo = usgs('USGSImageryOnly');
  try {
    const streets = (await (await fetch(STREETS)).json()) as StyleSpecification;
    const names = streets.layers.filter((l) => l.type === 'symbol').map((l) => ({ ...l, paint: { ...l.paint, 'text-color': '#FFFFFF', 'text-halo-color': 'rgba(0, 0, 0, 0.7)', 'text-halo-width': 1.2 } }));
    return { ...streets, sources: { ...streets.sources, ...photo.sources }, layers: [...photo.layers, ...names] as StyleSpecification['layers'] };
  } catch { return photo; }
}
type Look = 'standard' | 'satellite' | 'terrain';
const LOOKS: [Look, string][] = [['standard', 'Standard'], ['satellite', 'Satellite'], ['terrain', 'Terrain']];
const LOOK_KEY = 'comped-map-look';
const TEST_KEY = 'comped-map-test';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
// If the street tiles can't be reached, pins still show on a plain ground.
const PLAIN: StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#F1EFEA' } }] };
const TEMPE: [number, number] = [-111.936, 33.4215]; // [lng, lat], the pilot area
const NEAR_MILES = 25;
const LOC_KEY = 'comped-map-location'; // 'yes' | 'no', so we only ask once

type Spot = { lat: number; lng: number };
// A pin is either a restaurant's offer, or (admins only) a real place that has not joined, shown to try the map out.
type Place = { id: string; lat: number; lng: number; label: string; offer?: Offer; test?: TestPlace };

const miles = (a: Spot, b: Spot) => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
};
const fmtMiles = (m: number) => (m < 0.1 ? 'Right here' : m < 10 ? `${m.toFixed(1)} mi` : `${Math.round(m)} mi`);

// "Free tonkotsu ramen" on the pin: the first thing in the item, kept short.
function pinLabel(o: Offer, tier: number) {
  const item = offerReward(o, tier)?.item?.split(/,| and /)[0].trim();
  if (!item) return `${money(offerComp(o, tier))} free`;
  return /^([0-9]|any |two |three |a )/i.test(item) ? item : `Free ${item[0].toLowerCase()}${item.slice(1)}`;
}

export default function OfferMap({ offers, tier, admin = false }: { offers: Offer[]; tier: number; admin?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<GlMap | null>(null);
  const pins = useRef<globalThis.Map<string, HTMLElement>>(new globalThis.Map());
  const meDot = useRef<Marker | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [me, setMe] = useState<Spot | null>(null);
  const [ask, setAsk] = useState(() => { try { return localStorage.getItem(LOC_KEY) === null; } catch { return false; } });
  const [moved, setMoved] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [look, setLook] = useState<Look>(() => { const v = read(LOOK_KEY); return v === 'satellite' || v === 'terrain' ? v : 'standard'; });
  const [looks, setLooks] = useState(false);
  const [tests, setTests] = useState<TestPlace[]>([]);
  const [showTests, setShowTests] = useState(() => read(TEST_KEY) !== 'off');

  // Admins can see real nearby places as test pins. The list is only downloaded for them.
  useEffect(() => {
    if (!admin) return;
    let on = true;
    import('./testPlaces').then((m) => { if (on) setTests(m.TEST_PLACES); });
    return () => { on = false; };
  }, [admin]);

  // One pin per restaurant: its first matching offer.
  const places: Place[] = [];
  const seen = new Set<string>();
  for (const o of offers) {
    const b = o.businesses;
    if (!b || b.lat == null || b.lng == null || seen.has(b.id)) continue;
    seen.add(b.id);
    places.push({ id: o.id, offer: o, lat: b.lat, lng: b.lng, label: pinLabel(o, tier) });
  }
  if (admin && showTests) for (const t of tests) places.push({ id: 'test-' + t.name + t.lat, test: t, lat: t.lat, lng: t.lng, label: t.name });
  const placesRef = useRef(places);
  placesRef.current = places;
  const key = places.map((p) => p.id).join(',');
  const picked = places.find((p) => p.id === sel) ?? null;

  useEffect(() => {
    if (!box.current) return;
    const m = new GlMap({ container: box.current, style: look === 'standard' ? STREETS : PLAIN, center: TEMPE, zoom: 12.3, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false });
    m.touchZoomRotate.disableRotation();
    let ready = false;
    m.once('load', () => { ready = true; });
    m.on('error', () => { if (!ready) { ready = true; m.setStyle(PLAIN); } });
    m.on('click', () => setSel(null));
    m.on('dragend', () => { setMoved(true); setNote(null); });
    m.on('zoomend', (e) => { if ((e as { originalEvent?: unknown }).originalEvent) { setMoved(true); setNote(null); } });
    map.current = m;
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Standard, satellite or terrain. Pins stay put while the ground changes.
  const firstLook = useRef(true);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (firstLook.current) { firstLook.current = false; if (look === 'standard') return; }
    let on = true;
    if (look === 'satellite') satellite().then((s) => { if (on) m.setStyle(s); });
    else m.setStyle(look === 'terrain' ? usgs('USGSTopo') : STREETS);
    return () => { on = false; };
  }, [look]);

  // Pins.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const made: Marker[] = [];
    pins.current.clear();
    for (const p of placesRef.current) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cr-pin' + (p.test ? ' test' : '');
      el.setAttribute('aria-label', p.offer ? `${p.offer.businesses?.name}: ${p.label}` : `${p.label}, test pin`);
      const label = document.createElement('span');
      label.textContent = p.label;
      el.appendChild(label);
      el.addEventListener('click', (e) => { e.stopPropagation(); setSel(p.id); m.easeTo({ center: [p.lng, p.lat], offset: [0, -60], duration: 350 }); });
      pins.current.set(p.id, el);
      made.push(new Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(m));
    }
    return () => made.forEach((x) => x.remove());
  }, [key, tier]);

  useEffect(() => {
    pins.current.forEach((el, id) => el.classList.toggle('on', id === sel));
  }, [sel, key]);

  // The blue dot.
  useEffect(() => {
    const m = map.current;
    if (!m || !me) return;
    if (!meDot.current) {
      const el = document.createElement('div');
      el.className = 'cr-me';
      meDot.current = new Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(m);
    } else meDot.current.setLngLat([me.lng, me.lat]);
  }, [me]);

  function locate() {
    if (!navigator.geolocation) return setNote('This browser can’t share your location.');
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFinding(false);
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMe(here);
        setMoved(false);
        const near = placesRef.current.some((p) => miles(here, p) <= NEAR_MILES);
        setSel(null);
        if (near || !placesRef.current.length) { setNote(null); map.current?.flyTo({ center: [here.lng, here.lat], zoom: 13.5, duration: 600 }); }
        else { setNote('No places near you yet. Showing Tempe.'); map.current?.flyTo({ center: TEMPE, zoom: 12.3, duration: 600 }); }
      },
      () => { setFinding(false); setNote('Location is off. You can turn it on in your browser settings.'); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  // Asked before and said yes: go straight to the phone's own check.
  useEffect(() => {
    try { if (localStorage.getItem(LOC_KEY) === 'yes') locate(); } catch { /* private mode */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answer = (yes: boolean) => {
    try { localStorage.setItem(LOC_KEY, yes ? 'yes' : 'no'); } catch { /* private mode */ }
    setAsk(false);
    if (yes) locate();
  };

  function searchHere() {
    const m = map.current;
    if (!m) return;
    const b = m.getBounds();
    const c = m.getCenter();
    const here = placesRef.current.filter((p) => b.contains([p.lng, p.lat]));
    setMoved(false);
    if (!here.length) { setSel(null); return setNote('No places here yet.'); }
    setNote(here.length === 1 ? '1 place here' : `${here.length} places here`);
    const centre = { lat: c.lat, lng: c.lng };
    setSel(here.sort((x, y) => miles(centre, x) - miles(centre, y))[0].id);
  }

  const o = picked?.offer;
  const b = o?.businesses;
  const left = o ? o.spots_total - o.spots_claimed : 0;

  return (
    <div className="cr-map">
      <div ref={box} className="cr-map-canvas" />

      {moved && !ask ? (
        <button type="button" className="cr-map-pill" onClick={searchHere}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.500" /></svg>
          Search this area
        </button>
      ) : note && !ask ? (
        <p className="cr-map-pill quiet" role="status">{note}</p>
      ) : null}

      <button type="button" className={'cr-map-fab' + (finding ? ' busy' : '')} onClick={() => { let said: string | null = null; try { said = localStorage.getItem(LOC_KEY); } catch { /* private mode */ } if (said === 'yes' || me) locate(); else setAsk(true); }} aria-label="Go to my location">
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill={me ? '#2F6FEB' : 'none'} stroke="#2F6FEB" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.500 3.500 3.500 10.500l7 2.500 2.500 7 7.500-16.500Z" /></svg>
      </button>

      {!places.length && !ask && <p className="cr-map-empty">No places to show on the map for this search.</p>}

      <button type="button" className="cr-map-fab second" onClick={() => setLooks(!looks)} aria-expanded={looks} aria-label="Change how the map looks">
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#16130F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12.500 9 5 9-5" /><path d="m3 17 9 5 9-5" /></svg>
      </button>
      {looks && (
        <div className="cr-map-looks" role="group" aria-label="Map look">
          {LOOKS.map(([id, name]) => (
            <button type="button" key={id} className={look === id ? 'on' : ''} aria-pressed={look === id} onClick={() => { setLook(id); write(LOOK_KEY, id); setLooks(false); }}>{name}</button>
          ))}
        </div>
      )}

      {admin && tests.length > 0 && !ask && (
        <button type="button" className={'cr-map-test' + (showTests ? ' on' : '')} aria-pressed={showTests} onClick={() => { write(TEST_KEY, showTests ? 'off' : 'on'); setShowTests(!showTests); setSel(null); }}>
          {showTests ? `${tests.length} test places on` : 'Test places off'}
        </button>
      )}

      {o && b && picked && (
        <Link to={`/offer/${o.id}`} className="cr-map-card">
          <Thumb business={b} size={96} />
          <span className="cr-map-card-main">
            <span className="cr-map-card-title">{b.name}</span>
            <span className="cr-map-card-meta">
              {(b.rating_count > 0 || !b.is_demo) && <><Rating avg={b.rating_avg ?? null} count={b.rating_count ?? 0} /> · </>}
              {[b.is_demo ? 'Sample' : null, b.category, me ? fmtMiles(miles(me, picked)) : b.neighborhood].filter(Boolean).join(' · ')}
            </span>
            {b.hours && <span className="cr-map-card-meta">{b.hours}</span>}
            <span className="cr-map-card-get">You get {offerReward(o, tier)?.item ?? `${money(offerComp(o, tier))} free`}</span>
            <span className="cr-tag">{o.deliverables} · {left} spot{left === 1 ? '' : 's'} left</span>
          </span>
        </Link>
      )}

      {picked?.test && (
        <div className="cr-map-card">
          <Logo business={{ name: picked.test.name, brand_color: '#6B655C' }} size={96} />
          <span className="cr-map-card-main">
            <span className="cr-map-card-title">{picked.test.name}</span>
            <span className="cr-map-card-meta">{[picked.test.kind, me ? fmtMiles(miles(me, picked)) : picked.test.area].filter(Boolean).join(' · ')}</span>
            {picked.test.street && <span className="cr-map-card-meta">{picked.test.street}</span>}
            <span className="cr-map-card-get">Made-up example: {picked.test.example}</span>
            <span className="cr-tag warn">Test pin · not on Shake On It · only admins see this</span>
          </span>
        </div>
      )}

      {ask && (
        <>
          <div className="cr-map-scrim" onClick={() => answer(false)} />
          <div className="cr-map-ask" role="dialog" aria-modal="true" aria-labelledby="cr-map-ask-title">
            <span className="cr-map-ask-icon" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s7-6.200 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21Z" /><circle cx="12" cy="9.500" r="2.500" /></svg>
            </span>
            <h2 id="cr-map-ask-title">See free meals near you</h2>
            <p>Turn on location to see which spots are closest. It stays on your phone, and restaurants never see where you are.</p>
            <button type="button" className="btn brand-btn" onClick={() => answer(true)}>Use my location</button>
            <button type="button" className="btn" onClick={() => answer(false)}>Not now</button>
          </div>
        </>
      )}
    </div>
  );
}
