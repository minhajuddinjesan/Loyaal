// The business's view of what customers did on its card, including what went wrong.
import { UserPlus, UserX, Eye, Stamp, ShieldAlert, Gift, AlertTriangle, KeyRound, Wallet, Bug, UserMinus, Sparkles, Smartphone } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

const ICONS = {
  customer_joined: [UserPlus, 'ok'], join_failed: [UserX, 'bad'], card_opened: [Eye, 'muted'], stamp: [Stamp, 'brand'],
  stamp_blocked: [ShieldAlert, 'warn'], reward_redeemed: [Gift, 'ok'], reward_failed: [AlertTriangle, 'warn'], pin_failed: [KeyRound, 'warn'],
  wallet_added: [Wallet, 'ok'], wallet_failed: [Wallet, 'warn'], client_error: [Bug, 'bad'], customer_left_card: [UserMinus, 'muted'],
  customer_removed_by_merchant: [UserMinus, 'muted'],
};
export const PROBLEMS = ['join_failed', 'stamp_blocked', 'reward_failed', 'pin_failed', 'wallet_failed', 'client_error'];

export default function ActivityFeed({ rows, showCustomer = false, onCustomer, cardName }) {
  const { t, fmtDate } = useI18n();
  if (!rows?.length) return <p className="empty">{t('activity.empty')}</p>;
  const reason = (r) => { const k = `activity.reasons.${r}`; const s = t(k); return s === k ? String(r || '').replace(/_/g, ' ') : s; };
  const text = (a) => {
    const m = a.meta || {};
    const vars = { n: m.added, stamps: m.stamps, reward: m.reward, reason: reason(m.reason), attempt: m.attempt, wallet: m.wallet === 'apple' ? 'Apple Wallet' : 'Google Wallet', name: m.name || '' };
    let s = t(`activity.types.${a.type}`, vars);
    if (s === `activity.types.${a.type}`) s = a.type.replace(/_/g, ' ');
    if (a.type === 'stamp' && cardName) s += ` · ${cardName(m.tier)}`;
    if (a.type === 'join_failed' && m.name) s += ` (${m.name})`;
    return s;
  };
  const extra = (a) => {
    const m = a.meta || {};
    return [
      m.staff && t('customers.viaStaff'),
      m.via && !m.staff && t(`activity.via.${m.via}`),
      m.offer,
      m.locked && t('activity.locked'),
      a.type === 'client_error' && m.message,
    ].filter(Boolean).join(' · ');
  };
  return (
    <ul className="afeed">
      {rows.map((a) => {
        const [Icon, tone] = ICONS[a.type] || [Sparkles, 'muted'];
        const more = extra(a);
        return (
          <li key={a._id} className={`afeed__item afeed__item--${tone}`}>
            <span className="afeed__icon"><Icon size={15} /></span>
            <div className="afeed__body">
              <b>{text(a)}</b>
              {more && <small className="afeed__more">{more}</small>}
              <small className="afeed__meta">
                {fmtDate(a.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                {a.meta?.device && <span><Smartphone size={12} /> {a.meta.device}</span>}
                {showCustomer && (a.customerName ? (onCustomer && a.customerId ? <button type="button" onClick={() => onCustomer(a.customerId)}>{a.customerName}</button> : <span>{a.customerName}</span>) : a.type === 'join_failed' ? <span>{t('activity.notJoined')}</span> : null)}
              </small>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
