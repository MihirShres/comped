import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, MemoryRouter, useNavigate } from 'react-router-dom';
import { DEMO, demoRole, onDemoRole, setDemoRole, type DemoRole } from './demo';
import { AuthProvider } from './auth';
import App from './App';
import { Toaster } from './ui';
import './styles.css';
import './styles-creator.css';
import './styles-business.css';
import './styles-info.css';
import './styles-brand.css';
import './styles-membership.css';
import { loadBilling, readPreviewFlagFromUrl } from './membership';

// Payment preview: opening the app once with ?pay=preview turns the membership screens on for this browser.
readPreviewFlagFromUrl();
loadBilling();

// Preview only: switch between a visitor, the sample creator and the sample restaurant.
function DemoBar() {
  const nav = useNavigate();
  const [role, setRole] = React.useState<DemoRole>(demoRole());
  React.useEffect(() => onDemoRole(setRole), []);
  // A preview link ending in #new-offer opens the restaurant's New offer form, filled in with an example.
  React.useEffect(() => {
    if (window.location.hash !== '#new-offer') return;
    try { localStorage.setItem('comped-tour-seen-demo-owner', '1'); } catch { /* ignore */ }
    setDemoRole('business');
    nav('/offers/new?from=example-taco');
  }, [nav]);
  const pick = (r: DemoRole) => { nav('/'); setDemoRole(r); window.scrollTo(0, 0); };
  const opts: [DemoRole, string][] = [['visitor', 'Visitor'], ['creator', 'Creator'], ['business', 'Restaurant']];
  return (
    <div className="demo-bar">
      <span>Preview, sample data. View as</span>
      <div className="demo-seg">{opts.map(([r, label]) => <button key={r} type="button" aria-pressed={role === r} onClick={() => pick(r)}>{label}</button>)}</div>
    </div>
  );
}
const Router = ({ children }: { children: React.ReactNode }) => DEMO
  ? <MemoryRouter><DemoBar />{children}</MemoryRouter>
  : <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>{children}</BrowserRouter>;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Router>
      <AuthProvider>
        <App />
        <Toaster />
      </AuthProvider>
    </Router>
  </React.StrictMode>,
);
