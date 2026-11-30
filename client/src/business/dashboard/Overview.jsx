import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Activity, Stamp, Gift, ArrowRight, Check, Circle } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.jsx';
import { useSession, subscriptionInfo } from '../../shared/lib/session.jsx';
import { api } from '../../shared/lib/api.js';
import LoyaltyCard from '../../shared/components/LoyaltyCard.jsx';
import { Spinner } from '../../shared/components/ui.jsx';

function BarChart({ series, fmtDate }) {
  const max = Math.max(4, ...series.map((d) => d.stamps));
  const [hover, setHover] = useState(null);
  return (
    <div className="chart">
      <div className="chart__bars">
        {series.map((d, i) => (
          <div key={d.date} className="chart__col" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="chart__bar" style={{ height: `${(d.stamps / max) * 100}%` }}>
              {d.rewards > 0 && <span className="chart__dot" title="reward" />}
            </div>
            {hover === i && (
              <div className="chart__tip"><b>{d.stamps}</b> · {fmtDate(d.date, { day: 'numeric', month: 'short' })}</div>
            )}
          </div>
        ))}
      </div>
      <div className="chart__axis">
        <span>{fmtDate(series[0]?.date, { day: 'numeric', month: 'short' })}</span>
        <span>{fmtDate(series[series.length - 1]?.date, { day: 'numeric', month: 'short' })}</span>
      </div>
    </div>
  );
}

export default function Overview() {
  const { t, fmtDate, fmtRelative } = useI18n();
  const { merchant } = useSession();
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    api('/merchant/stats').then(setStats);
    api('/merchant/customers').then((d) => setRecent(d.customers.slice(0, 6)));
  }, []);

  if (!stats) return <Spinner />;
  const sub = subscriptionInfo(merchant);
  const p = merchant.program;
  const setup = [
    [t('dash.setup1'), !!merchant.updatedAt, '/dashboard/designer'],
    [t('dash.setupLinks'), !!(merchant.orderUrl || merchant.reviewUrl), '/dashboard/settings'],
    [t('dash.setupStudent'), (merchant.offers || []).some((o) => o.type === 'student'), '/dashboard/offers?new=student'],
    [t('dash.setup2'), stats.customers > 0, '/dashboard/qr'],
    [t('dash.setup3'), stats.totalVisits > 0, '/dashboard/qr'],
    [t('dash.setup4'), sub.status === 'active', '/dashboard/billing'],
  ];
  const tiles = [
    { icon: Users, label: t('dash.statCustomers'), value: stats.customers, sub: t('dash.new30', { n: stats.newCustomers30 }), tone: 'coral' },
    { icon: Activity, label: t('dash.statActive'), value: stats.activeCustomers30, tone: 'violet' },
    { icon: Stamp, label: t('dash.statStamps'), value: stats.stamps30, tone: 'green' },
    { icon: Gift, label: t('dash.statRewards'), value: stats.rewards30, sub: stats.rewardsReady ? `${stats.rewardsReady} ${t('dash.statReady')}` : '', tone: 'amber' },
  ];

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1>{t('dash.hello', { name: merchant.businessName })}</h1>
          <p className="muted">{t('dash.helloSub')}</p>
        </div>
      </header>

      <div className="tiles">
        {tiles.map((x) => (
          <div className={`tile tile--${x.tone}`} key={x.label}>
            <div className="tile__icon"><x.icon size={18} /></div>
            <span className="tile__label">{x.label}</span>
            <b className="tile__value">{x.value}</b>
            {x.sub && <small className="tile__sub">{x.sub}</small>}
          </div>
        ))}
      </div>

      <div className="grid-2-1">
        <section className="panel">
          <header className="panel__head"><h2>{t('dash.chartTitle')}</h2><span className="muted">{t('dash.chartSub')}</span></header>
          <BarChart series={stats.series} fmtDate={fmtDate} />
        </section>
        <section className="panel panel--preview">
          <header className="panel__head"><h2>{t('dash.previewTitle')}</h2><Link to="/dashboard/designer" className="link">{t('common.edit')} <ArrowRight size={14} /></Link></header>
          <LoyaltyCard businessName={merchant.businessName} program={p} stamps={Math.ceil(p.stampsRequired / 2)} labels={{ reward: t('common.reward') }} />
        </section>
      </div>

      <div className="grid-2-1">
        <section className="panel">
          <header className="panel__head"><h2>{t('dash.recent')}</h2><Link to="/dashboard/customers" className="link">{t('dash.seeAll')} <ArrowRight size={14} /></Link></header>
          {recent.length === 0 ? <p className="empty">{t('customers.empty')}</p> : (
            <ul className="recent">
              {recent.map((c) => (
                <li key={c._id}>
                  <span className="avatar">{(c.name || '?').slice(0, 1)}</span>
                  <div><b>{c.name}</b><small>{fmtRelative(c.lastStampAt || c.createdAt)}</small></div>
                  <div className="mini-progress">
                    <span style={{ width: `${Math.min(100, (c.stamps / p.stampsRequired) * 100)}%` }} />
                  </div>
                  <span className={`chip ${c.stamps >= p.stampsRequired ? 'chip--ready' : ''}`}>{c.stamps >= p.stampsRequired ? t('customers.ready') : `${c.stamps}/${p.stampsRequired}`}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <header className="panel__head"><h2>{t('dash.setupTitle')}</h2></header>
          <ul className="setup">
            {setup.map(([label, done, to]) => (
              <li key={label} className={done ? 'is-done' : ''}>
                <Link to={to}>{done ? <Check size={16} /> : <Circle size={16} />} {label}</Link>
              </li>
            ))}
          </ul>
          {merchant.createdAt && <p className="muted small">{t('customers.joined')}: {fmtDate(merchant.createdAt)}</p>}
        </section>
      </div>
    </div>
  );
}
