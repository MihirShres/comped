import type { CreatorFilter, Tab, VisitFilter } from './util';

export interface OverviewStats {
  creators: number;
  businesses: number;
  liveOffers: number | null;
  visitsWeek: number;
  approved: number;
  completion: string;
  customers: number | null;
  openReports: number;
  unhandledLeads: number | null;
  requests: number;
  fees: string;
}
export interface Attention {
  unverified: number;
  openReports: number;
  stuck: number;
  oneStrike: number;
  unhandledLeads: number;
}

export type Jump = (tab: Tab, opts?: { creators?: CreatorFilter; visits?: VisitFilter }) => void;

const show = (n: number | null) => (n === null ? 'n/a' : String(n));

export default function Overview({ stats, attention, jump, capped }: { stats: OverviewStats; attention: Attention; jump: Jump; capped: boolean }) {
  const items: { n: number; label: string; go: () => void; to: string }[] = [
    { n: attention.unverified, label: 'Unverified creators with a handle', go: () => jump('creators', { creators: 'unverified' }), to: 'Creators' },
    { n: attention.openReports, label: 'Open reports and support messages', go: () => jump('reports'), to: 'Reports' },
    { n: attention.stuck, label: 'Posts in review for over 48 hours', go: () => jump('visits', { visits: 'stuck' }), to: 'Visits' },
    { n: attention.oneStrike, label: 'Creators with 1 strike', go: () => jump('creators', { creators: 'strikes' }), to: 'Creators' },
    { n: attention.unhandledLeads, label: 'Unhandled leads', go: () => jump('leads'), to: 'Leads' },
  ].filter((i) => i.n > 0);

  return (
    <div className="stack">
      <div className="stat-grid two">
        <div className="stat"><strong>{stats.creators}</strong><span>Creators</span></div>
        <div className="stat"><strong>{stats.businesses}</strong><span>Real businesses</span></div>
        <div className="stat"><strong>{show(stats.liveOffers)}</strong><span>Live offers</span></div>
        <div className="stat"><strong>{stats.visitsWeek}</strong><span>Visits in the last 7 days (code entered)</span></div>
        <div className="stat"><strong>{stats.approved}</strong><span>Approved posts</span></div>
        <div className="stat"><strong>{stats.completion}</strong><span>Completion rate (approved out of approved plus no post)</span></div>
        <div className="stat"><strong>{show(stats.customers)}</strong><span>Customers from codes</span></div>
        <div className="stat"><strong>{stats.fees}</strong><span>Fees tracked (not charged)</span></div>
        <div className="stat"><strong>{stats.openReports}</strong><span>Open reports</span></div>
        <div className="stat"><strong>{show(stats.unhandledLeads)}</strong><span>Unhandled leads</span></div>
        <div className="stat"><strong>{stats.requests}</strong><span>Restaurant requests</span></div>
      </div>
      {capped && <p className="small muted">Visit numbers cover the 1,000 most recent visits.</p>}

      <h2 className="admin-sub">Needs attention</h2>
      {items.length === 0 ? (
        <p className="note good" role="status">Nothing needs attention right now.</p>
      ) : (
        <div className="card list-card attn">
          {items.map((i) => (
            <button type="button" key={i.label} onClick={i.go}>
              <span className="attn-n">{i.n}</span>
              <span className="attn-label">{i.label}</span>
              <span className="attn-go">{i.to} →</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
