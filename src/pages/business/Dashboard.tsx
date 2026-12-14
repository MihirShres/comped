import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { compText, supabase, money, type Claim, comingToday } from '../../lib';
import { useAuth } from '../../auth';
import { Bell, ErrorNote, Logo, Spinner, Verified } from '../../ui';
import { Avatar } from '../../components/business/shared';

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


  if (!business) return null;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const all = claims ?? [];
  const thisMonth = all.filter((c) => !!c.redeemed_at && new Date(c.redeemed_at) >= monthStart);
  const used = thisMonth.reduce((s, c) => s + Math.min(c.bill_cents ?? 0, c.comp_cents), 0);
  const budget = business.monthly_budget_cents;
  const upcoming = all.filter((c) => c.status === 'booked');
  const toReview = all.filter((c) => c.status === 'submitted');
  const committed = upcoming.reduce((s, c) => s + c.comp_cents, 0);
  const over = used + committed - budget;
  const today = upcoming.filter((c) => comingToday(c));
  const live = all.filter((c) => c.status === 'approved').length;
  const toRate = all.filter((c) => c.status === 'approved' && !c.creator_rating);
  const at = (c: Claim) => '@' + (c.profiles?.handle ?? 'creator');
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

  // One thing to do at a time. The first that applies wins.
  const next: { title: string; body: string; to: string; cta: string } =
    activeOffers === 0 && all.length === 0
      ? { title: 'Make your first offer', body: 'Pick a post and the menu item a creator gets for it. It takes about a minute.', to: '/offers/new', cta: 'Make an offer' }
      : toReview.length > 0
        ? { title: `${n(toReview.length, 'new post', 'new posts')} to look at`, body: 'If you do nothing, a post is approved on its own after 72 hours.', to: '/reviews', cta: 'See posts' }
        : today.length > 0
          ? { title: `${at(today[0])}${today.length > 1 ? ` and ${today.length - 1} more` : ''} coming today`, body: 'They scan your QR code when they order and show a green pass. Take the item it names off the bill.', to: '/table-card', cta: 'Show my QR code' }
          : upcoming.length > 0
            ? { title: `${n(upcoming.length, 'creator', 'creators')} can walk in`, body: 'They scan your QR code when they order and show a green pass. Take the item it names off the bill.', to: '/table-card', cta: 'Show my QR code' }
            : all.length === 0
              ? { title: 'Put out your QR code', body: 'Your offer is live. Creators scan this code when they order, so keep it where people pay.', to: '/table-card', cta: 'Show my QR code' }
            : toRate.length > 0
              ? { title: `Rate ${at(toRate[0])}`, body: 'Their post is up. A rating helps other restaurants.', to: '/visit/' + toRate[0].id, cta: 'Rate' }
              : !business.follower_perk
                ? { title: 'Add a perk for customers', body: 'A free side or drink gives customers a reason to show a creator’s code. That is how you count them.', to: '/settings', cta: 'Add a perk' }
                : activeOffers === 0
                  ? { title: 'No offer is live', body: 'Creators can’t claim anything right now.', to: '/offers', cta: 'See offers' }
                  : { title: 'You’re all set', body: 'Your offer is live. Creators can claim it and walk in.', to: '/offers', cta: 'See offers' };

  return (
    <div className="page">
      <header className="header">
        <div className="header-row">
          <div>
            <div className="kicker kicker-row"><Logo business={business} size={22} />Home<Verified on={business.verified} /></div>
            <h1>{business.name}</h1>
          </div>
          <div className="header-actions"><Bell /><Link to="/settings" className="btn small secondary" data-tour="settings">Settings</Link></div>
        </div>
      </header>

      {business.paused && <p className="note warn">Your listing is paused by On the House. Creators can't see your offers.</p>}
      <ErrorNote msg={error} />

      {claims === null ? <Spinner /> : (
        <>
          <section className="biz-next" aria-label="Next thing to do">
            <div className="biz-next-label">Next</div>
            <h2>{next.title}</h2>
            <p>{next.body}</p>
            <Link className="btn" to={next.to}>{next.cta}</Link>
          </section>

          {over > 0 && (
            <p className="note warn" role="status">
              Food given plus open claims is {money(over)} over your {money(budget)} monthly budget. Pause an offer or raise the budget in <Link className="inline-link" to="/settings">Settings</Link>.
            </p>
          )}

          <Link to="/results" className="biz-nums" aria-label="This month. Open results">
            <div><strong>{thisMonth.length}</strong><span>Visits this month</span></div>
            <div><strong>{live}</strong><span>Posts</span></div>
            <div><strong>{codes.length}</strong><span>Customers</span></div>
          </Link>

          {upcoming.length > 0 && (
            <>
              <h2 className="section-title">Creators who can walk in</h2>
              <div className="card list-card">
                {upcoming.map((c) => (
                  <Link className="row" key={c.id} to={'/visit/' + c.id}>
                    <Avatar handle={c.profiles?.handle} />
                    <div className="row-main">
                      <div className="row-title">{at(c)}</div>
                      <div className="row-meta">{compText(c)}</div>
                    </div>
                    {comingToday(c) && <span className="pill pill-approved">Coming today</span>}
                  </Link>
                ))}
              </div>
            </>
          )}

          <nav className="biz-menu" aria-label="More">
            <Link to="/results">Results</Link>
            <Link to="/creators">Find creators</Link>
            <Link to="/table-card">QR code and table card</Link>
            <Link to="/staff-guide">Staff guide</Link>
            <Link to="/how-it-works">How it works</Link>
          </nav>
        </>
      )}
    </div>
  );
}
