import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadRates, money, type RateRow } from '../lib';
import { Header } from '../ui';

export default function Rules() {
  const [rates, setRates] = useState<RateRow[]>([]);
  useEffect(() => { loadRates().then(setRates); }, []);
  const packages = Array.from(new Map(rates.map((r) => [r.package, r.label])).entries());

  return (
    <div className="page rules-page">
      <Header title="How Comped works" back />
      <p className="muted">These are pilot rules. They are a plain summary, not a legal contract.</p>

      <nav className="jump-nav" aria-label="On this page">
        <a href="#rate-card">Rate card</a>
        <a href="#creators">Creators</a>
        <a href="#restaurants">Restaurants</a>
      </nav>

      <h2 className="section-title" id="rate-card">The rate card</h2>
      {rates.length === 0 && <p className="small muted">The rate card is loading. If it doesn’t appear, check your connection and reload.</p>}
      {rates.length > 0 && (
        <>
          <p className="small muted">Food and non-alcoholic drinks at menu price. Tip is always on the creator. A TikTok is worth more than a Story because it stays up and reaches new people.</p>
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

      <h2 className="section-title" id="creators">For creators</h2>
      <ul className="rules">
        <li>You must be 18 or older with a public account. Your tier comes from your follower count and can be adjusted by Comped.</li>
        <li>The comp covers your bill up to the offer amount. Anything above it, alcohol and the tip are yours to pay.</li>
        <li>Post within 48 hours of your visit, tag the restaurant, and keep videos up for 30 days.</li>
        <li>Say the meal was free. Start the caption with "Free meal from @restaurant #ad", say or show it in the video, and put it on screen in each Story.</li>
        <li>Reviews are your honest opinion. Comped can ask for one fix if a requirement is missing, never for a nicer review.</li>
        <li>No reservation needed. Claiming an offer gives you a code that is good for 7 days; walk in on a day the restaurant allows. If you won’t use it, give the code up.</li>
        <li>A missed post is a strike. Letting two codes expire unused within 90 days is also a strike. One strike suspends you for 30 days; a second removes you.</li>
        <li>Until your first post is approved you can hold one open visit. You can visit the same restaurant once every 60 days.</li>
        <li>A free meal in exchange for a post may count as taxable income. Check with a tax professional.</li>
      </ul>

      <h2 className="section-title" id="restaurants">For restaurants</h2>
      <ul className="rules">
        <li>Pick a package and which creator tiers can claim it. The comp is set by the rate card; you can add a bonus but not go below it.</li>
        <li>At the table, enter the creator's code and the bill before tip. The comp comes off at your own register.</li>
        <li>You don't review posts. Comped checks each one, and it's approved automatically within 72 hours. Tell Comped if something looks wrong.</li>
        <li>Fee per approved collab: $10 for Stories, $20 for any package with a video. Nothing is owed if the creator doesn't post. During the pilot, fees are tracked but not charged.</li>
        <li>You may repost the content on your own social pages with credit. Using it in paid ads needs the creator's agreement.</li>
        <li>You may not ask for a positive review, and you must honor an active code on the days your offer allows.</li>
      </ul>

      <nav className="link-row small" aria-label="More information">
        <Link className="inline-link" to="/help">Help</Link>
        <Link className="inline-link" to="/terms">Terms of use</Link>
        <Link className="inline-link" to="/privacy">Privacy</Link>
      </nav>
    </div>
  );
}
