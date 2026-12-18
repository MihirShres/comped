import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase, money2, fmtWhen, errMsg, postDeadline, mapsUrl, disclosureLine, visitWhen, expiresLabel, comingToday, upFor, fmtViews, type Claim, type PostCheck } from '../../lib';
import { useAuth } from '../../auth';
import { CopyButton, ErrorNote, Header, Logo, Spinner, StarInput, StatusPill } from '../../ui';
import { dayRange } from '../../components/creator/shared';
import Thread from '../../components/Thread';
import CompPass, { passLive } from '../../components/creator/CompPass';
import { fmtLeft, useNow } from '../../components/creator/shared';

// Warns, without blocking, when the link doesn't look like a post the restaurant can open.
function linkWarning(raw: string) {
  const v = raw.trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    const host = u.hostname.toLowerCase();
    const known = ['instagram.com', 'tiktok.com'].some((d) => host === d || host.endsWith('.' + d));
    if (u.protocol === 'https:' && known) return null;
  } catch { /* not a full link yet */ }
  return 'This doesn’t look like an Instagram or TikTok link starting with https://. You can still submit it, but check the restaurant will be able to open it.';
}

// The restaurant's @handle, or its name when it has not added one.
const tagLabel = (c: Claim) => {
  const h = c.businesses?.instagram_handle?.replace(/^@/, '');
  return h ? '@' + h : c.businesses?.name ?? 'the restaurant';
};

const stamp = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;

export default function VisitDetail() {
  const { id } = useParams();
  const { profile, refresh } = useAuth();
  const [c, setC] = useState<Claim | null>(null);
  const [url, setUrl] = useState('');
  const [d1, setD1] = useState(false);
  const [d2, setD2] = useState(false);
  const [d3, setD3] = useState(false);
  const [busy, setBusy] = useState(false);
  const [comingNote, setComingNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [report, setReport] = useState('');
  const [reported, setReported] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Linked TikTok or Instagram: Shake On It finds the post by itself (migration 0020).
  const [linked, setLinked] = useState<string[]>([]);
  const [found, setFound] = useState<PostCheck | null>(null);
  const now = useNow(30000);
  const showPass = !!c && passLive(c, now);

  const load = useCallback(() => {
    if (!id) return;
    supabase.from('claims').select('*, offers(*), businesses(*)').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (error) setError(error.message);
      setC(data as Claim);
      if (data?.post_url) setUrl(data.post_url);
    });
    supabase.from('post_checks').select('*').eq('claim_id', id).maybeSingle().then(({ data }) => setFound((data as PostCheck) ?? null));
  }, [id]);
  useEffect(() => {
    if (!profile) return;
    supabase.from('social_accounts').select('platform').eq('creator_id', profile.id)
      .then(({ data }) => setLinked((data ?? []).map((r) => (r.platform === 'tiktok' ? 'TikTok' : 'Instagram'))));
  }, [profile]);
  useEffect(load, [load]);

  // Refresh while waiting on the restaurant so status changes appear.
  useEffect(() => {
    if (!c || !['booked', 'submitted', 'redeemed', 'changes_requested'].includes(c.status)) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [c, load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!c) return;
    if (!d3) return setError(`Tag ${tagLabel(c)} in your post before you submit. It is required.`);
    if (!(d1 && d2)) return setError('Confirm both disclosure checks first.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('submit_post', { p_claim_id: c.id, p_url: url.trim(), p_disclosed: true });
    setBusy(false);
    if (error) return setError(errMsg(error));
    load();
  }

  async function announce() {
    if (!c) return;
    setError(null);
    const { error } = await supabase.rpc('announce_visit', { p_claim_id: c.id, p_note: comingNote.trim() });
    if (error) return setError(errMsg(error));
    load();
  }

  async function cancel() {
    if (!c) return;
    setError(null);
    const { error } = await supabase.rpc('cancel_claim', { p_claim_id: c.id });
    setConfirming(false);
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
  const tag = b.instagram_handle ? '@' + b.instagram_handle.replace(/^@/, '') : b.name;
  const visited = !['booked', 'cancelled', 'expired', 'no_show'].includes(c.status);
  const days = dayRange(o.visit_days);
  const live = ['booked', 'redeemed', 'submitted', 'changes_requested'].includes(c.status);
  const steps = [
    { label: 'Offer claimed', done: true, at: stamp(c.created_at), hint: '' },
    { label: 'Scan the QR code at the restaurant', done: visited, at: stamp(c.redeemed_at), hint: c.status === 'booked' ? expiresLabel(c.visit_at) + '. No reservation needed' : '' },
    { label: `Post ${o.deliverables}`, done: ['submitted', 'approved'].includes(c.status), at: stamp(c.submitted_at), hint: c.status === 'changes_requested' ? 'Make the one fix and resubmit' : `Within ${o.post_window_hours} hours of the visit` },
    { label: 'Approved', done: c.status === 'approved', at: stamp(c.approved_at), hint: 'Shake On It checks it. Approved automatically within 72 hours' },
  ];
  const nextIdx = live ? steps.findIndex((s) => !s.done) : -1;
  const msLeft = deadline ? deadline.getTime() - now : null;
  const timeLeft = msLeft != null ? fmtLeft(msLeft) : null;
  const urlWarn = linkWarning(url);

  return (
    <div className="page">
      <Header title={b.name} back="/visits" kicker={<span className="kicker-row"><Logo business={b} size={22} />{visitWhen(c)}</span>} right={<StatusPill status={c.status} />} />

      {showPass && <CompPass c={c} handle={profile?.handle} />}
      {c.status === 'booked' && (
        <div className="cr-checkin-card">
          <strong>Check in when you order</strong>
          <div className="small muted">Scan the Shake On It QR code at {b.name}. Your phone turns into a pass to show your server.</div>
          <Link className="btn" to="/scan">Scan to check in</Link>
          <div className="small muted">{c.comp_item ? `You get ${c.comp_item} (menu price ${money2(c.comp_cents)}).` : `Covers up to ${money2(c.comp_cents)} of your bill.`} Tip is on you.</div>
          <div className="small muted">{expiresLabel(c.visit_at)}{days ? ` · Walk in ${days}` : ''}</div>
        </div>
      )}
      {c.status === 'booked' && o.visit_note && <p className="note"><strong>From {b.name}:</strong> {o.visit_note}</p>}
      {c.status === 'booked' && (
        <div className="card pad">
          <strong>{comingToday(c) ? 'They know you’re coming today' : 'Going today?'}</strong>
          {comingToday(c) ? (
            <p className="small muted" role="status">{b.name} got a heads-up{c.coming_note ? `: “${c.coming_note}”` : ''}. Scan their Shake On It QR code when you order.</p>
          ) : (
            <>
              <p className="small muted">Optional. A heads-up helps the restaurant, but you can also just walk in.</p>
              <label className="field"><span>Roughly when (optional)</span><input value={comingNote} onChange={(e) => setComingNote(e.target.value)} maxLength={80} placeholder="e.g. around 6pm, two of us" /></label>
              <button type="button" className="btn secondary" onClick={announce}>Tell them I’m coming today</button>
            </>
          )}
        </div>
      )}
      {c.status === 'booked' && (
        <div className="btn-row">
          {b.address && <a className="btn secondary" href={mapsUrl(b)} target="_blank" rel="noreferrer">Directions ↗</a>}
        </div>
      )}
      {c.status === 'booked' && (
        <div className="card pad">
          <strong>Before you go</strong>
          <ul className="rules tight">
            <li>{c.comp_item ? `Your comp is ${c.comp_item}.` : `Covers food and non-alcoholic drinks up to ${money2(c.comp_cents)}.`} Bring a card for the rest and the tip.</li>
            <li>Film while you’re there: the food, the space, one clip of you eating.</li>
            <li>Not going to use it? Give the claim up below so another creator gets the spot. Letting two claims expire within 90 days is a strike.</li>
          </ul>
        </div>
      )}

      <ol className="card cr-steps" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={i} className={'cr-step' + (s.done ? ' done' : '') + (i === nextIdx ? ' next' : '')} aria-current={i === nextIdx ? 'step' : undefined}>
            <span className="cr-step-dot" aria-hidden="true">
              {s.done ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg> : i + 1}
            </span>
            <span className="cr-step-main">
              <span className="cr-step-label">{s.label}</span>
              <span className="cr-step-meta">
                {s.done ? (s.at ? `Done ${s.at}` : 'Done') : i === nextIdx ? `Next${s.hint ? ' · ' + s.hint : ''}` : live ? s.hint : 'Not reached'}
              </span>
            </span>
          </li>
        ))}
      </ol>

      {c.status === 'changes_requested' && c.review_note && (
        <div className="note warn"><strong>Shake On It asked for one fix:</strong> {c.review_note}</div>
      )}
      {c.status === 'no_post' && <p className="note warn">The post deadline passed, so this visit counted as a strike.</p>}
      {c.status === 'no_show' && <p className="note warn">The restaurant marked this visit as a no-show, which counted as a strike.</p>}

      {(c.status === 'redeemed' || c.status === 'changes_requested') && (
        <form className="form card pad" onSubmit={submit}>
          <h2 className="section-title tight">{linked.length ? 'Your post' : 'Submit your post'}</h2>
          {linked.length > 0 && (
            <div className="note good">
              Your {linked.join(' and ')} is linked, so you don't need to send a link. Shake On It checks your account every 30 minutes and approves your post as soon as it finds it.
              A post or video counts when its caption has #shakeonit. An Instagram Story counts when you post it after your visit.
            </div>
          )}
          {deadline && (
            <div className={'cr-countdown' + (timeLeft ? '' : ' late')}>
              <span className="cr-countdown-label">{timeLeft ? (linked.length ? 'Time left to post' : 'Time left to submit') : 'The deadline has passed'}</span>
              <span className="cr-countdown-time" aria-live="off">{timeLeft ?? 'Submit now'}</span>
              <span className="small">Due {stamp(deadline.toISOString())}. Keep the post up for 30 days.</span>
            </div>
          )}
          <div className="caption-box tag-box">
            <div className="small muted">Required: tag the restaurant in every Story and post</div>
            <div className="caption-text">{tag}</div>
            {b.instagram_handle
              ? <CopyButton text={tag} label="Copy handle" className="btn small secondary" />
              : <p className="small muted">This restaurant hasn't added its Instagram handle yet. Add a location sticker with its name, and message Shake On It.</p>}
            <p className="small muted">On a Story, use the mention sticker or type {tag}. Shake On It checks every post for the tag. A post without it gets no approval.</p>
          </div>
          <div className="caption-box">
            <div className="small muted">Start your caption with</div>
            <div className="caption-text">{disclosureLine(b)}</div>
            <CopyButton text={disclosureLine(b)} label="Copy caption opener" className="btn small secondary" />
          </div>
          {linked.length > 0 && <p className="small muted">Posted somewhere that isn't linked, or it hasn't been found after an hour? Send the link below instead.</p>}
          <label className="field">
            <span>Link to your post</span>
            <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/reel/…" required aria-describedby="post-url-help" />
          </label>
          <div id="post-url-help" role="status">
            {urlWarn && <p className="note warn">{urlWarn}</p>}
          </div>
          <div className="field">
            <span>Before you submit</span>
            <label className="check"><input type="checkbox" checked={d3} onChange={(e) => setD3(e.target.checked)} required /><span><strong>Required:</strong> I tagged {tag} in every Story and post</span></label>
            <label className="check"><input type="checkbox" checked={d1} onChange={(e) => setD1(e.target.checked)} /><span>My caption starts with "Free meal from {tag} #ad #shakeonit"</span></label>
            <label className="check"><input type="checkbox" checked={d2} onChange={(e) => setD2(e.target.checked)} /><span>Each Story or video says or shows that the meal was free</span></label>
          </div>
          <ErrorNote msg={error} />
          <button className="btn dark" disabled={busy || !d3}>{busy ? 'Submitting…' : d3 ? 'Submit for review' : 'Tag the restaurant to submit'}</button>
          <p className="small muted">Not sure it will pass? <Link className="inline-link" to="/guide">Check the creator guide</Link></p>
        </form>
      )}

      {c.status === 'submitted' && <p className="note">Submitted {c.submitted_at && fmtWhen(c.submitted_at)}. Shake On It checks it, and it's approved automatically within 72 hours.</p>}
      {c.status === 'approved' && (
        <div className="note good">
          Approved{c.auto_approved ? ' automatically' : ''}.
          {found && <> Shake On It found your {found.kind === 'story' ? 'Story' : 'post'} on {found.platform === 'tiktok' ? 'TikTok' : 'Instagram'} {stamp(found.found_at)}.</>}
        </div>
      )}
      {found && found.kind === 'post' && (
        found.removed_at
          ? <p className="note warn">Your post was taken down {stamp(found.removed_at)}, {upFor(found)} after you posted it. Keep posts up for 30 days.</p>
          : <p className="small muted">Still up when last checked, {stamp(found.last_seen_at)}.{found.views != null && <> {fmtViews(found.views)}.</>}</p>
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
          {confirming ? (
            <div className="card pad cr-confirm" role="group" aria-label="Confirm giving up the claim">
              <strong>Give up this claim?</strong>
              <p className="small muted">Your spot at {b.name} opens up for another creator. There’s no penalty for giving a claim up before it expires.</p>
              <div className="btn-row cr-btn-row">
                <button type="button" className="btn secondary" onClick={() => setConfirming(false)}>Keep my claim</button>
                <button type="button" className="btn danger-btn" onClick={() => { cancel(); refresh(); }}>Yes, give it up</button>
              </div>
            </div>
          ) : (
            <button type="button" className="link-btn danger" onClick={() => setConfirming(true)}>I won’t use this claim</button>
          )}
        </>
      )}

      <Link className="link-btn" to="/guide">Creator guide: posts that get approved first time</Link>

      {reported ? (
        <p className="note">Thanks. Shake On It will look into it.</p>
      ) : reporting ? (
        <form className="form" onSubmit={sendReport}>
          <label className="field"><span>What went wrong?</span><textarea rows={3} maxLength={600} value={report} onChange={(e) => setReport(e.target.value)} required /></label>
          <button className="btn secondary">Send to Shake On It</button>
        </form>
      ) : (
        <button className="link-btn" onClick={() => setReporting(true)}>Report a problem with this visit</button>
      )}
    </div>
  );
}
