import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { supabase, money, DAY_LABELS, errMsg, loadRates, rateFor, LEVEL_NAMES, CREATOR_PRICE, type Offer, type RateRow, type Reward } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Spinner } from '../../ui';
import { CreatorsEyeCard } from '../../components/business/shared';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Plain guidance for picking a post type. Matched to the list by its label, so nothing is assumed about ids.
const GUIDE = [
  { when: 'Slow weekday', label: '1 Instagram Story', why: 'Stories disappear after 24 hours, so this usually earns the smallest item. Pick the walk-in days you want busier.' },
  { when: 'New menu item', label: '1 Instagram Reel', why: 'One video that stays on the creator’s profile and keeps getting found. Make the free item the dish you want filmed.' },
  { when: 'Reaching new people', label: '1 TikTok (30s+)', why: 'TikTok shows videos to people who don’t follow the creator yet.' },
  { when: 'New opening', label: '1 TikTok + 1 Story', why: 'A video that stays up plus a Story for today. Fits when you want the most attention on one moment.' },
];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Row { on: boolean; item: string; price: string }
const EMPTY: Row[] = [1, 2, 3].map(() => ({ on: true, item: '', price: '' }));
const rowsFrom = (o: Offer): Row[] => [1, 2, 3].map((t) => {
  const r = o.rewards?.[String(t)];
  return r ? { on: true, item: r.item, price: (r.cents / 100).toFixed(2).replace(/\.00$/, '') } : { on: false, item: '', price: '' };
});
const cents = (price: string) => Math.round(parseFloat(price) * 100);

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
  const [rows, setRows] = useState<Row[]>(EMPTY);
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
      setRows(rowsFrom(o));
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
      setRows(rowsFrom(o));
      setSpots(o.spots_total);
      setDays(o.visit_days);
      setNotes(o.notes ?? '');
      setVisitNote(o.visit_note ?? '');
      setCopied(!from.startsWith('example'));
    });
  }, [from, business]);

  const toggle = (list: number[], v: number) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v].sort());

  const setRow = (i: number, patch: Partial<Row>) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function publish(e: FormEvent) {
    e.preventDefault();
    if (!business) return;
    const rewards: Record<string, Reward> = {};
    for (let i = 0; i < 3; i++) {
      const r = rows[i];
      if (!r.on) continue;
      const item = r.item.trim();
      if (item.length < 2) return setError(`Say what a creator with ${LEVEL_NAMES[i]} followers gets, or untick that level.`);
      const c = cents(r.price);
      if (!Number.isFinite(c) || c < 300 || c > 20000) return setError(`Enter the menu price for ${LEVEL_NAMES[i]}, between $3 and $200.`);
      rewards[String(i + 1)] = { item, cents: c };
    }
    if (Object.keys(rewards).length === 0) return setError('Tick at least one follower level and say what it gets.');
    if (days.length === 0) return setError('Pick at least one visit day.');
    setBusy(true);
    setError(null);
    const fields = { rewards, spots_total: spots, visit_days: days, notes: notes.trim(), visit_note: visitNote.trim() };
    const { error } = id
      ? await supabase.from('offers').update(fields).eq('id', id)
      : await supabase.from('offers').insert({ ...fields, business_id: business.id, package: pkg, comp_cents: 1500, deliverables: 'Set by post type' });
    setBusy(false);
    if (error) return setError(errMsg(error));
    nav('/offers');
  }

  if (!rates) return <div className="page"><Header title={id ? 'Edit offer' : 'New offer'} back="/offers" /><Spinner /></div>;
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());
  const tiers = [1, 2, 3].filter((t) => rows[t - 1].on);
  const values = rows.map((r) => (r.on && Number.isFinite(cents(r.price)) ? cents(r.price) : 0));
  const maxComp = Math.max(...values, 0);
  const pkgLabel = packages.find(([k]) => k === pkg)?.[1] ?? '';
  const shownTier = tiers.includes(previewTier) ? previewTier : tiers[0] ?? 1;
  const spotsLeft = Math.max(0, spots - claimed);
  const guide = GUIDE.map((g) => ({ ...g, key: packages.find(([, l]) => norm(l) === norm(g.label))?.[0] ?? null })).filter((g) => g.key);

  return (
    <div className="page">
      <Header title={id ? 'Edit offer' : 'New offer'} back="/offers" />
      {id && <p className="note">Changes apply to new claims. Creators who already claimed keep what they claimed.</p>}
      {copied && <p className="note" role="status">Copied from an existing offer. Change anything you like. Nothing is published until you tap Publish offer.</p>}
      <form className="form" onSubmit={publish}>
        <label className="field"><span>What the creator posts</span>
          <select value={pkg} disabled={!!id} onChange={(e) => setPkg(e.target.value)}>{packages.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        {id && <p className="small muted biz-help">The post type can't change after an offer is published. Duplicate the offer to use a different one.</p>}

        <div className="card pad biz-guide">
          <strong>Which post type fits</strong>
          {guide.map((g) => (
            <div className="biz-guide-row" key={g.when}>
              <div>
                <div className="biz-guide-when">{g.when}: {g.label}{g.key === pkg && <span className="pill pill-approved">Selected</span>}</div>
                <p className="small muted">{g.why}</p>
              </div>
              {!id && g.key && g.key !== pkg && <button type="button" className="btn small secondary biz-tap" onClick={() => setPkg(g.key!)} aria-label={`Use ${g.label}`}>Use</button>}
            </div>
          ))}
          <p className="small muted">These are starting points, not rules. Make a separate offer for each post type you want.</p>
        </div>

        <fieldset className="field biz-levels">
          <legend>Who can claim it, and what they get</legend>
          <p className="small muted">You decide what a post is worth. For each follower level, name the menu item or items the creator gets and their menu price. Creators with fewer followers than your lowest ticked level won’t see this offer at all. A bigger creator can still claim it and gets the item for the highest level they reach.</p>
          {[1, 2, 3].map((t) => {
            const r = rows[t - 1];
            const hint = rateFor(rates, pkg, t)?.comp_cents;
            return (
              <div className={'biz-level' + (r.on ? ' on' : '')} key={t}>
                <label className="check row-check">
                  <input type="checkbox" checked={r.on} onChange={() => setRow(t - 1, { on: !r.on })} />
                  <span>{LEVEL_NAMES[t - 1]} followers</span>
                </label>
                {r.on && (
                  <div className="biz-level-fields">
                    <label className="field"><span>They get</span>
                      <input value={r.item} onChange={(e) => setRow(t - 1, { item: e.target.value })} maxLength={60} placeholder={['e.g. 2 tacos', 'e.g. Burrito and a drink', 'e.g. Burrito plate for two'][t - 1]} />
                    </label>
                    <label className="field biz-level-price"><span>Menu price</span>
                      <input value={r.price} onChange={(e) => setRow(t - 1, { price: e.target.value.replace(/[^0-9.]/g, '') })} inputMode="decimal" maxLength={6} placeholder={hint ? (hint / 100).toFixed(0) : '10'} aria-label={`Menu price in dollars for ${LEVEL_NAMES[t - 1]} followers`} />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
          <p className="small muted">The menu price is what staff take off the bill, and it is how your dashboard adds up what you’ve given. Not sure what to offer? The grey numbers are what similar posts have been valued at, in dollars. They are only a suggestion.</p>
        </fieldset>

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
        <p className="small muted">Creators don’t book a time or hold a spot. They walk in on the days above and claim the offer by scanning your QR code. A spot is used only when they scan.</p>

        <label className="field"><span>Notes for creators (optional)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={400} rows={3} placeholder="e.g. Try the birria tacos. Table for two max." />
          <span className="biz-counter">{notes.length}/400</span>
        </label>

        <div className="field">
          <span>How creators see this offer</span>
          <div className="card pad biz-preview-card">
            {tiers.length > 1 && (
              <div className="biz-chip-row" role="group" aria-label="Preview as a creator with this many followers">
                {tiers.map((t) => (
                  <button type="button" key={t} aria-pressed={shownTier === t} className={'chip' + (shownTier === t ? ' on' : '')} onClick={() => setPreviewTier(t)}>{LEVEL_NAMES[t - 1]}</button>
                ))}
              </div>
            )}
            {tiers.length === 0 ? (
              <p className="small muted">Tick at least one follower level to see the preview.</p>
            ) : business && (
              <CreatorsEyeCard business={business} chip={rows[shownTier - 1].item.trim() || 'What they get'}>
                <div className="card-meta">{pkgLabel} · {spotsLeft} spot{spotsLeft === 1 ? '' : 's'} left</div>
                <div className="card-meta">Walk in: {days.length ? DAY_NAMES.filter((_, i) => days.includes(i)).join(', ') : 'none picked'}</div>
                {notes.trim() && <div className="small biz-quote">“{notes.trim()}”</div>}
              </CreatorsEyeCard>
            )}
            <p className="small muted">Preview only. Each creator sees only what their own follower level gets. Bigger creators get the item for the highest level you ticked. The photo and name come from your <Link className="inline-link" to="/settings">business settings</Link>.</p>
          </div>
        </div>

        <div className="card table">
          <div className="tr"><span>Most food you could give away</span><strong>{spots} × {money(maxComp)} = {money(spots * maxComp)}</strong></div>
          <div className="tr"><span>What On the House costs you</span><strong>Nothing</strong></div>
        </div>
        <p className="small muted">Creators post within 48 hours. Restaurants don’t pay On the House. Creators pay a {CREATOR_PRICE} membership after a free first month. It isn’t being charged yet.</p>
        <ErrorNote msg={error} />
        <button className="btn dark" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'Publish offer'}</button>
      </form>
    </div>
  );
}
