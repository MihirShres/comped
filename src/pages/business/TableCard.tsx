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

// A printable card with the QR code creators scan to claim an offer and check in.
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

  return (
    <div className="page biz-print-page">
      <Header title="QR card" back="/" kicker="Print for the counter or tables" />

      <p className="muted small biz-no-print">Creators pick your offer in the On the House app and scan this when they order. Their phone then shows a green pass with the item that is on the house, so staff have nothing to enter. Print it and keep it where people order, or show it from this screen. It only works inside the app for a signed-in creator, and only while your offer has spots left. A creator who has never heard of On the House can scan it with their phone camera and sign up on the spot.</p>
      <ErrorNote msg={error} />
      <div className="biz-table-card biz-qr-card">
        <div className="biz-tc-top" style={{ background: color, color: ink }}>
          <div className="biz-tc-name">{business.name}</div>
          <div className="biz-tc-ask">On the House creators</div>
          <div className="biz-tc-tell">Scan to check in</div>
        </div>
        <div className="biz-tc-body" style={{ borderColor: color }}>
          {checkinUrl ? <QrSvg text={checkinUrl} /> : !error && <Spinner />}
          <div className="biz-tc-label">Open the offer in On the House, tap Scan to get it now, then show your server the pass.</div>
          <div className="biz-tc-new">
            <strong>Are you a creator? Eat here for free.</strong>
            <span>Scan with your phone camera to join. 1,000 followers or more, one post for each meal.</span>
          </div>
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

      <div className="biz-no-print stack">
        <button type="button" className="btn dark" onClick={() => window.print()}>Print</button>
        <p className="small muted">Printing uses your browser's print dialog. Turn on “Background graphics” there if the color block prints white. The name and color come from your <Link className="inline-link" to="/settings">business settings</Link>.</p>
        <Link className="link-btn" to="/staff-guide">Open the staff guide</Link>
      </div>
    </div>
  );
}
