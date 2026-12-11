import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, fmtWhen, errMsg, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Bell, Empty, ErrorNote, InstallHint, Logo, Rating, Spinner, StatusPill, Verified } from '../../ui';
import { Avatar, WeeklyBars, autoApproveAt, countByWeek, fmtTime, isToday, lastWeeks, timeLeft } from '../../components/business/shared';

interface Redemption { id: string; creator_id: string; created_at: string; profiles?: { handle: string | null } }

export default function Dashboard() {
  const { business } = useAuth();
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [codes, setCodes] = useState<Redemption[]>([]);
  const [activeOffers, setActiveOffers] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!business) return;
    supabase
      .from('claims')
      .select('*, offers(*), profiles(*)')
      .eq('business_id', business.id)
      .neq('status', 'cancelled')
      .order('visit_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setClaims((data as Claim[]) ?? []);
      });
    supabase.from('offers').select('id', { count: 'exact', head: true }).eq('business_id', business.id).eq('active', true)
      .then(({ count }) => setActiveOffers(count ?? 0));
    supabase.from('code_redemptions').select('id, creator_id, created_at, profiles(handle)').eq('business_id', business.id)
      .then(({ data }) => setCodes((data as unknown as Redemption[]) ?? []));
  }, [business]);
  useEffect(load, [load]);

  async function noShow(c: Claim) {
    setError(null);
    const { error } = await supabase.rpc('mark_no_show', { p_claim_id: c.id });
    if (error) return setError(errMsg(error));
    load();
  }

  if (!business) return null;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const all = claims ?? [];
  const inMonth = (iso: string | null) => !!iso && new Date(iso) >= monthStart;
  const thisMonth = all.filter((c) => inMonth(c.redeemed_at));
  const used = thisMonth.reduce((s, c) => s + Math.min(c.bill_cents ?? 0, c.comp_cents), 0);
  const fees = all.filter((c) => c.status === 'approved' && inMonth(c.approved_at)).reduce((s, c) => s + (c.fee_cents ?? 0), 0);
  const budget = business.monthly_budget_cents;
  const pct = budget > 0 ? Math.min(100, Math.round((used / budget) * 100)) : 0;
  const upcoming = all.filter((c) => c.status === 'booked');
  const toReview = all.filter((c) => c.status === 'submitted');
  // Booked visits haven't used any credit yet, but each one can use up to its comp amount.
  const committed = upcoming.reduce((s, c) => s + c.comp_cents, 0);
  const committedPct = budget > 0 ? Math.max(0, Math.min(100 - pct, Math.round((committed / budget) * 100))) : 0;
  const over = used + committed - budget;
  const todayVisits = upcoming.filter((c) => isToday(c.visit_at));
  const weeks = lastWeeks(8);
  const visitsByWeek = countByWeek(all.map((c) => c.redeemed_at), weeks);
  const codesByWeek = countByWeek(codes.map((r) => r.created_at), weeks);
  const live = all.filter((c) => c.status === 'approved').length;
  const toRate = all.filter((c) => c.status === 'approved' && !c.creator_rating).slice(0, 5);
  const recent = all.filter((c) => c.status !== 'booked').sort((a, b) => +new Date(b.visit_at) - +new Date(a.visit_at)).slice(0, 6);
  const checklist = [
    { label: 'Add a cover photo', done: !!business.photo_url, to: '/settings' },
    { label: 'Add hours and dishes worth ordering', done: !!business.hours && !!business.menu_highlights, to: '/settings' },
    { label: 'Set a perk for followers who show a code', done: !!business.follower_perk, to: '/settings' },
    { label: 'Post your first offer', done: activeOffers > 0 || all.length > 0, to: '/offers/new' },
    { label: 'Invite a creator', done: all.length > 0, to: '/creators' },
  ];
  const todo = checklist.filter((t) => !t.done);
  const byCreator = new Map<string, number>();
  codes.forEach((r) => {
    const h = r.profiles?.handle ?? 'creator';
    byCreator.set(h, (byCreator.get(h) ?? 0) + 1);
  });

  return (
    <div className="page grey">
      <header className="header">
        <div className="header-row">
          <div>
            <div className="kicker kicker-row"><Logo business={business} size={22} />{business.name}<Verified on={business.verified} /></div>
            <h1>{new Date().toLocaleDateString([], { month: 'long' })}</h1>
          </div>
          <div className="header-actions"><Bell /><Link to="/settings" className="btn small secondary">Settings</Link></div>
        </div>
      </header>

      {business.paused && <p className="note warn">Your listing is paused by Comped. Creators can't see your offers.</p>}

      {claims !== null && todo.length > 0 && (
        <div className="card pad">
          <div className="row-between"><strong>Finish setting up</strong><span className="small muted">{checklist.length - todo.length} of {checklist.length} done</span></div>
          {checklist.map((t) => (
            <Link key={t.label} to={t.to} className={'step' + (t.done ? ' done' : '')}>
              <span className="dot" aria-hidden="true">{t.done ? '✓' : ''}</span>
              <span>{t.label}{t.done && <span className="sr-only"> (done)</span>}</span>
            </Link>
          ))}
        </div>
      )}

      {claims !== null && (
        <section className="card pad" aria-labelledby="today-title">
          <div className="row-between">
            <h2 id="today-title" className="biz-card-title">Today</h2>
            <span className="small muted">{new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</span>
          </div>
          {todayVisits.length === 0 && toReview.length === 0 && (
            <p className="small muted">No visits booked for today and no posts waiting for review.</p>
          )}
          {todayVisits.length > 0 && (
            <div className="biz-today-list">
              <div className="biz-label">Visits booked today</div>
              {todayVisits.map((c) => (
                <div className="biz-today-row" key={c.id}>
                  <Link to={'/visit/' + c.id} className="row-main">
                    <div className="row-title">{fmtTime(c.visit_at)} · @{c.profiles?.handle ?? 'creator'}</div>
                    <div className="row-meta">Comp up to {money(c.comp_cents)}</div>
                  </Link>
                  <Link to="/redeem" className="btn small dark biz-tap" aria-label={`Redeem visit for @${c.profiles?.handle ?? 'creator'}`}>Redeem</Link>
                </div>
              ))}
            </div>
          )}
          {toReview.length > 0 && (
            <div className="biz-today-list">
              <div className="biz-label">Posts to review</div>
              {toReview.map((c) => {
                const at = autoApproveAt(c.submitted_at);
                return (
                  <div className="biz-today-row" key={c.id}>
                    <Link to={'/visit/' + c.id} className="row-main">
                      <div className="row-title">@{c.profiles?.handle ?? 'creator'}</div>
                      <div className="row-meta">{at ? `Auto-approves in ${timeLeft(at)}` : 'Waiting for your review'}</div>
                    </Link>
                    <Link to="/reviews" className="btn small secondary biz-tap" aria-label={`Review post from @${c.profiles?.handle ?? 'creator'}`}>Review</Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <div className="card pad">
        <div className="row-between"><span className="muted small">Food credit remaining this month</span></div>
        <div className="big-number dark">{money(Math.max(0, budget - used))} <span className="muted unit">of {money(budget)}</span></div>
        <div className="biz-budget-bar" role="img" aria-label={`${money(used)} used and ${money(committed)} booked, out of a ${money(budget)} monthly budget`}>
          <div className="biz-used" style={{ width: pct + '%' }} />
          <div className="biz-committed" style={{ width: committedPct + '%' }} />
        </div>
        <div className="biz-budget-key">
          <span><i className="biz-key-used" aria-hidden="true" />Used <strong>{money(used)}</strong></span>
          <span><i className="biz-key-committed" aria-hidden="true" />Booked, not yet redeemed <strong>{money(committed)}</strong></span>
        </div>
        {committed > 0 && <p className="small muted">Booked is the most {upcoming.length === 1 ? 'the 1 booked visit' : `the ${upcoming.length} booked visits`} could use. A visit only uses credit when you redeem it.</p>}
        {over > 0 && (
          <p className="note warn" role="status">
            Used plus booked is {money(over)} over your {money(budget)} monthly budget. Pause an offer or raise the budget in <Link className="inline-link" to="/settings">Settings</Link>.
          </p>
        )}
      </div>

      <div className="stat-grid two">
        <div className="stat white"><strong>{thisMonth.length}</strong><span>Visits this month</span></div>
        <div className="stat white"><strong>{live}</strong><span>Posts approved</span></div>
        <div className="stat white"><strong>{codes.length}</strong><span>Customers from codes</span></div>
        <div className="stat white"><strong>{money(fees)}</strong><span>Comped fees this month (tracked, not charged in the pilot)</span></div>
      </div>

      {claims !== null && (
        <section className="card pad" aria-labelledby="weeks-title">
          <h2 id="weeks-title" className="biz-card-title">Last 8 weeks</h2>
          <WeeklyBars weeks={weeks} a={visitsByWeek} b={codesByWeek} aLabel="Visits" bLabel="Customers from codes" caption="Visits redeemed and customers from codes, per week, for the last 8 weeks" />
          <p className="small muted">Visits are counted when redeemed. Customers are counted each time you log a follower code.</p>
        </section>
      )}

      <div className="shortcut-grid">
        <Link to="/results" className="card pad shortcut"><strong>Results</strong><span className="small muted">Posts and customers per creator</span></Link>
        <Link to="/creators" className="card pad shortcut"><strong>Find creators</strong><span className="small muted">Browse track records and invite</span></Link>
        <Link to="/table-card" className="card pad shortcut"><strong>Table card</strong><span className="small muted">Print a sign that asks for codes</span></Link>
        <Link to="/staff-guide" className="card pad shortcut"><strong>Staff guide</strong><span className="small muted">What servers do at the table</span></Link>
      </div>
      <InstallHint />

      <h2 className="section-title">Upcoming visits</h2>
      <ErrorNote msg={error} />
      {claims === null ? (
        <Spinner />
      ) : upcoming.length === 0 ? (
        <Empty
          title={activeOffers ? 'No bookings yet' : 'Post your first offer'}
          body={activeOffers ? 'When creators claim your offer, their visits appear here.' : 'Pick a package and nearby creators can claim it right away.'}
          action={!activeOffers ? <Link className="btn dark inline" to="/offers/new">Create an offer</Link> : undefined}
        />
      ) : (
        <div className="card list-card">
          {upcoming.map((c) => {
            const late = new Date(c.visit_at).getTime() < Date.now() - 3600_000;
            return (
              <div className="row" key={c.id}>
                <Avatar handle={c.profiles?.handle} />
                <Link to={'/visit/' + c.id} className="row-main">
                  <div className="row-title">@{c.profiles?.handle} <Rating avg={c.profiles?.rating_avg ?? null} count={c.profiles?.rating_count ?? 0} /></div>
                  <div className="row-meta">{fmtWhen(c.visit_at)} · {c.offers?.deliverables} · up to {money(c.comp_cents)}</div>
                  <div className="row-meta">{c.profiles?.customers_sent ?? 0} customers sent · {c.profiles?.posts_approved ?? 0} posts approved</div>
                </Link>
                {late ? <button className="btn small secondary" onClick={() => noShow(c)}>No-show</button> : <StatusPill status={c.status} />}
              </div>
            );
          })}
        </div>
      )}

      {toRate.length > 0 && (
        <>
          <h2 className="section-title">Rate these creators</h2>
          <div className="card list-card">
            {toRate.map((c) => (
              <Link className="row" key={c.id} to={'/visit/' + c.id}>
                <Avatar handle={c.profiles?.handle} />
                <div className="row-main"><div className="row-title">@{c.profiles?.handle}</div><div className="row-meta">Post approved · tap to rate</div></div>
                <div className="row-meta">→</div>
              </Link>
            ))}
          </div>
        </>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="section-title">Recent visits</h2>
          <div className="card list-card">
            {recent.map((c) => (
              <Link className="row" key={c.id} to={'/visit/' + c.id}>
                <Avatar handle={c.profiles?.handle} />
                <div className="row-main"><div className="row-title">@{c.profiles?.handle}</div><div className="row-meta">{fmtWhen(c.visit_at)}</div></div>
                <StatusPill status={c.status} />
              </Link>
            ))}
          </div>
        </>
      )}

      {byCreator.size > 0 && (
        <>
          <h2 className="section-title">Customers by creator</h2>
          <div className="card list-card">
            {Array.from(byCreator.entries()).sort((a, b) => b[1] - a[1]).map(([h, n]) => (
              <div className="row" key={h}>
                <div className="row-main"><div className="row-title">@{h}</div></div>
                <div className="row-value">{n} customer{n === 1 ? '' : 's'}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
