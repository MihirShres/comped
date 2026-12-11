import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadRates, money, STOCK, stock, type RateRow } from '../lib';
import { Photo, Skeleton } from '../ui';

const STEPS = {
  creator: [
    ['Pick a spot', 'Browse open comps near you. Each one shows what you get and what you post.'],
    ['Claim it', 'You get a 6-character code that is good for 7 days. No reservation.'],
    ['Eat', 'Show the code at the table. The comp comes off your bill. You cover the tip.'],
    ['Post within 48 hours', 'Tag the restaurant, say the meal was free, and submit the link.'],
  ],
  business: [
    ['Post an offer', 'Pick a package, like one TikTok or one Instagram Story. The rate card sets the comp, so there is no haggling.'],
    ['Creators book', 'Local creators claim a spot and a time. You see who is coming and their track record.'],
    ['Enter the code', 'Type their code and the bill. Take the comp off at your own register.'],
    ['Nothing to approve', 'Comped checks every post. No post means a strike for the creator and no fee for you.'],
  ],
} as const;

const FAQ = [
  ['Does money change hands?', 'No. Restaurants give food, creators give posts. Comped never holds or moves money between you.'],
  ['What does it cost?', 'Nothing during the pilot. Fees are tracked so everyone can see what they would be, but nobody is charged.'],
  ['What if a creator eats and never posts?', 'They get a strike and a 30-day suspension. A second strike removes them. The restaurant owes no fee for that visit.'],
  ['Who decides how much a post is worth?', 'A fixed rate card: the package and the creator’s follower tier set the comp. Restaurants can add a bonus but can’t go under it.'],
  ['Do posts have to say the meal was free?', 'Yes. Every post starts with “Free meal from @restaurant #ad”. Creators confirm it before they can submit.'],
  ['Can a restaurant demand a good review?', 'No. Comped only checks the requirements, like the tag. The opinion is the creator’s own.'],
];

// Made-up rows for the example results panel. Not real accounts or numbers.
const EXAMPLE = [
  { handle: 'miaeats', posted: '1 TikTok + 1 Story', n: 14 },
  { handle: 'asu.eats', posted: '1 TikTok', n: 9 },
  { handle: 'phxbites', posted: '1 Story', n: 4 },
];
const EXAMPLE_TOTAL = EXAMPLE.reduce((sum, r) => sum + r.n, 0);
const EXAMPLE_MAX = Math.max(...EXAMPLE.map((r) => r.n));

const RULES = [
  ['48 hrs', 'Creators post within 48 hours of the visit, or it counts as a missed post.'],
  ['72 hrs', 'Comped checks every post. It is approved automatically within 72 hours. Restaurants never have to review.'],
  ['2 strikes', 'A missed post is a strike and a 30-day suspension. A second strike removes the creator.'],
  ['#ad', 'Every caption starts with “Free meal from @restaurant #ad”, so followers know the meal was free.'],
  ['7 days', 'A code lasts 7 days. Creators walk in when it suits them, or give the code up so the spot reopens.'],
];

const Check = (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

export default function Landing() {
  const [who, setWho] = useState<'creator' | 'business'>('creator');
  const [rates, setRates] = useState<RateRow[]>([]);
  const [ratesReady, setRatesReady] = useState(false);
  useEffect(() => { loadRates().then(setRates).catch(() => {}).finally(() => setRatesReady(true)); }, []);
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());
  const comps = rates.map((r) => r.comp_cents);
  const compRange = comps.length ? `${money(Math.min(...comps))} to ${money(Math.max(...comps))}` : null;

  return (
    <div className="page landing">
      <div className="lp-top">
        <div className="wordmark">comped</div>
        <Link to="/join?mode=signin" className="btn small secondary">Sign in</Link>
      </div>

      <section className="lp-hero">
        <p className="lp-eyebrow">Pilot in Tempe and Scottsdale, Arizona</p>
        <h1 className="lp-headline">Great food,<br />on the house.</h1>
        <p className="lead">Local restaurants comp a meal. Local creators post about it. Then the restaurant sees how many customers each post brought in.</p>
        <div className="lp-cta">
          <Link to="/join?role=creator" className="btn dark">I’m a creator</Link>
          <Link to="/join?role=business" className="btn secondary">I own a restaurant</Link>
        </div>
        <div className="lp-links">
          <Link to="/for-restaurants" className="lp-link">For restaurants: see the pitch</Link>
          <Link to="/help" className="lp-link">Help</Link>
        </div>
        <div className="hero-tiles" aria-hidden="true">
          <div style={{ background: '#D9CBB8', gridRow: 'span 2' }}><Photo src={STOCK.tacos} /></div>
          <div style={{ background: '#BFC8BC' }}><Photo src={STOCK.latte} /></div>
          <div style={{ background: '#C9B7A0' }}><Photo src={STOCK.pizza} /></div>
        </div>
      </section>

      <section className="lp-proof" aria-labelledby="lp-proof-title">
        <p className="lp-proof-kicker">What makes Comped different</p>
        <h2 id="lp-proof-title">Proof of customers, not just posts.</h2>
        <p>Every creator has a follower code. When a follower shows it at the restaurant, that visit is logged to the creator who sent them.</p>
        <ol className="lp-flow">
          <li>A creator posts about the meal and shares their code.</li>
          <li>A follower comes in and shows the code at the register.</li>
          <li>The restaurant enters it, and it counts for that creator.</li>
        </ol>

        <figure className="lp-example">
          <figcaption><span>Customers by creator</span><span className="lp-tag">Example</span></figcaption>
          <div className="lp-ex-total"><strong>{EXAMPLE_TOTAL}</strong><span>customers from codes this month</span></div>
          <ul className="lp-ex-rows">
            {EXAMPLE.map((r) => (
              <li className="lp-ex-row" key={r.handle}>
                <span className="lp-ex-av" aria-hidden="true">{r.handle[0]!.toUpperCase()}</span>
                <div>
                  <div className="lp-ex-name">@{r.handle}</div>
                  <div className="lp-ex-meta">{r.posted}</div>
                  <div className="lp-ex-bar" aria-hidden="true"><i style={{ width: Math.round((r.n / EXAMPLE_MAX) * 100) + '%' }} /></div>
                </div>
                <div className="lp-ex-n">{r.n}<small>customers</small></div>
              </li>
            ))}
          </ul>
          <div className="lp-ex-code"><b>MIAEATS42</b><span>A follower code, as shown at the register.</span></div>
        </figure>
        <p className="lp-fine">Example only. The names, code and numbers are made up to show what a restaurant sees on its results screen.</p>

        <ul className="lp-outcomes">
          <li><strong>Restaurants</strong>see which creators bring people through the door.</li>
          <li><strong>Creators</strong>build a record that restaurants can check before they invite.</li>
        </ul>
      </section>

      <h2 className="section-title">Who it’s for</h2>
      <article className="card pad lp-aud">
        <span className="lp-aud-label">For creators</span>
        <h3>Eat at local spots. Post about it.</h3>
        <ul className="lp-checks">
          <li>{Check}<span>{compRange ? `Comps from ${compRange} a visit, set by the package and your follower count.` : 'The comp is set by the package and your follower count, not by negotiation.'}</span></li>
          <li>{Check}<span>Claim an offer, walk in within 7 days, show your code at the table, post within 48 hours.</span></li>
          <li>{Check}<span>Every customer your code brings in goes on your record.</span></li>
        </ul>
        <Link to="/join?role=creator" className="btn dark">Join as a creator</Link>
      </article>
      <article className="card pad lp-aud alt">
        <span className="lp-aud-label">For restaurants</span>
        <h3>Pay in food. See who walks in.</h3>
        <ul className="lp-checks">
          <li>{Check}<span>You comp a meal at menu price. No cash goes to creators.</span></li>
          <li>{Check}<span>A fixed rate card sets every comp, so nobody haggles.</span></li>
          <li>{Check}<span>Follower codes entered at your register show customers per creator.</span></li>
          <li>{Check}<span>Free during the pilot. Fees are tracked, not charged.</span></li>
        </ul>
        <Link to="/join?role=business" className="btn dark">List your restaurant</Link>
        <Link to="/for-restaurants" className="lp-link">See the pitch for restaurants</Link>
      </article>

      <h2 className="section-title">How it works</h2>
      <div className="segmented" role="radiogroup" aria-label="Show steps for">
        <button type="button" role="radio" aria-checked={who === 'creator'} className={who === 'creator' ? 'on' : ''} onClick={() => setWho('creator')}>For creators</button>
        <button type="button" role="radio" aria-checked={who === 'business'} className={who === 'business' ? 'on' : ''} onClick={() => setWho('business')}>For restaurants</button>
      </div>
      <ol className="how">
        {STEPS[who].map(([title, body], i) => (
          <li key={title}>
            <span className="how-n" aria-hidden="true">{i + 1}</span>
            <div><strong>{title}</strong><p>{body}</p></div>
          </li>
        ))}
      </ol>

      <div className="wide-photo" aria-hidden="true"><Photo src={stock('photo-1729394405518-eaf2a0203aa7')} /></div>

      {(!ratesReady || packages.length > 0) && (
        <>
          <h2 className="section-title">What a post is worth</h2>
          <p className="small muted">Food at menu price, by package and follower count. Same card for every restaurant. A TikTok is worth more than a Story because it stays up and reaches new people.</p>
          {packages.length > 0 ? (
            <>
              <div className="card table rate-table">
                <div className="tr head"><span>Package</span><span>Under 5K</span><span>5K–10K</span><span>10K+</span></div>
                {packages.map(([key, label]) => (
                  <div className="tr" key={key}>
                    <span>{label}</span>
                    {[1, 2, 3].map((t) => <strong key={t}>{money(rates.find((r) => r.package === key && r.tier === t)?.comp_cents)}</strong>)}
                  </div>
                ))}
              </div>
              <p className="small muted">The comp covers food and non-alcoholic drinks up to that amount. The creator pays anything over it, plus alcohol and tip.</p>
            </>
          ) : (
            <Skeleton rows={4} card label="Loading the rate card" />
          )}
        </>
      )}

      <h2 className="section-title">What keeps it fair</h2>
      <dl className="lp-rules">
        {RULES.map(([figure, text]) => (
          <div className="lp-rule" key={figure}><dt>{figure}</dt><dd>{text}</dd></div>
        ))}
      </dl>
      <Link to="/rules" className="lp-link">Read all the rules</Link>

      <h2 className="section-title">Questions</h2>
      <div className="faq">
        {FAQ.map(([q, a]) => (
          <details key={q}><summary>{q}</summary><p>{a}</p></details>
        ))}
      </div>

      <section className="lp-join">
        <h2>Join the pilot</h2>
        <p>Tempe and Scottsdale, Arizona. For people 18 and older.</p>
        <Link to="/join" className="btn dark">Create an account</Link>
        <Link to="/join?mode=signin" className="link-btn center-text">Already have an account? <strong>Sign in</strong></Link>
      </section>

      <footer className="lp-foot small muted">
        <div className="wordmark">comped</div>
        <nav className="lp-foot-links" aria-label="Footer">
          <Link to="/for-restaurants">For restaurants</Link>
          <Link to="/help">Help</Link>
          <Link to="/rules">Rules</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
        </nav>
        <span>© 2026 Comped · Tempe, AZ</span>
      </footer>
    </div>
  );
}
