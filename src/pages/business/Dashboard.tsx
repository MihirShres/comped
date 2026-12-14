import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { Bell, ErrorNote, Logo, Spinner, Verified } from '../../ui';

export default function Dashboard() {
  const { business } = useAuth();
  const [claims, setClaims] = useState<Claim[] | null>(null);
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
  const live = all.filter((c) => c.status === 'approved').length;
  const toRate = all.filter((c) => c.status === 'approved' && !c.creator_rating);
  const at = (c: Claim) => '@' + (c.profiles?.handle ?? 'creator');
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

  // One thing to do at a time. The first that applies wins.
  const qr = 'Creators claim it by scanning your QR code when they order. Their phone shows a green pass with the item to take off the bill.';
  const next: { title: string; body: string; to: string; cta: string } =
    activeOffers === 0 && all.length === 0
      ? { title: 'Make your first offer', body: 'Pick a post and the menu item a creator gets for it. It takes about a minute.', to: '/offers/new', cta: 'Make an offer' }
      : toReview.length > 0
        ? { title: `${n(toReview.length, 'new post', 'new posts')} to look at`, body: 'If you do nothing, a post is approved on its own after 72 hours.', to: '/reviews', cta: 'See posts' }
        : toRate.length > 0
          ? { title: `Rate ${at(toRate[0])}`, body: 'Their post is up. A rating helps other restaurants.', to: '/visit/' + toRate[0].id, cta: 'Rate' }
          : activeOffers === 0
            ? { title: 'No offer is live', body: 'Creators can’t claim anything right now.', to: '/offers', cta: 'See offers' }
            : all.length === 0
              ? { title: 'Put out your QR code', body: 'Your offer is live. ' + qr + ' Keep the code where people pay.', to: '/table-card', cta: 'Show my QR code' }
              : { title: 'You’re all set', body: 'Your offer is live. ' + qr, to: '/table-card', cta: 'Show my QR code' };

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
              Food given is {money(over)} over your {money(budget)} monthly budget. Pause an offer or raise the budget in <Link className="inline-link" to="/settings">Settings</Link>.
            </p>
          )}

          <Link to="/results" className="biz-nums" aria-label="This month. Open results">
            <div><strong>{thisMonth.length}</strong><span>Visits this month</span></div>
            <div><strong>{live}</strong><span>Posts</span></div>
            <div><strong>{money(used)}</strong><span>Food given</span></div>
          </Link>

          <nav className="biz-menu" aria-label="More">
            <Link to="/results">Results</Link>
            <Link to="/creators">Find creators</Link>
            <Link to="/table-card">QR card</Link>
            <Link to="/staff-guide">Staff guide</Link>
            <Link to="/how-it-works">How it works</Link>
          </nav>
        </>
      )}
    </div>
  );
}
