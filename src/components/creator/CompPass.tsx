import { money2, type Claim } from '../../lib';
import { useNow } from './shared';

// How long after check-in the pass stays on the visit page.
export const PASS_MS = 3 * 60 * 60 * 1000;

export const passLive = (c: Pick<Claim, 'status' | 'redeemed_at'>, now: number) =>
  !!c.redeemed_at && ['redeemed', 'submitted', 'changes_requested', 'approved'].includes(c.status)
  && now - new Date(c.redeemed_at).getTime() < PASS_MS;

// The screen a creator shows their server after scanning the restaurant's QR code.
// The clock ticks every second and the bar moves, so a screenshot is easy to spot.
export default function CompPass({ c, handle }: { c: Claim; handle: string | null | undefined }) {
  const now = useNow(1000);
  const d = new Date(now);
  const clock = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const day = d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const at = c.redeemed_at ? new Date(c.redeemed_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const item = (c.comp_item ?? '').trim();
  return (
    <section className="cr-pass" aria-label="On the House pass to show your server">
      <div className="cr-pass-top">
        <span className="cr-pass-kicker">On the House creator</span>
        <span className="cr-pass-live"><i aria-hidden="true" />Live</span>
      </div>
      <div className="cr-pass-biz">{c.businesses?.name}</div>
      <div className="cr-pass-handle">@{handle || 'creator'}</div>
      <div className="cr-pass-box">
        <div className="cr-pass-label">Take this item off the bill</div>
        <div className="cr-pass-item">{item || `Food up to ${money2(c.comp_cents)}`}</div>
        {item && <div className="cr-pass-price">Menu price {money2(c.comp_cents)}</div>}
      </div>
      {c.offers?.deliverables && <div className="cr-pass-owes">In return: {c.offers.deliverables}, posted within {c.offers.post_window_hours} hours</div>}
      <div className="cr-pass-clock" aria-hidden="true">{clock}</div>
      <div className="cr-pass-day">{day}{at ? ` · Checked in ${at}` : ''}</div>
      <div className="cr-pass-bar" aria-hidden="true"><i /></div>
      <div className="cr-pass-staff">Staff: take this item off the bill. Nothing to enter. Anything else, and the tip, the guest pays.</div>
    </section>
  );
}
