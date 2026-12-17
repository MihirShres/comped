import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import jsQR from 'jsqr';
import { supabase, errMsg, type Claim } from '../../lib';
import { DEMO } from '../../demo';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Spinner } from '../../ui';

// The restaurant's QR code holds a link that ends in /checkin/<token>.
const tokenFrom = (text: string) => {
  const m = text.match(/\/checkin\/([a-f0-9]{32})(?![a-f0-9])/i);
  return m ? m[1].toLowerCase() : null;
};

type CamState = 'starting' | 'on' | 'blocked' | 'none';

// Scans the restaurant's QR code with the phone camera, inside the app.
// Opened from an offer (/scan?offer=<id>), one scan claims that offer and checks the creator in.
// Also handles a /checkin/<token> link opened from the phone's own camera.
export default function Scan() {
  const { token: linkToken } = useParams();
  const [params] = useSearchParams();
  const offerId = params.get('offer');
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const busyRef = useRef(false);
  const [cam, setCam] = useState<CamState>('starting');
  const [checking, setChecking] = useState(!!linkToken);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const { profile } = useAuth();
  // Admins can stand in for the scan, since the sample places have no printed QR card.
  const adminScan = async () => {
    if (!offerId) return;
    setError(null);
    const { data: o } = await supabase.from('offers').select('business_id').eq('id', offerId).maybeSingle();
    if (!o) return setError('This offer is no longer available');
    const { data, error } = await supabase.rpc('admin_checkin_token', { p_business: (o as { business_id: string }).business_id });
    if (error) return setError(errMsg(error));
    checkIn(data as unknown as string);
  };

  const checkIn = useCallback(async (token: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setChecking(true);
    setError(null);
    const { data, error } = offerId
      ? await supabase.rpc('claim_and_check_in', { p_offer_id: offerId, p_token: token })
      : await supabase.rpc('check_in', { p_token: token });
    if (error || !data) {
      busyRef.current = false;
      setChecking(false);
      const msg = error ? errMsg(error) : 'Something went wrong. Try again.';
      // No offer picked yet: the code was scanned outside an offer page.
      setError(!offerId && /^Claim an offer at /.test(msg)
        ? 'Pick what you want first. Open this restaurant’s offer in Shake On It, tap “I’m here. Scan to get it now”, and scan the code from there.'
        : msg);
      return;
    }
    navigate(`/visits/${(data as Claim).id}`, { replace: true });
  }, [navigate, offerId]);

  // Opened from a link: check in straight away.
  useEffect(() => {
    if (!linkToken) return;
    const t = tokenFrom('/checkin/' + linkToken);
    if (t) checkIn(t);
    else { setChecking(false); setError('That is not a Shake On It check-in code.'); }
  }, [linkToken, checkIn]);

  // Camera on, and look for a QR code a few times a second.
  useEffect(() => {
    if (linkToken || error || DEMO) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tick = () => {
      if (stopped) return;
      const v = videoRef.current;
      if (v && ctx && v.readyState >= 2 && v.videoWidth > 0 && !busyRef.current) {
        const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        const w = Math.round(v.videoWidth * scale);
        const h = Math.round(v.videoHeight * scale);
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(v, 0, 0, w, h);
        const found = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
        if (found?.data) {
          const t = tokenFrom(found.data);
          if (t) { checkIn(t); return; }
          setHint('That QR code is not a Shake On It check-in code. Look for the Shake On It card at the counter or on the table.');
        }
      }
      timer = window.setTimeout(tick, 180);
    };

    setCam('starting');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCam('none');
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        const v = videoRef.current;
        if (v) {
          v.srcObject = s;
          v.play().catch(() => { /* autoplay can be refused; the Start button below covers it */ });
        }
        setCam('on');
        tick();
      })
      .catch((e: unknown) => {
        if (stopped) return;
        const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
        setCam(name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'blocked');
      });

    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [linkToken, error, checkIn, round]);

  const again = () => {
    setError(null);
    setHint(null);
    if (linkToken) navigate('/', { replace: true });
    else setRound((n) => n + 1);
  };

  return (
    <div className="page">
      <Header title={offerId ? 'Scan to get it' : 'Check in'} back={offerId ? `/offer/${offerId}` : '/visits'} kicker="Scan the restaurant's Shake On It QR code" />
      {error ? (
        <div className="stack">
          <ErrorNote msg={error} />
          <button type="button" className="btn dark" onClick={again}>{linkToken ? 'Browse offers' : 'Scan again'}</button>
          {!linkToken && <Link className="link-btn" to="/">Browse offers</Link>}
        </div>
      ) : checking ? (
        <div className="cr-scan-wait" role="status"><Spinner /><span>{offerId ? 'Getting your free meal…' : 'Checking you in…'}</span></div>
      ) : DEMO ? (
        <div className="stack">
          <p className="note">This preview can’t use a camera. In the real app the camera opens here and reads the restaurant’s QR code.</p>
          <button type="button" className="btn brand-btn" onClick={async () => { if (offerId) return checkIn('demo'); const { data, error } = await supabase.rpc('demo_scan_token'); if (error) setError(errMsg(error)); else checkIn(data as unknown as string); }}>Pretend to scan the QR code</button>
        </div>
      ) : (
        <>
          {cam === 'blocked' || cam === 'none' ? (
            <div className="note warn" role="alert">
              <strong>{cam === 'blocked' ? 'Shake On It can’t use the camera.' : 'No camera found on this device.'}</strong>{' '}
              {cam === 'blocked'
                ? 'Allow camera access for this site in your browser settings, then try again. Or open your phone’s own camera app and point it at the code.'
                : 'Open Shake On It on your phone, or point your phone’s own camera app at the code.'}
            </div>
          ) : (
            <div className="cr-scan">
              <video ref={videoRef} className="cr-scan-video" playsInline muted autoPlay aria-label="Camera view" />
              <div className="cr-scan-frame" aria-hidden="true" />
              {cam === 'starting' && <div className="cr-scan-starting"><Spinner /></div>}
            </div>
          )}
          {(cam === 'blocked' || cam === 'none') && <button type="button" className="btn dark" onClick={again}>Try again</button>}
          {hint && <p className="note warn" role="status">{hint}</p>}
          <ol className="rules tight">
            <li>Find the Shake On It card at the counter or on your table.</li>
            <li>Point the camera at its QR code when you order.{offerId ? ' That claims the offer.' : ''}</li>
            <li>Your phone turns into a pass. Show it to your server.</li>
          </ol>
          <p className="small muted">Scanning starts your 48 hours to post, so only scan once you are at the restaurant.</p>
          {profile?.is_admin && offerId && (
            <button type="button" className="btn secondary" onClick={adminScan}>Admin: skip the scan and check in</button>
          )}
        </>
      )}
    </div>
  );
}
