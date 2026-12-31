import { lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { useAuth } from './context/useAuth.js';
import { isCurrentSection, primaryNavigation } from './navigation';

const Landing = lazy(() => import('./pages/Landing.jsx').then(module => ({ default: module.Landing })));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx').then(module => ({ default: module.Dashboard })));
const Roulette = lazy(() => import('./pages/Roulette.jsx').then(module => ({ default: module.Roulette })));
const Lists = lazy(() => import('./pages/Lists.jsx').then(module => ({ default: module.Lists })));
const Reviews = lazy(() => import('./pages/Reviews.jsx').then(module => ({ default: module.Reviews })));
const Recommendations = lazy(() => import('./pages/Recommendations.jsx').then(module => ({ default: module.Recommendations })));
const Profile = lazy(() => import('./pages/Profile.jsx').then(module => ({ default: module.Profile })));
const PublicProfile = lazy(() => import('./pages/PublicProfile.jsx').then(module => ({ default: module.PublicProfile })));
const Explore = lazy(() => import('./pages/Explore.jsx'));
const Community = lazy(() => import('./pages/Community.jsx'));
const SessionHistory = lazy(() => import('./pages/SessionHistory.jsx'));
const Library = lazy(() => import('./pages/Library.jsx'));

const iconPaths = {
  home: 'M3 10 12 3l9 7v10h-6v-6H9v6H3z',
  search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  community: 'M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm8 14v-2a4 4 0 0 0-3-4m-2-12a4 4 0 0 1 0 8',
  library: 'M4 4h4v16H4zM10 4h4v16h-4zM16 5l3-1 4 15-3 1z',
  profile: 'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2m12-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  logout: 'M10 17l5-5-5-5m5 5H3m12-8h5v16h-5',
};

function Icon({ name }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[name]} />
    </svg>
  );
}

function SectionNav({ mobile = false }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label={mobile ? 'Navegación móvil' : 'Navegación principal'}
      className={mobile ? 'mobile-bottom-nav' : 'desktop-nav'}>
      {primaryNavigation.map(item => (
        <Link key={item.to} to={item.to}
          aria-current={isCurrentSection(item, pathname) ? 'page' : undefined}
          className={mobile ? 'mobile-tab' : 'desktop-nav-link'}>
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

function Loading({ session = false }) {
  return <p className="page-container route-status" role="status">{session ? 'Comprobando sesión…' : 'Cargando…'}</p>;
}

function MemberShell() {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  if (loading) return <Loading session />;
  if (!user) return <Navigate to="/" replace state={{ returnTo: location }} />;

  return (
    <div className="member-shell">
      <header className="topbar">
        <Link to="/dashboard" className="brand-logo">
          <img src="/AA_logo.svg" alt="" className="brand-img" />
          <span className="brand-text">musique.</span>
        </Link>
        <SectionNav />
        <button type="button" className="logout-icon-btn" onClick={logout}
          aria-label="Cerrar sesión" title="Cerrar sesión">
          <Icon name="logout" />
        </button>
      </header>
      <Suspense fallback={<Loading />}><Outlet /></Suspense>
      <SectionNav mobile />
    </div>
  );
}

function LandingRoute() {
  const { user, loading } = useAuth();
  const { state } = useLocation();
  if (loading) return <Loading session />;
  if (user) return <Navigate to={state?.returnTo || '/dashboard'} replace />;
  return <Landing />;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToPageStart />
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<LandingRoute />} />
            <Route element={<MemberShell />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/community" element={<Community />} />
              <Route path="/community/sessions" element={<SessionHistory />} />
              <Route path="/roulette" element={<Roulette />} />
              <Route path="/reviews" element={<Reviews />} />
              <Route path="/muro" element={<Recommendations />} />
              <Route path="/lists" element={<Lists />} />
              <Route path="/library" element={<Library />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/user/:uid" element={<PublicProfile />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  );
}

function ScrollToPageStart() {
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current !== pathname && navigation !== 'POP') window.scrollTo(0, 0);
    previous.current = pathname;
  }, [pathname, navigation]);
  return null;
}
