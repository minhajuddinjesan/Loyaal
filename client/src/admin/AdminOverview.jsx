import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CreditCard, Clock, Users, Stamp, Gift, Euro, ArrowRight, AlertTriangle } from 'lucide-react';
import { api } from '../shared/lib/api.js';
import { Spinner } from '../shared/components/ui.jsx';
import { useAdmin, ActivityList, euro, StatusChip, ago } from './adminLib.jsx';

function Chart({ series }) {
  const max = Math.max(4, ...series.map((d) => d.stamps));
  const [hover, setHover] = useState(null);
  return (
    <div className="chart">
      <div className="chart__bars">
        {series.map((d, i) => (
          <div key={d.date} className="chart__col" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="chart__bar chart__bar--violet" style={{ height: `${(d.stamps / max) * 100}%` }}>{d.signups > 0 && <span className="chart__dot chart__dot--green" />}</div>
            {hover === i && <div className="chart__tip"><b>{d.stamps}</b> stamps · {d.rewards} rewards · {d.joins} joins{d.signups ? ` · ${d.signups} signup` : ''}<br />{d.date}</div>}
          </div>
        ))}
      </div>
      <div className="chart__axis"><span>{series[0]?.date}</span><span>green dot = new business</span><span>{series[series.length - 1]?.date}</span></div>
    </div>
  );
}

export default function AdminOverview() {
  const { openMerchant, openCustomer } = useAdmin();
  const [d, setD] = useState(null);
  useEffect(() => { api('/admin/overview').then(setD); }, []);
  if (!d) return <Spinner />;
  const T = d.totals;
  const tiles = [
    { icon: Building2, label: 'Businesses', value: T.merchants, sub: `+${T.newMerchants30} in 30 days`, tone: 'coral' },
    { icon: CreditCard, label: 'Paying', value: T.paying, sub: `${T.trialing} on trial`, tone: 'green' },
    { icon: Euro, label: 'Monthly revenue (MRR)', value: euro(T.mrrCents), sub: 'excl. VAT, real Stripe subscriptions', tone: 'violet' },
    { icon: Users, label: 'Customers', value: T.customers, sub: `${T.memberships} cards in use`, tone: 'amber' },
    { icon: Stamp, label: 'Stamps (30 days)', value: T.stamps30, tone: 'coral' },
    { icon: Gift, label: 'Rewards (30 days)', value: T.rewards30, tone: 'green' },
    { icon: Clock, label: 'Trial ended, not paying', value: T.trialEnded, sub: 'follow up with these', tone: 'amber' },
    { icon: AlertTriangle, label: 'Cancelled / issues', value: T.canceled + T.pastDue + T.suspended, sub: `${T.pastDue} payment issue · ${T.suspended} suspended`, tone: 'violet' },
  ];
  return (
    <div className="page">
      <header className="page__head"><div><h1>Platform overview</h1><p className="muted">Everything happening across all businesses on Loyaal.</p></div></header>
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
          <header className="panel__head"><h2>Stamps per day, all businesses</h2><span className="muted">Last 30 days</span></header>
          <Chart series={d.series} />
        </section>
        <section className="panel">
          <header className="panel__head"><h2>Most active businesses</h2><Link className="link" to="/admin/businesses">All <ArrowRight size={14} /></Link></header>
          <ul className="toplist">
            {d.topMerchants.map((m) => (
              <li key={m.id} onClick={() => openMerchant(m.id)}>
                <span className="biz-dot" style={{ background: m.program.colors.bg, color: m.program.colors.text }}>{m.businessName.slice(0, 1)}</span>
                <div><b>{m.businessName}</b><small>{m.city} · {ago(m.lastActivity)}</small></div>
                <div className="toplist__num"><b>{m.stamps30}</b><small>stamps</small></div>
                <StatusChip status={m.status} sub={m.subscription} />
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className="panel">
        <header className="panel__head"><h2>Live activity</h2><Link className="link" to="/admin/activity">Full log <ArrowRight size={14} /></Link></header>
        <ActivityList rows={d.recentActivity} onMerchant={openMerchant} onCustomer={openCustomer} />
      </section>
    </div>
  );
}
