import { Link } from 'react-router-dom';
import { Header } from '../../ui';

const SECTIONS = [
  { id: 'approved', label: 'Getting approved' },
  { id: 'disclosure', label: 'Disclosure' },
  { id: 'comp', label: 'What the free meal covers' },
  { id: 'etiquette', label: 'At the restaurant' },
  { id: 'strikes', label: 'Strikes' },
  { id: 'codes', label: 'Follower codes' },
];

function Tick({ ok }: { ok: boolean }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {ok ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />}
    </svg>
  );
}

// Static help for creators. Every rule here matches the rules page; the examples are made up.
export default function Guide() {
  return (
    <div className="page cr-guide">
      <Header title="Creator guide" back kicker="About a 3 minute read" />
      <p className="lead">How to book, eat, post and get approved without a fix.</p>

      <nav className="cr-toc" aria-label="On this page">
        {SECTIONS.map((s) => <a key={s.id} href={'#' + s.id} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ block: 'start' }); }}>{s.label}</a>)}
      </nav>

      <section id="approved" className="cr-guide-sec">
        <h2 className="section-title">Posts that pass first time</h2>
        <ol className="cr-numbered">
          <li><strong>Post what the offer lists.</strong> If it says 1 Reel and 3 Stories, post all four.</li>
          <li><strong>Film at the table.</strong> Get the food up close, the room, and one clip of you eating. It is hard to go back for footage.</li>
          <li><strong>Keep Reels and TikToks 15 to 60 seconds.</strong> Film upright. Use natural light if you can sit near a window.</li>
          <li><strong>Name the restaurant and what you ordered.</strong> Say it out loud or put it on screen, and tag their account.</li>
          <li><strong>Open the caption with the disclosure line.</strong> Copy it from your visit page so the handle is right.</li>
          <li><strong>Submit the link to the post itself.</strong> An https link to the Reel, TikTok or post, not to your profile. Make sure your account is public so the restaurant can open it.</li>
          <li><strong>Post inside 48 hours.</strong> The clock starts when you scan the restaurant’s QR code to check in. Your visit page shows the time left.</li>
          <li><strong>Leave it up for 30 days.</strong></li>
        </ol>
        <p className="note">On the House checks every post for the tag and disclosure. It's approved automatically within 72 hours.</p>
      </section>

      <section id="disclosure" className="cr-guide-sec">
        <h2 className="section-title">The disclosure rule</h2>
        <p className="body-text">Your followers have to be able to tell the meal was free before they read anything else. Three things, every time:</p>
        <ul className="cr-checklist">
          <li><Tick ok /><span>The caption starts with “Free meal from @restaurant #ad #onthehouse”.</span></li>
          <li><Tick ok /><span>The video says or shows that the meal was free.</span></li>
          <li><Tick ok /><span>Each Story has the disclosure on screen and tags the restaurant.</span></li>
        </ul>
        <div className="cr-examples">
          <div className="cr-example good">
            <div className="cr-example-head"><Tick ok /> Example that passes</div>
            <p>“Free meal from @saguarotaqueria #ad #onthehouse. The birria tacos are the order here.”</p>
          </div>
          <div className="cr-example good">
            <div className="cr-example-head"><Tick ok /> Example Story that passes</div>
            <p>A clip of the food with “Free meal #ad #onthehouse” as on-screen text and @saguarotaqueria tagged.</p>
          </div>
          <div className="cr-example bad">
            <div className="cr-example-head"><Tick ok={false} /> Example that gets sent back</div>
            <p>“Best tacos in Tempe. Thanks @saguarotaqueria for having me. #tacos #foodie #ad”</p>
            <p className="small">The disclosure is at the end, and “thanks for having me” doesn’t say the meal was free.</p>
          </div>
          <div className="cr-example bad">
            <div className="cr-example-head"><Tick ok={false} /> Example that gets sent back</div>
            <p>“#sp #collab Tried the new spot on Mill Ave”</p>
            <p className="small">Short tags like #sp or #collab aren’t clear. Use the full line.</p>
          </div>
        </div>
        <p className="small muted">Saguaro Taqueria is a made-up restaurant used for these examples.</p>
      </section>

      <section id="comp" className="cr-guide-sec">
        <h2 className="section-title">What the free meal covers</h2>
        <div className="card table">
          <div className="tr"><span>Covered</span><strong>The item the restaurant listed for you, up to its menu price</strong></div>
          <div className="tr"><span>You pay</span><strong>Anything else you order, alcohol, and the tip</strong></div>
          <div className="tr"><span>Who decides</span><strong>The restaurant, by what you post and your follower count</strong></div>
        </div>
        <p className="body-text">The free item comes off your bill at the restaurant. It isn’t cash, and what you don’t use doesn’t carry over. Bring a card for the rest.</p>
        <p className="small muted"><Link className="inline-link" to="/rules">See all the rules</Link></p>
      </section>

      <section id="etiquette" className="cr-guide-sec">
        <h2 className="section-title">At the restaurant</h2>
        <ul className="rules">
          <li>Arrive at the time you booked. If you are running late, message the restaurant from your visit page.</li>
          <li>Scan the restaurant’s On the House QR code and show your server the pass when you order, not when the bill comes.</li>
          <li>Tip on the full bill, not on what is left after the free item comes off.</li>
          <li>Ask before filming staff or other guests, and keep lights and tripods out of the way.</li>
          <li>Tell them about allergies before you order. You can also message ahead.</li>
          <li>If something goes wrong with the food or service, tell the restaurant in messages first. You can report a problem to On the House from the visit page.</li>
        </ul>
      </section>

      <section id="strikes" className="cr-guide-sec">
        <h2 className="section-title">What earns a strike</h2>
        <div className="card table">
          <div className="tr"><span>Two expired claims</span><strong>You let two claims run out unused within 90 days</strong></div>
          <div className="tr"><span>Missed post</span><strong>No post submitted before the deadline</strong></div>
        </div>
        <div className="card table">
          <div className="tr"><span>1 strike</span><strong>Suspended for 30 days</strong></div>
          <div className="tr"><span>2 strikes</span><strong>Account removed</strong></div>
        </div>
        <p className="body-text">Not going to use a claim? Give it up from the visit page any time before it expires. That is not a strike, and the spot goes to another creator. You never need a reservation: a claim is good for 7 days on the days the restaurant allows.</p>
        <p className="small muted">Your strikes and their reasons are listed on your <Link className="inline-link" to="/profile">profile</Link>.</p>
      </section>

      <section id="codes" className="cr-guide-sec">
        <h2 className="section-title">How follower codes build your track record</h2>
        <ol className="cr-numbered">
          <li><strong>You have one code.</strong> It is on your profile and stays the same for every restaurant.</li>
          <li><strong>Share it once a post is approved.</strong> Tell followers to show the code at that restaurant. Some restaurants add a perk for followers who do, shown on the offer page.</li>
          <li><strong>The restaurant logs it at the register.</strong> Each time counts as one customer sent.</li>
          <li><strong>The count shows on your profile.</strong> Restaurants see “Customers sent” when you claim an offer and when they choose who to invite.</li>
        </ol>
        <p className="note">On the House only counts codes a restaurant logs. Views, likes and follower growth aren’t tracked.</p>
      </section>

      <Link className="btn dark" to="/">Browse offers</Link>
      <Link className="link-btn center-text" to="/account">Still stuck? Contact On the House</Link>
    </div>
  );
}
