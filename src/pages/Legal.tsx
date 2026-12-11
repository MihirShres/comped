import { Link } from 'react-router-dom';
import { Header } from '../ui';

const UPDATED = 'December 10, 2026';

// Plain-language pilot drafts. They need a lawyer's review before a public launch.
export default function Legal({ kind }: { kind: 'terms' | 'privacy' }) {
  return (
    <div className="page legal">
      <Header title={kind === 'terms' ? 'Terms of use' : 'Privacy'} back />
      <p className="small muted">Pilot draft, last updated {UPDATED}. Not yet reviewed by a lawyer.</p>
      {kind === 'terms' ? (
        <>
          <h2>What Comped is</h2>
          <p>Comped connects restaurants that want social posts with creators who want a comped meal. Comped is not a party to the meal or the post. We don’t employ creators, and we don’t handle payments between you.</p>
          <h2>Who can use it</h2>
          <p>You must be 18 or older. Creators need a public Instagram or TikTok account they control. Restaurants must be signed up by an owner or someone the owner authorized.</p>
          <h2>The deal each visit</h2>
          <p>The restaurant takes up to the comp amount off the bill for food and non-alcoholic drinks. The creator pays anything above it, plus alcohol and tip, and publishes the agreed posts within 48 hours. The full rules are on the <Link className="inline-link" to="/rules">rules page</Link> and are part of these terms.</p>
          <h2>Honest posts and disclosure</h2>
          <p>Creators must clearly say the meal was free, as U.S. advertising rules require. Opinions are the creator’s own. Restaurants may not ask for a positive review.</p>
          <h2>Content</h2>
          <p>Creators own their posts. By posting through Comped, a creator lets the restaurant repost that content on its own social pages with credit. Paid ads need the creator’s separate agreement.</p>
          <h2>Strikes and removal</h2>
          <p>A no-show or a missed post is a strike. One strike suspends a creator for 30 days and a second removes them. We can pause or remove any account that breaks these terms or misstates its follower count.</p>
          <h2>Fees</h2>
          <p>Comped is free during the pilot. Fees shown in the app are tracked, not charged. We’ll give notice before any fee starts.</p>
          <h2>Taxes</h2>
          <p>A comped meal in exchange for a post may be taxable income. Each side handles its own taxes.</p>
          <h2>No guarantees</h2>
          <p>We don’t promise a post will bring customers, or that an offer will be available. Food allergies, service and safety are between the creator and the restaurant. Comped is provided as is, and to the extent the law allows, we aren’t liable for losses from visits or posts arranged through it.</p>
          <h2>Changes</h2>
          <p>We may update these terms. If the change matters, we’ll tell you in the app first.</p>
        </>
      ) : (
        <>
          <h2>What we collect</h2>
          <p>Your name, email and password (stored hashed by our sign-in provider). For creators: handle, platform, follower count, city and bio. For restaurants: business details and photos you upload. For visits: booking time, the bill amount the restaurant enters, your post link, messages, ratings and reports.</p>
          <h2>What others can see</h2>
          <p>Signed-in users can see restaurant listings and creator profiles, including a creator’s rating, approved posts, strikes and how many customers used their code. Only the two sides of a visit can see its messages, bill and code. Your email is never shown to other users.</p>
          <h2>How we use it</h2>
          <p>To run bookings, enforce the rules, show track records, and contact you about your account. We don’t sell your data and we don’t run ads.</p>
          <h2>Where it lives</h2>
          <p>Data is stored with Supabase (database and sign-in) and the site is served by GitHub Pages. Sample food photos load from Unsplash.</p>
          <h2>Follower codes</h2>
          <p>When a follower shows a creator’s code, the restaurant logs only that the code was used. We don’t collect anything about the follower.</p>
          <h2>Your choices</h2>
          <p>You can edit your profile any time. To delete your account and its data, use “Delete my account” on the Account page and we’ll remove it within 30 days.</p>
        </>
      )}
      <p className="small muted">Questions? Use “Contact Comped” on the Account page.</p>
    </div>
  );
}
