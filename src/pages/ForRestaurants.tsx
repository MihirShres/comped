import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, money } from '../lib';
import { useAuth } from '../auth';
import { ErrorNote, Header } from '../ui';
import { ExampleMenu } from '../components/Pricing';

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
              ? 'On the House will get in touch using the contact you gave. You won’t get an automatic email.'
              : 'On the House will get in touch if it opens in your city. You won’t get an automatic email.'}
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
      <p className="small muted">Only On the House sees this. It is used to contact you about the pilot and nothing else.</p>
    </form>
  );
}

const STEPS = [
  ['Post an offer', 'Pick what the creator posts, such as one TikTok or one Instagram Story. Then say what each follower count gets, such as 2 tacos for 1K to 5K and a burrito plate for 10K and up. You decide what a post is worth.'],
  ['A creator walks in', 'They pick your offer in the app at your restaurant, on a day you allow. No reservations or holds to manage. Each offer has the number of spots you set, and a spot is only used when a creator scans in.'],
  ['They scan your QR card', 'The creator scans your On the House QR card in the app when they order. Their phone shows a live pass with the item that is on the house. You take that item off at your own register. Nothing to type.'],
  ['Count customers', 'Nothing to approve: On the House checks every post. When a follower shows the creator’s code, you log it, and your results page counts the customers each creator sent.'],
];

const PROTECTIONS = [
  ['48-hour deadline', 'The creator must post within 48 hours of the visit.'],
  ['Strikes', 'A missed post is a strike. One strike suspends the creator for 30 days. A second removes them.'],
  ['On the House checks posts', 'On the House checks every post for the tag and the disclosure. You never have to review anything.'],
  ['You choose the follower counts', 'Every creator has at least 1,000 followers. Each offer is hidden from creators with fewer followers than the lowest level you pick.'],
  ['Block a creator', 'A blocked creator can’t claim your offers again.'],
  ['A monthly budget you set', 'You set a monthly budget for free meals for your restaurant.'],
];

const FAQ = [
  ['Does On the House take payment or handle the bill?', 'No. On the House never holds or moves money. You take the free item off the bill at your own register.'],
  ['What exactly does the free meal cover?', 'The menu item you listed for that creator’s follower count, up to its menu price. The creator pays for anything else, plus alcohol and the tip.'],
  ['Will a post bring in customers?', 'On the House can’t promise that. What it does is count: each creator has a follower code, and every time a follower shows it you log it. You see the number per creator and decide if it was worth it.'],
  ['Can I ask for a positive review?', 'No. The opinion is the creator’s own. On the House only checks that the requirements are met, such as the tag and the disclosure.'],
  ['Do posts say the meal was free?', 'Yes. Every caption starts with “Free meal from @restaurant #ad #onthehouse”, and creators confirm it before they can submit.'],
  ['Do I have to review posts?', 'No. On the House checks every post, and posts are approved automatically. If something looks wrong, tap “Something wrong? Tell On the House” on the post.'],
  ['Can someone without the app scan the code and get a free meal?', 'No. The QR code only works inside the app, for a signed-in creator with at least 1,000 followers, once every 30 days at your restaurant, and only while your offer has spots left. Anyone else who scans it gets a page that says it is for creators. Staff give the free item only when they see the live pass.'],
  ['Can I use the content?', 'You can repost it on your own social pages with credit. Using it in paid ads needs the creator’s agreement.'],
  ['Where is On the House available?', 'Tempe and Scottsdale, Arizona, during the pilot.'],
];

const num = (s: string) => { const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : 0; };

function Calculator() {
  const [price, setPrice] = useState('12');
  const [count, setCount] = useState('4');
  const [pct, setPct] = useState('30');
  const [ticket, setTicket] = useState('25');

  const n = Math.min(Math.floor(num(count)), 200);
  const share = Math.min(num(pct), 100) / 100;
  const ticketCents = Math.round(num(ticket) * 100);
  const menu = Math.round(num(price) * 100) * n;
  const food = Math.round(menu * share);
  const margin = ticketCents * (1 - share);
  const need = (cost: number) => (margin > 0 ? String(Math.ceil(cost / margin)) : 'n/a');

  return (
    <div className="card pad calc">
      <div className="calc-grid">
        <label className="field"><span>Menu price of what you give, $</span>
          <input type="number" inputMode="decimal" min={0} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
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
        <div className="tr"><span>Menu value given per month</span><strong>{money(menu)}</strong></div>
        <div className="tr"><span>Estimated actual food cost</span><strong>{money(food)}</strong></div>
        <div className="tr"><span>Paid to On the House</span><strong>$0</strong></div>
        <div className="tr total"><span>Customers needed to break even</span><strong>{need(food)}</strong></div>
      </div>
      <p className="small muted">
        This is an estimate from your own inputs, not a prediction. It assumes each new customer
        spends your average ticket at the same food cost. Break even means the margin from those customers covers the food you gave away.
        It leaves out labor and other costs. On the House does not promise customers.
      </p>
    </div>
  );
}

export default function ForRestaurants() {
  const { session } = useAuth();

  return (
    <div className="page info-page">
      <Header title="See how many customers a free meal brings in" back="/" kicker="On the House for restaurants" />
      <p className="info-lead">
        You give a local creator a free meal. They post about it within 48 hours. When their followers come in and show the creator’s code,
        you log it, so you can count the customers each post sent.
      </p>
      {!session && <Link to="/join?role=business" className="btn dark">Sign up your restaurant</Link>}
      <p className="small muted">A pilot in Tempe and Scottsdale, Arizona. Free for restaurants.</p>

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
        <li><strong>Nothing to On the House.</strong> Restaurants don’t pay. There is no fee per post and no cut of the meal.</li>
        <li><strong>Your real cost is the food.</strong> You choose the menu item each post earns, so you set the cost.</li>
        <li><strong>Creators pay for membership.</strong> It is $9.99 a month after a free first month. Billing isn’t set up yet, so nobody is charged today.</li>
      </ul>
      <h3 className="section-title">What an offer can look like</h3>
      <ExampleMenu />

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
        <Link to="/" className="btn dark">Back to On the House</Link>
      ) : (
        <Link to="/join?role=business" className="btn dark">Sign up your restaurant</Link>
      )}

      <h2 className="section-title" id="details">Not ready to sign up? Leave your details</h2>
      <p className="small muted">On the House will contact you. There is no automatic email and no obligation.</p>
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
