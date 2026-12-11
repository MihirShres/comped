import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { supabase, money, DAY_LABELS, errMsg, loadRates, rateFor, type Offer, type RateRow } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Spinner } from '../../ui';
import { CreatorsEyeCard } from '../../components/business/shared';

const TIER_NAMES = ['Under 5K', '5K–10K', '10K+'];
const BONUSES = [0, 500, 1000, 2000];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Plain guidance for picking a package. Matched to the rate card by its label, so nothing is assumed about package ids.
const GUIDE = [
  { when: 'New opening', label: '1 TikTok + 1 Story', why: 'The biggest package: a video that stays up plus a Story for today. Fits when you want the most attention on one moment.' },
  { when: 'Slow weekday', label: '1 Instagram Story', why: 'The lowest comp. Stories disappear after 24 hours, so pick the walk-in days you want busier.' },
  { when: 'New menu item', label: '1 TikTok (30s+)', why: 'One video that stays on the creator’s profile and keeps getting found. Name the dish in the notes so they order and film it.' },
  { when: 'New opening', label: '1 Reel + 1 TikTok + 3 Stories', why: 'The widest package: a video on both platforms plus Stories. Fits when you want the most posts about one moment.' },
  { when: 'Slow weekday', label: '3 Stories', why: 'The lowest comp. Stories disappear after 24 hours, so pick the walk-in days you want busier.' },
  { when: 'New menu item', label: '1 Reel or TikTok', why: 'One video that stays on the creator’s profile. Name the dish in the notes so they order and film it.' },
];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export default function NewOffer() {
  const { business } = useAuth();
  const nav = useNavigate();
  const { id } = useParams();
  const [search] = useSearchParams();
  const from = id ? null : search.get('from');
  const [copied, setCopied] = useState(false);
  const [previewTier, setPreviewTier] = useState(1);
  const [claimed, setClaimed] = useState(0);
  const [rates, setRates] = useState<RateRow[] | null>(null);
  const [pkg, setPkg] = useState('video_stories');
  const [tiers, setTiers] = useState<number[]>([1, 2, 3]);
  const [bonus, setBonus] = useState(0);
  const [spots, setSpots] = useState(5);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4]);
  const [notes, setNotes] = useState('');
  const [visitNote, setVisitNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { loadRates().then(setRates); }, []);
  useEffect(() => {
    if (!id || !business) return;
    supabase.from('offers').select('*').eq('id', id).eq('business_id', business.id).maybeSingle().then(({ data }) => {
      const o = data as Offer | null;
      if (!o) return nav('/offers', { replace: true });
      setPkg(o.package ?? 'video_stories');
      setTiers(o.tiers ?? [1, 2, 3]);
      setBonus(o.bonus_cents ?? 0);
      setSpots(o.spots_total);
      setDays(o.visit_days);
      setNotes(o.notes ?? '');
      setVisitNote(o.visit_note ?? '');
      setClaimed(o.spots_claimed);
    });
  }, [id, business, nav]);
  // Duplicate: start a new offer from an existing one. Nothing is saved until Publish.
  useEffect(() => {
    if (!from || !business) return;
    supabase.from('offers').select('*').eq('id', from).eq('business_id', business.id).maybeSingle().then(({ data }) => {
      const o = data as Offer | null;
      if (!o) return;
      setPkg(o.package ?? 'video_stories');
      setTiers(o.tiers ?? [1, 2, 3]);
      setBonus(o.bonus_cents ?? 0);
      setSpots(o.spots_total);
      setDays(o.visit_days);
      setNotes(o.notes ?? '');
      setVisitNote(o.visit_note ?? '');
      setCopied(true);
    });
  }, [from, business]);

  const toggle = (list: number[], v: number) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v].sort());

  async function publish(e: FormEvent) {
    e.preventDefault();
    if (!business) return;
    if (days.length === 0) return setError('Pick at least one visit day.');
    if (tiers.length === 0) return setError('Pick at least one creator tier.');
    setBusy(true);
    setError(null);
    const fields = { tiers, bonus_cents: bonus, spots_total: spots, visit_days: days, notes: notes.trim(), visit_note: visitNote.trim() };
    const { error } = id
      ? await supabase.from('offers').update(fields).eq('id', id)
      : await supabase.from('offers').insert({ ...fields, business_id: business.id, package: pkg, comp_cents: 1500, deliverables: 'Set by package' });
    setBusy(false);
    if (error) return setError(errMsg(error));
    nav('/offers');
  }

  if (!rates) return <div className="page"><Header title={id ? 'Edit offer' : 'New offer'} back="/offers" /><Spinner /></div>;
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());
  const fee = rateFor(rates, pkg, 1)?.fee_cents ?? 0;
  const comps = [1, 2, 3].map((t) => (rateFor(rates, pkg, t)?.comp_cents ?? 0) + bonus);
  const maxComp = Math.max(...tiers.map((t) => comps[t - 1]), 0);
  const pkgLabel = packages.find(([k]) => k === pkg)?.[1] ?? '';
  const shownTier = tiers.includes(previewTier) ? previewTier : tiers[0] ?? 1;
  const spotsLeft = Math.max(0, spots - claimed);
  const guide = GUIDE.map((g) => ({ ...g, key: packages.find(([, l]) => norm(l) === norm(g.label))?.[0] ?? null })).filter((g) => g.key);

  return (
    <div className="page">
      <Header title={id ? 'Edit offer' : 'New offer'} back="/offers" />
      {id && <p className="note">Changes apply to new claims. Creators who already claimed keep the comp they claimed at.</p>}
      {copied && <p className="note" role="status">Copied from an existing offer. Change anything you like. Nothing is published until you tap Publish offer.</p>}
      <form className="form" onSubmit={publish}>
        <label className="field"><span>Package: what the creator posts</span>
          <select value={pkg} disabled={!!id} onChange={(e) => setPkg(e.target.value)}>{packages.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        {id && <p className="small muted biz-help">The package can't change after an offer is published. Duplicate the offer to use a different one.</p>}

        <div className="card pad biz-guide">
          <strong>Which package fits</strong>
          {guide.map((g) => (
            <div className="biz-guide-row" key={g.when}>
              <div>
                <div className="biz-guide-when">{g.when}: {g.label}{g.key === pkg && <span className="pill pill-approved">Selected</span>}</div>
                <p className="small muted">{g.why}</p>
              </div>
              {!id && g.key && g.key !== pkg && <button type="button" className="btn small secondary biz-tap" onClick={() => setPkg(g.key!)} aria-label={`Use ${g.label}`}>Use</button>}
            </div>
          ))}
          <p className="small muted">These are starting points, not rules. Comp amounts for each package are on the <Link className="inline-link" to="/rules">rate card</Link>.</p>
        </div>

        <div className="field">
          <span>Who can claim it, and what they get</span>
          {[1, 2, 3].map((t) => (
            <label className="check row-check" key={t}>
              <input type="checkbox" checked={tiers.includes(t)} onChange={() => setTiers((cur) => toggle(cur, t))} />
              <span>{TIER_NAMES[t - 1]} followers</span>
              <strong>{money(comps[t - 1])} of food</strong>
            </label>
          ))}
          <p className="small muted">Amounts come from the Comped rate card. Larger creators get a larger comp. <Link className="inline-link" to="/rules">See the card</Link></p>
        </div>

        <div className="field">
          <span>Bonus on top (optional)</span>
          <div className="segmented four">
            {BONUSES.map((b) => (
              <button type="button" key={b} aria-pressed={bonus === b} className={bonus === b ? 'on' : ''} onClick={() => setBonus(b)}>{b === 0 ? 'None' : '+' + money(b)}</button>
            ))}
          </div>
        </div>

        <div className="field">
          <span>Creator spots</span>
          <div className="stepper">
            <button type="button" aria-label="Fewer spots" onClick={() => setSpots((s) => Math.max(1, claimed, s - 1))}>−</button>
            <strong aria-live="polite">{spots}</strong>
            <button type="button" aria-label="More spots" onClick={() => setSpots((s) => Math.min(100, s + 1))}>+</button>
          </div>
        </div>

        <div className="field">
          <span>Days creators can walk in</span>
          <div className="day-picker">
            {DAY_LABELS.map((d, i) => (
              <button type="button" key={i} aria-pressed={days.includes(i)} aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]} className={days.includes(i) ? 'on' : ''} onClick={() => setDays((cur) => toggle(cur, i))}>{d}</button>
            ))}
          </div>
        </div>

        <label className="field"><span>Times to avoid (optional)</span>
          <input value={visitNote} onChange={(e) => setVisitNote(e.target.value)} maxLength={160} placeholder="e.g. Not Fri or Sat after 6pm. Before 5pm is best." />
        </label>
        <p className="small muted">Creators don’t book a time. They get a code that lasts 7 days and walk in on the days above. Some will send a heads-up first, which shows on your dashboard.</p>

        <label className="field"><span>Notes for creators (optional)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={400} rows={3} placeholder="e.g. Try the birria tacos. Table for two max." />
          <span className="biz-counter">{notes.length}/400</span>
        </label>

        <div className="field">
          <span>How creators see this offer</span>
          <div className="card pad biz-preview-card">
            {tiers.length > 1 && (
              <div className="biz-chip-row" role="group" aria-label="Preview as a creator in tier">
                {tiers.map((t) => (
                  <button type="button" key={t} aria-pressed={shownTier === t} className={'chip' + (shownTier === t ? ' on' : '')} onClick={() => setPreviewTier(t)}>{TIER_NAMES[t - 1]}</button>
                ))}
              </div>
            )}
            {tiers.length === 0 ? (
              <p className="small muted">Pick at least one creator tier to see the preview.</p>
            ) : business && (
              <CreatorsEyeCard business={business} chip={`${money(comps[shownTier - 1])} comp`}>
                <div className="card-meta">{pkgLabel} · {spotsLeft} spot{spotsLeft === 1 ? '' : 's'} left</div>
                <div className="card-meta">Walk in: {days.length ? DAY_NAMES.filter((_, i) => days.includes(i)).join(', ') : 'none picked'}</div>
                {notes.trim() && <div className="small biz-quote">“{notes.trim()}”</div>}
              </CreatorsEyeCard>
            )}
            <p className="small muted">Preview only. Each creator sees the comp for their own tier. The photo and name come from your <Link className="inline-link" to="/settings">business settings</Link>.</p>
          </div>
        </div>

        <div className="card table">
          <div className="tr"><span>Most food you could comp</span><strong>{spots} × {money(maxComp)} = {money(spots * maxComp)}</strong></div>
          <div className="tr"><span>Comped fee per approved post</span><strong>{money(fee)}</strong></div>
          <div className="tr"><span>If a creator doesn't post</span><strong>No fee</strong></div>
        </div>
        <p className="small muted">Creators post within 48 hours. Fees are tracked but not charged during the pilot.</p>
        <ErrorNote msg={error} />
        <button className="btn dark" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'Publish offer'}</button>
      </form>
    </div>
  );
}
