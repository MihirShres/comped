import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase, money, DAY_LABELS, errMsg, loadRates, rateFor, type Offer, type RateRow } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Spinner } from '../../ui';

const TIER_NAMES = ['Under 5K', '5K–10K', '10K+'];
const BONUSES = [0, 500, 1000, 2000];

export default function NewOffer() {
  const { business } = useAuth();
  const nav = useNavigate();
  const { id } = useParams();
  const [claimed, setClaimed] = useState(0);
  const [rates, setRates] = useState<RateRow[] | null>(null);
  const [pkg, setPkg] = useState('video_stories');
  const [tiers, setTiers] = useState<number[]>([1, 2, 3]);
  const [bonus, setBonus] = useState(0);
  const [spots, setSpots] = useState(5);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4]);
  const [notes, setNotes] = useState('');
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
      setClaimed(o.spots_claimed);
    });
  }, [id, business, nav]);

  const toggle = (list: number[], v: number) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v].sort());

  async function publish(e: FormEvent) {
    e.preventDefault();
    if (!business) return;
    if (days.length === 0) return setError('Pick at least one visit day.');
    if (tiers.length === 0) return setError('Pick at least one creator tier.');
    setBusy(true);
    setError(null);
    const fields = { tiers, bonus_cents: bonus, spots_total: spots, visit_days: days, notes: notes.trim() };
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

  return (
    <div className="page">
      <Header title={id ? 'Edit offer' : 'New offer'} back="/offers" />
      {id && <p className="note">Changes apply to new bookings. Creators who already booked keep the comp they booked at.</p>}
      <form className="form" onSubmit={publish}>
        <label className="field"><span>Package: what the creator posts</span>
          <select value={pkg} disabled={!!id} onChange={(e) => setPkg(e.target.value)}>{packages.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>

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
          <span>Visit days</span>
          <div className="day-picker">
            {DAY_LABELS.map((d, i) => (
              <button type="button" key={i} aria-pressed={days.includes(i)} aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]} className={days.includes(i) ? 'on' : ''} onClick={() => setDays((cur) => toggle(cur, i))}>{d}</button>
            ))}
          </div>
        </div>

        <label className="field"><span>Notes for creators (optional)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={400} rows={3} placeholder="e.g. Try the birria tacos. Table for two max." />
        </label>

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
