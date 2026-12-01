// Everything customers did on this business's card, with a "problems only" filter for support.
import { useEffect, useState } from 'react';
import { Activity as ActivityIcon, AlertTriangle } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.jsx';
import { useSession } from '../../shared/lib/session.jsx';
import { api } from '../../shared/lib/api.js';
import { Spinner } from '../../shared/components/ui.jsx';
import ActivityFeed from '../../shared/components/ActivityFeed.jsx';
import { hasBigCard, tierProgram } from '../../shared/lib/tiers.js';
import { CustomerDrawer } from './Customers.jsx';

export default function Activity() {
  const { t } = useI18n();
  const { merchant } = useSession();
  const [problems, setProblems] = useState(false);
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(null);

  const load = async (skip = 0) => {
    const d = await api(`/merchant/activity?limit=100&skip=${skip}${problems ? '&problems=1' : ''}`);
    setRows((cur) => (skip ? [...(cur || []), ...d.activity] : d.activity));
    setMore(d.more);
  };
  useEffect(() => { setRows(null); load(0); }, [problems]); // eslint-disable-line react-hooks/exhaustive-deps

  const openCustomer = async (customerId) => {
    const d = await api('/merchant/customers');
    const m = d.customers.find((c) => c.customerId === customerId);
    if (m) setOpen(m._id);
  };
  const p = merchant.program;
  const cardName = hasBigCard(p) ? (tier) => tierProgram(p, tier === 'big' ? 'big' : 'main').name : null;

  return (
    <div className="page">
      <header className="page__head">
        <div><h1>{t('activity.title')}</h1><p className="muted">{t('activity.sub')}</p></div>
        <div className="seg">
          <button type="button" className={!problems ? 'is-on' : ''} onClick={() => setProblems(false)}><ActivityIcon size={15} /> {t('activity.all')}</button>
          <button type="button" className={problems ? 'is-on' : ''} onClick={() => setProblems(true)}><AlertTriangle size={15} /> {t('activity.problems')}</button>
        </div>
      </header>
      <section className="panel">
        {!rows ? <Spinner /> : <ActivityFeed rows={rows} showCustomer onCustomer={openCustomer} cardName={cardName} />}
        {more && <div className="center"><button className="btn btn--soft btn--sm" onClick={() => load(rows.length)}>{t('activity.more')}</button></div>}
      </section>
      <CustomerDrawer id={open} onClose={() => setOpen(null)} onChange={() => {}} />
    </div>
  );
}
