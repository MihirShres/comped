import { useId, type ReactNode } from 'react';
import type { Business } from '../../lib';
import { Cover, Logo, Rating, Verified } from '../../ui';

// Helpers and small pieces shared by the restaurant pages.

export const initial = (handle: string | null | undefined) => (handle ?? '?').slice(0, 1).toUpperCase() || '?';

export function Avatar({ handle }: { handle: string | null | undefined }) {
  return <div className="avatar" aria-hidden="true">{initial(handle)}</div>;
}

export const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

export const isToday = (iso: string | null | undefined) => !!iso && new Date(iso).toDateString() === new Date().toDateString();

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + fmtTime(iso);

// "5h", "2d 3h", "20 min"; "0 min" once the time has passed.
export function timeLeft(to: Date) {
  const ms = to.getTime() - Date.now();
  if (ms <= 0) return '0 min';
  const h = Math.floor(ms / 3600_000);
  if (h < 1) return Math.max(1, Math.round(ms / 60_000)) + ' min';
  if (h < 48) return h + 'h';
  return Math.floor(h / 24) + 'd ' + (h % 24) + 'h';
}

// Posts auto-approve 72 hours after they are submitted; restaurants don't review them.
export const autoApproveAt = (submittedAt: string | null) =>
  submittedAt ? new Date(new Date(submittedAt).getTime() + 72 * 3600_000) : null;

export interface Week { start: Date; end: Date; label: string }

// The last n weeks (Monday to Sunday, local time), oldest first, ending with the current week.
export function lastWeeks(n = 8): Week[] {
  const monday = startOfToday();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const out: Week[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = new Date(monday);
    start.setDate(monday.getDate() - i * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    out.push({ start, end, label: start.toLocaleDateString([], { month: 'short', day: 'numeric' }) });
  }
  return out;
}

export function countByWeek(dates: (string | null | undefined)[], weeks: Week[]) {
  const counts = weeks.map(() => 0);
  dates.forEach((iso) => {
    if (!iso) return;
    const t = new Date(iso).getTime();
    const i = weeks.findIndex((w) => t >= w.start.getTime() && t < w.end.getTime());
    if (i >= 0) counts[i] += 1;
  });
  return counts;
}

// "36.5" or "$36.50" to cents; null when it isn't a number.
export function parseCents(text: string) {
  const n = parseFloat(text.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

// Keep only digits and one decimal point with up to two decimals while typing.
export function cleanMoneyInput(text: string) {
  const t = text.replace(/[^0-9.]/g, '');
  const dot = t.indexOf('.');
  if (dot < 0) return t.slice(0, 6);
  return t.slice(0, dot).slice(0, 6) + '.' + t.slice(dot + 1).replace(/\./g, '').slice(0, 2);
}

// Black or white text, whichever reads better on the given brand color.
export function inkOn(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return '#FFF';
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? '#16130F' : '#FFF';
}

export const safeColor = (hex: string | null | undefined) => (/^#[0-9a-f]{6}$/i.test(hex ?? '') ? (hex as string) : '#1E4D3B');

// Build a CSV and hand it to the browser as a download.
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    let s = String(v);
    // Stop spreadsheets from reading a cell as a formula.
    if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Charts. Two fixed series colors, checked for color-blind separation; the second series is also hatched. */
const C_A = '#23855F';
const C_B = '#C8881A';
const AXIS = '#6B655C';
const GRID = '#EAE7E1';

function niceTop(max: number) {
  if (max <= 4) return Math.max(2, max + (max % 2));
  const step = max <= 10 ? 2 : max <= 20 ? 5 : max <= 50 ? 10 : 10 ** Math.floor(Math.log10(max)) / 2;
  return Math.ceil(max / step) * step;
}

const topRounded = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(3, w / 2, h);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
};

function Hatch({ id }: { id: string }) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
      <rect width="5" height="5" fill="#F7E9CC" />
      <rect width="2.5" height="5" fill={C_B} />
    </pattern>
  );
}

function NumbersTable({ caption, weeks, cols }: { caption: string; weeks: Week[]; cols: { label: string; values: number[] }[] }) {
  return (
    <div className="sr-only"><table>
      <caption>{caption}</caption>
      <thead>
        <tr><th scope="col">Week starting</th>{cols.map((c) => <th scope="col" key={c.label}>{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {weeks.map((w, i) => (
          <tr key={w.label}><th scope="row">{w.label}</th>{cols.map((c) => <td key={c.label}>{c.values[i]}</td>)}</tr>
        ))}
      </tbody>
    </table></div>
  );
}

// Grouped bars: two counts per week. Solid bars for the first series, hatched for the second.
export function WeeklyBars({ weeks, a, b, aLabel, bLabel, caption }: { weeks: Week[]; a: number[]; b: number[]; aLabel: string; bLabel: string; caption: string }) {
  const pid = useId().replace(/:/g, '');
  const W = 320, H = 156, L = 20, R = 4, T = 14, B = 22;
  const top = niceTop(Math.max(0, ...a, ...b));
  const plotH = H - T - B;
  const gw = (W - L - R) / weeks.length;
  const bw = Math.min(13, (gw - 8) / 2);
  const y = (v: number) => T + plotH - (v / top) * plotH;
  const ticks = [0, top / 2, top].filter(Number.isInteger);
  const none = a.every((v) => v === 0) && b.every((v) => v === 0);

  return (
    <figure className="biz-chart">
      <div className="biz-legend">
        <span><svg aria-hidden="true" width="14" height="14"><rect width="14" height="14" rx="3" fill={C_A} /></svg>{aLabel} (solid)</span>
        <span><svg aria-hidden="true" width="14" height="14"><defs><Hatch id={pid + 'l'} /></defs><rect width="14" height="14" rx="3" fill={`url(#${pid}l)`} /></svg>{bLabel} (striped)</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden="true" focusable="false">
        <defs><Hatch id={pid} /></defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#CFCAC0' : GRID} strokeWidth="1" />
            <text x={L - 5} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill={AXIS}>{t}</text>
          </g>
        ))}
        {weeks.map((w, i) => {
          const cx = L + gw * i + gw / 2;
          return (
            <g key={w.label}>
              {a[i] > 0 && (
                <>
                  <path d={topRounded(cx - bw - 1, y(a[i]), bw, y(0) - y(a[i]))} fill={C_A}><title>{`Week of ${w.label}: ${a[i]} ${aLabel.toLowerCase()}`}</title></path>
                  <text x={cx - bw / 2 - 1} y={y(a[i]) - 3} textAnchor="middle" fontSize="10" fontWeight="600" fill="#16130F">{a[i]}</text>
                </>
              )}
              {b[i] > 0 && (
                <>
                  <path d={topRounded(cx + 1, y(b[i]), bw, y(0) - y(b[i]))} fill={`url(#${pid})`} stroke={C_B} strokeWidth="1"><title>{`Week of ${w.label}: ${b[i]} ${bLabel.toLowerCase()}`}</title></path>
                  <text x={cx + bw / 2 + 1} y={y(b[i]) - 3} textAnchor="middle" fontSize="10" fontWeight="600" fill="#16130F">{b[i]}</text>
                </>
              )}
              {(i % 2 === 1 || i === weeks.length - 1) && (
                <text x={cx} y={H - 6} textAnchor={i === weeks.length - 1 ? 'end' : 'middle'} dx={i === weeks.length - 1 ? gw / 2 : 0} fontSize="10" fill={AXIS}>{i === weeks.length - 1 ? 'This week' : w.label}</text>
              )}
            </g>
          );
        })}
      </svg>
      {none && <figcaption className="small muted">Nothing logged in the last {weeks.length} weeks yet.</figcaption>}
      <NumbersTable caption={caption} weeks={weeks} cols={[{ label: aLabel, values: a }, { label: bLabel, values: b }]} />
    </figure>
  );
}

// One line over the weeks, with a dot per week and the value written on the highest and latest points.
export function TrendLine({ weeks, values, label, caption }: { weeks: Week[]; values: number[]; label: string; caption: string }) {
  const W = 320, H = 140, L = 20, R = 14, T = 16, B = 22;
  const top = niceTop(Math.max(0, ...values));
  const plotH = H - T - B;
  const step = (W - L - R) / Math.max(1, weeks.length - 1);
  const x = (i: number) => L + step * i;
  const y = (v: number) => T + plotH - (v / top) * plotH;
  const last = values.length - 1;
  const peak = values.indexOf(Math.max(...values));
  const none = values.every((v) => v === 0);

  return (
    <figure className="biz-chart">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden="true" focusable="false">
        {[0, top / 2, top].filter(Number.isInteger).map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#CFCAC0' : GRID} strokeWidth="1" />
            <text x={L - 5} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill={AXIS}>{t}</text>
          </g>
        ))}
        <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={C_A} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {values.map((v, i) => (
          <g key={weeks[i].label}>
            <circle cx={x(i)} cy={y(v)} r="4" fill={C_A} stroke="#FFF" strokeWidth="2"><title>{`Week of ${weeks[i].label}: ${v} ${label.toLowerCase()}`}</title></circle>
            {!none && (i === last || i === peak) && (
              <text x={x(i)} y={y(v) - 8} textAnchor={i === last ? 'end' : i === 0 ? 'start' : 'middle'} dx={i === last ? 6 : 0} fontSize="10" fontWeight="600" fill="#16130F">{v}</text>
            )}
            {(i % 2 === 1 || i === last) && (
              <text x={x(i)} y={H - 6} textAnchor={i === last ? 'end' : 'middle'} dx={i === last ? R - 2 : 0} fontSize="10" fill={AXIS}>{i === last ? 'This week' : weeks[i].label}</text>
            )}
          </g>
        ))}
      </svg>
      {none && <figcaption className="small muted">No {label.toLowerCase()} logged in the last {weeks.length} weeks yet.</figcaption>}
      <NumbersTable caption={caption} weeks={weeks} cols={[{ label, values }]} />
    </figure>
  );
}

type EyeBusiness = Pick<Business, 'name' | 'brand_color' | 'photo_url' | 'category' | 'neighborhood'> & Partial<Pick<Business, 'verified' | 'rating_avg' | 'rating_count'>>;

// The listing a creator sees when browsing, drawn the way it looks in their feed.
export function CreatorsEyeCard({ business, chip, children }: { business: EyeBusiness; chip?: string; children?: ReactNode }) {
  const color = safeColor(business.brand_color);
  const place = [business.category, business.neighborhood].filter(Boolean).join(' · ');
  return (
    <div className="biz-eye" aria-label="Preview of how creators see this">
      <div className="feature-img" style={{ background: `linear-gradient(160deg, ${color}, ${color}CC)` }}>
        <Cover business={business} />
        <div className="biz-eye-shade" aria-hidden="true" />
        {chip && <span className="chip-white">{chip}</span>}
        <div className="biz-eye-name">
          <Logo business={{ name: business.name || 'Your restaurant', brand_color: color }} size={40} />
          <div>
            <strong>{business.name || 'Your restaurant'} <Verified on={business.verified} /></strong>
            {place && <span>{place}</span>}
          </div>
        </div>
      </div>
      <div className="biz-eye-body">
        {(business.rating_count ?? 0) > 0 && <div className="card-meta"><Rating avg={business.rating_avg ?? null} count={business.rating_count ?? 0} /></div>}
        {children}
      </div>
    </div>
  );
}
