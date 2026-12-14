import { Link } from 'react-router-dom';
import { Mark } from '../ui';

// The app's first screen. It only gets people in: sign in or create an account, or
// carry on if they are already signed in (`me`). Everything that explains On the
// House lives on the website, onthehouseapp.com.
export default function Landing({ me }: { me?: { name: string; onContinue: () => void; onSignOut: () => void } }) {
  const first = me?.name.trim().split(/\s+/)[0];
  return (
    <div className="page welcome">
      <div className="welcome-brand">
        <Mark size={72} />
        <h1 className="welcome-name">On the House</h1>
        <p className="welcome-motto">The meal’s on the house. The post is on you.</p>
      </div>

      <div className="welcome-actions">
        {me ? (
          <>
            <button className="btn dark" onClick={me.onContinue}>{first ? `Continue as ${first}` : 'Continue'}</button>
            <button className="btn secondary" onClick={me.onSignOut}>Sign out</button>
          </>
        ) : (
          <>
            <Link to="/join?mode=signin" className="btn dark">Sign in</Link>
            <Link to="/join" className="btn secondary">Create an account</Link>
          </>
        )}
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
