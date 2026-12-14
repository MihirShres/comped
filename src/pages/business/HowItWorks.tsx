import { Header } from '../../ui';

const STEPS = [
  ['Make an offer', 'Pick a post and the menu item a creator gets for it.'],
  ['A creator walks in', 'They open your offer, scan your QR code and show a green pass. You take the item it names off the bill.'],
  ['They post', 'Within 48 hours. It shows up under Posts.'],
  ['See what you got', 'Results adds up your visits, posts and the food you gave.'],
];

// A short video of the whole restaurant side, with the same four steps written out underneath.
export default function HowItWorks() {
  return (
    <div className="page">
      <Header title="How it works" back />
      <video className="biz-video" controls playsInline preload="metadata" src={import.meta.env.BASE_URL + 'restaurant-walkthrough.mp4'} />
      <ol className="biz-how">
        {STEPS.map(([t, b], i) => (
          <li key={t}><b aria-hidden="true">{i + 1}</b><div><strong>{t}</strong><span>{b}</span></div></li>
        ))}
      </ol>
    </div>
  );
}
