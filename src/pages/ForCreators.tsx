import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { Header } from '../ui';
import { LeadForm } from './ForRestaurants';
import { ExampleMenu, Pricing } from '../components/Pricing';

const OWE = [
  ['The post', 'Publish what the offer asked for, such as 1 Story or 1 TikTok, and tag the restaurant. Keep videos up for 30 days.'],
  ['The disclosure', 'Start the caption with “Free meal from @restaurant #ad #shakeonit”. Say or show it in a video and put it on screen in each Story.'],
  ['On time', 'Post within 48 hours of your visit. With a linked account Shake On It finds the post. Otherwise submit the link.'],
  ['Your honest opinion', 'Nobody can ask you for a nicer review. Shake On It can ask for one fix if a requirement is missing.'],
];

const FAQ = [
  ['Do I get paid?', 'No. You get a free meal, not money.'],
  ['What does Shake On It cost?', '$9.99 a month for creators after a free first month, and that is the only charge. Billing isn’t set up yet, so nobody is charged today.'],
  ['Why can’t I see some offers?', 'Restaurants choose how many followers each offer needs. You see the ones set for your follower count or lower, and the rest are left out.'],
  ['What does the free meal cover?', 'The menu item the restaurant listed for your follower count, up to its menu price. You pay for anything else, plus alcohol and the tip.'],
  ['How is my tier set?', 'By your follower count: tier 1 is 1K to 5K, tier 2 is 5K to 10K, tier 3 is 10K and up. Shake On It can adjust it after checking your account.'],
  ['Do I have to book a time?', 'No. Walk in on a day the restaurant allows, open its offer in the app and scan its Shake On It QR code when you order. That one scan claims the offer and checks you in.'],
  ['What happens if I miss the 48-hour deadline?', 'A missed post is a strike. One strike suspends you for 30 days. A second removes you.'],
  ['How many free meals can I get?', 'Until your first post is approved you can have one open visit. You can claim at the same restaurant once every 30 days. There is no monthly limit on free meals.'],
  ['Does Shake On It post for me or connect to my account?', 'It never posts for you. You post on Instagram or TikTok yourself. Linking your account lets Shake On It read your handle, follower count, your recent posts and their views and likes, so it can find your post after a visit and check it stays up.'],
  ['Is a free meal taxable?', 'A free meal in exchange for a post may count as taxable income. Check with a tax professional.'],
];

export default function ForCreators() {
  const { session } = useAuth();

  return (
    <div className="page info-page">
      <Header title="A free meal for an honest post" back="/" kicker="Shake On It for creators" />
      <p className="info-lead">
        Local restaurants give you a free meal. You post about it within 48 hours and say it was free. Each restaurant lists what a post earns, so there is nothing to negotiate.
      </p>
      {!session && <Link to="/join?role=creator" className="btn dark">Join as a creator</Link>}
      <p className="small muted">A pilot in Tempe and Scottsdale, Arizona.</p>

      <h2 className="section-title" id="get">What you get</h2>
      <p className="small muted">Each restaurant picks a menu item for each post type and follower count. You see the offers set for your follower count or lower, with the exact item you get.</p>
      <ExampleMenu />

      <h2 className="section-title" id="price">What it costs</h2>
      <Pricing />

      <h2 className="section-title" id="owe">What you owe</h2>
      <ul className="info-list">
        {OWE.map(([title, body]) => <li key={title}><strong>{title}.</strong> {body}</li>)}
      </ul>

      <h2 className="section-title" id="record">How your track record gets you invited</h2>
      <ul className="info-list">
        <li><strong>Your track record.</strong> Restaurants see your rating, your approved posts and your strikes.</li>
        <li><strong>Invites.</strong> Restaurants can invite creators to an offer. A record of posts on time and good ratings gives them a reason to pick you.</li>
      </ul>
      <h2 className="section-title" id="who">Who it’s for</h2>
      <ul className="info-list">
        <li>You are 18 or older.</li>
        <li>You have a public Instagram or TikTok account that you control, with at least 1,000 followers.</li>
        <li>You can visit restaurants in Tempe or Scottsdale, Arizona. Those are the only areas for now.</li>
      </ul>

      <h2 className="section-title" id="questions">Questions from creators</h2>
      <div className="faq">
        {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </div>

      {session ? (
        <Link to="/" className="btn dark">Back to Shake On It</Link>
      ) : (
        <Link to="/join?role=creator" className="btn dark">Join as a creator</Link>
      )}

      <h2 className="section-title" id="details">Not in Tempe or Scottsdale? Tell us where you are</h2>
      <p className="small muted">This helps Shake On It decide where to open next. There is no automatic email.</p>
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
