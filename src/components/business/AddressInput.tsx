import { useEffect, useRef, useState } from 'react';

// Street address box that suggests matches as you type.
// Suggestions come from Photon (photon.komoot.io), a free address search built on OpenStreetMap.
// It needs no key. If it is slow or down, the box still works as a plain text field.

export interface Hit { line: string; area: string; lat: number | null; lng: number | null }
interface Feature { properties: Record<string, string | undefined>; geometry?: { coordinates?: number[] } }
interface Props { value: string; onChange: (v: string) => void; onPick?: (hit: Hit) => void; className?: string; autoFocus?: boolean }

function toHit(f: Feature): Hit | null {
  const p = f.properties;
  const [lng, lat] = f.geometry?.coordinates ?? [];
  const street = p.street ?? (p.housenumber ? undefined : p.name);
  if (!street) return null;
  const first = [p.housenumber, street].filter(Boolean).join(' ');
  const city = p.city ?? p.town ?? p.village ?? p.county ?? '';
  const tail = [city, [p.state, p.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return { line: [first, tail].filter(Boolean).join(', '), area: [p.district ?? p.locality, city].filter(Boolean).join(', '), lat: typeof lat === 'number' ? lat : null, lng: typeof lng === 'number' ? lng : null };
}

// Best match for a typed address, for when nothing was picked from the list. Null if the search finds nothing or is down.
export async function findSpot(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const r = await fetch(`https://photon.komoot.io/api?q=${encodeURIComponent(address)}&limit=1&lang=en`);
    const [lng, lat] = ((await r.json())?.features?.[0] as Feature | undefined)?.geometry?.coordinates ?? [];
    return typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null;
  } catch { return null; }
}

export default function AddressInput({ value, onChange, onPick, className, autoFocus }: Props) {
  const [hits, setHits] = useState<Hit[]>([]);
  const picked = useRef('');

  useEffect(() => {
    const q = value.trim();
    if (q.length < 4 || q === picked.current) { setHits([]); return; }
    const ctl = new AbortController();
    const t = window.setTimeout(() => {
      fetch(`https://photon.komoot.io/api?q=${encodeURIComponent(q)}&limit=8&lang=en&layer=house&layer=street`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          const seen = new Set<string>();
          const out: Hit[] = [];
          for (const f of (j?.features ?? []) as Feature[]) {
            if (f.properties.countrycode && f.properties.countrycode !== 'US') continue;
            const h = toHit(f);
            if (h && !seen.has(h.line)) { seen.add(h.line); out.push(h); }
          }
          setHits(out.slice(0, 5));
        })
        .catch(() => { /* no suggestions; typing still works */ });
    }, 300);
    return () => { window.clearTimeout(t); ctl.abort(); };
  }, [value]);

  return (
    <>
      <input className={className} value={value} onChange={(e) => onChange(e.target.value)} maxLength={120} placeholder="e.g. 420 S Mill Ave, Tempe, AZ" autoComplete="off" autoFocus={autoFocus} aria-autocomplete="list" />
      {hits.length > 0 && (
        <div className="biz-suggest" role="listbox" aria-label="Matching addresses">
          {hits.map((h) => (
            <button type="button" role="option" aria-selected="false" key={h.line} onClick={() => { picked.current = h.line; setHits([]); onChange(h.line); onPick?.(h); }}>{h.line}</button>
          ))}
        </div>
      )}
    </>
  );
}
