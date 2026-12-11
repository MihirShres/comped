import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { supabase, money2, fmtWhen, errMsg, postDeadline, hoursLeft, mapsUrl, icsHref, disclosureLine, type Claim } from '../../lib';
import { useAuth } from '../../auth';
import { CopyButton, ErrorNote, Header, Logo, Spinner, StarInput, StatusPill } from '../../ui';
import Thread from '../../components/Thread';

export default function VisitDetail() {
  const { id } = useParams();
  const { profile, refresh } = useAuth();
  const [c, setC] = useState<Claim | null>(null);
  const [url, setUrl] = useState('');
  const [d1, setD1] = useState(false);
  const [d2, setD2] = useState(false);
  const [d3, setD3] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [report, setReport] = useState('');
  const [reported, setReported] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    supabase.from('claims').select('*, offers(*), businesses(*)').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (error) setError(error.message);
      setC(data as Claim);
      if (data?.post_url) setUrl(data.post_url);
    });
  }, [id]);
  useEffect(load, [load]);

  // Refresh while waiting on the restaurant so status changes appear.
  useEffect(() => {
    if (!c || !['booked', 'submitted'].includes(c.status)) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [c, load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!c) return;
    if (!(d1 && d2 && d3)) return setError('Confirm all three disclosure checks first.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('submit_post', { p_claim_id: c.id, p_url: url.trim(), p_disclosed: true });
    setBusy(false);
    if (error) return setError(errMsg(error));
    load();
  }

  async function cancel() {
    if (!c) return;
    setError(null);
    const { error } = await supabase.rpc('cancel_claim', { p_claim_id: c.id });
    if (error) return setError(errMsg(error));
    load();
  }

  async function rate(n: number) {
    if (!c) return;
    setError(null);
    const { error } = await supabase.rpc('rate_business', { p_claim_id: c.id, p_stars: n });
    if (error) return setError(errMsg(error));
    setC({ ...c, business_rating: n });
  }

  async function sendReport(e: FormEvent) {
    e.preventDefault();
    if (!c || !report.trim()) return;
    const { error } = await supabase.rpc('report_problem', { p_claim_id: c.id, p_body: report.trim() });
    if (error) return setError(errMsg(error));
    setReported(true);
    setReporting(false);
  }

  if (!c) return <div className="page"><Header title="" back="/visits" />{error ? <ErrorNote msg={error} /> : <Spinner />}</div>;
  const b = c.businesses!;
  const o = c.offers!;
  const deadline = postDeadline(c);
  const covered = c.bill_cents != null ? Math.min(c.bill_cents, c.comp_cents) : null;
  const tag = b.instagram_handle ? '@' + b.instagram_handle.replace(/^@/, '') : b.name;
  const visited = !['booked', 'cancelled', 'expired', 'no_show'].includes(c.status);
  const steps = [
    { label: 'Offer claimed', done: true },
    { label: 'Show your code at the restaurant', done: visited },
    { label: `Post ${o.deliverables}`, done: ['submitted', 'approved'].includes(c.status) },
    { label: 'Approved by the restaurant', done: c.status === 'approved' },
  ];

  return (
    <div className="page">
      <Header title={b.name} back="/visits" kicker={<span className="kicker-row"><Logo business={b} size={22} />{fmtWhen(c.visit_at)}</span>} right={<StatusPill status={c.status} />} />

      {c.status === 'booked' && (
        <div className="code-card">
          <div className="small muted">Show this code to your server</div>
          <div className="code" aria-label={'Code ' + c.code.split('').join(' ')}>{c.code}</div>
          <div className="small muted">Covers up to {money2(c.comp_cents)} of your bill. Tip is on you.</div>
        </div>
      )}
      {c.status === 'booked' && (
        <div className="btn-row">
          {b.address && <a className="btn secondary" href={mapsUrl(b)} target="_blank" rel="noreferrer">Directions ↗</a>}
          <a className="btn secondary" href={icsHref(c, b)} download={`comped-${b.name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}.ics`}>Add to calendar</a>
        </div>
      )}
      {c.status === 'booked' && (
        <div className="card pad">
          <strong>Before you go</strong>
          <ul className="rules tight">
            <li>Covers food and non-alcoholic drinks up to {money2(c.comp_cents)}. Bring a card for the rest and the tip.</li>
            <li>Film while you’re there: the food, the space, one clip of you eating.</li>
            <li>Running late or can’t make it? Message below, or cancel at least 4 hours ahead.</li>
          </ul>
        </div>
      )}

      <div className="card steps">
        {steps.map((s, i) => (
          <div key={i} className={'step' + (s.done ? ' done' : '')}>
            <span className="dot" aria-hidden="true">{s.done ? '✓' : ''}</span>
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {covered != null && (
        <div className="card table">
          <div className="tr"><span>Your bill</span><span>{money2(c.bill_cents)}</span></div>
          <div className="tr"><span>Covered by comp</span><strong className="brand">−{money2(covered)}</strong></div>
          <div className="tr total"><span>You paid</span><strong>{money2((c.bill_cents ?? 0) - covered)} + tip</strong></div>
        </div>
      )}

      {c.status === 'changes_requested' && c.review_note && (
        <div className="note warn"><strong>The restaurant asked for one fix:</strong> {c.review_note}</div>
      )}
      {c.status === 'no_post' && <p className="note warn">The post deadline passed, so this visit counted as a strike.</p>}
      {c.status === 'no_show' && <p className="note warn">The restaurant marked this visit as a no-show, which counted as a strike.</p>}

      {(c.status === 'redeemed' || c.status === 'changes_requested') && (
        <form className="form card pad" onSubmit={submit}>
          <h2 className="section-title tight">Submit your post</h2>
          {deadline && (
            <p className="small muted">{hoursLeft(deadline) > 0 ? `Due in ${hoursLeft(deadline)} hrs` : 'Due now'} · Keep it up for 30 days</p>
          )}
          <div className="caption-box">
            <div className="small muted">Start your caption with</div>
            <div className="caption-text">{disclosureLine(b)}</div>
            <CopyButton text={disclosureLine(b)} label="Copy caption opener" className="btn small secondary" />
          </div>
          <label className="field">
            <span>Link to your post</span>
            <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/reel/…" required />
          </label>
          <div className="field">
            <span>Disclosure checks</span>
            <label className="check"><input type="checkbox" checked={d1} onChange={(e) => setD1(e.target.checked)} /><span>My caption starts with "Free meal from {tag} #ad"</span></label>
            <label className="check"><input type="checkbox" checked={d2} onChange={(e) => setD2(e.target.checked)} /><span>The video says or shows that the meal was free</span></label>
            <label className="check"><input type="checkbox" checked={d3} onChange={(e) => setD3(e.target.checked)} /><span>Each Story has the disclosure on screen and tags {tag}</span></label>
          </div>
          <ErrorNote msg={error} />
          <button className="btn dark" disabled={busy}>{busy ? 'Submitting…' : 'Submit for review'}</button>
        </form>
      )}

      {c.status === 'submitted' && <p className="note">Submitted {c.submitted_at && fmtWhen(c.submitted_at)}. The restaurant has 72 hours to review; after that it approves automatically.</p>}
      {c.status === 'approved' && (
        <div className="note good">
          Approved{c.auto_approved ? ' automatically' : ''} — nice work.
          {profile?.promo_code && <> Tell your followers to show code <strong>{profile.promo_code}</strong> at {b.name}{b.follower_perk ? ` for: ${b.follower_perk}` : ''}.</>}
        </div>
      )}
      {c.status === 'approved' && profile?.promo_code && (
        <CopyButton
          text={`Show code ${profile.promo_code} at ${b.name}${b.follower_perk ? ' for: ' + b.follower_perk : ''}.`}
          label="Copy a line for your followers"
        />
      )}
      {c.post_url && c.post_url.startsWith('https://') && (
        <a className="link-btn" href={c.post_url} target="_blank" rel="noreferrer">Open your post ↗</a>
      )}

      {visited && c.status !== 'no_post' && (
        <div className="card pad">
          <div className="row-title">{c.business_rating ? 'Your rating' : `How was ${b.name}?`}</div>
          <StarInput value={c.business_rating} onPick={rate} label={`Rate ${b.name}`} />
          <p className="small muted">Rates how they treated you as a creator. It’s separate from your post.</p>
        </div>
      )}

      {profile && !['cancelled', 'expired'].includes(c.status) && <Thread claimId={c.id} me={profile.id} otherName={b.name} />}

      {c.status === 'booked' && (
        <>
          <ErrorNote msg={error} />
          <button className="link-btn danger" onClick={() => { cancel(); refresh(); }}>Cancel visit (up to 4 hours before)</button>
        </>
      )}

      {reported ? (
        <p className="note">Thanks — Comped will look into it.</p>
      ) : reporting ? (
        <form className="form" onSubmit={sendReport}>
          <label className="field"><span>What went wrong?</span><textarea rows={3} maxLength={600} value={report} onChange={(e) => setReport(e.target.value)} required /></label>
          <button className="btn secondary">Send to Comped</button>
        </form>
      ) : (
        <button className="link-btn" onClick={() => setReporting(true)}>Report a problem with this visit</button>
      )}
    </div>
  );
}
