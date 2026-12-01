import { useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { api } from '../shared/lib/api.js';
import { Spinner } from '../shared/components/ui.jsx';
import { useAdmin, ActivityList, EVENT_TYPES } from './adminLib.jsx';

const GROUPS = [
  ['', 'All events'],
  ['stamp', 'Stamps'], ['reward_redeemed', 'Rewards'], ['customer_joined', 'New customers'], ['stamp_blocked', 'Blocked scans'], ['pin_failed', 'Wrong PINs'],
  ['merchant_signup', 'New businesses'], ['merchant_login', 'Logins'], ['card_updated', 'Card edits'], ['offer_created', 'New offers'], ['subscription_changed', 'Subscriptions'], ['payment_succeeded', 'Payments'], ['client_error', 'Page errors'], ['join_failed', 'Failed joins'],
];

export default function AdminActivity() {
  const { openMerchant, openCustomer } = useAdmin();
  const [type, setType] = useState('');
  const [merchantId, setMerchantId] = useState('');
  const [merchants, setMerchants] = useState([]);
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);

  const query = (skip = 0) => `/admin/activity?limit=100&skip=${skip}${type ? `&type=${type}` : ''}${merchantId ? `&merchantId=${merchantId}` : ''}`;
  const load = () => { setRows(null); api(query()).then((d) => { setRows(d.activity); setMore(d.more); }); };
  useEffect(load, [type, merchantId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api('/admin/merchants').then((d) => setMerchants(d.merchants)); }, []);
  const loadMore = () => api(query(rows.length)).then((d) => { setRows((r) => [...r, ...d.activity]); setMore(d.more); });

  return (
    <div className="page">
      <header className="page__head">
        <div><h1>Activity log</h1><p className="muted">Every action by business owners, their customers and admins.</p></div>
        <div className="page__actions">
          <button className="btn btn--soft" onClick={load}><RefreshCw size={15} /> Refresh</button>
          <a className="btn btn--soft" href={`/api${query().replace('/admin/activity', '/admin/activity.csv')}`}><Download size={15} /> CSV</a>
        </div>
      </header>
      <section className="panel">
        <div className="filters">
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {GROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            <optgroup label="Other">{EVENT_TYPES.filter((k) => !GROUPS.some(([g]) => g === k)).map((k) => <option key={k} value={k}>{k.replace(/_/g, ' ')}</option>)}</optgroup>
          </select>
          <select value={merchantId} onChange={(e) => setMerchantId(e.target.value)}>
            <option value="">All businesses</option>
            {merchants.map((m) => <option key={m.id} value={m.id}>{m.businessName}</option>)}
          </select>
        </div>
        {!rows ? <Spinner /> : <ActivityList rows={rows} onMerchant={openMerchant} onCustomer={openCustomer} />}
        {more && <div style={{ textAlign: 'center', marginTop: 12 }}><button className="btn btn--soft" onClick={loadMore}>Load more</button></div>}
      </section>
    </div>
  );
}
