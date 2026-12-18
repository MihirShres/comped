import { Link } from 'react-router-dom';
import { Header } from '../ui';
import { ExampleMenu, Pricing } from '../components/Pricing';

export default function Rules() {
  return (
    <div className="page rules-page">
      <Header title="How Shake On It works" back />
      <p className="muted">These are pilot rules. They are a plain summary, not a legal contract.</p>

      <nav className="jump-nav" aria-label="On this page">
        <a href="#get">What you get</a>
        <a href="#price">Price</a>
        <a href="#creators">Creators</a>
        <a href="#restaurants">Restaurants</a>
      </nav>

      <h2 className="section-title" id="get">What a post earns</h2>
      <p className="small muted">The restaurant decides. For each offer it picks what the creator posts and, for each follower count, the menu item the creator gets. Creators see the offers set for their follower count or lower, and get the item for the highest level they reach. Offers that need more followers are left out.</p>
      <ExampleMenu />

      <h2 className="section-title" id="price">What Shake On It costs</h2>
      <Pricing />

      <h2 className="section-title" id="creators">For creators</h2>
      <ul className="rules">
        <li>You must be 18 or older with a public account. Your tier comes from your follower count and can be adjusted by Shake On It. You see offers set for your tier or lower. Offers that need more followers are left out.</li>
        <li>You need at least 1,000 followers to claim offers.</li>
        <li>Membership is $9.99 a month after a free first month. It isn’t being charged yet.</li>
        <li>The free meal is the item the restaurant listed for your follower count. It comes off your bill, up to its menu price. Anything else you order, alcohol and the tip are yours to pay.</li>
        <li>Post within 48 hours of your visit, tag the restaurant, and keep videos up for 30 days.</li>
        <li>Say the meal was free. Start the caption with "Free meal from @restaurant #ad #shakeonit", say or show it in the video, and put it on screen in each Story.</li>
        <li>Reviews are your honest opinion. Shake On It can ask for one fix if a requirement is missing, never for a nicer review.</li>
        <li>No reservation and no claiming ahead. Walk in on a day the restaurant allows, open its offer and scan its Shake On It QR code in the app when you order. That scan claims the offer, so only scan once you are there.</li>
        <li>A missed post is a strike. One strike suspends you for 30 days; a second removes you.</li>
        <li>Until your first post is approved you can hold one open visit. You can claim at the same restaurant once every 30 days. There is no monthly limit on free meals.</li>
        <li>A free meal in exchange for a post may count as taxable income. Check with a tax professional.</li>
      </ul>

      <h2 className="section-title" id="restaurants">For restaurants</h2>
      <ul className="rules">
        <li>For each offer, pick what the creator posts (a Story, a Reel, a TikTok, or a TikTok and a Story) and, for each follower count you want, the menu item they get and its menu price. Creators with fewer followers than your lowest level never see the offer. Bigger creators can claim it and get the item for the highest level you listed.</li>
        <li>Keep your Shake On It QR card where creators order. A creator scans it in the app and shows staff a live pass with the free item. Take that item off at your own register.</li>
        <li>You don't review posts. Shake On It checks each one. A creator with a linked account is approved as soon as the post is found, and other posts are approved within 72 hours. Tell Shake On It if something looks wrong.</li>
        <li>Restaurants don’t pay Shake On It. Your only cost is the food.</li>
        <li>You may repost the content on your own social pages with credit. Using it in paid ads needs the creator's agreement.</li>
        <li>You may not ask for a positive review, and you must honor a creator’s live pass on the days your offer allows.</li>
      </ul>

      <nav className="link-row small" aria-label="More information">
        <Link className="inline-link" to="/help">Help</Link>
        <Link className="inline-link" to="/terms">Terms of use</Link>
        <Link className="inline-link" to="/privacy">Privacy</Link>
      </nav>
    </div>
  );
}
