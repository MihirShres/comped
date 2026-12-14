import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { supabase, errMsg } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Spinner } from '../../ui';
import { inkOn, safeColor } from '../../components/business/shared';

// The QR code as an SVG, drawn from the library's grid of dark squares.
function QrSvg({ text }: { text: string }) {
  const path = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { d, size: n + 8 };
  }, [text]);
  return (
    <svg className="biz-qr" viewBox={`0 0 ${path.size} ${path.size}`} role="img" aria-label="Check-in QR code" shapeRendering="crispEdges">
      <rect width={path.size} height={path.size} fill="#FFF" />
      <path d={path.d} fill="#000" />
    </svg>
  );
}

// Two printable cards: the QR code creators scan to check in, and a sign that asks
// customers for a creator's follower code.
export default function TableCard() {
  const { business } = useAuth();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!business) return;
    supabase.rpc('my_checkin_token').then(({ data, error }) => {
      if (error) setError(errMsg(error));
      else setToken(data as string);
    });
  }, [business]);
  if (!business) return null;
  const checkinUrl = token ? window.location.origin + import.meta.env.BASE_URL + 'checkin/' + token : null;
  const color = safeColor(business.brand_color);
  const ink = inkOn(color);
  const perk = (business.follower_perk ?? '').trim();

  return (
    <div className="page biz-print-page">
      <Header title="QR and table cards" back="/" kicker="Print for the counter or tables" />

      <h2 className="section-title tight biz-no-print">Check-in QR code</h2>
      <p className="muted small biz-no-print">Creators scan this in the On the House app when they order. Their phone then shows a green pass with the item that is on the house, so staff have nothing to enter. Print it and keep it where people order, or show it from this screen. It only works for a signed-in creator with a claim at {business.name}.</p>
      <ErrorNote msg={error} />
      <div className="biz-table-card biz-qr-card">
        <div className="biz-tc-top" style={{ background: color, color: ink }}>
          <div className="biz-tc-name">{business.name}</div>
          <div className="biz-tc-ask">On the House creators</div>
          <div className="biz-tc-tell">Scan to check in</div>
        </div>
        <div className="biz-tc-body" style={{ borderColor: color }}>
          {checkinUrl ? <QrSvg text={checkinUrl} /> : !error && <Spinner />}
          <div className="biz-tc-label">Open On the House, tap Scan to check in on your visit, then show your server the pass.</div>
        </div>
        <div className="biz-tc-cut" aria-hidden="true"><span>Cut here</span></div>
        <div className="biz-tc-staff">
          <strong>Staff: when a creator shows the green On the House pass</strong>
          <ol>
            <li>Check the clock on it is ticking</li>
            <li>Take the item it names off the bill</li>
            <li>Nothing to type. Tip and extras are theirs to pay</li>
          </ol>
        </div>
      </div>

      <h2 className="section-title biz-no-print">Follower code card</h2>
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
