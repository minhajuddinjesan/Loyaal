import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../shared/lib/api.js';
import { Spinner } from '../shared/components/ui.jsx';
import { useAdmin, fmtDate, ago } from './adminLib.jsx';

export default function AdminCustomers() {
  const { openCustomer, openMerchant } = useAdmin();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  useEffect(() => { api('/admin/customers').then((d) => setRows(d.customers)); }, []);
  const list = useMemo(() => (rows || []).filter((c) => !q || [c.name, c.email, c.phone, ...c.cards.map((x) => x.businessName)].some((v) => v?.toLowerCase().includes(q.toLowerCase()))), [rows, q]);
  if (!rows) return <Spinner />;
  return (
    <div className="page">
      <header className="page__head"><div><h1>Customers</h1><p className="muted">{rows.length} people across all businesses.</p></div></header>
      <section className="panel panel--flush">
        <div className="toolbar"><div className="search"><Search size={16} /><input placeholder="Search name, email, phone or business" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Customer</th><th>Cards</th><th>Visits</th><th>Rewards</th><th>Last visit</th><th>Marketing</th><th>Joined</th></tr></thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id} onClick={() => openCustomer(c.id)}>
                  <td><div className="who"><span className="avatar">{(c.name || '?').slice(0, 1)}</span><div><b>{c.name || '—'}</b><small>{c.email || c.phone || 'no contact'}</small></div></div></td>
                  <td><div className="card-tags">{c.cards.map((x) => <button key={x.merchantId} className="chip" onClick={(e) => { e.stopPropagation(); openMerchant(x.merchantId); }}>{x.businessName}</button>)}</div></td>
                  <td>{c.visits}</td>
                  <td>{c.rewards}</td>
                  <td>{ago(c.lastVisit)}</td>
                  <td>{c.marketingOptIn ? 'Yes' : 'No'}</td>
                  <td className="muted">{fmtDate(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="empty">Nobody matches.</p>}
        </div>
      </section>
    </div>
  );
}
