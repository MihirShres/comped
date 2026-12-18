import { Link } from 'react-router-dom';
import { Header } from '../ui';

const UPDATED = 'December 14, 2026';

const SECTIONS = {
  terms: ['What Shake On It is', 'Who can use it', 'The deal each visit', 'Honest posts and disclosure', 'Content', 'Strikes and removal', 'Fees', 'Taxes', 'No guarantees', 'Changes'],
  privacy: ['What we collect', 'Linked Instagram and TikTok accounts', 'What others can see', 'How we use it', 'Where it lives', 'Your choices'],
};
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Plain-language pilot drafts. They need a lawyer's review before a public launch.
export default function Legal({ kind }: { kind: 'terms' | 'privacy' }) {
  return (
    <div className="page legal">
      <Header title={kind === 'terms' ? 'Terms of use' : 'Privacy'} back />
      <p className="small muted">Pilot draft, last updated {UPDATED}. Not yet reviewed by a lawyer.</p>
      <nav className="toc" aria-label="Contents">
        <div className="toc-title">On this page</div>
        <ol>
          {SECTIONS[kind].map((t) => <li key={t}><a href={'#' + slug(t)}>{t}</a></li>)}
        </ol>
      </nav>
      {kind === 'terms' ? (
        <>
          <h2 id="what-comped-is">What Shake On It is</h2>
          <p>Shake On It connects restaurants that want social posts with creators who want a free meal. Shake On It is not a party to the meal or the post. We don’t employ creators, and we don’t handle payments between you.</p>
          <h2 id="who-can-use-it">Who can use it</h2>
          <p>You must be 18 or older. Creators need a public Instagram or TikTok account they control. Restaurants must be signed up by an owner or someone the owner authorized.</p>
          <h2 id="the-deal-each-visit">The deal each visit</h2>
          <p>The restaurant chooses what each post earns and lists it on the offer. At the visit it takes that item off the bill, up to its menu price. The creator pays for anything else, plus alcohol and tip, and publishes the agreed posts within 48 hours. The full rules are on the <Link className="inline-link" to="/rules">rules page</Link> and are part of these terms.</p>
          <h2 id="honest-posts-and-disclosure">Honest posts and disclosure</h2>
          <p>Creators must clearly say the meal was free, as U.S. advertising rules require. Opinions are the creator’s own. Restaurants may not ask for a positive review. A creator with a linked Instagram or TikTok agrees that Shake On It finds the post for each visit, approves it, checks it stays up, and shows the restaurant that post’s view count.</p>
          <h2 id="content">Content</h2>
          <p>Creators own their posts. By posting through Shake On It, a creator lets the restaurant repost that content on its own social pages with credit. Paid ads need the creator’s separate agreement.</p>
          <h2 id="strikes-and-removal">Strikes and removal</h2>
          <p>A missed post is a strike. One strike suspends a creator for 30 days and a second removes them. We can pause or remove any account that breaks these terms or misstates its follower count.</p>
          <h2 id="fees">Fees</h2>
          <p>Restaurants don’t pay Shake On It. Creators pay a membership of $9.99 a month after a free first month. Billing hasn’t started, so nobody is charged today. We’ll give notice before it starts.</p>
          <h2 id="taxes">Taxes</h2>
          <p>A free meal in exchange for a post may be taxable income. Each side handles its own taxes.</p>
          <h2 id="no-guarantees">No guarantees</h2>
          <p>We don’t promise a post will bring customers, or that an offer will be available. Food allergies, service and safety are between the creator and the restaurant. Shake On It is provided as is, and to the extent the law allows, we aren’t liable for losses from visits or posts arranged through it.</p>
          <h2 id="changes">Changes</h2>
          <p>We may update these terms. If the change matters, we’ll tell you in the app first.</p>
        </>
      ) : (
        <>
          <h2 id="what-we-collect">What we collect</h2>
          <p>Your name, email and password (stored hashed by our sign-in provider). For creators: handle, platform, follower count, city and bio. For restaurants: business details and photos you upload. For visits: when the offer was claimed and used, the free item and its menu price, your post link, messages, ratings and reports.</p>
          <h2 id="linked-instagram-and-tiktok-accounts">Linked Instagram and TikTok accounts</h2>
          <p>If you link your Instagram or TikTok account, that platform tells us your username, account type, follower count, an account ID and the dates, views, likes and comments on your recent public posts, and gives us an access key that only lets us read this information again. We use it to confirm the account is yours, to set your follower tier, and to check that the activity on your posts fits your follower count. After a visit we also read your new posts and their captions to find the post for that visit, save its link, caption, post time and view count, and check that it is still up for 30 days. The restaurant the post is about can see that post’s view count. It does not see your other posts, your likes or comments, or anything else we read from your account. An account that fails that check is not linked and nothing from it is kept. We can’t post, message or change anything on your account, and we never see your Instagram or TikTok password. You can unlink any time on your profile, which deletes the access key and what we read. You can also remove Shake On It in your Instagram or TikTok settings.</p>
          <h2 id="what-others-can-see">What others can see</h2>
          <p>Signed-in users can see restaurant listings and creator profiles, including a creator’s rating, approved posts and strikes. Only the two sides of a visit can see its messages and details. If a creator’s account is linked, the restaurant can also see the view count of the post made about it. Your email is never shown to other users.</p>
          <h2 id="how-we-use-it">How we use it</h2>
          <p>To run visits, enforce the rules, show track records, and contact you about your account. We don’t sell your data and we don’t run ads.</p>
          <h2 id="where-it-lives">Where it lives</h2>
          <p>Data is stored with Supabase (database and sign-in) and the site is served by GitHub Pages. Messages you send through Feedback or “Report a problem” are emailed to the Shake On It team through FormSubmit, with your name, handle and email. Sample food photos load from Unsplash.</p>
          <h2 id="your-choices">Your choices</h2>
          <p>You can edit your profile any time. To delete your account and its data, use “Delete my account” on the Account page and we’ll remove it within 30 days.</p>
        </>
      )}
      <p className="small muted">Questions? Use Feedback, from the Account page.</p>
      <p className="small">
        {kind === 'terms'
          ? <>Also read the <Link className="inline-link" to="/privacy">privacy page</Link>, which covers what Shake On It stores and who can see it.</>
          : <>Also read the <Link className="inline-link" to="/terms">terms of use</Link>, which cover the rules each side agrees to.</>}
      </p>
    </div>
  );
}
