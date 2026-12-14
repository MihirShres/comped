import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { supabase, money, DAY_LABELS, errMsg, loadRates, rateFor, LEVEL_NAMES, CREATOR_PRICE, type Offer, type RateRow, type Reward } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Spinner } from '../../ui';
import { CreatorsEyeCard } from '../../components/business/shared';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// One plain line per post type, keyed by package id. A type not listed here still shows, without a line.
const WHY: Record<string, string> = {
  stories: 'Quick and gone in 24 hours. Good for a slow weekday.',
  reel: 'A video that stays on their profile. Good for a new dish.',
  video: 'Reaches people who don’t follow them yet.',
  video_stories: 'A video plus a Story. The most attention.',
};

interface Row { on: boolean; item: string; price: string }
const sameRows = (rows: Row[]) => rows.every((r) => r.on && r.item.trim() === rows[0].item.trim() && r.price === rows[0].price);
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
  const [step, setStep] = useState(id ? 1 : 0);
  const [byLevel, setByLevel] = useState(false);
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
      setByLevel(!sameRows(rowsFrom(o)));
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
      setByLevel(!sameRows(rowsFrom(o)));
      setSpots(o.spots_total);
      setDays(o.visit_days);
      setNotes(o.notes ?? '');
      setVisitNote(o.visit_note ?? '');
      setCopied(!from.startsWith('example'));
    });
  }, [from, business]);

  const toggle = (list: number[], v: number) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v].sort());

  const setRow = (i: number, patch: Partial<Row>) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  // In the simple view one item goes to every level. The database still stores it per level.
  const used = (): Row[] => (byLevel ? rows : rows.map(() => ({ ...rows[0], on: true })));

  function check(upTo: number): string | null {
    if (upTo >= 1) {
      const list = used();
      for (let i = 0; i < 3; i++) {
        const r = list[i];
        if (!r.on) continue;
        const who = byLevel ? ` for ${LEVEL_NAMES[i]} followers` : '';
        if (r.item.trim().length < 2) return byLevel ? `Say what a creator with ${LEVEL_NAMES[i]} followers gets, or untick that level.` : 'Type the menu item the creator gets.';
        const c = cents(r.price);
        if (!Number.isFinite(c) || c < 300 || c > 20000) return `Type the menu price${who}, between $3 and $200.`;
      }
      if (!list.some((r) => r.on)) return 'Tick at least one follower level.';
    }
    if (upTo >= 2 && days.length === 0) return 'Pick at least one day.';
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = check(step);
    setError(problem);
    if (problem) return;
    if (step < 3) { setStep(step + 1); window.scrollTo(0, 0); return; }
    if (!business) return;
    const rewards: Record<string, Reward> = {};
    used().forEach((r, i) => { if (r.on) rewards[String(i + 1)] = { item: r.item.trim(), cents: cents(r.price) }; });
    setBusy(true);
    const fields = { rewards, spots_total: spots, visit_days: days, notes: notes.trim(), visit_note: visitNote.trim() };
    const { error } = id
      ? await supabase.from('offers').update(fields).eq('id', id)
      : await supabase.from('offers').insert({ ...fields, business_id: business.id, package: pkg, comp_cents: 1500, deliverables: 'Set by post type' });
    setBusy(false);
    if (error) return setError(errMsg(error));
    nav('/offers');
  }

  const title = id ? 'Edit offer' : 'New offer';
  if (!rates) return <div className="page"><Header title={title} back="/offers" /><Spinner /></div>;
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());
  const list = used();
  const tiers = [1, 2, 3].filter((t) => list[t - 1].on);
  const values = list.map((r) => (r.on && Number.isFinite(cents(r.price)) ? cents(r.price) : 0));
  const maxComp = Math.max(...values, 0);
  const pkgLabel = packages.find(([k]) => k === pkg)?.[1] ?? '';
  const shownTier = tiers.includes(previewTier) ? previewTier : tiers[0] ?? 1;
  const spotsLeft = Math.max(0, spots - claimed);
  const first = id ? 1 : 0;
  const total = 4 - first;
  const back = () => { setError(null); if (step > first) setStep(step - 1); else nav('/offers'); };
  const dayText = days.length === 7 ? 'Every day' : DAY_NAMES.filter((_, i) => days.includes(i)).join(', ') || 'None';

  return (
    <div className="page biz-wiz">
      <div className="biz-wiz-top">
        <button type="button" className="link-btn back" onClick={back}>{step > first ? 'Back' : 'Cancel'}</button>
        <span className="biz-wiz-count">{title} · step {step - first + 1} of {total}</span>
      </div>
      <div className="biz-dots" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i <= step - first ? 'on' : ''} />)}</div>
      {copied && step === first && <p className="note" role="status">Copied from another offer. Nothing is published until the last step.</p>}

      <form className="form biz-wiz-form" onSubmit={submit} noValidate>
        {step === 0 && (
          <>
            <h1 className="biz-wiz-q">What should the creator post?</h1>
            <div className="biz-choices" role="radiogroup" aria-label="Post type">
              {packages.map(([k, l]) => (
                <button type="button" key={k} role="radio" aria-checked={pkg === k} className={'biz-choice' + (pkg === k ? ' on' : '')} onClick={() => setPkg(k)}>
                  <strong>{l}</strong>
                  {WHY[k] && <span>{WHY[k]}</span>}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 className="biz-wiz-q">What do they get?</h1>
            {id && <p className="small muted">For {pkgLabel}. Changes apply to new claims only.</p>}
            {!byLevel ? (
              <>
                <label className="field"><span>Menu item</span>
                  <input className="biz-big-input" value={rows[0].item} onChange={(e) => setRow(0, { item: e.target.value })} maxLength={60} placeholder="e.g. 2 tacos and a drink" />
                </label>
                <label className="field"><span>Its menu price</span>
                  <span className="biz-money">
                    <span aria-hidden="true">$</span>
                    <input value={rows[0].price} onChange={(e) => setRow(0, { price: e.target.value.replace(/[^0-9.]/g, '') })} inputMode="decimal" maxLength={6} placeholder={((rateFor(rates, pkg, 1)?.comp_cents ?? 1000) / 100).toFixed(0)} />
                  </span>
                </label>
                <p className="small muted">Staff take this much off the bill. Any creator with 1,000 or more followers can claim it.</p>
                <button type="button" className="link-btn" onClick={() => { setRows((cur) => cur.map(() => ({ ...cur[0], on: true }))); setByLevel(true); }}>Give bigger creators more</button>
              </>
            ) : (
              <fieldset className="field biz-levels">
                <legend className="sr-only">What each follower level gets</legend>
                <p className="small muted">Untick a level to hide the offer from smaller creators. A bigger creator gets the item for the highest level they reach.</p>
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
                <button type="button" className="link-btn" onClick={() => setByLevel(false)}>Give everyone the same thing</button>
              </fieldset>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="biz-wiz-q">How many creators, and which days?</h1>
            <div className="field">
              <span>Creators who can claim it</span>
              <div className="stepper">
                <button type="button" aria-label="Fewer creators" onClick={() => setSpots((s) => Math.max(1, claimed, s - 1))}>−</button>
                <strong aria-live="polite">{spots}</strong>
                <button type="button" aria-label="More creators" onClick={() => setSpots((s) => Math.min(100, s + 1))}>+</button>
              </div>
            </div>
            <div className="field">
              <span>Days they can walk in</span>
              <div className="day-picker">
                {DAY_LABELS.map((d, i) => (
                  <button type="button" key={i} aria-pressed={days.includes(i)} aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]} className={days.includes(i) ? 'on' : ''} onClick={() => setDays((cur) => toggle(cur, i))}>{d}</button>
                ))}
              </div>
            </div>
            <p className="small muted">No bookings. Creators walk in on these days and claim it by scanning your QR code. A spot is used only when they scan.</p>
            <details className="biz-fold plain" open={!!(notes || visitNote) || undefined}>
              <summary>Add a note for creators (optional)</summary>
              <div className="biz-fold-body">
                <label className="field"><span>Times to avoid</span>
                  <input value={visitNote} onChange={(e) => setVisitNote(e.target.value)} maxLength={160} placeholder="e.g. Not Fri or Sat after 6pm" />
                </label>
                <label className="field"><span>Anything else</span>
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={400} rows={3} placeholder="e.g. Film the tacos coming off the grill." />
                  <span className="biz-counter">{notes.length}/400</span>
                </label>
              </div>
            </details>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="biz-wiz-q">Look it over</h1>
            <div className="card table">
              <div className="tr"><span>They post</span><strong>{pkgLabel}</strong></div>
              {byLevel
                ? tiers.map((t) => <div className="tr" key={t}><span>{LEVEL_NAMES[t - 1]} get</span><strong>{list[t - 1].item.trim()} · {money(values[t - 1])}</strong></div>)
                : <div className="tr"><span>They get</span><strong>{list[0].item.trim()} · {money(values[0])}</strong></div>}
              <div className="tr"><span>Creators</span><strong>{spots}</strong></div>
              <div className="tr"><span>Days</span><strong>{dayText}</strong></div>
              <div className="tr"><span>Most food you could give</span><strong>{money(spots * maxComp)}</strong></div>
              <div className="tr"><span>Cost to you</span><strong>Just the food</strong></div>
            </div>
            <details className="biz-fold plain">
              <summary>See it the way a creator does</summary>
              <div className="biz-fold-body">
                {byLevel && tiers.length > 1 && (
                  <div className="biz-chip-row" role="group" aria-label="Preview as a creator with this many followers">
                    {tiers.map((t) => (
                      <button type="button" key={t} aria-pressed={shownTier === t} className={'chip' + (shownTier === t ? ' on' : '')} onClick={() => setPreviewTier(t)}>{LEVEL_NAMES[t - 1]}</button>
                    ))}
                  </div>
                )}
                {business && (
                  <CreatorsEyeCard business={business} chip={list[shownTier - 1].item.trim() || 'What they get'}>
                    <div className="card-meta">{pkgLabel} · {spotsLeft} spot{spotsLeft === 1 ? '' : 's'} left</div>
                    <div className="card-meta">Walk in: {dayText}</div>
                    {notes.trim() && <div className="small biz-quote">“{notes.trim()}”</div>}
                  </CreatorsEyeCard>
                )}
                <p className="small muted">The photo and name come from <Link className="inline-link" to="/settings">Settings</Link>.</p>
              </div>
            </details>
            <p className="small muted">Creators post within 48 hours of eating. Restaurants don’t pay On the House. Creators pay a {CREATOR_PRICE} membership after a free first month, which isn’t being charged yet.</p>
          </>
        )}

        <ErrorNote msg={error} />
        <button className="btn brand-btn" disabled={busy}>{busy ? 'Saving…' : step < 3 ? 'Next' : id ? 'Save changes' : 'Publish offer'}</button>
      </form>
    </div>
  );
}
