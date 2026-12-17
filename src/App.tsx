import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { supabase } from './lib';
import { useAuth } from './auth';
import { Spinner, TabBar } from './ui';
import AuthPage from './pages/Auth';
import Rules from './pages/Rules';
import Admin from './pages/Admin';
import Discover from './pages/creator/Discover';
import OfferDetail from './pages/creator/OfferDetail';
import Visits from './pages/creator/Visits';
import VisitDetail from './pages/creator/VisitDetail';
import Wallet from './pages/creator/Wallet';
import CreatorProfile from './pages/creator/Profile';
import BusinessSetup from './pages/business/Setup';
import Dashboard from './pages/business/Dashboard';
import Offers from './pages/business/Offers';
import NewOffer from './pages/business/NewOffer';
import Redeem from './pages/business/Redeem';
import Reviews from './pages/business/Reviews';
import BusinessVisit from './pages/business/Visit';
import Landing from './pages/Landing';
import Legal from './pages/Legal';
import Help from './pages/Help';
import ForRestaurants from './pages/ForRestaurants';
import ForCreators from './pages/ForCreators';
import NotFound from './pages/NotFound';
import Guide from './pages/creator/Guide';
import TableCard from './pages/business/TableCard';
import StaffGuide from './pages/business/StaffGuide';
import Account from './pages/Account';
import Results from './pages/business/Results';
import Creators from './pages/business/Creators';
import Inbox from './pages/Inbox';
import CreatorPublic from './pages/CreatorPublic';
import Onboarding from './pages/creator/Onboarding';
import RequestRestaurant from './pages/creator/Request';
import FinishSignup from './pages/FinishSignup';
import HowItWorks from './pages/business/HowItWorks';
import { Tour } from './tour';
import SwitchType from './pages/SwitchType';
import Scan from './pages/creator/Scan';
import CheckInGate from './pages/CheckInGate';
import Membership from './pages/creator/Membership';
import { payPreview } from './membership';
import { pendingRole, clearPendingRole } from './components/OAuthButtons';

const ENTERED = 'comped-entered';
// True when the page was opened at the app's home address (what the home screen icon opens).
const atHome = () => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return window.location.pathname.replace(/\/$/, '') === base && !window.location.hash.includes('access_token') && !window.location.search.includes('code=');
};

export default function App() {
  const { session, profile, business, loading } = useAuth();
  const [skipped, setSkipped] = useState(false);
  // Opening the app at its home address always shows the front page first, even when
  // already signed in. The flag lasts for this launch only (sessionStorage), so a
  // refresh or a sign-in during this launch doesn't show the front page again.
  const [entered, setEntered] = useState(() => sessionStorage.getItem(ENTERED) === '1' || !atHome());
  const enter = () => {
    sessionStorage.setItem(ENTERED, '1');
    setEntered(true);
  };
  const [wanted, setWanted] = useState(pendingRole);
  const userId = session?.user.id;
  useEffect(() => {
    // Re-read the choice whenever someone signs in.
    setWanted(pendingRole());
  }, [userId]);
  const sameSide = !!wanted && !!profile && profile.agreed_at !== null && wanted === profile.role;
  useEffect(() => {
    // The account already matches what they picked, so forget the choice.
    if (sameSide) { clearPendingRole(); setWanted(null); }
  }, [sameSide]);
  const signedOut = !loading && !session;
  useEffect(() => {
    // Seen signed out in this launch, so whatever comes next is a fresh sign-in.
    if (signedOut) enter();
  }, [signedOut]);

  if (loading) {
    return (
      <div className="app center">
        <Spinner />
      </div>
    );
  }

  if (!session || !profile) {
    return (
      <div className="app">
        <Routes>
          <Route path="/rules" element={<Rules />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="/help" element={<Help />} />
          <Route path="/for-restaurants" element={<ForRestaurants />} />
          <Route path="/for-creators" element={<ForCreators />} />
          <Route path="/join" element={<AuthPage />} />
          <Route path="/checkin/:token" element={<CheckInGate />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </div>
    );
  }

  if (!entered) {
    const me = { name: profile.full_name ?? '', onContinue: enter, onSignOut: () => supabase.auth.signOut() };
    return (
      <div className="app">
        <Routes>
          <Route path="/rules" element={<Rules />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="/help" element={<Help />} />
          <Route path="/for-restaurants" element={<ForRestaurants />} />
          <Route path="/for-creators" element={<ForCreators />} />
          <Route path="*" element={<Landing me={me} />} />
        </Routes>
      </div>
    );
  }

  // Google and Apple skip the sign-up form, so they pick a role and confirm 18+ here once.
  if (profile.agreed_at === null) {
    return (
      <div className="app">
        <Routes>
          <Route path="/rules" element={<Rules />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="/help" element={<Help />} />
          <Route path="*" element={<FinishSignup />} />
        </Routes>
      </div>
    );
  }

  // They picked one side on the sign-up screen, but Google signed them into an account of the other side.
  const want = wanted;
  if (want && want !== profile.role) {
    const done = () => { clearPendingRole(); setWanted(null); };
    return (
      <div className="app">
        <Routes>
          <Route path="/rules" element={<Rules />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="/help" element={<Help />} />
          <Route path="*" element={<SwitchType want={want} onDone={done} />} />
        </Routes>
      </div>
    );
  }

  const admin = profile.is_admin;

  if (profile.role === 'business') {
    if (!business) {
      return (
        <div className="app">
          <Routes>
            <Route path="/rules" element={<Rules />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="/help" element={<Help />} />
          <Route path="/for-restaurants" element={<ForRestaurants />} />
          <Route path="/for-creators" element={<ForCreators />} />
            <Route path="/how-it-works" element={<HowItWorks />} />
            <Route path="*" element={<BusinessSetup />} />
          </Routes>
        </div>
      );
    }
    return (
      <div className="app with-tabs">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/offers" element={<Offers />} />
          <Route path="/offers/new" element={<NewOffer />} />
          <Route path="/redeem" element={<Redeem />} />
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/settings" element={<BusinessSetup editing />} />
          <Route path="/visit/:id" element={<BusinessVisit />} />
          <Route path="/offers/:id/edit" element={<NewOffer />} />
          <Route path="/results" element={<Results />} />
          <Route path="/table-card" element={<TableCard />} />
          <Route path="/checkin/:token" element={<CheckInGate signedIn />} />
          <Route path="/staff-guide" element={<StaffGuide />} />
          <Route path="/creators" element={<Creators />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/account" element={<Account />} />
          <Route path="/creator/:id" element={<CreatorPublic />} />
          <Route path="/inbox" element={<Inbox />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="/help" element={<Help />} />
          <Route path="/for-restaurants" element={<ForRestaurants />} />
          <Route path="/for-creators" element={<ForCreators />} />
          {admin && <Route path="/admin" element={<Admin />} />}
          <Route path="/join" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <TabBar role="business" admin={admin} />
        <Tour role="business" userId={profile.id} admin={admin} />
      </div>
    );
  }

  if (!profile.handle && !skipped && !admin) {
    return (
      <div className="app">
        <Routes>
          <Route path="/rules" element={<Rules />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="/help" element={<Help />} />
          <Route path="/for-restaurants" element={<ForRestaurants />} />
          <Route path="/for-creators" element={<ForCreators />} />
          <Route path="*" element={<Onboarding onSkip={() => setSkipped(true)} />} />
        </Routes>
      </div>
    );
  }

  return (
    <div className="app with-tabs">
      <Routes>
        <Route path="/" element={<Discover />} />
        <Route path="/offer/:id" element={<OfferDetail />} />
        <Route path="/visits" element={<Visits />} />
        <Route path="/visits/:id" element={<VisitDetail />} />
        <Route path="/scan" element={<Scan />} />
        <Route path="/checkin/:token" element={<Scan />} />
        <Route path="/wallet" element={<Wallet />} />
        {payPreview() && <Route path="/membership" element={<Membership />} />}
        <Route path="/profile" element={<CreatorProfile />} />
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/request" element={<RequestRestaurant />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="/account" element={<Account />} />
        <Route path="/creator/:id" element={<CreatorPublic />} />
        <Route path="/rules" element={<Rules />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="/help" element={<Help />} />
          <Route path="/for-restaurants" element={<ForRestaurants />} />
          <Route path="/for-creators" element={<ForCreators />} />
        {admin && <Route path="/admin" element={<Admin />} />}
        <Route path="/join" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
      </Routes>
      <TabBar role="creator" admin={admin} dot={!profile.handle && !admin ? '/profile' : undefined} />
      <Tour role="creator" userId={profile.id} admin={admin} />
    </div>
  );
}
