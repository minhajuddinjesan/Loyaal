import { useEffect, useState } from 'react';
import { Mail, Phone } from 'lucide-react';
import { api } from '../shared/lib/api.js';
import { Drawer, Spinner } from '../shared/components/ui.jsx';
import { useAdmin, ActivityList, fmtDate } from './adminLib.jsx';

export default function CustomerDrawer({ id, onClose }) {
  const { openMerchant } = useAdmin();
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); if (id) api(`/admin/customers/${id}`).then(setD).catch(() => onClose()); }, [id, onClose]);
  return (
    <Drawer open={!!id} onClose={onClose}>
      {!d ? <Spinner /> : (
        <div className="cdrawer">
          <header className="cdrawer__head">
            <span className="avatar avatar--lg">{(d.customer.name || '?').slice(0, 1)}</span>
            <div><h2>{d.customer.name}</h2><small className="muted">Customer since {fmtDate(d.customer.createdAt)} · {d.customer.lang?.toUpperCase()}</small></div>
          </header>
          <div className="cdrawer__contact">
            {d.customer.email && <a href={`mailto:${d.customer.email}`}><Mail size={15} /> {d.customer.email}</a>}
            {d.customer.phone && <a href={`tel:${d.customer.phone}`}><Phone size={15} /> {d.customer.phone}</a>}
            <small className="muted">Consent given {fmtDate(d.customer.consentAt, true)} · marketing {d.customer.marketingOptIn ? 'yes' : 'no'}</small>
          </div>
          <h4>Cards ({d.cards.length})</h4>
          <div className="stack">
            {d.cards.map((c) => (
              <button key={c._id} className="card-row" onClick={() => openMerchant(c.merchantId)}>
                <span className="biz-dot" style={{ background: c.colors?.bg, color: c.colors?.text }}>{c.businessName.slice(0, 1)}</span>
                <div><b>{c.businessName}</b><small>{c.stamps}/{c.stampsRequired} stamps · {c.visits} visits · {c.rewardsRedeemed} rewards</small></div>
              </button>
            ))}
          </div>
          <h4>Activity</h4>
          <ActivityList rows={d.activity} showCustomer={false} onMerchant={openMerchant} />
        </div>
      )}
    </Drawer>
  );
}
