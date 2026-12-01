import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useSession } from './shared/lib/session.jsx';
import { Spinner } from './shared/components/ui.jsx';
import Landing from './website/Landing.jsx';

const Login = lazy(() => import('./business/Auth.jsx').then((m) => ({ default: m.Login })));
const Signup = lazy(() => import('./business/Auth.jsx').then((m) => ({ default: m.Signup })));
const Legal = lazy(() => import('./website/Legal.jsx'));
const DashboardLayout = lazy(() => import('./business/dashboard/Layout.jsx'));
const Overview = lazy(() => import('./business/dashboard/Overview.jsx'));
const Designer = lazy(() => import('./business/dashboard/Designer.jsx'));
const Offers = lazy(() => import('./business/dashboard/Offers.jsx'));
const Customers = lazy(() => import('./business/dashboard/Customers.jsx'));
const Activity = lazy(() => import('./business/dashboard/Activity.jsx'));
const QrCodes = lazy(() => import('./business/dashboard/QrCodes.jsx'));
const Billing = lazy(() => import('./business/dashboard/Billing.jsx'));
const Settings = lazy(() => import('./business/dashboard/Settings.jsx'));
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));
const Counter = lazy(() => import('./business/Counter.jsx'));
const CardPage = lazy(() => import('./customer/CardPage.jsx'));
const Wallet = lazy(() => import('./customer/Wallet.jsx'));

function RequireMerchant({ children }) {
  const { merchant } = useSession();
  const loc = useLocation();
  if (merchant === undefined) return <div className="page-center"><Spinner /></div>;
  if (!merchant) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return children;
}

function ScrollTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => { if (!hash) window.scrollTo(0, 0); }, [pathname, hash]);
  return null;
}

export default function App() {
  return (
    <Suspense fallback={<div className="page-center"><Spinner /></div>}>
      <ScrollTop />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/terms" element={<Legal kind="terms" />} />
        <Route path="/c/:slug" element={<CardPage />} />
        <Route path="/wallet" element={<Wallet />} />
        <Route path="/counter" element={<RequireMerchant><Counter /></RequireMerchant>} />
        <Route path="/dashboard" element={<RequireMerchant><DashboardLayout /></RequireMerchant>}>
          <Route index element={<Overview />} />
          <Route path="designer" element={<Designer />} />
          <Route path="offers" element={<Offers />} />
          <Route path="customers" element={<Customers />} />
          <Route path="activity" element={<Activity />} />
          <Route path="qr" element={<QrCodes />} />
          <Route path="billing" element={<Billing />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="/admin/*" element={<AdminApp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
