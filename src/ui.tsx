import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import type { Business, ClaimStatus } from './lib';
import { STATUS_LABEL, coverPhoto, supabase } from './lib';

export function Logo({ business, size = 44 }: { business: Pick<Business, 'name' | 'brand_color'>; size?: number }) {
  const initials = business.name
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w[0] ?? ''))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <div
      aria-hidden="true"
      className="logo"
      style={{ width: size, height: size, borderRadius: size * 0.27, background: business.brand_color, fontSize: size * 0.36 }}
    >
      {initials || '•'}
    </div>
  );
}

// Chevron used by back links. Pair it with the text "Back" inside a .link-btn.back element.
export function BackChevron() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m14.5 6-6 6 6 6" /></svg>
  );
}

export function Header({ title, kicker, back, right }: { title: string; kicker?: ReactNode; back?: string | true; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="header">
      {back && (
        <button type="button" className="link-btn back" onClick={() => (back === true ? nav(-1) : nav(back))}>
          <BackChevron />Back
        </button>
      )}
      <div className="header-row">
        <div>
          {kicker && <div className="kicker">{kicker}</div>}
          <h1>{title}</h1>
        </div>
        {right}
      </div>
    </header>
  );
}

const Icon = {
  discover: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></svg>
  ),
  visits: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></svg>
  ),
  wallet: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="6" width="19" height="13" rx="3" /><path d="M16 12.5h2" /></svg>
  ),
  profile: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
  ),
  home: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
  ),
  offers: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.2" /></svg>
  ),
  redeem: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><path d="M14 14h3v3M21 14v7h-7" /></svg>
  ),
  reviews: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
  ),
  admin: (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8 7.5 9.5 4.4-1.5 7.5-4.9 7.5-9.5V6z" /><path d="m9 12 2.2 2.2L15.2 10" /></svg>
  ),
};

// `dot` is the path of a tab that should carry a small reminder dot (e.g. Profile when it still needs a handle).
export function TabBar({ role, admin = false, dot }: { role: 'creator' | 'business'; admin?: boolean; dot?: string }) {
  const base =
    role === 'creator'
      ? [
          { to: '/', label: 'Discover', icon: Icon.discover, end: true, tour: 'tab-discover' },
          { to: '/visits', label: 'Visits', icon: Icon.visits, tour: 'tab-visits' },
          { to: '/wallet', label: 'My meals', icon: Icon.wallet, tour: 'tab-wallet' },
          { to: '/profile', label: 'Profile', icon: Icon.profile, tour: 'tab-profile' },
        ]
      : [
          { to: '/', label: 'Home', icon: Icon.home, end: true, tour: 'tab-home' },
          { to: '/offers', label: 'Offers', icon: Icon.offers, tour: 'tab-offers' },
          { to: '/redeem', label: 'Check-ins', icon: Icon.redeem, tour: 'tab-redeem' },
          { to: '/reviews', label: 'Posts', icon: Icon.reviews, tour: 'tab-posts' },
        ];
  const tabs = admin ? [...base, { to: '/admin', label: 'Admin', icon: Icon.admin, tour: 'tab-admin' }] : base;
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end={'end' in t ? t.end : undefined} data-tour={t.tour} className={({ isActive }) => 'tab' + (isActive ? ' active' : '')}>
          {t.icon}
          <span>{t.label}</span>
          {dot === t.to && <><i className="tab-dot" aria-hidden="true" /><span className="sr-only">, needs your handle</span></>}
        </NavLink>
      ))}
    </nav>
  );
}

export function StatusPill({ status }: { status: ClaimStatus }) {
  return <span className={'pill pill-' + status}>{STATUS_LABEL[status]}</span>;
}

// Default picture for empty states: a covered plate.
const EmptyIcon = (
  <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 17.5h18" /><path d="M5 17.5a7 7 0 0 1 14 0" /><path d="M12 7.5v3" /><circle cx="12" cy="6.3" r="1.2" /></svg>
);

// Empty state. Pass `icon` (an inline SVG that uses currentColor) to replace the default, or `icon={null}` for none.
export function Empty({ title, body, action, icon = EmptyIcon }: { title: string; body: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon" aria-hidden="true">{icon}</div>}
      <div className="empty-title">{title}</div>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function Spinner() {
  return <div className="spinner" role="status" aria-label="Loading" />;
}

// Error message. Renders nothing when `msg` is empty. Pass `onRetry` to add a "Try again" button.
export function ErrorNote({ msg, onRetry }: { msg: string | null; onRetry?: () => void }) {
  if (!msg) return null;
  return (
    <div className="error" role="alert">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5" /><path d="M12 16.5h.01" /></svg>
      <span className="error-body">{msg}</span>
      {onRetry && <button type="button" className="error-retry" onClick={onRetry}>Try again</button>}
    </div>
  );
}

const SK_WIDTHS = ['92%', '74%', '84%', '58%', '80%'];

// Shimmering placeholder lines for text that is loading. `card` wraps them in a padded card with a title bar.
export function Skeleton({ rows = 3, card = false, label = 'Loading' }: { rows?: number; card?: boolean; label?: string }) {
  return (
    <div className={'skeleton' + (card ? ' card pad' : '')} role="status" aria-label={label}>
      {card && <span className="sk sk-title" />}
      {Array.from({ length: Math.max(1, rows) }, (_, i) => (
        <span key={i} className="sk" style={{ width: SK_WIDTHS[i % SK_WIDTHS.length] }} />
      ))}
    </div>
  );
}

// Placeholder for a `.list` of `.row` items. `thumb` shows the square photo slot; `card` wraps the rows like `.card.list-card`.
export function SkeletonList({ rows = 4, thumb = true, card = false, label = 'Loading' }: { rows?: number; thumb?: boolean; card?: boolean; label?: string }) {
  return (
    <div className={card ? 'card list-card' : 'list'} role="status" aria-label={label}>
      {Array.from({ length: Math.max(1, rows) }, (_, i) => (
        <div key={i} className="sk-row">
          {thumb && <span className="sk sk-thumb" />}
          <div className="sk-row-main">
            <span className="sk" style={{ width: i % 2 ? '46%' : '58%', height: 14 }} />
            <span className="sk" style={{ width: i % 2 ? '72%' : '64%' }} />
          </div>
          <span className="sk sk-value" />
        </div>
      ))}
    </div>
  );
}

// Placeholder for the `.carousel` of `.feature-card` photo cards.
export function SkeletonCards({ count = 2, label = 'Loading' }: { count?: number; label?: string }) {
  return (
    <div className="sk-cards" role="status" aria-label={label}>
      {Array.from({ length: Math.max(1, count) }, (_, i) => (
        <div key={i} className="sk-card">
          <span className="sk sk-img" />
          <span className="sk" style={{ width: '62%', height: 14 }} />
          <span className="sk" style={{ width: '80%' }} />
        </div>
      ))}
    </div>
  );
}

// Toasts: call toast('Saved') from anywhere; <Toaster /> (mounted once, near the app root) shows it for a few seconds.
type ToastItem = { id: number; message: string };
const toastListeners = new Set<(t: ToastItem) => void>();
// Toasts fired just before <Toaster /> has mounted wait here briefly so they are not lost.
let toastPending: { item: ToastItem; at: number }[] = [];
let toastSeq = 0;

export function toast(message: string) {
  const text = message.trim();
  if (!text) return;
  const item = { id: ++toastSeq, message: text };
  if (toastListeners.size === 0) toastPending = [...toastPending.slice(-2), { item, at: Date.now() }];
  else toastListeners.forEach((fn) => fn(item));
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [noTabs, setNoTabs] = useState(false);
  useEffect(() => {
    const timers = new Set<number>();
    const add = (t: ToastItem) => {
      // Sit above the tab bar when there is one, otherwise near the bottom edge.
      setNoTabs(!document.querySelector('.tabbar'));
      setItems((list) => [...list.slice(-2), t]);
      const h = window.setTimeout(() => {
        timers.delete(h);
        setItems((list) => list.filter((x) => x.id !== t.id));
      }, Math.min(7000, 2600 + t.message.length * 45));
      timers.add(h);
    };
    toastListeners.add(add);
    const waiting = toastPending.filter((p) => Date.now() - p.at < 2000);
    toastPending = [];
    waiting.forEach((p) => add(p.item));
    return () => {
      toastListeners.delete(add);
      timers.forEach((h) => window.clearTimeout(h));
    };
  }, []);
  return (
    <div className={'toaster' + (noTabs ? ' no-tabs' : '')} role="status" aria-live="polite" aria-atomic="false">
      {items.map((t) => <div key={t.id} className="toast">{t.message}</div>)}
    </div>
  );
}

// Cover photo for a business. Renders nothing if there is no photo or it fails to load, so the tinted box behind it shows instead.
export function Cover({ business, className }: { business: Pick<Business, 'photo_url' | 'category'>; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = coverPhoto(business);
  if (!src || failed) return null;
  return <img className={className} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

// Small square photo for list rows; falls back to the logo tile.
export function Thumb({ business, size = 52 }: { business: Pick<Business, 'photo_url' | 'category' | 'name' | 'brand_color'>; size?: number }) {
  const [failed, setFailed] = useState(false);
  const src = coverPhoto(business);
  if (!src || failed) return <Logo business={business} size={size} />;
  return <img className="thumb" style={{ width: size, height: size }} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

// Bell with an unread count; opens the inbox.
export function Bell() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () => supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('read', false)
      .then(({ count }) => { if (live) setN(count ?? 0); });
    load();
    const t = setInterval(load, 30000);
    return () => { live = false; clearInterval(t); };
  }, []);
  return (
    <Link to="/inbox" className="bell" data-tour="bell" aria-label={n ? `Notifications, ${n} unread` : 'Notifications'}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      {n > 0 && <span className="bell-dot">{n > 9 ? '9+' : n}</span>}
    </Link>
  );
}

const STAR = 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.8z';

// Read-only rating line, e.g. "4.8 (12)".
export function Rating({ avg, count }: { avg: number | null; count: number }) {
  if (!count || avg == null) return <span className="rating muted">New</span>;
  return (
    <span className="rating" aria-label={`Rated ${Number(avg).toFixed(1)} out of 5 from ${count} ratings`}>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24"><path d={STAR} fill="#C8881A" /></svg>
      {Number(avg).toFixed(1)} <span className="muted">({count})</span>
    </span>
  );
}

// Tappable 1 to 5 stars.
export function StarInput({ value, onPick, label }: { value: number | null; onPick: (n: number) => void; label: string }) {
  return (
    <div className="stars" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onPick(n)}>
          <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24"><path d={STAR} fill={value != null && n <= value ? '#C8881A' : 'none'} stroke={value != null && n <= value ? '#C8881A' : '#B5AFA5'} strokeWidth="1.6" strokeLinejoin="round" /></svg>
        </button>
      ))}
    </div>
  );
}

// One photo that hides itself if it fails to load.
export function Photo({ src, className }: { src: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img className={className} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

// Small check badge for accounts Shake On It has checked.
export function Verified({ on, label = 'Verified by Shake On It' }: { on?: boolean | null; label?: string }) {
  if (!on) return null;
  return (
    <span className="verified" role="img" aria-label={label} title={label}>
      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#1E4D3B" /><path d="m7.5 12.3 3 3 6-6.4" fill="none" stroke="#FFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

// Button that copies text and says so.
export function CopyButton({ text, label, className = 'btn secondary' }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'fail'>('idle');
  return (
    <button type="button" className={className} onClick={async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = false; }
      setState(ok ? 'done' : 'fail');
      setTimeout(() => setState('idle'), 2000);
    }}>
      <span aria-live="polite">{state === 'done' ? 'Copied' : state === 'fail' ? 'Couldn’t copy. Select it instead.' : label}</span>
    </button>
  );
}

// One-time tip to put the web app on the home screen.
export function InstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (!standalone && !localStorage.getItem('comped-install-hint')) setShow(true);
    } catch { /* storage unavailable: skip the tip */ }
  }, []);
  if (!show) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <div className="note install">
      <span><strong>Use Shake On It like an app.</strong> {ios ? 'Tap Share, then “Add to Home Screen”.' : 'Open your browser menu and tap “Add to Home screen”.'}</span>
      <button type="button" className="link-btn" aria-label="Dismiss tip" onClick={() => { try { localStorage.setItem('comped-install-hint', '1'); } catch { /* ignore */ } setShow(false); }}>Got it</button>
    </div>
  );
}

// The Shake On It logo: a roof over a plate, next to the name.
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg className="wordmark-mark" aria-hidden="true" viewBox="0 0 100 100" width={size} height={size}>
      <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="4"/><circle cx="50" cy="50" r="38.5" fill="none" stroke="currentColor" strokeWidth="2.5"/><g transform="translate(50 50) scale(0.78) rotate(-35)"><path d="M-6.1 -26C-6.1 -16 -1.6 -15 -1.3 -8L-2.6 34A2.6 2.6 0 0 0 2.6 34L1.3 -8C1.6 -15 6.1 -16 6.1 -26Z" fill="currentColor"/><path d="M-5 -39V-25M0 -39V-25M5 -39V-25" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></g><g transform="translate(50 50) scale(0.78) rotate(35)"><path d="M-1.3 -40C6 -35 6.6 -14 4.6 -5L-1.3 -5Z" fill="currentColor"/><path d="M-1.3 -3L1.4 -3L2.6 34A2.6 2.6 0 0 1 -2.6 34Z" fill="currentColor"/></g>
    </svg>
  );
}
export function Wordmark({ light }: { light?: boolean }) {
  return <span className={'wordmark' + (light ? ' light' : '')}><Mark size={light ? 22 : 28} />Shake On It</span>;
}
