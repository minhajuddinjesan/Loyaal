import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, WalletCards } from 'lucide-react';
import { useI18n } from '../shared/i18n/index.jsx';
import { api, customerStore } from '../shared/lib/api.js';
import LoyaltyCard from '../shared/components/LoyaltyCard.jsx';
import LangSwitch from '../shared/components/LangSwitch.jsx';
import { Logo } from '../shared/components/Brand.jsx';
import { Spinner } from '../shared/components/ui.jsx';

export default function Wallet() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  useEffect(() => { api('/public/me', { customer: true }).then(setData).catch(() => setData({ cards: [] })); }, []);

  const deleteAll = async () => {
    if (!window.confirm(t('wallet.deleteAllConfirm'))) return;
    await api('/public/me', { method: 'DELETE', customer: true });
    customerStore.clear();
    setData({ cards: [], customer: null });
  };

  return (
    <div className="wallet-page">
      <header className="wallet-page__head"><Logo /><LangSwitch /></header>
      <h1><WalletCards size={26} /> {t('wallet.title')}</h1>
      <p className="muted">{t('wallet.sub')}</p>
      {!data ? <Spinner /> : data.cards.length === 0 ? <p className="empty">{t('wallet.empty')}</p> : (
        <div className="wallet-page__list">
          {data.cards.map(({ card, membership }) => (
            <Link to={`/c/${card.slug}`} key={card.slug} className="wallet-page__item">
              <LoyaltyCard businessName={card.businessName} program={card.program} stamps={membership.stamps} labels={{ reward: t('common.reward'), ready: t('customers.ready') }} />
            </Link>
          ))}
        </div>
      )}
      {data?.customer && <button className="btn btn--ghost danger" onClick={deleteAll}><Trash2 size={16} /> {t('wallet.deleteAll')}</button>}
    </div>
  );
}
