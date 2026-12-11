import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, loadRates, money, type RateRow } from '../lib';
import { useAuth } from '../auth';
import { ErrorNote, Header } from '../ui';

// The published rate card, used only if the live one can't be loaded.
export const FALLBACK_RATES: RateRow[] = (
  [
    ['stories', '1 Instagram Story', [1000, 1200, 1500], 1000],
    ['video', '1 TikTok (30s+)', [2000, 2500, 3000], 2000],
    ['video_stories', '1 TikTok + 1 Story', [2500, 3200, 4000], 2000],
  ] as [string, string, number[], number][]
).flatMap(([pkg, label, comps, fee], i) => comps.map((comp_cents, t) => ({ package: pkg, label, tier: t + 1, comp_cents, fee_cents: fee, sort: i + 1 })));

export function useRates() {
  const [rates, setRates] = useState<RateRow[]>(FALLBACK_RATES);
  useEffect(() => {
    let live = true;
    loadRates().then((r) => { if (live && r.length) setRates(r); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return rates;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const looksLikePhone = (s: string) => /^[+\d][\d\s().-]*$/.test(s) && s.replace(/\D/g, '').length >= 7;

type LeadErrors = Partial<Record<'name' | 'business' | 'handle' | 'contact' | 'area' | 'note', string>>;

// "Leave your details" form. Saves one row in the leads table; nothing is emailed.
export function LeadForm({ kind }: { kind: 'restaurant' | 'creator' }) {
  const uid = useId();
  const [name, setName] = useState('');
  const [business, setBusiness] = useState('');
  const [handle, setHandle] = useState('');
  const [contact, setContact] = useState('');
  const [area, setArea] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<LeadErrors>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const restaurant = kind === 'restaurant';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFailed(null);
    const n = name.trim();
    const b = business.trim();
    const h = handle.trim().replace(/^@+/, '');
    const c = contact.trim();
    const a = area.trim();
    const extra = note.trim();
    const errs: LeadErrors = {};
    if (n.length < 2 || n.length > 80) errs.name = 'Enter your name, 2 to 80 characters.';
    if (restaurant && (b.length < 1 || b.length > 80)) errs.business = 'Enter the restaurant name, up to 80 characters.';
    if (!restaurant && !/^[A-Za-z0-9._]{1,30}$/.test(h)) errs.handle = 'Enter your handle using letters, numbers, dots or underscores.';
    if (c.length < 5 || c.length > 120) errs.contact = restaurant ? 'Enter an email or phone number.' : 'Enter your email.';
    else if (restaurant ? !(EMAIL.test(c) || looksLikePhone(c)) : !EMAIL.test(c)) errs.contact = restaurant ? 'That doesn’t look like an email or a phone number.' : 'That doesn’t look like an email address.';
    if (a.length < 1 || a.length > 60) errs.area = restaurant ? 'Enter your area, up to 60 characters.' : 'Enter your city, up to 60 characters.';
    if (extra.length > 400) errs.note = 'Keep the note under 400 characters.';
    setErrors(errs);
    if (Object.keys(errs).length) return setFailed('Some fields need fixing. See the note under each one.');
    setBusy(true);
    const { error } = await supabase.from('leads').insert({
      kind,
      name: n,
      business_name: restaurant ? b : '',
      contact: c,
      area: a,
      note: restaurant ? extra : 'Handle: @' + h,
    });
    setBusy(false);
    if (error) return setFailed('We couldn’t save your details. Check your connection and try again.');
    setDone(true);
  }

  if (done) {
    return (
      <div className="card pad lead-form" role="status">
        <div className="lead-done">
          <strong>Got it. Your details are saved.</strong>
          <p className="muted small">
            {restaurant
              ? 'Comped will get in touch using the contact you gave. You won’t get an automatic email.'
              : 'Comped will get in touch if it opens in your city. You won’t get an automatic email.'}
          </p>
        </div>
      </div>
    );
  }

  const err = (key: keyof LeadErrors) => errors[key] ? <span className="field-error" id={`${uid}-${key}`}>{errors[key]}</span> : null;
  const aria = (key: keyof LeadErrors) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `${uid}-${key}` : undefined });

  return (
    <form className="form card pad lead-form" onSubmit={submit} noValidate>
      <label className="field"><span>Your name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" {...aria('name')} />
        {err('name')}
      </label>
      {restaurant ? (
        <label className="field"><span>Restaurant name</span>
          <input value={business} onChange={(e) => setBusiness(e.target.value)} maxLength={80} autoComplete="organization" {...aria('business')} />
          {err('business')}
        </label>
      ) : (
        <label className="field"><span>Instagram or TikTok handle</span>
          <input value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={31} placeholder="@yourhandle" autoCapitalize="none" autoCorrect="off" {...aria('handle')} />
          {err('handle')}
        </label>
      )}
      <label className="field"><span>{restaurant ? 'Email or phone' : 'Email'}</span>
        <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} type={restaurant ? 'text' : 'email'} inputMode={restaurant ? 'text' : 'email'} autoComplete={restaurant ? 'off' : 'email'} autoCapitalize="none" {...aria('contact')} />
        {err('contact')}
      </label>
      <label className="field"><span>{restaurant ? 'Area' : 'City'}</span>
        <input value={area} onChange={(e) => setArea(e.target.value)} maxLength={60} placeholder={restaurant ? 'For example, downtown Tempe' : 'For example, Mesa, AZ'} {...aria('area')} />
        {err('area')}
      </label>
      {restaurant && (
        <label className="field"><span>Note <span className="field-hint">(optional)</span></span>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} {...aria('note')} />
          {err('note')}
        </label>
      )}
      <ErrorNote msg={failed} />
      <button className="btn secondary" disabled={busy}>{busy ? 'Sending…' : 'Send my details'}</button>
      <p className="small muted">Only Comped sees this. It is used to contact you about the pilot and nothing else.</p>
    </form>
  );
}

const STEPS = [
  ['Post an offer', 'Pick a package, such as one TikTok or one Instagram Story, and which creator tiers can claim it. The rate card sets the comp amount.'],
  ['A creator claims it', 'They get a code that is good for 7 days and walk in on a day you allow. No reservation to manage. You see their follower count, rating, past posts and strikes first.'],
  ['Enter their code at the table', 'Type the creator’s 6-digit code and the bill before tip. You take the comp off at your own register.'],
  ['Count customers', 'Nothing to approve: Comped checks every post. When a follower shows the creator’s code, you log it, and your results page counts the customers each creator sent.'],
];

const PROTECTIONS = [
  ['48-hour deadline', 'The creator must post within 48 hours of the visit.'],
  ['Strikes', 'A missed post is a strike, and so is letting two codes expire unused within 90 days. One strike suspends the creator for 30 days. A second removes them.'],
  ['Comped checks posts', 'Comped checks every post for the tag and the disclosure. You never have to review anything.'],
  ['You choose the tiers', 'Each offer is open only to the follower tiers you pick.'],
  ['Block a creator', 'A blocked creator can’t book your offers again.'],
  ['A monthly budget you set', 'You set a monthly comp budget for your restaurant.'],
];

const FAQ = [
  ['Does Comped take payment or handle the bill?', 'No. Comped never holds or moves money. You take the comp off the bill at your own register.'],
  ['What exactly does the comp cover?', 'Food and non-alcoholic drinks at menu price, up to the comp amount. The creator pays anything above it, plus alcohol and the tip.'],
  ['Will a post bring in customers?', 'Comped can’t promise that. What it does is count: each creator has a follower code, and every time a follower shows it you log it. You see the number per creator and decide if it was worth it.'],
  ['Can I ask for a positive review?', 'No. The opinion is the creator’s own. Comped only checks that the requirements are met, such as the tag and the disclosure.'],
  ['Do posts say the meal was free?', 'Yes. Every caption starts with “Free meal from @restaurant #ad”, and creators confirm it before they can submit.'],
  ['Do I have to review posts?', 'No. Comped checks every post, and posts are approved automatically. If something looks wrong, tap “Something wrong? Tell Comped” on the post.'],
  ['What if the creator never comes in?', 'Nothing for you to do. The code expires after 7 days, the spot reopens, and you owe nothing. A creator who lets two codes expire within 90 days gets a strike.'],
  ['Can I use the content?', 'You can repost it on your own social pages with credit. Using it in paid ads needs the creator’s agreement.'],
  ['Where is Comped available?', 'Tempe and Scottsdale, Arizona, during the pilot.'],
];

const num = (s: string) => { const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : 0; };

function Calculator() {
  const rates = useRates();
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());
  const [pkg, setPkg] = useState('');
  const [tier, setTier] = useState(1);
  const [count, setCount] = useState('4');
  const [pct, setPct] = useState('30');
  const [ticket, setTicket] = useState('25');

  const chosen = packages.some(([k]) => k === pkg) ? pkg : packages[0]?.[0] ?? '';
  const row = rates.find((r) => r.package === chosen && r.tier === tier);
  const n = Math.min(Math.floor(num(count)), 200);
  const share = Math.min(num(pct), 100) / 100;
  const ticketCents = Math.round(num(ticket) * 100);
  const menu = (row?.comp_cents ?? 0) * n;
  const food = Math.round(menu * share);
  const fees = (row?.fee_cents ?? 0) * n;
  const margin = ticketCents * (1 - share);
  const need = (cost: number) => (margin > 0 ? String(Math.ceil(cost / margin)) : 'n/a');

  return (
    <div className="card pad calc">
      <label className="field"><span>Package</span>
        <select value={chosen} onChange={(e) => setPkg(e.target.value)}>
          {packages.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </label>
      <fieldset className="fieldset">
        <legend>Creator tier (followers)</legend>
        <div className="segmented three tall" role="radiogroup" aria-label="Creator tier by followers">
          {[[1, 'Under 5K'], [2, '5K–10K'], [3, '10K+']].map(([t, label]) => (
            <button type="button" key={t} role="radio" aria-checked={tier === t} className={tier === t ? 'on' : ''} onClick={() => setTier(t as number)}>{label}</button>
          ))}
        </div>
      </fieldset>
      <div className="calc-grid">
        <label className="field"><span>Creators per month</span>
          <input type="number" inputMode="numeric" min={0} max={200} step={1} value={count} onChange={(e) => setCount(e.target.value)} />
        </label>
        <label className="field"><span>Your food cost, % of menu price</span>
          <input type="number" inputMode="decimal" min={0} max={100} step={1} value={pct} onChange={(e) => setPct(e.target.value)} />
        </label>
        <label className="field"><span>Your average ticket, $</span>
          <input type="number" inputMode="decimal" min={0} step={1} value={ticket} onChange={(e) => setTicket(e.target.value)} />
        </label>
      </div>
      <div className="calc-out table" role="status" aria-live="polite">
        <div className="tr"><span>Menu value comped per month</span><strong>{money(menu)}</strong></div>
        <div className="tr"><span>Estimated actual food cost</span><strong>{money(food)}</strong></div>
        <div className="tr"><span>Tracked fees (not charged in the pilot)</span><strong>{money(fees)}</strong></div>
        <div className="tr total"><span>Customers needed to break even</span><strong>{need(food)}</strong></div>
        <div className="tr"><span>Same, if fees were charged</span><strong>{need(food + fees)}</strong></div>
      </div>
      <p className="small muted">
        This is an estimate from your own inputs, not a prediction. It assumes every creator uses the full comp and that each new customer
        spends your average ticket at the same food cost. Break even means the margin from those customers covers the food you gave away.
        It leaves out labor and other costs. Comped does not promise customers.
      </p>
    </div>
  );
}

export default function ForRestaurants() {
  const { session } = useAuth();
  const rates = useRates();
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());

  return (
    <div className="page info-page">
      <Header title="See how many customers a free meal brings in" back="/" kicker="Comped for restaurants" />
      <p className="info-lead">
        You comp a meal for a local creator. They post about it within 48 hours. When their followers come in and show the creator’s code,
        you log it, so you can count the customers each post sent.
      </p>
      {!session && <Link to="/join?role=business" className="btn dark">Sign up your restaurant</Link>}
      <p className="small muted">A pilot in Tempe and Scottsdale, Arizona. Free while the pilot runs.</p>

      <h2 className="section-title" id="how">How it works</h2>
      <ol className="how">
        {STEPS.map(([title, body], i) => (
          <li key={title}>
            <span className="how-n" aria-hidden="true">{i + 1}</span>
            <div><strong>{title}</strong><p>{body}</p></div>
          </li>
        ))}
      </ol>

      <h2 className="section-title" id="cost">What it costs</h2>
      <ul className="info-list">
        <li><strong>Free during the pilot.</strong> You are not charged anything by Comped.</li>
        <li><strong>Fees are tracked, not charged.</strong> The app records $10 per approved post for a Stories package and $20 per approved post for any package with a video, so you can see what fees would be.</li>
        <li><strong>Nothing owed when a creator doesn’t post.</strong> No approved post, no fee.</li>
        <li><strong>Your real cost is the food.</strong> The comp is set by the rate card below, at menu price. A TikTok is worth more than a Story because it stays up and reaches new people.</li>
      </ul>
      <div className="card table rate-table">
        <div className="tr head"><span>Package</span><span>Under 5K</span><span>5K–10K</span><span>10K+</span></div>
        {packages.map(([key, label]) => (
          <div className="tr" key={key}>
            <span>{label}</span>
            {[1, 2, 3].map((t) => <strong key={t}>{money(rates.find((r) => r.package === key && r.tier === t)?.comp_cents)}</strong>)}
          </div>
        ))}
      </div>
      <p className="small muted">Comp per visit by the creator’s follower count. You can add a bonus but not go below the card.</p>

      <h2 className="section-title" id="protections">What protects you</h2>
      <ul className="info-list">
        {PROTECTIONS.map(([title, body]) => <li key={title}><strong>{title}.</strong> {body}</li>)}
      </ul>

      <h2 className="section-title" id="calculator">Cost calculator</h2>
      <p className="small muted">An estimate from your own numbers. Change any input to see the math.</p>
      <Calculator />

      <h2 className="section-title" id="questions">Questions from owners</h2>
      <div className="faq">
        {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </div>

      {session ? (
        <Link to="/" className="btn dark">Back to Comped</Link>
      ) : (
        <Link to="/join?role=business" className="btn dark">Sign up your restaurant</Link>
      )}

      <h2 className="section-title" id="details">Not ready to sign up? Leave your details</h2>
      <p className="small muted">Comped will contact you. There is no automatic email and no obligation.</p>
      <LeadForm kind="restaurant" />

      <div className="link-row small">
        <Link className="inline-link" to="/rules">All the rules</Link>
        <Link className="inline-link" to="/help">Help</Link>
        <Link className="inline-link" to="/terms">Terms</Link>
        <Link className="inline-link" to="/privacy">Privacy</Link>
      </div>
    </div>
  );
}
