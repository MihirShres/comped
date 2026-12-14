import { useState } from 'react';
import { Link } from 'react-router-dom';
import { STOCK } from '../lib';
import { Photo, Wordmark } from '../ui';
import { ExampleMenu, Pricing } from '../components/Pricing';

const STEPS = {
  creator: [
    ['Pick a spot', 'You only see offers you can claim.'],
    ['Walk in', 'No booking. Go on a day they allow.'],
    ['Scan and eat', 'Scan the QR code to claim it. You cover the tip.'],
    ['Post', 'Within 48 hours. Tag the spot.'],
  ],
  business: [
    ['Post an offer', 'Pick the post and the menu item it earns.'],
    ['Creators walk in', 'Up to the number of spots you set.'],
    ['They scan your QR code', 'Their phone shows what to take off the bill.'],
    ['That’s it', 'We check every post for you.'],
  ],
} as const;

const FAQ = [
  ['Does money change hands at the table?', 'No. Restaurants give food. Creators give posts.'],
  ['What does it cost?', 'Restaurants pay nothing. Creators pay $9.99 a month after a free first month. Billing isn’t set up yet, so nobody is charged today.'],
  ['What if a creator never posts?', 'They get a strike. Two strikes and they’re out.'],
  ['Do posts say the meal was free?', 'Yes. Every post includes #ad and #onthehouse.'],
  ['Can a restaurant ask for a good review?', 'No. The opinion is the creator’s own.'],
];

const RULES = [
  ['48 hrs', 'to post after the visit'],
  ['72 hrs', 'for On the House to check the post'],
  ['1 scan', 'to claim at the restaurant'],
  ['2 strikes', 'and a creator is out'],
  ['#ad', 'on every post'],
];

const Check = (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

// `me` is set when someone who is already signed in opens the app. They see this
// page first, with a button to carry on instead of the sign-up buttons.
export default function Landing({ me }: { me?: { name: string; onContinue: () => void; onSignOut: () => void } }) {
  const [who, setWho] = useState<'creator' | 'business'>('creator');
  const first = me?.name.trim().split(/\s+/)[0];
  return (
    <div className="page landing">
      <div className="lp-top">
        <Wordmark />
        {me
          ? <button className="btn small secondary" onClick={me.onContinue}>Continue</button>
          : <Link to="/join?mode=signin" className="btn small secondary">Sign in</Link>}
      </div>

      <section className="lp-hero">
        <div className="lp-hero-text">
        <p className="lp-eyebrow">Pilot in Tempe and Scottsdale, Arizona</p>
        <h1 className="lp-headline">The meal’s on the house. The post is on you.</h1>
        <p className="lead">Local restaurants give a free meal. Local creators post about it. Then the restaurant sees how many customers each post brought in.</p>
        <div className="lp-cta">
          {me ? (
            <>
              <button className="btn dark" onClick={me.onContinue}>{first ? `Continue as ${first}` : 'Continue'}</button>
              <button className="btn secondary" onClick={me.onSignOut}>Sign out</button>
            </>
          ) : (
            <>
              <Link to="/join?role=creator" className="btn dark">I’m a creator</Link>
              <Link to="/join?role=business" className="btn secondary">I own a restaurant</Link>
            </>
          )}
        </div>
        <div className="lp-links">
          <Link to="/for-restaurants" className="lp-link">For restaurants: see the pitch</Link>
          <Link to="/help" className="lp-link">Help</Link>
        </div>
        </div>
        <div className="hero-tiles" aria-hidden="true">
          <div style={{ background: '#D9CBB8', gridRow: 'span 2' }}><Photo src={STOCK.tacos} /></div>
          <div style={{ background: '#BFC8BC' }}><Photo src={STOCK.latte} /></div>
          <div style={{ background: '#C9B7A0' }}><Photo src={STOCK.pizza} /></div>
        </div>
      </section>

      <section className="lp-proof" aria-labelledby="lp-proof-title">
        <p className="lp-proof-kicker">Feed your feed</p>
        <h2 id="lp-proof-title">Free food. Real posts.</h2>
        <p>Creators eat, restaurants get seen.</p>
      </section>

      <h2 className="section-title">Who it’s for</h2>
      <div className="lp-aud-grid">
      <article className="card pad lp-aud">
        <span className="lp-aud-label">Creators</span>
        <h3>Eat free. Post about it.</h3>
        <ul className="lp-checks">
          <li>{Check}<span>See only offers you can claim</span></li>
          <li>{Check}<span>Post within 48 hours</span></li>
        </ul>
        {!me && <Link to="/join?role=creator" className="btn dark">Join as a creator</Link>}
      </article>
      <article className="card pad lp-aud alt">
        <span className="lp-aud-label">Restaurants</span>
        <h3>Pay in food. Get customers.</h3>
        <ul className="lp-checks">
          <li>{Check}<span>No cash. No haggling.</span></li>
          <li>{Check}<span>You pick the menu item. No fees.</span></li>
        </ul>
        {!me && <Link to="/join?role=business" className="btn dark">List your restaurant</Link>}
        <Link to="/for-restaurants" className="lp-link">See the pitch</Link>
      </article>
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

      <div className="lp-pair">
        <div className="lp-col">
          <h2 className="section-title">What a post earns</h2>
          <p className="lp-sub">The restaurant decides, by post type and follower count.</p>
          <ExampleMenu />
          <h2 className="section-title">What it costs</h2>
          <Pricing />
        </div>

      <div className="lp-col">
      <h2 className="section-title">The rules</h2>
      <dl className="lp-rules">
        {RULES.map(([figure, text]) => (
          <div className="lp-rule" key={figure}><dt>{figure}</dt><dd>{text}</dd></div>
        ))}
      </dl>
      <Link to="/rules" className="lp-link">Read all the rules</Link>
      </div>
      </div>

      <h2 className="section-title">Questions</h2>
      <div className="faq">
        {FAQ.map(([q, a]) => (
          <details key={q}><summary>{q}</summary><p>{a}</p></details>
        ))}
      </div>

      <section className="lp-join">
        {me ? (
          <>
            <h2>You’re signed in</h2>
            <p>Pick up where you left off.</p>
            <button className="btn dark" onClick={me.onContinue}>{first ? `Continue as ${first}` : 'Continue'}</button>
            <button className="link-btn center-text" onClick={me.onSignOut}>Sign out</button>
          </>
        ) : (
          <>
            <h2>Join the pilot</h2>
            <p>Tempe and Scottsdale. 18+.</p>
            <Link to="/join" className="btn dark">Create an account</Link>
            <Link to="/join?mode=signin" className="link-btn center-text">Already have an account? <strong>Sign in</strong></Link>
          </>
        )}
      </section>

      <footer className="lp-foot small muted">
        <Wordmark />
        <nav className="lp-foot-links" aria-label="Footer">
          <Link to="/for-restaurants">For restaurants</Link>
          <Link to="/help">Help</Link>
          <Link to="/rules">Rules</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
        </nav>
        <span>© 2026 On the House · Tempe, AZ</span>
      </footer>
    </div>
  );
}
