import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, fmtWhen, fmtFollowers, errMsg, profileUrl, STATUS_LABEL, type Business, type Claim, type ClaimStatus, visitWhen } from '../lib';
import { CopyButton, Empty, ErrorNote, Header, Rating, Spinner, StatusPill, Verified } from '../ui';
import Overview, { type Jump } from '../components/admin/Overview';
import Leads from '../components/admin/Leads';
import Announce from '../components/admin/Announce';
import Reports from '../components/admin/Reports';
import {
  downloadCsv, fmtDate, isStuck, matches, today,
  type AdminProfile, type CreatorFilter, type Lead, type Report, type Req, type Tab, type VisitFilter,
} from '../components/admin/util';

interface OfferLite { id: string; business_id: string; active: boolean; spots_total: number; spots_claimed: number }

const TABS: [Tab, string][] = [
  ['overview', 'Overview'], ['creators', 'Creators'], ['businesses', 'Businesses'], ['visits', 'Visits'],
  ['reports', 'Reports'], ['leads', 'Leads'], ['announce', 'Announce'], ['requests', 'Requests'],
];
const CREATOR_FILTERS: [CreatorFilter, string][] = [['unverified', 'Unverified'], ['strikes', 'Has strikes'], ['suspended', 'Suspended']];
const STATUSES = Object.keys(STATUS_LABEL) as ClaimStatus[];
const VISIT_CAP = 1000;
const WEEK = 7 * 24 * 3600_000;

function SearchBox({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="search admin-search">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <label className="sr-only" htmlFor={id}>{label}</label>
      <input id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} autoComplete="off" />
    </div>
  );
}

export default function Admin() {
  const [tab, setTab] = useState<Tab>('overview');
  const [creators, setCreators] = useState<AdminProfile[] | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [requests, setRequests] = useState<Req[]>([]);
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [leadsFailed, setLeadsFailed] = useState(false);
  const [offers, setOffers] = useState<OfferLite[] | null>(null);
  const [customers, setCustomers] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [creatorQ, setCreatorQ] = useState('');
  const [creatorFilter, setCreatorFilter] = useState<CreatorFilter>('all');
  const [businessQ, setBusinessQ] = useState('');
  const [visitQ, setVisitQ] = useState('');
  const [visitFilter, setVisitFilter] = useState<VisitFilter>('all');

  const load = useCallback(() => {
    const fail = (what: string, e: { message: string } | null) => { if (e) setError(`Couldn’t load ${what}: ${e.message}`); };
    supabase.from('profiles').select('*').eq('role', 'creator').order('created_at', { ascending: false })
      .then(({ data, error }) => { fail('creators', error); setCreators((data as AdminProfile[]) ?? []); });
    supabase.from('businesses').select('*').eq('is_demo', false).order('created_at', { ascending: false })
      .then(({ data, error }) => { fail('businesses', error); setBusinesses((data as Business[]) ?? []); });
    supabase.from('claims').select('*, offers(*), businesses(*), profiles(*)').order('created_at', { ascending: false }).limit(VISIT_CAP)
      .then(({ data, error }) => { fail('visits', error); setClaims((data as Claim[]) ?? []); });
    supabase.from('reports').select('*, profiles(handle, full_name, role), claims(status, profiles(handle, full_name), businesses(name))').order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!error) return setReports((data as unknown as Report[]) ?? []);
        // If the visit join isn't available, still show the reports themselves.
        supabase.from('reports').select('*, profiles(handle, full_name, role)').order('created_at', { ascending: false })
          .then(({ data, error }) => { fail('reports', error); setReports((data as unknown as Report[]) ?? []); });
      });
    supabase.from('restaurant_requests').select('id, name, area, created_at').order('created_at', { ascending: false })
      .then(({ data, error }) => { fail('restaurant requests', error); setRequests((data as Req[]) ?? []); });
    supabase.from('leads').select('*').order('created_at', { ascending: false })
      .then(({ data, error }) => { fail('leads', error); setLeadsFailed(!!error); if (!error) setLeads((data as Lead[]) ?? []); });
    supabase.from('offers').select('id, business_id, active, spots_total, spots_claimed').eq('active', true)
      .then(({ data, error }) => { fail('offers', error); setOffers(error ? null : (data as OfferLite[]) ?? []); });
    supabase.from('code_redemptions').select('id', { count: 'exact', head: true })
      .then(({ count, error }) => { fail('code redemptions', error); setCustomers(error ? null : count ?? 0); });
  }, []);
  useEffect(load, [load]);

  async function call(fn: string, args: Record<string, unknown>) {
    setError(null);
    const { error } = await supabase.rpc(fn, args);
    if (error) return setError(errMsg(error));
    load();
  }

  const jump: Jump = (t, opts) => {
    if (opts?.creators) { setCreatorFilter(opts.creators); setCreatorQ(''); }
    if (opts?.visits) { setVisitFilter(opts.visits); setVisitQ(''); }
    setTab(t);
  };

  // Numbers
  const all = creators ?? [];
  const openReports = reports.filter((r) => !r.resolved);
  const unhandled = leads ? leads.filter((l) => !l.handled) : null;
  const approved = claims.filter((c) => c.status === 'approved');
  const fees = approved.reduce((s, c) => s + (c.fee_cents ?? 0), 0);
  const noPost = claims.filter((c) => c.status === 'no_post').length;
  const completion = approved.length + noPost ? Math.round((approved.length / (approved.length + noPost)) * 100) + '%' : 'n/a';
  const now = Date.now();
  const visitsWeek = claims.filter((c) => {
    if (!c.redeemed_at) return false;
    const t = new Date(c.redeemed_at).getTime();
    return t <= now && t > now - WEEK;
  }).length;
  const liveBiz = new Set(businesses.filter((b) => !b.paused).map((b) => b.id));
  const liveOffers = offers ? offers.filter((o) => liveBiz.has(o.business_id) && o.spots_claimed < o.spots_total).length : null;
  const attention = {
    unverified: all.filter((p) => p.handle && !p.verified && p.status !== 'removed').length,
    openReports: openReports.length,
    stuck: claims.filter(isStuck).length,
    oneStrike: all.filter((p) => p.strikes === 1).length,
    unhandledLeads: unhandled?.length ?? 0,
  };

  // Requests tally
  const tally = new Map<string, [string, number, string]>();
  requests.forEach((r) => {
    const k = r.name.trim().toLowerCase();
    const cur = tally.get(k);
    tally.set(k, [cur?.[0] ?? r.name, (cur?.[1] ?? 0) + 1, cur?.[2] || r.area]);
  });
  const wanted = Array.from(tally.values()).sort((a, b) => b[1] - a[1]);
  const wantedText = wanted.map(([name, n, area]) => `${name}${area ? ` (${area})` : ''}: ${n} request${n === 1 ? '' : 's'}`).join('\n');

  // Filtered lists
  const shownCreators = all.filter((p) => {
    if (creatorFilter === 'unverified' && (p.verified || !p.handle || p.status === 'removed')) return false;
    if (creatorFilter === 'strikes' && p.strikes < 1) return false;
    if (creatorFilter === 'suspended' && p.status !== 'suspended') return false;
    return matches(creatorQ, [p.handle, p.full_name, p.city, p.promo_code, p.platform]);
  });
  const shownBusinesses = businesses.filter((b) => matches(businessQ, [b.name, b.category, b.neighborhood, b.address, b.instagram_handle]));
  const shownClaims = claims.filter((c) => {
    if (visitFilter === 'stuck' ? !isStuck(c) : visitFilter !== 'all' && c.status !== visitFilter) return false;
    return matches(visitQ, [c.profiles?.handle, c.profiles?.full_name, c.businesses?.name, c.code]);
  });

  function exportCreators() {
    downloadCsv(`onthehouse-creators-${today()}.csv`,
      ['id', 'handle', 'name', 'platform', 'followers', 'tier', 'status', 'strikes', 'verified', 'city', 'follower_code', 'customers_sent', 'posts_approved', 'posts_on_time', 'rating_avg', 'rating_count', 'joined'],
      shownCreators.map((p) => [p.id, p.handle ?? '', p.full_name, p.platform ?? '', p.followers, p.tier, p.status, p.strikes, p.verified ? 'yes' : 'no', p.city, p.promo_code ?? '', p.customers_sent, p.posts_approved, p.posts_on_time, p.rating_avg ?? '', p.rating_count, p.created_at ?? '']));
  }
  function exportVisits() {
    downloadCsv(`onthehouse-visits-${today()}.csv`,
      ['id', 'creator_handle', 'business', 'visit_at', 'status', 'package', 'tier', 'comp_usd', 'bill_usd', 'fee_usd', 'post_url', 'submitted_at', 'approved_at', 'auto_approved', 'changes_count', 'created_at'],
      shownClaims.map((c) => [c.id, c.profiles?.handle ?? '', c.businesses?.name ?? '', c.visit_at, c.status, c.offers?.deliverables ?? c.package ?? '', c.tier ?? '', (c.comp_cents / 100).toFixed(2), c.bill_cents == null ? '' : (c.bill_cents / 100).toFixed(2), ((c.fee_cents ?? 0) / 100).toFixed(2), c.post_url ?? '', c.submitted_at ?? '', c.approved_at ?? '', c.auto_approved ? 'yes' : 'no', c.changes_count, c.created_at]));
  }

  const badge = (t: Tab) => (t === 'reports' && openReports.length ? ` (${openReports.length})` : t === 'leads' && unhandled?.length ? ` (${unhandled.length})` : '');

  return (
    <div className="page admin">
      <Header title="Admin" kicker="On the House" />

      <div className="chips" role="tablist" aria-label="Admin sections">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" role="tab" id={'admin-tab-' + t} aria-selected={tab === t} className={'chip' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>
            {label}{badge(t)}
          </button>
        ))}
      </div>
      <ErrorNote msg={error} />
      {creators === null && <Spinner />}

      <div role="tabpanel" aria-labelledby={'admin-tab-' + tab} className="stack">
        {tab === 'overview' && creators !== null && (
          <Overview
            jump={jump}
            attention={attention}
            capped={claims.length >= VISIT_CAP}
            stats={{
              creators: all.length, businesses: businesses.length, liveOffers, visitsWeek, approved: approved.length, completion,
              customers, openReports: openReports.length, unhandledLeads: unhandled ? unhandled.length : null, requests: requests.length, fees: money(fees),
            }}
          />
        )}

        {tab === 'creators' && (
          <>
            <SearchBox id="admin-creator-q" label="Search creators by handle, name, city or code" value={creatorQ} onChange={setCreatorQ} />
            <div className="chips" role="group" aria-label="Filter creators">
              <button type="button" className={'chip' + (creatorFilter === 'all' ? ' on' : '')} aria-pressed={creatorFilter === 'all'} onClick={() => setCreatorFilter('all')}>All</button>
              {CREATOR_FILTERS.map(([f, label]) => (
                <button type="button" key={f} className={'chip' + (creatorFilter === f ? ' on' : '')} aria-pressed={creatorFilter === f} onClick={() => setCreatorFilter(creatorFilter === f ? 'all' : f)}>{label}</button>
              ))}
            </div>
            <div className="admin-tools">
              <p className="admin-count" role="status">{shownCreators.length} of {all.length} creators</p>
              <button type="button" className="btn small secondary" onClick={exportCreators} disabled={shownCreators.length === 0}>Export CSV</button>
            </div>
            {shownCreators.map((p) => (
              <div className="card pad" key={p.id}>
                <div className="row-between">
                  <div>
                    <div className="row-title">{p.handle ? '@' + p.handle : p.full_name || 'No handle yet'} <Verified on={p.verified} /></div>
                    <div className="row-meta">{p.platform ?? 'no platform'} · {fmtFollowers(p.followers)} followers · {p.strikes} strike{p.strikes === 1 ? '' : 's'} · code {p.promo_code ?? 'none'}</div>
                    <div className="row-meta">{p.customers_sent} customer{p.customers_sent === 1 ? '' : 's'} sent · {p.posts_approved} post{p.posts_approved === 1 ? '' : 's'} approved · <Rating avg={p.rating_avg} count={p.rating_count} /></div>
                    <div className="row-meta">{p.city || 'No city'} · joined {fmtDate(p.created_at)}</div>
                  </div>
                  <span className={'pill ' + (p.status === 'active' ? 'pill-approved' : 'pill-changes_requested')}>{p.status}</span>
                </div>
                <div className="btn-row wrap">
                  <label className="inline-field">Tier
                    <select value={p.tier} onChange={(e) => call('admin_set_creator', { p_id: p.id, p_tier: Number(e.target.value), p_status: null, p_clear_strikes: false })}>
                      <option value={1}>1</option><option value={2}>2</option><option value={3}>3</option>
                    </select>
                  </label>
                  {p.status === 'active'
                    ? <button type="button" className="btn small secondary" onClick={() => call('admin_set_creator', { p_id: p.id, p_tier: null, p_status: 'suspended', p_clear_strikes: false })}>Suspend</button>
                    : <button type="button" className="btn small secondary" onClick={() => call('admin_set_creator', { p_id: p.id, p_tier: null, p_status: 'active', p_clear_strikes: true })}>Reinstate</button>}
                  {p.status !== 'removed' && <button type="button" className="btn small secondary" onClick={() => call('admin_set_creator', { p_id: p.id, p_tier: null, p_status: 'removed', p_clear_strikes: false })}>Remove</button>}
                  {p.handle && <button type="button" className="btn small secondary" onClick={() => call('admin_verify', { p_kind: 'creator', p_id: p.id, p_on: !p.verified })}>{p.verified ? 'Unverify' : 'Verify'}</button>}
                </div>
                <div className="link-row">
                  <Link className="admin-link" to={'/creator/' + p.id}>Track record</Link>
                  {profileUrl(p) && <a className="admin-link" href={profileUrl(p)!} target="_blank" rel="noreferrer">Check account ↗<span className="sr-only"> (opens in a new tab)</span></a>}
                </div>
              </div>
            ))}
            {creators !== null && shownCreators.length === 0 && (
              <Empty title={all.length ? 'No creators match' : 'No creators yet'} body={all.length ? 'Change the search or the filter.' : 'Creators show up here when they sign up.'} />
            )}
          </>
        )}

        {tab === 'businesses' && (
          <>
            <SearchBox id="admin-business-q" label="Search businesses by name, category or area" value={businessQ} onChange={setBusinessQ} />
            <p className="admin-count" role="status">{shownBusinesses.length} of {businesses.length} businesses</p>
            {shownBusinesses.map((b) => (
              <div className="card pad" key={b.id}>
                <div className="row-between">
                  <div>
                    <div className="row-title">{b.name} <Verified on={b.verified} /></div>
                    <div className="row-meta">{[b.category, b.neighborhood, b.address].filter(Boolean).join(' · ')}</div>
                  </div>
                  <span className={'pill ' + (b.paused ? 'pill-changes_requested' : 'pill-approved')}>{b.paused ? 'paused' : 'live'}</span>
                </div>
                <div className="btn-row wrap">
                  <button type="button" className="btn small secondary" onClick={() => call('admin_set_business', { p_id: b.id, p_paused: !b.paused })}>{b.paused ? 'Unpause' : 'Pause listing'}</button>
                  <button type="button" className="btn small secondary" onClick={() => call('admin_verify', { p_kind: 'business', p_id: b.id, p_on: !b.verified })}>{b.verified ? 'Unverify' : 'Verify'}</button>
                </div>
              </div>
            ))}
            {shownBusinesses.length === 0 && (
              <Empty title={businesses.length ? 'No businesses match' : 'No real businesses yet'} body={businesses.length ? 'Change the search.' : 'Sample listings aren’t shown here.'} />
            )}
          </>
        )}

        {tab === 'visits' && (
          <>
            <SearchBox id="admin-visit-q" label="Search visits by creator, business or code" value={visitQ} onChange={setVisitQ} />
            <div className="admin-tools">
              <label className="inline-field">Status
                <select value={visitFilter} onChange={(e) => setVisitFilter(e.target.value as VisitFilter)}>
                  <option value="all">All</option>
                  <option value="stuck">In review over 48 hours</option>
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </label>
              <button type="button" className="btn small secondary" onClick={exportVisits} disabled={shownClaims.length === 0}>Export CSV</button>
            </div>
            <p className="admin-count" role="status">{shownClaims.length} of {claims.length} visits{claims.length >= VISIT_CAP ? ' (the 1,000 most recent)' : ''}</p>
            {shownClaims.map((c) => (
              <div className="card pad" key={c.id}>
                <div className="row-between">
                  <div>
                    <div className="row-title">{c.profiles?.handle ? '@' + c.profiles.handle : c.profiles?.full_name || 'Creator'} at {c.businesses?.name ?? 'unknown business'}</div>
                    <div className="row-meta">{visitWhen(c)} · {c.offers?.deliverables ?? 'Package not set'} · {c.comp_item ? c.comp_item + ' · ' : ''}{money(c.comp_cents)} comp</div>
                    {isStuck(c) && <div className="row-meta"><strong>In review for over 48 hours.</strong> Submitted {fmtWhen(c.submitted_at!)}.</div>}
                  </div>
                  <StatusPill status={c.status} />
                </div>
                {c.post_url?.startsWith('https://') && <a className="admin-link" href={c.post_url} target="_blank" rel="noreferrer">Open post ↗<span className="sr-only"> (opens in a new tab)</span></a>}
                {['submitted', 'changes_requested', 'redeemed', 'no_post'].includes(c.status) && (
                  <div className="btn-row">
                    <button type="button" className="btn small secondary" onClick={() => call('admin_decide_claim', { p_claim_id: c.id, p_approve: false })}>Reject (strike)</button>
                    <button type="button" className="btn small dark" onClick={() => call('admin_decide_claim', { p_claim_id: c.id, p_approve: true })}>Approve</button>
                  </div>
                )}
              </div>
            ))}
            {shownClaims.length === 0 && (
              <Empty title={claims.length ? 'No visits match' : 'No visits yet'} body={claims.length ? 'Change the search or the status.' : 'Claimed offers show up here.'} />
            )}
          </>
        )}

        {tab === 'reports' && <Reports reports={reports} onResolve={(id) => call('admin_resolve_report', { p_id: id })} />}

        {tab === 'leads' && (leads === null
          ? (leadsFailed ? <p className="muted">Leads could not be loaded.</p> : <Spinner />)
          : <Leads leads={leads} onHandle={(id, handled) => call('admin_handle_lead', { p_id: id, p_handled: handled })} />)}

        {tab === 'announce' && <Announce />}

        {tab === 'requests' && (
          <>
            <p className="small muted">Restaurants creators asked for, most requested first. Use it to decide who to invite.</p>
            {wanted.length > 0 && <CopyButton text={wantedText} label="Copy list" className="btn small secondary" />}
            {wanted.map(([name, n, area]) => (
              <div className="card pad" key={name}>
                <div className="row-between"><div><div className="row-title">{name}</div>{area && <div className="row-meta">{area}</div>}</div><strong>{n} request{n === 1 ? '' : 's'}</strong></div>
              </div>
            ))}
            {wanted.length === 0 && <Empty title="No requests yet" body="Restaurants that creators ask for show up here." />}
          </>
        )}
      </div>
    </div>
  );
}
