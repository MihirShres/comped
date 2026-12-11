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
      <div className="biz-print-only biz-print-title">Comped staff guide · {business.name}</div>

      <section className="card pad">
        <h2 className="biz-card-title">What a Comped visit is</h2>
        <p className="body-text">A local creator booked a free meal here through Comped. In return they post about us within 48 hours. They arrive at a booked time and show a 6-character visit code on their phone.</p>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">Three steps at the table</h2>
        <ol className="how">
          <li><span className="how-n" aria-hidden="true">1</span><div><strong>Ask for the visit code</strong><p>The creator shows it on their phone. Serve them like any other guest.</p></div></li>
          <li><span className="how-n" aria-hidden="true">2</span><div><strong>Open Comped → Redeem</strong><p>Type the code and the bill total before tip. Leave alcohol out of the total.</p></div></li>
          <li><span className="how-n" aria-hidden="true">3</span><div><strong>Take the amount off</strong><p>The screen says how much to take off and what the guest pays. Apply that as a discount at the register.</p></div></li>
        </ol>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">What the comp covers</h2>
        <div className="biz-two">
          <div>
            <div className="biz-label">Covered</div>
            <ul className="rules tight"><li>Food</li><li>Non-alcoholic drinks</li><li>Up to the comp amount for that visit</li></ul>
          </div>
          <div>
            <div className="biz-label">Guest pays</div>
            <ul className="rules tight"><li>Alcohol</li><li>Tip</li><li>Anything over the comp amount</li></ul>
          </div>
        </div>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">If the code doesn't work</h2>
        <ul className="rules tight">
          <li>Read it back one character at a time. Zero and the letter O are easy to swap.</li>
          <li>“Already used” means the visit was redeemed before. Each code works once.</li>
          <li>“No visit with that code” means the booking is at a different restaurant, was cancelled, or the code was typed wrong.</li>
          <li>Still stuck? Get a manager. Don't comp the meal without a code that redeems.</li>
        </ul>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">When a customer gives a follower code</h2>
        <p className="body-text">Some guests come in because a creator posted about us. They give a short code like MIA10 (example). Go to Comped → Redeem → Follower code, type it and tap Log customer. This is how we know which creators bring people in.</p>
        {perk
          ? <p className="note good"><strong>Then give the perk:</strong> {perk}</p>
          : <p className="note">No follower perk is set right now, so there is nothing extra to give. Still log the code.</p>}
        <p className="small muted">Ask every table: “Did a creator send you?”</p>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">When to mark a no-show</h2>
        <p className="body-text">If a creator hasn't arrived an hour after their booked time, a manager can open the visit in Comped and mark a no-show. Check messages first in case they said they are running late. A no-show gives the creator a strike, so only mark it when they really didn't come.</p>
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
