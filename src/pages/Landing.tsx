import { Link } from 'react-router-dom';
import { Mark } from '../ui';

// The app's first screen for signed-out people: sign in or create an account.
// Signed-in people skip it and open straight into their account. Everything that explains the app
// lives on the website, onthehouseapp.com.
export default function Landing() {
  return (
    <div className="page welcome">
      <div className="welcome-brand">
        <Mark size={72} />
        <h1 className="welcome-name">Shake On It</h1>
        <p className="welcome-motto">A free meal for a post. Shake on it.</p>
      </div>

      <div className="welcome-actions">
        <Link to="/join?mode=signin" className="btn dark">Sign in</Link>
        <Link to="/join" className="btn secondary">Create an account</Link>
        <nav className="welcome-links" aria-label="More">
          <a href="https://onthehouseapp.com">How it works</a>
          <Link to="/help">Help</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
        </nav>
      </div>
    </div>
  );
}
