import { Link } from 'react-router-dom';
import { useAuth } from '../../auth';
import { Header } from '../../ui';
import { inkOn, safeColor } from '../../components/business/shared';

// A printable sign for the counter or tables that asks customers for a creator's code.
export default function TableCard() {
  const { business } = useAuth();
  if (!business) return null;
  const color = safeColor(business.brand_color);
  const ink = inkOn(color);
  const perk = (business.follower_perk ?? '').trim();

  return (
    <div className="page biz-print-page">
      <Header title="Table card" back="/" kicker="Print for the counter or tables" />
      <p className="muted small biz-no-print">Customers only mention a creator when you ask. Put this where they order or pay. Cut along the dashed line and keep the bottom strip by the register for staff.</p>

      <div className="biz-table-card">
        <div className="biz-tc-top" style={{ background: color, color: ink }}>
          <div className="biz-tc-name">{business.name}</div>
          <div className="biz-tc-ask">Did a creator send you?</div>
          <div className="biz-tc-tell">Tell your server their code</div>
        </div>
        <div className="biz-tc-body" style={{ borderColor: color }}>
          {perk ? (
            <>
              <div className="biz-tc-label">Show a code and get</div>
              <div className="biz-tc-perk">{perk}</div>
            </>
          ) : (
            <div className="biz-tc-label">The code is the short word in their post, like MIA10 (example)</div>
          )}
        </div>
        <div className="biz-tc-cut" aria-hidden="true"><span>Cut here</span></div>
        <div className="biz-tc-staff">
          <strong>Staff: when a guest gives a code</strong>
          <ol>
            <li>Open On the House → Redeem → Follower code</li>
            <li>Type the code and tap Log customer</li>
            {perk && <li>Give the perk: {perk}</li>}
          </ol>
        </div>
      </div>

      <div className="biz-no-print stack">
        <button type="button" className="btn dark" onClick={() => window.print()}>Print</button>
        {!perk && (
          <p className="note warn">You haven't set a follower perk, so the card has no reward on it. Customers are more likely to give a code when there is one. <Link className="inline-link" to="/settings">Add a perk in Settings</Link></p>
        )}
        <p className="small muted">Printing uses your browser's print dialog. Turn on “Background graphics” there if the color block prints white. The name, color and perk come from your <Link className="inline-link" to="/settings">business settings</Link>.</p>
        <Link className="link-btn" to="/staff-guide">Open the staff guide</Link>
      </div>
    </div>
  );
}
