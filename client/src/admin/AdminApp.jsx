import { useEffect, useState, useCallback } from 'react';
import { Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Building2, Users, Activity, LogOut, Shield, Menu, X, ExternalLink } from 'lucide-react';
import { api, errorText } from '../shared/lib/api.js';
import { useI18n } from '../shared/i18n/index.jsx';
import { Field, Spinner } from '../shared/components/ui.jsx';
import { Logo } from '../shared/components/Brand.jsx';
import { AdminCtx } from './adminLib.jsx';
import AdminOverview from './AdminOverview.jsx';
import AdminMerchants from './AdminMerchants.jsx';
import AdminMerchant from './AdminMerchant.jsx';
import AdminCustomers from './AdminCustomers.jsx';
import AdminActivity from './AdminActivity.jsx';
import CustomerDrawer from './CustomerDrawer.jsx';

function AdminLogin({ onDone }) {
  const { t } = useI18n();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { const d = await api('/admin/login', { method: 'POST', body: form }); onDone(d.admin); } catch (err) {
      setError(err.code === 'admin_not_configured' ? 'Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env to enable the admin area.' : errorText(t, err));
    } finally { setBusy(false); }
  };
  return (
    <div className="alogin">
      <form className="alogin__box stack" onSubmit={submit}>
        <div className="alogin__badge"><Shield size={22} /></div>
        <h1>Platform admin</h1>
        <p className="muted">For the platform team only. Business owners log in <a href="/login">here</a>.</p>
        <Field label="Admin email"><input type="email" autoComplete="username" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Password"><input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn--dark btn--lg btn--block" disabled={busy}>Log in</button>
        {import.meta.env.DEV && <p className="muted small center">Local default: admin@loyaal.be / admin1234</p>}
      </form>
    </div>
  );
}

export default function AdminApp() {
  const [admin, setAdmin] = useState(undefined);
  const [open, setOpen] = useState(false);
  const [customerId, setCustomerId] = useState(null);
  const nav = useNavigate();

  useEffect(() => { api('/admin/me').then((d) => setAdmin(d.admin || null)).catch(() => setAdmin(null)); }, []);
  const logout = async () => { await api('/admin/logout', { method: 'POST' }).catch(() => {}); setAdmin(null); };
  const closeCustomer = useCallback(() => setCustomerId(null), []);
  const openMerchant = useCallback((id) => { setCustomerId(null); nav(`/admin/businesses/${id}`); }, [nav]);

  if (admin === undefined) return <div className="page-center"><Spinner /></div>;
  if (!admin) return <AdminLogin onDone={setAdmin} />;

  const items = [
    ['/admin', LayoutDashboard, 'Overview', true],
    ['/admin/businesses', Building2, 'Businesses'],
    ['/admin/customers', Users, 'Customers'],
    ['/admin/activity', Activity, 'Activity log'],
  ];
  return (
    <AdminCtx.Provider value={{ admin, openCustomer: setCustomerId, openMerchant }}>
      <div className={`dash dash--admin ${open ? 'is-open' : ''}`}>
        <aside className="side">
          <div className="side__top">
            <Logo to="/admin" light />
            <button className="side__close" onClick={() => setOpen(false)} aria-label="Close"><X /></button>
          </div>
          <div className="side__biz">
            <div className="side__avatar admin-badge"><Shield size={18} /></div>
            <div><b>Platform admin</b><small>{admin.email}</small></div>
          </div>
          <nav className="side__nav" onClick={() => setOpen(false)}>
            {items.map(([to, Icon, label, end]) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'is-active' : '')}><Icon size={18} /> {label}</NavLink>
            ))}
          </nav>
          <div className="side__bottom">
            <a className="side__link" href="/" target="_blank" rel="noreferrer"><ExternalLink size={16} /> Public website</a>
            <button className="side__link" onClick={logout}><LogOut size={16} /> Log out</button>
          </div>
        </aside>
        <div className="dash__main">
          <div className="dash__mobilebar">
            <button onClick={() => setOpen(true)} aria-label="Menu"><Menu /></button>
            <b>Platform admin</b>
            <span />
          </div>
          <main className="dash__content">
            <Routes>
              <Route index element={<AdminOverview />} />
              <Route path="businesses" element={<AdminMerchants />} />
              <Route path="businesses/:id" element={<AdminMerchant />} />
              <Route path="customers" element={<AdminCustomers />} />
              <Route path="activity" element={<AdminActivity />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </main>
        </div>
        <div className="dash__scrim" onClick={() => setOpen(false)} />
      </div>
      <CustomerDrawer id={customerId} onClose={closeCustomer} />
    </AdminCtx.Provider>
  );
}
