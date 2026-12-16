import { Link } from 'react-router-dom';
import { Header } from '../ui';

// What someone sees when they scan a restaurant's QR code with their phone camera
// and are not signed in as a creator. Signed out, it is the way in for a creator
// who saw the card at the restaurant and has not joined yet.
export default function CheckInGate({ signedIn = false }: { signedIn?: boolean }) {
  if (signedIn) {
    return (
      <div className="page">
        <Header title="For On the House creators" back="/" />
        <p className="body-text">This QR code gives a creator a free meal here through On the House. It does nothing on its own.</p>
        <p className="note">You are signed in as a restaurant. Creators scan this code from their own On the House account.</p>
      </div>
    );
  }
  return (
    <div className="page">
      <Header title="Are you a creator? Eat here for free" back="/" kicker="On the House" />
      <p className="body-text">This restaurant gives creators a free meal for a post. Join On the House now and you can get yours on this visit.</p>
      <ol className="how">
        <li><span className="how-n">1</span><div><strong>Create your account</strong><p>It takes about a minute. You need at least 1,000 followers on Instagram or TikTok.</p></div></li>
        <li><span className="how-n">2</span><div><strong>Open this restaurant’s offer</strong><p>Tap “I’m here. Scan to get it now” and scan this same code from inside On the House.</p></div></li>
        <li><span className="how-n">3</span><div><strong>Show the green pass, then post</strong><p>Staff take the item off your bill. Post about it within 48 hours and say it was free.</p></div></li>
      </ol>
      <Link className="btn dark" to="/join?role=creator">Join as a creator</Link>
      <Link className="btn secondary" to="/join?mode=signin">I already have an account</Link>
      <p className="small muted">$9.99 a month after a free first month. Billing isn’t set up yet, so nobody is charged today.</p>
      <Link className="link-btn" to="/for-creators">What is On the House?</Link>
    </div>
  );
}
