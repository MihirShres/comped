import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { Empty, Header } from '../ui';

const GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: 'Getting started',
    items: [
      ['What is On the House?', 'A pilot web app where restaurants give local creators a free meal in exchange for social posts. Restaurants then see how many customers each creator sent, using follower codes logged at the register.'],
      ['Where does On the House work?', 'Tempe and Scottsdale, Arizona, during the pilot.'],
      ['Who can join?', 'Anyone 18 or older. Creators need a public Instagram or TikTok account they control. Restaurants must be signed up by an owner or someone the owner authorized.'],
      ['Does it cost anything?', 'Restaurants pay nothing. Creators pay $9.99 a month after a free first month, and that is the only charge. Billing isn’t set up yet, so nobody is charged today.'],
      ['Does money change hands?', 'No. Restaurants give food and creators give posts. On the House never holds or moves money.'],
      ['Can I see the quick tour again?', 'Yes. Creators tap “Take the tour again” on Profile. Restaurants find it in Settings. It’s also on the Account page.'],
      ['Is there an app to download?', 'No. On the House is a website made for phones. You can add it to your home screen from your browser menu.'],
    ],
  },
  {
    title: 'For creators',
    items: [
      ['How much is a free meal worth?', 'Each restaurant decides. It lists a menu item for what you post and your follower tier: 1K to 5K, 5K to 10K, or 10K and up. For example, 2 tacos for a Story or a burrito for a TikTok. The offer page shows exactly what you get.'],
      ['What does the free meal cover?', 'The item the restaurant listed, up to its menu price. You pay for anything else you order, plus alcohol and the tip.'],
      ['Why don’t I see every offer?', 'You only see offers you can claim. If a restaurant opened an offer to 10K and up and you have 1K followers, it is left out of your list. Offers set for fewer followers than you have still show, with the item for the highest level you reach.'],
      ['How is my tier decided?', 'By follower count: tier 1 is 1K to 5K, tier 2 is 5K to 10K, tier 3 is 10K and up. You need at least 1,000 followers to claim offers. On the House can adjust your tier after checking your account.'],
      ['How do I get my free meal at the restaurant?', 'Claim the offer. Your claim is good for 7 days and you don’t need a reservation: walk in on a day the restaurant allows. When you order, open your visit in On the House, tap Scan to check in and scan the restaurant’s On the House QR code. Your phone then shows a pass with the item you get. Show it to your server and they take that item off the bill.'],
      ['Do I need to book a time?', 'No. Your claim is good for 7 days. If you won’t use it, give it up from the visit page so the spot reopens. Letting two claims expire unused within 90 days is a strike.'],
      ['What is my follower code?', 'A code you share with your followers. When a follower shows it at the restaurant, the restaurant logs it, and it counts as a customer you sent. Restaurants see that number on your track record.'],
    ],
  },
  {
    title: 'For restaurants',
    items: [
      ['How do I set up an offer?', 'Pick what the creator posts: a Story, a Reel, a TikTok, or a TikTok and a Story. Then, for each follower tier you want, type the menu item they get and its menu price. Creators below your lowest tier never see the offer. Bigger creators can claim it and get the item for the highest tier you listed.'],
      ['What do I do when the creator arrives?', 'Nothing in the app. The creator scans your On the House QR card when they order and their phone shows a green pass with a running clock and the item that is on the house. Take that item off the bill at your own register. The check-in shows up on your dashboard.'],
      ['What are the fees?', 'None for restaurants. You give the food and that is all. Creators pay a $9.99 a month membership after a free first month. It isn’t being charged yet.'],
      ['How do I see the customers a creator sent?', 'When a follower shows a creator’s code, log it in the app. Your results show the count for each creator.'],
      ['Can I choose who comes?', 'You choose which follower tiers can claim each offer, you can invite creators, and you can block a creator.'],
      ['Can I ask for a positive review?', 'No. The opinion is the creator’s own. On the House only checks that the requirements are met.'],
    ],
  },
  {
    title: 'Posts and disclosure',
    items: [
      ['When is the post due?', 'Within 48 hours of the visit.'],
      ['What has to be in the post?', 'The caption starts with “Free meal from @restaurant #ad #onthehouse”, and the restaurant is tagged. Say or show the disclosure in a video and put it on screen in each Story.'],
      ['Why do I have to say the meal was free?', 'U.S. advertising rules require a clear disclosure when you get something in exchange for a post. On the House requires it on every post.'],
      ['How does approval work?', 'On the House checks the post for the tag and disclosure. It is approved automatically within 72 hours. Restaurants don’t review posts.'],
      ['Can the restaurant reuse my post?', 'It can repost your content on its own social pages with credit. Using it in paid ads needs your agreement.'],
      ['Does On the House check my post automatically?', 'No. On the House does not connect to Instagram or TikTok. You paste the link and the restaurant reviews it.'],
    ],
  },
  {
    title: 'Strikes and disputes',
    items: [
      ['What causes a strike?', 'A visit where the post is missed, or letting two claims expire unused within 90 days.'],
      ['What happens after a strike?', 'One strike suspends a creator for 30 days. A second strike removes them.'],
      ['I got a strike and I think it’s wrong. What can I do?', 'Use “Report a problem” on that visit and explain what happened. On the House reviews reports by hand.'],
      ['I was asked for a change I don’t agree with.', 'A fix can only be for a missing requirement, never for a nicer review. If the request is about your opinion, report it on that visit.'],
      ['The creator never came in. What do I do?', 'Nothing. Their claim expires after 7 days and the spot reopens. A creator who lets two claims expire within 90 days gets a strike.'],
    ],
  },
  {
    title: 'Account and privacy',
    items: [
      ['How do I change my password?', 'Open Account and use “Change password”.'],
      ['How do I delete my account?', 'Open Account and use “Delete my account”. Deletion is done by hand and your account and data are removed within 30 days.'],
      ['What can other people see about me?', 'Signed-in users can see restaurant listings and creator profiles, including a creator’s rating, approved posts, strikes and customers sent. Only the two sides of a visit can see its messages and details. Your email is never shown to other users.'],
      ['Does On the House send email or push notifications?', 'On the House does not send automatic emails or push notifications. Updates show up in your inbox inside the app. A reply to a support message comes by email from a person.'],
      ['How do I contact On the House?', 'Sign in, open Account and use “Contact On the House”. For a problem with one visit, use “Report a problem” on that visit.'],
    ],
  },
];

export default function Help() {
  const { session } = useAuth();
  const [q, setQ] = useState('');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const groups = GROUPS.map((g) => ({
    title: g.title,
    items: g.items.filter(([question, answer]) => {
      const text = (question + ' ' + answer + ' ' + g.title).toLowerCase();
      return words.every((w) => text.includes(w));
    }),
  })).filter((g) => g.items.length > 0);
  const total = groups.reduce((s, g) => s + g.items.length, 0);

  return (
    <div className="page help-page">
      <Header title="Help" back="/" kicker="On the House" />
      <div className="search help-search">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <label className="sr-only" htmlFor="help-q">Search help</label>
        <input id="help-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions" autoComplete="off" />
      </div>
      <p className="small muted" role="status" aria-live="polite">
        {words.length === 0 ? `${total} questions in ${groups.length} topics.` : `${total} ${total === 1 ? 'question matches' : 'questions match'} “${q.trim()}”.`}
      </p>

      {total === 0 && (
        <Empty
          title="No matching questions"
          body="Try a shorter search, such as “strike” or “price”."
          action={<button type="button" className="btn small secondary" onClick={() => setQ('')}>Clear search</button>}
        />
      )}

      {groups.map((g) => (
        <section key={g.title} className="stack">
          <h2 className="help-group">{g.title}</h2>
          <div className="faq">
            {g.items.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      ))}

      <h2 className="section-title">Still stuck?</h2>
      {session ? (
        <Link to="/account" className="btn secondary">Contact On the House</Link>
      ) : (
        <>
          <p className="small muted">Contacting On the House needs an account.</p>
          <Link to="/join" className="btn secondary">Create an account or sign in</Link>
        </>
      )}
      <div className="link-row small">
        <Link className="inline-link" to="/rules">All the rules</Link>
        <Link className="inline-link" to="/terms">Terms</Link>
        <Link className="inline-link" to="/privacy">Privacy</Link>
      </div>
    </div>
  );
}
