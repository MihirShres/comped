import { useCallback, useEffect, useState } from 'react';
import { supabase, money, fmtWhen, fmtFollowers, errMsg, type Business, type Claim, type Profile } from '../lib';
import { ErrorNote, Header, Spinner, StatusPill, Verified } from '../ui';
import { profileUrl } from '../lib';

interface Report { id: string; claim_id: string | null; body: string; resolved: boolean; created_at: string; profiles?: { handle: string | null; full_name: string; role: string } }
interface Req { id: string; name: string; area: string; created_at: string }
type Tab = 'creators' | 'businesses' | 'visits' | 'reports' | 'requests';

export default function Admin() {
  const [tab, setTab] = useState<Tab>('creators');
  const [creators, setCreators] = useState<Profile[] | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [requests, setRequests] = useState<Req[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    supabase.from('profiles').select('*').eq('role', 'creator').order('created_at', { ascending: false })
      .then(({ data, error }) => { if (error) setError(error.message); setCreators((data as Profile[]) ?? []); });
    supabase.from('businesses').select('*').eq('is_demo', false).order('created_at', { ascending: false })
      .then(({ data }) => setBusinesses((data as Business[]) ?? []));
    supabase.from('claims').select('*, offers(*), businesses(*), profiles(*)').order('created_at', { ascending: false }).limit(200)
      .then(({ data }) => setClaims((data as Claim[]) ?? []));
    supabase.from('reports').select('*, profiles(handle, full_name, role)').order('created_at', { ascending: false })
      .then(({ data }) => setReports((data as unknown as Report[]) ?? []));
    supabase.from('restaurant_requests').select('id, name, area, created_at').order('created_at', { ascending: false })
      .then(({ data }) => setRequests((data as Req[]) ?? []));
  }, []);
  useEffect(load, [load]);

  async function call(fn: string, args: Record<string, unknown>) {
    setError(null);
    const { error } = await supabase.rpc(fn, args);
    if (error) return setError(errMsg(error));
    load();
  }

  const openReports = reports.filter((r) => !r.resolved);
  const tally = new Map<string, [string, number, string]>();
  requests.forEach((r) => {
    const k = r.name.trim().toLowerCase();
    const cur = tally.get(k);
    tally.set(k, [cur?.[0] ?? r.name, (cur?.[1] ?? 0) + 1, cur?.[2] || r.area]);
  });
  const wanted = Array.from(tally.values()).sort((a, b) => b[1] - a[1]);
  const approved = claims.filter((c) => c.status === 'approved');
  const fees = approved.reduce((s, c) => s + (c.fee_cents ?? 0), 0);
  const finished = claims.filter((c) => ['approved', 'no_post'].includes(c.status));
  const rate = finished.length ? Math.round((approved.length / finished.length) * 100) + '%' : '—';

  return (
    <div className="page">
      <Header title="Admin" kicker="Comped" />
      <div className="stat-grid two">
        <div className="stat"><strong>{creators?.length ?? 0}</strong><span>Creators</span></div>
        <div className="stat"><strong>{businesses.length}</strong><span>Businesses</span></div>
        <div className="stat"><strong>{rate}</strong><span>Visits that ended in an approved post</span></div>
        <div className="stat"><strong>{money(fees)}</strong><span>Fees tracked (not charged)</span></div>
      </div>

      <div className="chips" role="tablist">
        {(['creators', 'businesses', 'visits', 'reports', 'requests'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={'chip' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}{t === 'reports' && openReports.length ? ` (${openReports.length})` : ''}
          </button>
        ))}
      </div>
      <ErrorNote msg={error} />
      {creators === null && <Spinner />}

      {tab === 'creators' && (
        <div className="stack">
          {(creators ?? []).map((p) => (
            <div className="card pad" key={p.id}>
              <div className="row-between">
                <div>
                  <div className="row-title">{p.handle ? '@' + p.handle : p.full_name || 'No handle yet'} <Verified on={p.verified} /></div>
                  <div className="row-meta">{p.platform ?? 'no platform'} · {fmtFollowers(p.followers)} followers · {p.strikes} strike{p.strikes === 1 ? '' : 's'} · code {p.promo_code ?? '—'}</div>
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
                  ? <button className="btn small secondary" onClick={() => call('admin_set_creator', { p_id: p.id, p_tier: null, p_status: 'suspended', p_clear_strikes: false })}>Suspend</button>
                  : <button className="btn small secondary" onClick={() => call('admin_set_creator', { p_id: p.id, p_tier: null, p_status: 'active', p_clear_strikes: true })}>Reinstate</button>}
                {p.status !== 'removed' && <button className="btn small secondary" onClick={() => call('admin_set_creator', { p_id: p.id, p_tier: null, p_status: 'removed', p_clear_strikes: false })}>Remove</button>}
                {p.handle && <button className="btn small secondary" onClick={() => call('admin_verify', { p_kind: 'creator', p_id: p.id, p_on: !p.verified })}>{p.verified ? 'Unverify' : 'Verify'}</button>}
                {profileUrl(p) && <a className="link-btn" href={profileUrl(p)!} target="_blank" rel="noreferrer">Check account ↗</a>}
              </div>
            </div>
          ))}
          {creators?.length === 0 && <p className="muted">No creators yet.</p>}
        </div>
      )}

      {tab === 'businesses' && (
        <div className="stack">
          {businesses.map((b) => (
            <div className="card pad" key={b.id}>
              <div className="row-between">
                <div>
                  <div className="row-title">{b.name} <Verified on={b.verified} /></div>
                  <div className="row-meta">{[b.category, b.neighborhood, b.address].filter(Boolean).join(' · ')}</div>
                </div>
                <span className={'pill ' + (b.paused ? 'pill-changes_requested' : 'pill-approved')}>{b.paused ? 'paused' : 'live'}</span>
              </div>
              <div className="btn-row wrap">
                <button className="btn small secondary" onClick={() => call('admin_set_business', { p_id: b.id, p_paused: !b.paused })}>{b.paused ? 'Unpause' : 'Pause listing'}</button>
                <button className="btn small secondary" onClick={() => call('admin_verify', { p_kind: 'business', p_id: b.id, p_on: !b.verified })}>{b.verified ? 'Unverify' : 'Verify'}</button>
              </div>
            </div>
          ))}
          {businesses.length === 0 && <p className="muted">No real businesses yet. Sample listings aren't shown here.</p>}
        </div>
      )}

      {tab === 'visits' && (
        <div className="stack">
          {claims.map((c) => (
            <div className="card pad" key={c.id}>
              <div className="row-between">
                <div>
                  <div className="row-title">@{c.profiles?.handle} at {c.businesses?.name}</div>
                  <div className="row-meta">{fmtWhen(c.visit_at)} · {c.offers?.deliverables} · {money(c.comp_cents)} comp · fee {money(c.fee_cents)}</div>
                </div>
                <StatusPill status={c.status} />
              </div>
              {c.post_url?.startsWith('https://') && <a className="link-btn" href={c.post_url} target="_blank" rel="noreferrer">Open post ↗</a>}
              {['submitted', 'changes_requested', 'redeemed', 'no_post'].includes(c.status) && (
                <div className="btn-row">
                  <button className="btn small secondary" onClick={() => call('admin_decide_claim', { p_claim_id: c.id, p_approve: false })}>Reject (strike)</button>
                  <button className="btn small dark" onClick={() => call('admin_decide_claim', { p_claim_id: c.id, p_approve: true })}>Approve</button>
                </div>
              )}
            </div>
          ))}
          {claims.length === 0 && <p className="muted">No visits yet.</p>}
        </div>
      )}

      {tab === 'requests' && (
        <div className="stack">
          <p className="small muted">Restaurants creators asked for, most requested first. Use it to decide who to invite.</p>
          {wanted.map(([name, n, area]) => (
            <div className="card pad" key={name}>
              <div className="row-between"><div><div className="row-title">{name}</div>{area && <div className="row-meta">{area}</div>}</div><strong>{n} request{n === 1 ? '' : 's'}</strong></div>
            </div>
          ))}
          {wanted.length === 0 && <p className="muted">No requests yet.</p>}
        </div>
      )}

      {tab === 'reports' && (
        <div className="stack">
          {reports.map((r) => (
            <div className="card pad" key={r.id}>
              <div className="row-meta">{r.profiles?.handle ? '@' + r.profiles.handle : r.profiles?.full_name} ({r.profiles?.role}) · {fmtWhen(r.created_at)}</div>
              <div>{r.claim_id ? '' : <span className="pill pill-booked">Support</span>} {r.body}</div>
              {r.resolved ? <span className="small muted">Resolved</span> : <button className="btn small secondary" onClick={() => call('admin_resolve_report', { p_id: r.id })}>Mark resolved</button>}
            </div>
          ))}
          {reports.length === 0 && <p className="muted">No reports.</p>}
        </div>
      )}
    </div>
  );
}
