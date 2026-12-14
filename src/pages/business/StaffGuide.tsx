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
        <p className="body-text">A local creator gets a free menu item here through On the House. In return they post about us within 48 hours. They walk in on any day our offer allows, with no reservation, pick our offer in the app and scan our On the House QR card. That scan is what claims the free item.</p>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">What to do at the table</h2>
        <ol className="how">
          <li><span className="how-n" aria-hidden="true">1</span><div><strong>The creator scans our QR card</strong><p>They do it in the On the House app when they order. Point them to the card if they ask.</p></div></li>
          <li><span className="how-n" aria-hidden="true">2</span><div><strong>Look at their phone</strong><p>A green On the House pass shows our name, their handle, the item that is on the house and a clock that ticks every second.</p></div></li>
          <li><span className="how-n" aria-hidden="true">3</span><div><strong>Take that item off the bill</strong><p>Take the item the pass names off the bill at the register. There is nothing to type into On the House.</p></div></li>
        </ol>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">What the free meal covers</h2>
        <div className="biz-two">
          <div>
            <div className="biz-label">Covered</div>
            <ul className="rules tight"><li>The item named on the pass</li><li>Its menu price is shown under it</li></ul>
          </div>
          <div>
            <div className="biz-label">Guest pays</div>
            <ul className="rules tight"><li>Alcohol</li><li>Tip</li><li>Anything else they order</li></ul>
          </div>
        </div>
      </section>

      <section className="card pad">
        <h2 className="biz-card-title">If something looks off</h2>
        <ul className="rules tight">
          <li>The clock on the pass must be moving and show the right time. A still picture is a screenshot, not a pass.</li>
          <li>The pass must show our restaurant’s name. Each claim checks in once and the pass stays up for 3 hours.</li>
          <li>If their scan fails, the app tells them why: all spots are taken, they were here in the last 30 days, or their account can’t claim.</li>
          <li>Still stuck? Get a manager. Don't give the free meal without a live pass. Every check-in is listed on the Redeem tab.</li>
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
        <h2 className="biz-card-title">Who can use the QR code</h2>
        <p className="body-text">Only a creator signed in to On the House, once every 30 days, and only while our offer has spots left. Anyone else who scans it just sees a page that says it is for creators. No pass, no free item.</p>
      </section>

      <div className="biz-no-print stack">
        <button type="button" className="btn secondary" onClick={() => window.print()}>Print this guide</button>
        <div className="btn-row">
          <Link className="btn dark" to="/redeem">Go to Redeem</Link>
          <Link className="btn secondary" to="/table-card">QR and table cards</Link>
        </div>
      </div>
    </div>
  );
}
