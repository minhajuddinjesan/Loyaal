// Shared bits for the developer admin area (English only — it's for the platform team).
import { createContext, useContext } from 'react';
import {
  UserPlus, LogIn, Palette, Megaphone, Stamp, Gift, ShieldAlert, KeyRound, CreditCard, Trash2, UserMinus, Shield, Building2, Ban, CheckCircle2, Clock, StickyNote, AlertTriangle, Sparkles, UserX, Eye, Wallet, Bug, Smartphone,
} from 'lucide-react';

export const AdminCtx = createContext(null);
export const useAdmin = () => useContext(AdminCtx);

export const fmtDate = (d, withTime = false) => (d ? new Intl.DateTimeFormat('en-GB', withTime
  ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
  : { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(d)) : '—');

export function ago(d) {
  if (!d) return '—';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(d);
}

export const euro = (cents) => `€${(cents / 100).toLocaleString('en-GB', { maximumFractionDigits: 0 })}`;

export const STATUS = {
  trialing: ['Trial', 'trialing'], active: ['Paying', 'active'], past_due: ['Payment issue', 'past_due'], canceled: ['Cancelled', 'canceled'],
  inactive: ['Not active', 'inactive'], trial_ended: ['Trial ended', 'ended'], suspended: ['Suspended', 'canceled'],
};
export function StatusChip({ status, sub }) {
  const [label, tone] = STATUS[status] || [status, 'paused'];
  return <span className={`chip chip--${tone}`}>{label}{sub?.demo ? ' · demo' : ''}{sub?.comp ? ' · free' : ''}</span>;
}

// How each event type is shown in the activity feeds
export const EVENT = {
  merchant_signup: { icon: UserPlus, tone: 'green', text: (a) => <>New business signed up{a.meta.city ? ` (${a.meta.city})` : ''}</> },
  merchant_login: { icon: LogIn, tone: 'grey', text: () => 'Business owner logged in' },
  password_changed: { icon: KeyRound, tone: 'grey', text: () => 'Changed password' },
  card_updated: { icon: Palette, tone: 'violet', text: (a) => <>Edited card{a.meta.changed?.length ? `: ${a.meta.changed.join(', ')}` : ''}</> },
  profile_updated: { icon: Building2, tone: 'grey', text: () => 'Updated business details' },
  staff_pin_changed: { icon: KeyRound, tone: 'grey', text: () => 'Changed staff PIN' },
  offer_created: { icon: Megaphone, tone: 'violet', text: (a) => <>Created offer <b>{a.meta.title}</b></> },
  offer_updated: { icon: Megaphone, tone: 'violet', text: (a) => <>Updated offer <b>{a.meta.title}</b>{a.meta.active === false ? ' (paused)' : ''}</> },
  offer_deleted: { icon: Megaphone, tone: 'grey', text: (a) => <>Deleted offer <b>{a.meta.title}</b></> },
  customer_joined: { icon: UserPlus, tone: 'blue', text: (a) => <>Customer joined the card{a.meta.via ? ` · ${a.meta.via}` : ''}</> },
  join_failed: { icon: UserX, tone: 'amber', text: (a) => <>Could not join: {a.meta.reason?.replace(/_/g, ' ')}{a.meta.name ? ` (${a.meta.name})` : ''}</> },
  card_opened: { icon: Eye, tone: 'grey', text: (a) => <>Opened the card{a.meta.scanned ? ' after a scan' : ''}</> },
  reward_failed: { icon: AlertTriangle, tone: 'amber', text: (a) => <>Reward not given: {a.meta.reason?.replace(/_/g, ' ')}</> },
  wallet_added: { icon: Wallet, tone: 'green', text: (a) => <>Added card to {a.meta.wallet === 'apple' ? 'Apple' : 'Google'} Wallet</> },
  wallet_failed: { icon: Wallet, tone: 'amber', text: (a) => <>{a.meta.wallet === 'apple' ? 'Apple' : 'Google'} Wallet failed: {a.meta.reason?.replace(/_/g, ' ')}</> },
  client_error: { icon: Bug, tone: 'amber', text: (a) => <>Page error on the phone: <code>{a.meta.message}</code></> },
  stamp: { icon: Stamp, tone: 'coral', text: (a) => <>+{a.meta.added} stamp{a.meta.added > 1 ? 's' : ''} → {a.meta.stamps} on card{a.meta.staff ? ' · by staff' : a.meta.via ? ` · ${a.meta.via}` : ''}{a.meta.offer ? ` · ${a.meta.offer}` : ''}</> },
  stamp_blocked: { icon: ShieldAlert, tone: 'amber', text: (a) => <>Stamp refused: {a.meta.reason?.replace(/_/g, ' ')}{a.meta.via ? ` · ${a.meta.via}` : ''}</> },
  pin_failed: { icon: AlertTriangle, tone: 'amber', text: (a) => `Wrong staff PIN (attempt ${a.meta.attempt})${a.meta.locked ? ' · locked 15 min' : ''}` },
  reward_redeemed: { icon: Gift, tone: 'green', text: (a) => <>Reward claimed: <b>{a.meta.reward}</b>{a.meta.staff ? ' · by staff' : ''}</> },
  customer_left_card: { icon: UserMinus, tone: 'grey', text: () => 'Customer removed the card' },
  customer_removed_by_merchant: { icon: UserMinus, tone: 'grey', text: () => 'Business deleted a customer' },
  customer_deleted_data: { icon: Trash2, tone: 'grey', text: () => 'Customer deleted all their data' },
  subscription_changed: { icon: CreditCard, tone: 'blue', text: (a) => <>Subscription → <b>{a.meta.status}</b>{a.meta.demo ? ' (demo)' : ''}</> },
  payment_failed: { icon: CreditCard, tone: 'amber', text: (a) => <>Payment failed{a.meta?.amount ? ` · €${(a.meta.amount / 100).toFixed(2)}` : ''}</> },
  payment_succeeded: { icon: CreditCard, tone: 'green', text: (a) => <>Payment received · <b>€{((a.meta?.amount || 0) / 100).toFixed(2)}</b></> },
  merchant_deleted_account: { icon: Trash2, tone: 'amber', text: (a) => `Business deleted its account (${a.meta.customers} customers)` },
  admin_login: { icon: Shield, tone: 'dark', text: () => 'Admin logged in' },
  admin_extend_trial: { icon: Clock, tone: 'dark', text: (a) => `Admin extended trial by ${a.meta.days || 14} days` },
  admin_comp: { icon: Sparkles, tone: 'dark', text: () => 'Admin gave a free account' },
  admin_uncomp: { icon: Sparkles, tone: 'dark', text: () => 'Admin removed the free account' },
  admin_suspend: { icon: Ban, tone: 'dark', text: (a) => `Admin suspended the account${a.meta.reason ? `: ${a.meta.reason}` : ''}` },
  admin_unsuspend: { icon: CheckCircle2, tone: 'dark', text: () => 'Admin reactivated the account' },
  admin_note: { icon: StickyNote, tone: 'dark', text: () => 'Admin updated the note' },
  admin_deleted_merchant: { icon: Trash2, tone: 'dark', text: (a) => `Admin deleted the business (${a.meta.customers} customers)` },
};
export const EVENT_TYPES = Object.keys(EVENT);

export function ActivityList({ rows, showMerchant = true, showCustomer = true, onMerchant, onCustomer }) {
  if (!rows?.length) return <p className="empty">No activity yet.</p>;
  return (
    <ul className="feed">
      {rows.map((a) => {
        const e = EVENT[a.type] || { icon: Sparkles, tone: 'grey', text: () => a.type };
        return (
          <li key={a._id} className="feed__item">
            <span className={`feed__icon feed__icon--${e.tone}`}><e.icon size={15} /></span>
            <div className="feed__body">
              <div className="feed__text">{e.text(a)}</div>
              <div className="feed__meta">
                {showMerchant && a.merchantName && (onMerchant && a.merchantId ? <button onClick={() => onMerchant(a.merchantId)}>{a.merchantName}</button> : <span>{a.merchantName}</span>)}
                {showCustomer && a.customerName && (onCustomer && a.customerId ? <button onClick={() => onCustomer(a.customerId)}>{a.customerName}</button> : <span>{a.customerName}</span>)}
                {a.meta?.device && <span><Smartphone size={11} /> {a.meta.device}</span>}
              </div>
            </div>
            <time title={new Date(a.at).toLocaleString('en-GB')}>{ago(a.at)}</time>
          </li>
        );
      })}
    </ul>
  );
}
