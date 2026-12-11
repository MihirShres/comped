import { Link } from 'react-router-dom';
import { money } from '../lib';
import { useAuth } from '../auth';
import { Header } from '../ui';
import { LeadForm, useRates } from './ForRestaurants';

const OWE = [
  ['The post', 'Publish the package you claimed, such as 1 Story or 1 TikTok, and tag the restaurant. Keep videos up for 30 days.'],
  ['The disclosure', 'Start the caption with “Free meal from @restaurant #ad”. Say or show it in a video and put it on screen in each Story.'],
  ['On time', 'Post within 48 hours of your visit and submit the link in Comped.'],
  ['Your honest opinion', 'Nobody can ask you for a nicer review. Comped can ask for one fix if a requirement is missing.'],
];

const FAQ = [
  ['Do I get paid?', 'No. You get a comped meal, not money. Comped never holds or moves money.'],
  ['What does the comp cover?', 'Food and non-alcoholic drinks at menu price, up to the comp amount. You pay anything above it, plus alcohol and the tip.'],
  ['How is my tier set?', 'By your follower count: tier 1 is under 5K, tier 2 is 5K to 10K, tier 3 is 10K and up. Comped can adjust it after checking your account.'],
  ['Do I have to book a time?', 'No. Claiming an offer gives you a code that is good for 7 days. Walk in on a day the restaurant allows. If you won’t use it, give the code up and nothing happens. Letting two codes expire within 90 days is a strike.'],
  ['What happens if I miss the 48-hour deadline?', 'A missed post is a strike. One strike suspends you for 30 days. A second removes you.'],
  ['How many visits can I book?', 'Until your first post is approved you can hold one open visit. You can visit the same restaurant once every 60 days.'],
  ['Does Comped post for me or connect to my account?', 'No. You post on Instagram or TikTok yourself and paste the link into Comped.'],
  ['Is a free meal taxable?', 'A free meal in exchange for a post may count as taxable income. Check with a tax professional.'],
];

export default function ForCreators() {
  const { session } = useAuth();
  const rates = useRates();
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());

  return (
    <div className="page info-page">
      <Header title="A free meal for an honest post" back="/" kicker="Comped for creators" />
      <p className="info-lead">
        Local restaurants comp your meal. You post about it within 48 hours and say it was free. The rate card sets what each post is worth, so there is nothing to negotiate.
      </p>
      {!session && <Link to="/join?role=creator" className="btn dark">Join as a creator</Link>}
      <p className="small muted">A pilot in Tempe and Scottsdale, Arizona.</p>

      <h2 className="section-title" id="get">What you get, by tier</h2>
      <p className="small muted">Comp per visit, by package and your follower count. Food and non-alcoholic drinks at menu price. A TikTok is worth more than a Story because it stays up and reaches new people.</p>
      <div className="card table rate-table">
        <div className="tr head"><span>Package</span><span>Under 5K</span><span>5K–10K</span><span>10K+</span></div>
        {packages.map(([key, label]) => (
          <div className="tr" key={key}>
            <span>{label}</span>
            {[1, 2, 3].map((t) => <strong key={t}>{money(rates.find((r) => r.package === key && r.tier === t)?.comp_cents)}</strong>)}
          </div>
        ))}
      </div>
      <p className="small muted">A restaurant can add a bonus on top. Anything above the comp, alcohol and the tip are yours to pay.</p>

      <h2 className="section-title" id="owe">What you owe</h2>
      <ul className="info-list">
        {OWE.map(([title, body]) => <li key={title}><strong>{title}.</strong> {body}</li>)}
      </ul>

      <h2 className="section-title" id="record">How your track record gets you invited</h2>
      <ul className="info-list">
        <li><strong>Your follower code.</strong> You get a code to share with followers. When one of them shows it at the restaurant, the restaurant logs it and it counts as a customer you sent.</li>
        <li><strong>Your track record.</strong> Restaurants see your rating, your approved posts, your strikes and how many customers used your code.</li>
        <li><strong>Invites.</strong> Restaurants can invite creators to an offer. A record of posts on time and customers sent gives them a reason to pick you.</li>
      </ul>
      <div className="card pad proof">
        <div className="proof-row" aria-hidden="true"><span>@miaeats</span><b>14 customers sent</b></div>
        <p className="small muted">Example of what a restaurant sees. Not a real account.</p>
      </div>

      <h2 className="section-title" id="who">Who it’s for</h2>
      <ul className="info-list">
        <li>You are 18 or older.</li>
        <li>You have a public Instagram or TikTok account that you control.</li>
        <li>You can visit restaurants in Tempe or Scottsdale, Arizona. Those are the only areas for now.</li>
      </ul>

      <h2 className="section-title" id="questions">Questions from creators</h2>
      <div className="faq">
        {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </div>

      {session ? (
        <Link to="/" className="btn dark">Back to Comped</Link>
      ) : (
        <Link to="/join?role=creator" className="btn dark">Join as a creator</Link>
      )}

      <h2 className="section-title" id="details">Not in Tempe or Scottsdale? Tell us where you are</h2>
      <p className="small muted">This helps Comped decide where to open next. There is no automatic email.</p>
      <LeadForm kind="creator" />

      <div className="link-row small">
        <Link className="inline-link" to="/rules">All the rules</Link>
        <Link className="inline-link" to="/help">Help</Link>
        <Link className="inline-link" to="/terms">Terms</Link>
        <Link className="inline-link" to="/privacy">Privacy</Link>
      </div>
    </div>
  );
}
