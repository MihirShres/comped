import { useEffect, useRef, useState } from 'react';

// Street address box that suggests matches as you type.
// Suggestions come from Photon (photon.komoot.io), a free address search built on OpenStreetMap.
// It needs no key. If it is slow or down, the box still works as a plain text field.

interface Hit { line: string; area: string }
interface Props { value: string; onChange: (v: string) => void; onPick?: (hit: Hit) => void; className?: string; autoFocus?: boolean }

const NEAR = { lat: 33.4255, lon: -111.94 }; // Tempe. Only nudges the order of results.

function toHit(p: Record<string, string | undefined>): Hit | null {
  const street = p.street ?? (p.housenumber ? undefined : p.name);
  if (!street) return null;
  const first = [p.housenumber, street].filter(Boolean).join(' ');
  const city = p.city ?? p.town ?? p.village ?? p.county ?? '';
  const tail = [city, [p.state, p.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return { line: [first, tail].filter(Boolean).join(', '), area: [p.district ?? p.locality, city].filter(Boolean).join(', ') };
}

export default function AddressInput({ value, onChange, onPick, className, autoFocus }: Props) {
  const [hits, setHits] = useState<Hit[]>([]);
  const picked = useRef('');

  useEffect(() => {
    const q = value.trim();
    if (q.length < 4 || q === picked.current) { setHits([]); return; }
    const ctl = new AbortController();
    const t = window.setTimeout(() => {
      fetch(`https://photon.komoot.io/api?q=${encodeURIComponent(q)}&limit=6&lang=en&lat=${NEAR.lat}&lon=${NEAR.lon}&layer=house&layer=street`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          const seen = new Set<string>();
          const out: Hit[] = [];
          for (const f of (j?.features ?? []) as { properties: Record<string, string | undefined> }[]) {
            if (f.properties.countrycode && f.properties.countrycode !== 'US') continue;
            const h = toHit(f.properties);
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
