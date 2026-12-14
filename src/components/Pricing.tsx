import { CREATOR_PRICE, LEVEL_NAMES } from '../lib';

// A made-up example of what one restaurant might list. Each restaurant writes its own.
const EXAMPLE: [string, string[]][] = [
  ['1 Instagram Story', ['2 tacos', '3 tacos', '3 tacos and a drink']],
  ['1 Instagram Reel', ['Burrito', 'Burrito and a drink', 'Burrito plate for two']],
  ['1 TikTok', ['Burrito', 'Burrito and a drink', 'Burrito plate for two']],
];

export function ExampleMenu() {
  return (
    <>
      <div className="card table rate-table example-menu">
        <div className="tr head"><span>They post</span>{LEVEL_NAMES.map((l) => <span key={l}>{l}</span>)}</div>
        {EXAMPLE.map(([label, items]) => (
          <div className="tr" key={label}>
            <span>{label}</span>
            {items.map((item, i) => <strong key={i}>{item}</strong>)}
          </div>
        ))}
      </div>
      <p className="small muted">An example from a made-up taco shop. Each restaurant picks its own items for each follower count and post type.</p>
    </>
  );
}

export function Pricing() {
  return (
    <>
      <div className="card table">
        <div className="tr"><span>Creators</span><strong>{CREATOR_PRICE}, first month free</strong></div>
        <div className="tr"><span>Restaurants</span><strong>Free</strong></div>
      </div>
      <p className="small muted">That is the whole price list. No monthly limit on free meals, no fee per post and no cut of the meal. Billing isn’t set up yet, so nobody is charged today. We’ll tell you before it starts.</p>
    </>
  );
}
