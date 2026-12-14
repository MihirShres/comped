import { Link } from 'react-router-dom';
import { Header } from '../ui';

// Shown when a restaurant's check-in code is opened by someone who can't check in:
// signed out, or signed in as a restaurant.
export default function CheckInGate({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <div className="page">
      <Header title="For On the House creators" back="/" />
      <p className="body-text">This QR code checks in a creator who claimed a free meal here through On the House. It does nothing on its own.</p>
      {signedIn ? (
        <p className="note">You are signed in as a restaurant. Creators scan this code from their own On the House account.</p>
      ) : (
        <>
          <p className="body-text">If you are a creator with a claim here, sign in and scan it again from the Check in button on your visit.</p>
          <Link className="btn dark" to="/join">Sign in</Link>
          <Link className="link-btn" to="/for-creators">What is On the House?</Link>
        </>
      )}
    </div>
  );
}
