import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadRates, money, STOCK, stock, type RateRow } from '../lib';
import { Photo } from '../ui';

const STEPS = {
  creator: [
    ['Pick a spot', 'Browse open comps near you. Each one shows what you get and what you post.'],
    ['Book a time', 'Choose a visit time. You get a 6-digit code.'],
    ['Eat', 'Show the code at the table. The comp comes off your bill. You cover the tip.'],
    ['Post within 48 hours', 'Tag the restaurant, say the meal was free, and submit the link.'],
  ],
  business: [
    ['Post an offer', 'Pick a package, like one Reel plus three Stories. The rate card sets the comp, so there is no haggling.'],
    ['Creators book', 'Local creators claim a spot and a time. You see who is coming and their track record.'],
    ['Enter the code', 'Type their code and the bill. Take the comp off at your own register.'],
    ['Review the post', 'Approve it or ask for one fix. No post means a strike for the creator and no fee for you.'],
  ],
} as const;

const FAQ = [
  ['Does money change hands?', 'No. Restaurants give food, creators give posts. Comped never holds or moves money between you.'],
  ['What does it cost?', 'Nothing during the pilot. Fees are tracked so everyone can see what they would be, but nobody is charged.'],
  ['What if a creator eats and never posts?', 'They get a strike and a 30-day suspension. A second strike removes them. The restaurant owes no fee for that visit.'],
  ['Who decides how much a post is worth?', 'A fixed rate card: the package and the creator’s follower tier set the comp. Restaurants can add a bonus but can’t go under it.'],
  ['Do posts have to say the meal was free?', 'Yes. Every post starts with “Free meal from @restaurant #ad”. Creators confirm it before they can submit.'],
  ['Can a restaurant demand a good review?', 'No. They can ask for one fix if a requirement is missing. The opinion is the creator’s own.'],
];

export default function Landing() {
  const [who, setWho] = useState<'creator' | 'business'>('creator');
  const [rates, setRates] = useState<RateRow[]>([]);
  useEffect(() => { loadRates().then(setRates).catch(() => {}); }, []);
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());

  return (
    <div className="page landing">
      <div className="row-between">
        <div className="wordmark">comped</div>
        <Link to="/join?mode=signin" className="btn small secondary">Sign in</Link>
      </div>

      <div className="hero-tiles" aria-hidden="true">
        <div style={{ background: '#D9CBB8', gridRow: 'span 2' }}><Photo src={STOCK.tacos} /></div>
        <div style={{ background: '#BFC8BC' }}><Photo src={STOCK.latte} /></div>
        <div style={{ background: '#C9B7A0' }}><Photo src={STOCK.pizza} /></div>
      </div>

      <h1 className="display">Great food,<br />on the house.</h1>
      <p className="lead">Local restaurants comp a meal. Local creators post about it. Then the restaurant sees how many customers each post brought in.</p>
      <div className="stack">
        <Link to="/join?role=creator" className="btn dark">I’m a creator</Link>
        <Link to="/join?role=business" className="btn secondary">I own a restaurant</Link>
      </div>
      <p className="small muted center-text">Piloting in Tempe and Scottsdale, Arizona.</p>

      <div className="card pad proof">
        <div className="kicker">What makes Comped different</div>
        <strong>Proof of customers, not just posts.</strong>
        <p>Every creator has a follower code. When a follower shows it at the restaurant, it’s logged. Restaurants see the customers each creator sent, and creators build a record that gets them better offers.</p>
        <div className="proof-row" aria-hidden="true"><span>@miaeats</span><b>14 customers sent</b></div>
        <p className="small muted">Example of what a restaurant sees.</p>
      </div>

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

      {packages.length > 0 && (
        <>
          <h2 className="section-title">What a post is worth</h2>
          <p className="small muted">Food at menu price, by package and follower count. Same card for every restaurant.</p>
          <div className="card table rate-table">
            <div className="tr head"><span>Package</span><span>Under 5K</span><span>5K–10K</span><span>10K+</span></div>
            {packages.map(([key, label]) => (
              <div className="tr" key={key}>
                <span>{label}</span>
                {[1, 2, 3].map((t) => <strong key={t}>{money(rates.find((r) => r.package === key && r.tier === t)?.comp_cents)}</strong>)}
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">What keeps it fair</h2>
      <div className="stat-grid three">
        <div className="stat"><strong>48 hrs</strong><span>to post after the visit</span></div>
        <div className="stat"><strong>2 strikes</strong><span>and a creator is removed</span></div>
        <div className="stat"><strong>72 hrs</strong><span>for the restaurant to review</span></div>
      </div>

      <h2 className="section-title">Questions</h2>
      <div className="faq">
        {FAQ.map(([q, a]) => (
          <details key={q}><summary>{q}</summary><p>{a}</p></details>
        ))}
      </div>

      <div className="stack">
        <Link to="/join" className="btn dark">Create an account</Link>
        <Link to="/rules" className="link-btn center-text">Read all the rules</Link>
      </div>
      <footer className="foot small muted">
        <span>© 2026 Comped · Tempe, AZ</span>
        <span><Link to="/terms" className="inline-link">Terms</Link> · <Link to="/privacy" className="inline-link">Privacy</Link></span>
      </footer>
    </div>
  );
}
