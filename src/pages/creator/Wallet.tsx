import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, money2, fmtWhen, postDeadline, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { CopyButton, Empty, ErrorNote, Header, Logo, Spinner, Wordmark } from '../../ui';

const covered = (c: Claim) => Math.min(c.bill_cents ?? 0, c.comp_cents);
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

interface Month { key: string; date: Date; cents: number; visits: number }

// Bar chart of food on the house in each of the last six months. The same numbers are listed as text under it.
function MonthChart({ months }: { months: Month[] }) {
  const max = Math.max(...months.map((m) => m.cents), 1);
  const W = 320, H = 150, top = 22, base = 122, slot = W / months.length, barW = 26;
  const summary = months.map((m) => `${m.date.toLocaleDateString([], { month: 'long' })} ${money2(m.cents)}`).join(', ');
  return (
    <svg className="cr-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Food on the house per month, last 6 months: ${summary}.`}>
      <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} stroke="#DCD8D0" strokeWidth="1" />
      {months.map((m, i) => {
        const h = m.cents > 0 ? Math.max(4, ((base - top) * m.cents) / max) : 0;
        const x = i * slot + (slot - barW) / 2;
        const cx = i * slot + slot / 2;
        return (
          <g key={m.key}>
            <title>{`${m.date.toLocaleDateString([], { month: 'long', year: 'numeric' })}: ${money2(m.cents)} across ${m.visits} visit${m.visits === 1 ? '' : 's'}`}</title>
            <rect x={i * slot} y={top - 16} width={slot} height={H - top + 16} fill="transparent" />
            {h > 0 && <path d={`M${x} ${base} V${base - h + 4} a4 4 0 0 1 4 -4 H${x + barW - 4} a4 4 0 0 1 4 4 V${base} Z`} fill="#1E4D3B" />}
            {m.cents > 0 && <text x={cx} y={base - h - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#16130F">{money(Math.round(m.cents / 100) * 100)}</text>}
            <text x={cx} y={base + 18} textAnchor="middle" fontSize="11" fill="#6B655C">{m.date.toLocaleDateString([], { month: 'short' })}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Wallet() {
  const { profile } = useAuth();
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('claims')
      .select('*, offers(*), businesses(*)')
      .eq('creator_id', profile.id)
      .not('redeemed_at', 'is', null)
      .order('redeemed_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setClaims((data as Claim[]) ?? []);
      });
  }, [profile]);

  const list = useMemo(() => claims ?? [], [claims]);
  const total = list.reduce((s, c) => s + covered(c), 0);
  const posted = list.filter((c) => c.submitted_at);
  const onTime = posted.filter((c) => {
    const d = postDeadline(c);
    return d && c.submitted_at && new Date(c.submitted_at) <= d;
  });
  const approved = list.filter((c) => c.status === 'approved').length;

  // Every month with a redeemed visit, newest first.
  const byMonth = useMemo(() => {
    const map = new Map<string, Month>();
    list.forEach((c) => {
      if (!c.redeemed_at) return;
      const d = new Date(c.redeemed_at);
      const key = monthKey(d);
      const m = map.get(key) ?? { key, date: new Date(d.getFullYear(), d.getMonth(), 1), cents: 0, visits: 0 };
      m.cents += covered(c);
      m.visits += 1;
      map.set(key, m);
    });
    return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [list]);

  // The last six calendar months, oldest first, including months with nothing.
  const lastSix = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const key = monthKey(date);
      return byMonth.find((m) => m.key === key) ?? { key, date, cents: 0, visits: 0 };
    });
  }, [byMonth]);

  const byYear = useMemo(() => {
    const map = new Map<number, { cents: number; visits: number }>();
    byMonth.forEach((m) => {
      const y = map.get(m.date.getFullYear()) ?? { cents: 0, visits: 0 };
      y.cents += m.cents;
      y.visits += m.visits;
      map.set(m.date.getFullYear(), y);
    });
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [byMonth]);

  const summaryText = [
    `On the House: food on the house${profile?.handle ? ' to @' + profile.handle : ''}`,
    ...byYear.map(([y, v]) => `${y}: ${money2(v.cents)} across ${v.visits} visit${v.visits === 1 ? '' : 's'}`),
    `All time: ${money2(total)} across ${list.length} visit${list.length === 1 ? '' : 's'}`,
    'Each amount is the part of the bill that was on the house. Tips and anything over that are not included.',
  ].join('\n');

  return (
    <div className="page">
      <Header title="My free meals" />
      <p className="muted small">A record of the free food you've received through On the House. It isn't money you can spend.</p>
      <div className="balance-card">
        <div className="row-between"><Wordmark light /><span className="small">Creator</span></div>
        <div>
          <div className="small">Food on the house so far</div>
          <div className="big-number">{money2(total)}</div>
        </div>
        <div className="small">{list.length} visit{list.length === 1 ? '' : 's'} redeemed</div>
      </div>
      <div className="stat-grid three">
        <div className="stat"><strong>{approved}</strong><span>Posts approved</span></div>
        <div className="stat"><strong>{posted.length ? Math.round((onTime.length / posted.length) * 100) + '%' : '—'}</strong><span>On time</span></div>
        <div className="stat"><strong>{profile?.followers ? Intl.NumberFormat('en', { notation: 'compact' }).format(profile.followers) : '—'}</strong><span>Followers</span></div>
      </div>
      <ErrorNote msg={error} />
      {claims === null ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty title="Nothing yet" body="After your first visit, it'll show here." action={<Link className="btn secondary inline" to="/">Browse offers</Link>} />
      ) : (
        <>
          <h2 className="section-title">By month</h2>
          <div className="card pad">
            <div className="small muted">Food on the house per month, last 6 months</div>
            <MonthChart months={lastSix} />
          </div>
          <div className="card table">
            {byMonth.map((m) => (
              <div className="tr" key={m.key}>
                <span>{m.date.toLocaleDateString([], { month: 'long', year: 'numeric' })} · {m.visits} visit{m.visits === 1 ? '' : 's'}</span>
                <strong>{money2(m.cents)}</strong>
              </div>
            ))}
            <div className="tr total"><span>All time</span><strong>{money2(total)}</strong></div>
          </div>

          <div className="card pad">
            <strong>For your records</strong>
            <p className="small muted">A free meal may count as taxable income. On the House doesn't give tax advice or send tax forms, so keep your own record. This copies your yearly totals as plain text.</p>
            <ul className="cr-years">
              {byYear.map(([y, v]) => <li key={y}><span>{y} · {v.visits} visit{v.visits === 1 ? '' : 's'}</span><strong>{money2(v.cents)}</strong></li>)}
            </ul>
            <CopyButton text={summaryText} label="Copy summary" />
          </div>

          <h2 className="section-title">Activity</h2>
          <div className="list">
            {list.map((c) => (
              <Link to={`/visits/${c.id}`} key={c.id} className="row">
                {c.businesses && <Logo business={c.businesses} size={40} />}
                <div className="row-main">
                  <div className="row-title">{c.businesses?.name}</div>
                  <div className="row-meta">{c.redeemed_at && fmtWhen(c.redeemed_at)}</div>
                </div>
                <div className="row-value brand">{money2(covered(c))}</div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
