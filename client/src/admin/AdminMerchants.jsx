import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../shared/lib/api.js';
import { Spinner } from '../shared/components/ui.jsx';
import { useAdmin, StatusChip, fmtDate, ago } from './adminLib.jsx';

const FILTERS = [['all', 'All'], ['active', 'Paying'], ['trialing', 'Trial'], ['trial_ended', 'Trial ended'], ['canceled', 'Cancelled'], ['suspended', 'Suspended']];

export default function AdminMerchants() {
  const { openMerchant } = useAdmin();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [f, setF] = useState('all');
  const [sort, setSort] = useState({ key: 'createdAt', dir: -1 });
  useEffect(() => { api('/admin/merchants').then((d) => setRows(d.merchants)); }, []);
  const list = useMemo(() => (rows || [])
    .filter((m) => f === 'all' || m.status === f || (f === 'canceled' && m.status === 'inactive'))
    .filter((m) => !q || [m.businessName, m.email, m.city].some((v) => v?.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => ((a[sort.key] ?? '') > (b[sort.key] ?? '') ? 1 : -1) * sort.dir), [rows, q, f, sort]);
  const th = (key, label) => <th onClick={() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : -1 }))} className={sort.key === key ? 'is-sorted' : ''}>{label} {sort.key === key ? (sort.dir === 1 ? '↑' : '↓') : ''}</th>;
  if (!rows) return <Spinner />;
  return (
    <div className="page">
      <header className="page__head"><div><h1>Businesses</h1><p className="muted">{rows.length} accounts on the platform.</p></div></header>
      <section className="panel panel--flush">
        <div className="toolbar">
          <div className="search"><Search size={16} /><input placeholder="Search business, email or city" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="seg seg--sm">{FILTERS.map(([k, l]) => <button key={k} className={f === k ? 'is-on' : ''} onClick={() => setF(k)}>{l}</button>)}</div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr>{th('businessName', 'Business')}{th('status', 'Status')}{th('customers', 'Customers')}{th('stamps30', 'Stamps 30d')}{th('rewards30', 'Rewards 30d')}{th('lastActivity', 'Last activity')}{th('createdAt', 'Signed up')}</tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id} onClick={() => openMerchant(m.id)}>
                  <td><div className="who"><span className="biz-dot" style={{ background: m.program.colors.bg, color: m.program.colors.text }}>{m.businessName.slice(0, 1)}</span><div><b>{m.businessName}</b><small>{m.email} · {m.city || '—'}</small></div></div></td>
                  <td><StatusChip status={m.status} sub={m.subscription} /></td>
                  <td>{m.customers}</td>
                  <td>{m.stamps30}</td>
                  <td>{m.rewards30}</td>
                  <td>{ago(m.lastActivity)}</td>
                  <td className="muted">{fmtDate(m.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="empty">No businesses match.</p>}
        </div>
      </section>
    </div>
  );
}
