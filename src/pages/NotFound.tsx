import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="page notfound">
      <div className="notfound-code" aria-hidden="true">404</div>
      <h1 className="title">This page isn’t on the menu</h1>
      <p className="muted">The link may be old or mistyped. Nothing is wrong with your account.</p>
      <div className="stack">
        <Link to="/" className="btn dark">Go home</Link>
        <Link to="/help" className="btn secondary">Open help</Link>
      </div>
    </div>
  );
}
