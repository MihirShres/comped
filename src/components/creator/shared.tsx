import { useEffect, useState, type ReactNode } from 'react';
import { copyText, postDeadline, type Claim, type Profile } from '../../lib';

// Re-renders the caller on a timer so countdowns stay current.
export function useNow(everyMs = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

// "1 day 3 hrs", "14 hrs 5 min", "35 min". Returns null once the time has passed.
export function fmtLeft(ms: number, short = false) {
  if (ms <= 0) return null;
  const mins = Math.max(1, Math.floor(ms / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (short) return d > 0 ? plural(d, 'day') : h > 0 ? plural(h, 'hr') : `${m} min`;
  if (d > 0) return `${plural(d, 'day')} ${plural(h, 'hr')}`;
  if (h > 0) return `${plural(h, 'hr')} ${m} min`;
  return `${m} min`;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// [1,2,3,4] becomes "Mon–Thu"; [1,3,5,6] becomes "Mon, Wed, Fri–Sat".
export function dayRange(days: number[] | null | undefined) {
  const list = Array.from(new Set((days ?? []).filter((d) => d >= 0 && d <= 6))).sort((a, b) => a - b);
  if (list.length === 0) return '';
  if (list.length === 7) return 'every day';
  const runs: string[] = [];
  let start = list[0];
  let prev = list[0];
  for (let i = 1; i <= list.length; i++) {
    const d = list[i];
    if (d === prev + 1) { prev = d; continue; }
    runs.push(start === prev ? DAY_NAMES[start] : `${DAY_NAMES[start]}–${DAY_NAMES[prev]}`);
    start = d;
    prev = d;
  }
  return runs.join(', ');
}

// Recently viewed offers, kept on this device only.
const RECENT_KEY = 'comped-recent-offers';
export function readRecent(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}
export function pushRecent(id: string) {
  try {
    const next = [id, ...readRecent().filter((x) => x !== id)].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch { /* storage unavailable: skip */ }
}

export const siteUrl = () => window.location.origin + import.meta.env.BASE_URL;

// Opens the phone's share sheet when there is one; otherwise copies the text and link.
export function ShareButton({ text, url, title, label, copiedLabel = 'Copied', className = 'btn secondary' }: {
  text: string; url?: string; title?: string; label: ReactNode; copiedLabel?: string; className?: string;
}) {
  const [state, setState] = useState<'idle' | 'done' | 'fail'>('idle');
  async function go() {
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title, text, url });
        return;
      } catch (e) {
        if (e && typeof e === 'object' && 'name' in e && (e as { name: unknown }).name === 'AbortError') return;
      }
    }
    const ok = await copyText(url ? (text ? `${text} ${url}` : url) : text);
    setState(ok ? 'done' : 'fail');
    setTimeout(() => setState('idle'), 2500);
  }
  return (
    <button type="button" className={className} onClick={go}>
      <span role="status">{state === 'done' ? copiedLabel : state === 'fail' ? 'Couldn’t copy' : label}</span>
    </button>
  );
}

// What the creator should do next for a visit, in a few words.
export function nextAction(c: Claim, now: number) {
  const deadline = postDeadline(c);
  const left = deadline ? fmtLeft(deadline.getTime() - now, true) : null;
  switch (c.status) {
    case 'booked': return 'Scan at the restaurant to check in';
    case 'redeemed': return !deadline ? 'Submit your post' : left ? `Post due in ${left}` : 'Post is overdue';
    case 'changes_requested': return !deadline ? 'Make the fix and resubmit' : left ? `Fix due in ${left}` : 'Fix is overdue';
    case 'submitted': return 'Waiting on the restaurant';
    case 'approved': return c.business_rating ? 'Approved' : 'Approved. Rate the restaurant';
    case 'cancelled': return 'You gave this claim up';
    case 'expired': return 'Claim expired unused';
    case 'no_post': return 'Post missed. Counted as a strike';
    case 'no_show': return 'Counted as a strike';
  }
}

type MilestoneFields = Pick<Profile, 'posts_approved' | 'customers_sent' | 'rating_avg' | 'rating_count' | 'strikes' | 'verified'>;
type IconKind = 'post' | 'people' | 'check' | 'shield' | 'star';

const ICON_PATH: Record<IconKind, ReactNode> = {
  post: <><rect x="5" y="3.5" width="14" height="17" rx="3" /><path d="m10.5 9.5 4 2.5-4 2.5z" /></>,
  people: <><circle cx="9" cy="9" r="3.2" /><path d="M3 19.5a6 6 0 0 1 12 0" /><path d="M16 6.2a3 3 0 0 1 0 5.6M17.5 14.6a5.5 5.5 0 0 1 3.5 4.9" /></>,
  check: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12.3 2.8 2.8 5.2-5.6" /></>,
  shield: <><path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.6 7 9 4.1-1.4 7-4.7 7-9V6z" /><path d="m9 12 2.2 2.2L15 10.4" /></>,
  star: <path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z" />,
};

interface Milestone { key: string; label: string; icon: IconKind; earned: boolean; need: string }

const more = (have: number, want: number, unit: string) => {
  const n = Math.max(0, want - have);
  return `${n} more ${unit}${n === 1 ? '' : 's'}`;
};

export function milestonesFor(p: MilestoneFields): Milestone[] {
  const posts = p.posts_approved ?? 0;
  const sent = p.customers_sent ?? 0;
  const rated = (p.rating_count ?? 0) >= 3 && p.rating_avg != null && Number(p.rating_avg) >= 4.5;
  return [
    { key: 'p1', label: 'First post', icon: 'post', earned: posts >= 1, need: 'Get 1 post approved' },
    { key: 'p5', label: '5 posts', icon: 'post', earned: posts >= 5, need: more(posts, 5, 'approved post') },
    { key: 'p10', label: '10 posts', icon: 'post', earned: posts >= 10, need: more(posts, 10, 'approved post') },
    { key: 'c1', label: 'First customer sent', icon: 'people', earned: sent >= 1, need: '1 follower shows your code' },
    { key: 'c10', label: '10 customers sent', icon: 'people', earned: sent >= 10, need: more(sent, 10, 'customer') },
    { key: 'c25', label: '25 customers sent', icon: 'people', earned: sent >= 25, need: more(sent, 25, 'customer') },
    { key: 'ver', label: 'Verified', icon: 'check', earned: !!p.verified, need: 'On the House checks your account' },
    { key: 'clean', label: 'Clean record', icon: 'shield', earned: posts >= 5 && (p.strikes ?? 0) === 0, need: (p.strikes ?? 0) > 0 ? '5 posts and no strikes' : more(posts, 5, 'approved post') + ', no strikes' },
    { key: 'rated', label: 'Rated 4.5 or higher', icon: 'star', earned: rated, need: 'Average 4.5 from 3 or more restaurants' },
  ];
}

// Badges worked out from the creator's real numbers. Locked ones say what is needed.
export function Milestones({ p, earnedOnly = false }: { p: MilestoneFields; earnedOnly?: boolean }) {
  const all = milestonesFor(p);
  const list = earnedOnly ? all.filter((m) => m.earned) : all;
  if (list.length === 0) return null;
  return (
    <ul className="cr-badges">
      {list.map((m) => (
        <li key={m.key} className={'cr-badge' + (m.earned ? ' earned' : '')}>
          <span className="cr-badge-icon">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICON_PATH[m.icon]}</svg>
          </span>
          <span className="cr-badge-label">{m.label}</span>
          {!earnedOnly && <span className="cr-badge-need">{m.earned ? 'Earned' : m.need}</span>}
        </li>
      ))}
    </ul>
  );
}
