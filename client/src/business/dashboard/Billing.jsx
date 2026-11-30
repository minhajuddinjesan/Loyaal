import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, CreditCard, ExternalLink, Info, Sparkles } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.jsx';
import { useSession, subscriptionInfo } from '../../shared/lib/session.jsx';
import { api, errorText } from '../../shared/lib/api.js';
import { useToast } from '../../shared/components/ui.jsx';

export default function Billing() {
  const { t, fmtDate } = useI18n();
  const { merchant, setMerchant, config } = useSession();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const sub = subscriptionInfo(merchant);

  useEffect(() => {
    const c = params.get('checkout');
    if (!c) return;
    toast(c === 'success' ? t('billing.success') : t('billing.cancelled'), c === 'success' ? 'ok' : 'error');
    setParams({}, { replace: true });
    if (c === 'success') api('/billing/sync', { method: 'POST' }).then((d) => setMerchant(d.merchant)).catch(() => {}); // don't wait for the webhook
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = async (path) => {
    setBusy(true);
    try {
      const d = await api(`/billing/${path}`, { method: 'POST' });
      if (d.url) { window.location.href = d.url; return; }
      setMerchant(d.merchant);
      if (path === 'checkout') toast(t('billing.success'));
    } catch (err) { toast(errorText(t, err), 'error'); } finally { setBusy(false); }
  };

  const status = sub.status === 'trialing' && !sub.live ? 'inactive' : sub.status || 'inactive';
  const detail = sub.status === 'trialing' && sub.subscribed ? t('billing.firstCharge', { date: fmtDate(sub.trialEndsAt) })
    : sub.status === 'past_due' ? t('billing.pastDue')
    : sub.status === 'trialing' ? t('billing.trialEnds', { date: fmtDate(sub.trialEndsAt) })
    : sub.status === 'active' && sub.currentPeriodEnd ? (sub.cancelAtPeriodEnd ? t('billing.cancelsOn', { date: fmtDate(sub.currentPeriodEnd) }) : t('billing.renews', { date: fmtDate(sub.currentPeriodEnd) })) : '';
  const paying = sub.subscribed || sub.status === 'active' || sub.status === 'past_due';

  return (
    <div className="page page--narrow">
      <header className="page__head"><div><h1>{t('billing.title')}</h1><p className="muted">{t('billing.sub')}</p></div></header>

      {!config.stripe && <div className="note"><Info size={16} /> <span><b>{t('common.demoMode')}.</b> {t('billing.demoNote')}</span></div>}

      <section className="plan">
        <div className="plan__head">
          <div>
            <span className="pill pill--dark"><Sparkles size={13} /> {t('landing.planName')}</span>
            <div className="price price--sm"><span className="price__cur">€</span>20<span className="price__per">{t('common.perMonth')}</span></div>
            <small className="muted">{t('common.vatNote')}</small>
          </div>
          <div className="plan__status">
            <span className="muted small">{t('billing.status')}</span>
            <span className={`chip chip--${status}`}>{t(`billing.statuses.${status}`)}</span>
            {detail && <small>{detail}</small>}
          </div>
        </div>
        <ul className="plan__list">
          {[1, 2, 3, 4, 5, 6].map((n) => <li key={n}><Check size={16} /> {t(`landing.planF${n}`)}</li>)}
        </ul>
        <div className="plan__actions">
          {!paying && <button className="btn btn--primary btn--lg" onClick={() => go('checkout')} disabled={busy}><CreditCard size={18} /> {t('billing.subscribe')}</button>}
          {paying && <button className="btn btn--soft btn--lg" onClick={() => go('portal')} disabled={busy}>{config.stripe ? <><ExternalLink size={16} /> {t('billing.manage')}</> : t('billing.cancelDemo')}</button>}
        </div>
        {!paying && sub.status === 'trialing' && sub.live && <p className="small">{t('billing.trialHint')}</p>}
        <p className="muted small">{t('billing.auto')} {t('billing.methods')}</p>
      </section>
    </div>
  );
}
