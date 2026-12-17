import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Map as GlMap, Marker, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { money, offerComp, offerReward, type Offer } from '../../lib';
import { Thumb } from '../../ui';

// The map on Discover: one pin per restaurant, a card for the tapped pin, and the creator's own dot.
// Map drawing is MapLibre, street tiles are OpenFreeMap (free, no key, OpenStreetMap data).
// The creator's location stays on their phone: it is only used to centre the map and work out distances.
// This file is loaded only when someone opens the map, so the list stays fast.

setWorkerUrl(workerUrl);

const STREETS = 'https://tiles.openfreemap.org/styles/positron';
// If the street tiles can't be reached, pins still show on a plain ground.
const PLAIN: StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#F1EFEA' } }] };
const TEMPE: [number, number] = [-111.936, 33.4215]; // [lng, lat], the pilot area
const NEAR_MILES = 25;
const LOC_KEY = 'comped-map-location'; // 'yes' | 'no', so we only ask once

type Spot = { lat: number; lng: number };
type Place = { offer: Offer; lat: number; lng: number };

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

export default function OfferMap({ offers, tier }: { offers: Offer[]; tier: number }) {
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

  // One pin per restaurant: its first matching offer.
  const places: Place[] = [];
  const seen = new Set<string>();
  for (const o of offers) {
    const b = o.businesses;
    if (!b || b.lat == null || b.lng == null || seen.has(b.id)) continue;
    seen.add(b.id);
    places.push({ offer: o, lat: b.lat, lng: b.lng });
  }
  const placesRef = useRef(places);
  placesRef.current = places;
  const key = places.map((p) => p.offer.id).join(',');
  const picked = places.find((p) => p.offer.id === sel) ?? null;

  useEffect(() => {
    if (!box.current) return;
    const m = new GlMap({ container: box.current, style: STREETS, center: TEMPE, zoom: 12.3, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false });
    m.touchZoomRotate.disableRotation();
    let ready = false;
    m.once('load', () => { ready = true; });
    m.on('error', () => { if (!ready) { ready = true; m.setStyle(PLAIN); } });
    m.on('click', () => setSel(null));
    m.on('dragend', () => { setMoved(true); setNote(null); });
    m.on('zoomend', (e) => { if ((e as { originalEvent?: unknown }).originalEvent) { setMoved(true); setNote(null); } });
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  // Pins.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const made: Marker[] = [];
    pins.current.clear();
    for (const p of placesRef.current) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cr-pin';
      el.setAttribute('aria-label', `${p.offer.businesses?.name}: ${pinLabel(p.offer, tier)}`);
      const label = document.createElement('span');
      label.textContent = pinLabel(p.offer, tier);
      el.appendChild(label);
      el.addEventListener('click', (e) => { e.stopPropagation(); setSel(p.offer.id); m.easeTo({ center: [p.lng, p.lat], offset: [0, -60], duration: 350 }); });
      pins.current.set(p.offer.id, el);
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
    setSel(here.sort((x, y) => miles(centre, x) - miles(centre, y))[0].offer.id);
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

      {o && b && picked && (
        <Link to={`/offer/${o.id}`} className="cr-map-card">
          <Thumb business={b} size={88} />
          <span className="cr-map-card-main">
            <span className="cr-map-card-title">{b.name}</span>
            <span className="cr-map-card-meta">{[b.is_demo ? 'Sample' : null, b.category, me ? fmtMiles(miles(me, picked)) : b.neighborhood].filter(Boolean).join(' · ')}</span>
            <span className="cr-map-card-get">You get {offerReward(o, tier)?.item ?? `${money(offerComp(o, tier))} free`}</span>
            <span className="cr-tag">{o.deliverables} · {left} spot{left === 1 ? '' : 's'} left</span>
          </span>
        </Link>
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
