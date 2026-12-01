import { useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Palette, Megaphone, Users, QrCode, CreditCard, Settings, LogOut, ExternalLink, Menu, X, AlertTriangle, Clock, Activity } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.jsx';
import { useSession, subscriptionInfo } from '../../shared/lib/session.jsx';
import { Logo } from '../../shared/components/Brand.jsx';
import LangSwitch from '../../shared/components/LangSwitch.jsx';

export default function Layout() {
  const { t } = useI18n();
  const { merchant, logout } = useSession();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const sub = subscriptionInfo(merchant);

  const items = [
    ['/dashboard', LayoutDashboard, t('dash.overview'), true],
    ['/dashboard/designer', Palette, t('dash.designer')],
    ['/dashboard/offers', Megaphone, t('dash.offers')],
    ['/dashboard/customers', Users, t('dash.customers')],
    ['/dashboard/activity', Activity, t('activity.title')],
    ['/dashboard/qr', QrCode, t('dash.qr')],
    ['/dashboard/billing', CreditCard, t('dash.billing')],
    ['/dashboard/settings', Settings, t('dash.settings')],
  ];

  const banner = !sub.live
    ? { tone: 'danger', icon: AlertTriangle, text: sub.status === 'trialing' ? t('dash.trialEnded') : t('dash.inactiveBanner') }
    : sub.status === 'past_due' ? { tone: 'danger', icon: AlertTriangle, text: t('dash.pastDueBanner'), cta: t('dash.fixPayment') }
    : sub.status === 'trialing' && !sub.subscribed ? { tone: 'info', icon: Clock, text: t(sub.daysLeft <= 1 ? 'dash.trialBannerOne' : 'dash.trialBanner', { days: sub.daysLeft }) } : null;

  return (
    <div className={`dash ${open ? 'is-open' : ''}`}>
      <aside className="side">
        <div className="side__top">
          <Logo to="/dashboard" light />
          <button className="side__close" onClick={() => setOpen(false)} aria-label="Close"><X /></button>
        </div>
        <div className="side__biz">
          <div className="side__avatar" style={{ background: merchant.program.colors.bg, color: merchant.program.colors.text }}>
            {merchant.program.logo ? <img src={merchant.program.logo} alt="" /> : merchant.businessName.slice(0, 1)}
          </div>
          <div><b>{merchant.businessName}</b><small>{merchant.city || merchant.email}</small></div>
        </div>
        <nav className="side__nav" onClick={() => setOpen(false)}>
          {items.map(([to, Icon, label, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'is-active' : '')}>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="side__bottom">
          <a className="side__link" href={`/c/${merchant.slug}`} target="_blank" rel="noreferrer"><ExternalLink size={16} /> {t('dash.viewCard')}</a>
          <LangSwitch dark />
          <button className="side__link" onClick={logout}><LogOut size={16} /> {t('common.logout')}</button>
        </div>
      </aside>
      <div className="dash__main">
        <div className="dash__mobilebar">
          <button onClick={() => setOpen(true)} aria-label="Menu"><Menu /></button>
          <Logo to="/dashboard" />
          <span />
        </div>
        {banner && loc.pathname !== '/dashboard/billing' && (
          <div className={`banner banner--${banner.tone}`}>
            <banner.icon size={18} /> <span>{banner.text}</span>
            <Link to="/dashboard/billing" className="btn btn--sm btn--dark">{banner.cta || t('dash.subscribeNow')}</Link>
          </div>
        )}
        <main className="dash__content"><Outlet /></main>
      </div>
      <div className="dash__scrim" onClick={() => setOpen(false)} />
    </div>
  );
}
