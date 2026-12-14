import { Link } from 'react-router-dom';
import { useAuth } from '../../auth';
import { Header } from '../../ui';

// One screen a manager can show servers before a shift.
export default function StaffGuide() {
  const { business } = useAuth();
  if (!business) return null;
  const perk = (business.follower_perk ?? '').trim();

  return (
    <div className="page biz-print-page biz-guide-page">
      <Header title="Staff guide" back="/" kicker={business.name} />
      <div className="biz-print-only biz-print-title">On the House staff guide · {business.name}</div>

      <section className="card pad">
        <h2 className="biz-card-title">What a On the House visit is</h2>
        <p className="body-text">A local creator claimed a free meal here through On the House. In return they post about us within 48 hours. They can walk in on any day our offer allows, with no reservation, and show a 6-character visit code on their phone. Some will send a heads-up first, which shows on the dashboard.</p>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">Three steps at the table</h2>
        <ol className="how">
          <li><span className="how-n" aria-hidden="true">1</span><div><strong>Ask for the visit code</strong><p>The creator shows it on their phone. Serve them like any other guest.</p></div></li>
          <li><span className="how-n" aria-hidden="true">2</span><div><strong>Open On the House → Redeem</strong><p>Type the code and the bill total before tip. Leave alcohol out of the total.</p></div></li>
          <li><span className="how-n" aria-hidden="true">3</span><div><strong>Take the amount off</strong><p>The screen says how much to take off and what the guest pays. Apply that as a discount at the register.</p></div></li>
        </ol>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">What the comp covers</h2>
        <div className="biz-two">
          <div>
            <div className="biz-label">Covered</div>
            <ul className="rules tight"><li>The item listed for that visit</li><li>Up to its menu price, shown when you enter the code</li></ul>
          </div>
          <div>
            <div className="biz-label">Guest pays</div>
            <ul className="rules tight"><li>Alcohol</li><li>Tip</li><li>Anything else they order</li></ul>
          </div>
        </div>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">If the code doesn't work</h2>
        <ul className="rules tight">
          <li>Read it back one character at a time. Zero and the letter O are easy to swap.</li>
          <li>“Already used” means the visit was redeemed before. Each code works once.</li>
          <li>“No visit with that code” means the code is for a different restaurant, was given up, or was typed wrong. “This code expired” means it is more than 7 days old.</li>
          <li>Still stuck? Get a manager. Don't comp the meal without a code that redeems.</li>
        </ul>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">When a customer gives a follower code</h2>
        <p className="body-text">Some guests come in because a creator posted about us. They give a short code like MIA10 (example). Go to On the House → Redeem → Follower code, type it and tap Log customer. This is how we know which creators bring people in.</p>
        {perk
          ? <p className="note good"><strong>Then give the perk:</strong> {perk}</p>
          : <p className="note">No follower perk is set right now, so there is nothing extra to give. Still log the code.</p>}
        <p className="small muted">Ask every table: “Did a creator send you?”</p>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">If a creator never comes in</h2>
        <p className="body-text">Nothing to do. A code lasts 7 days. If the creator doesn’t use it, it expires by itself and the spot goes back to other creators. A creator who lets two codes expire within 90 days gets a strike automatically.</p>
      </section>

      <div className="biz-no-print stack">
        <button type="button" className="btn secondary" onClick={() => window.print()}>Print this guide</button>
        <div className="btn-row">
          <Link className="btn dark" to="/redeem">Go to Redeem</Link>
          <Link className="btn secondary" to="/table-card">Table card</Link>
        </div>
      </div>
    </div>
  );
}
