import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Mail, Phone, MapPin, Clock, Sparkles, Ban, CheckCircle2, Trash2, Search, Megaphone } from 'lucide-react';
import { api, errorText } from '../shared/lib/api.js';
import { useI18n } from '../shared/i18n/index.jsx';
import { Spinner, Modal, useToast } from '../shared/components/ui.jsx';
import LoyaltyCard from '../shared/components/LoyaltyCard.jsx';
import { useAdmin, StatusChip, ActivityList, fmtDate, ago } from './adminLib.jsx';

export default function AdminMerchant() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t } = useI18n();
  const toast = useToast();
  const { openCustomer } = useAdmin();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('customers');
  const [q, setQ] = useState('');
  const [note, setNote] = useState('');
  const [del, setDel] = useState(false);
  const [confirm, setConfirm] = useState('');

  const load = useCallback(() => api(`/admin/merchants/${id}`).then((x) => { setD(x); setNote(x.merchant.adminNote || ''); }).catch(() => nav('/admin/businesses')), [id, nav]);
  useEffect(() => { setD(null); load(); }, [load]);

  const act = async (action, extra = {}) => {
    try { await api(`/admin/merchants/${id}/action`, { method: 'POST', body: { action, ...extra } }); toast('Done'); load(); } catch (err) { toast(errorText(t, err), 'error'); }
  };
  const remove = async () => {
    try { await api(`/admin/merchants/${id}`, { method: 'DELETE', body: { confirm } }); toast('Business deleted'); nav('/admin/businesses'); } catch (err) { toast(errorText(t, err), 'error'); }
  };

  if (!d) return <Spinner />;
  const m = d.merchant;
  const s = m.subscription || {};
  const customers = d.customers.filter((c) => !q || [c.name, c.email, c.phone].some((v) => v?.toLowerCase().includes(q.toLowerCase())));
  const subLine = s.status === 'trialing' ? `Trial until ${fmtDate(s.trialEndsAt)}` : s.currentPeriodEnd ? `Paid until ${fmtDate(s.currentPeriodEnd)}` : '';

  return (
    <div className="page">
      <Link to="/admin/businesses" className="link"><ArrowLeft size={15} /> All businesses</Link>
      <header className="page__head">
        <div className="biz-head">
          <span className="biz-dot biz-dot--lg" style={{ background: m.program.colors.bg, color: m.program.colors.text }}>{m.program.logo ? <img src={m.program.logo} alt="" /> : m.businessName.slice(0, 1)}</span>
          <div>
            <h1>{m.businessName} {m.demo && <span className="chip">demo data</span>}</h1>
            <p className="muted">{t(`categories.${m.category}`)} · {m.city || '—'} · signed up {fmtDate(m.createdAt)} · language {m.language?.toUpperCase()}</p>
          </div>
        </div>
        <a className="btn btn--soft" href={`/c/${m.slug}`} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Open their card</a>
      </header>

      {m.suspended && <div className="banner banner--danger" style={{ borderRadius: 14 }}><Ban size={18} /> <span>Suspended {m.suspendedAt ? fmtDate(m.suspendedAt) : ''}{m.suspendedReason ? ` — ${m.suspendedReason}` : ''}. The owner can't log in and customers can't collect stamps.</span></div>}

      <div className="tiles">
        <div className="tile tile--coral"><span className="tile__label">Customers</span><b className="tile__value">{d.stats.customers}</b><small className="tile__sub">last activity {ago(d.stats.lastActivity)}</small></div>
        <div className="tile tile--violet"><span className="tile__label">Stamps 30 days</span><b className="tile__value">{d.stats.stamps30}</b><small className="tile__sub">{d.stats.totalStamps} all-time</small></div>
        <div className="tile tile--green"><span className="tile__label">Rewards 30 days</span><b className="tile__value">{d.stats.rewards30}</b><small className="tile__sub">{d.stats.totalRewards} all-time</small></div>
        <div className="tile tile--amber"><span className="tile__label">Subscription</span><div style={{ margin: '6px 0' }}><StatusChip status={m.status} sub={s} /></div><small className="tile__sub">{subLine}</small></div>
      </div>

      <div className="grid-2-1">
        <section className="panel panel--flush">
          <div className="tabs tabs--panel">
            {[['customers', `Customers (${d.customers.length})`], ['activity', 'Activity'], ['offers', `Offers (${(m.offers || []).length})`]].map(([k, l]) => <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}</button>)}
          </div>
          {tab === 'customers' && (
            <>
              <div className="toolbar"><div className="search"><Search size={16} /><input placeholder="Search customers" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Name</th><th>Card</th><th>Visits</th><th>Rewards</th><th>Last visit</th><th>Joined</th></tr></thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.membershipId} onClick={() => openCustomer(c.customerId)}>
                        <td><div className="who"><span className="avatar">{(c.name || '?').slice(0, 1)}</span><div><b>{c.name || '—'}</b><small>{c.email || c.phone || 'no contact'}</small></div></div></td>
                        <td>{c.stamps}/{m.program.stampsRequired}</td>
                        <td>{c.visits}</td>
                        <td>{c.rewardsRedeemed}</td>
                        <td>{ago(c.lastStampAt)}</td>
                        <td className="muted">{fmtDate(c.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {customers.length === 0 && <p className="empty">No customers.</p>}
              </div>
            </>
          )}
          {tab === 'activity' && <div style={{ padding: '6px 20px 16px' }}><ActivityList rows={d.activity} showMerchant={false} onCustomer={openCustomer} /></div>}
          {tab === 'offers' && (
            <div className="stack" style={{ padding: 20 }}>
              {(m.offers || []).length === 0 ? <p className="empty">No offers.</p> : m.offers.map((o) => (
                <div key={o.id} className="mini-offer"><Megaphone size={16} /><div><b>{o.title}</b> <span className="chip">{o.type}</span> {!o.active && <span className="chip chip--paused">paused</span>}<br /><small className="muted">{o.startsOn} → {o.endsOn || 'no end'} · {o.description}</small></div></div>
              ))}
            </div>
          )}
        </section>

        <div className="stack">
          <section className="panel">
            <header className="panel__head"><h2>Their card</h2></header>
            <LoyaltyCard businessName={m.businessName} program={m.program} stamps={Math.ceil(m.program.stampsRequired / 2)} labels={{ reward: 'Reward' }} />
            <dl className="dl">
              <dt>Rules</dt><dd>{m.program.stampsRequired} stamps · {m.program.cooldownHours}h cooldown{m.program.requireCounterCode ? ' · counter code only' : ''}</dd>
              <dt>Staff PIN</dt><dd>{m.staffPin}</dd>
              <dt>Card link</dt><dd>/c/{m.slug}</dd>
            </dl>
          </section>
          <section className="panel">
            <header className="panel__head"><h2>Owner</h2></header>
            <div className="contact-list">
              <a href={`mailto:${m.email}`}><Mail size={15} /> {m.email}</a>
              {m.phone && <a href={`tel:${m.phone}`}><Phone size={15} /> {m.phone}</a>}
              {m.address && <span><MapPin size={15} /> {m.address}, {m.city}</span>}
              {m.vatNumber && <span>VAT {m.vatNumber}</span>}
              {s.stripeCustomerId && <a href={`https://dashboard.stripe.com/customers/${s.stripeCustomerId}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open in Stripe</a>}
            </div>
          </section>
          <section className="panel stack">
            <h2>Support actions</h2>
            <div className="admin-actions">
              <button className="btn btn--soft btn--sm" onClick={() => act('extend_trial', { days: 14 })}><Clock size={15} /> Extend trial 14 days</button>
              {s.comp ? <button className="btn btn--soft btn--sm" onClick={() => act('uncomp')}><Sparkles size={15} /> Remove free account</button>
                : <button className="btn btn--soft btn--sm" onClick={() => act('comp')}><Sparkles size={15} /> Give free account</button>}
              {m.suspended ? <button className="btn btn--soft btn--sm" onClick={() => act('unsuspend')}><CheckCircle2 size={15} /> Reactivate</button>
                : <button className="btn btn--soft btn--sm danger" onClick={() => { const reason = window.prompt('Reason for suspending (shown only to admins)'); if (reason !== null) act('suspend', { reason }); }}><Ban size={15} /> Suspend</button>}
              <button className="btn btn--ghost btn--sm danger" onClick={() => setDel(true)}><Trash2 size={15} /> Delete business</button>
            </div>
            <label className="field">
              <span className="field__label">Private admin note</span>
              <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. called on 3 Dec, wants a PDF poster" />
            </label>
            <div><button className="btn btn--dark btn--sm" onClick={() => act('note', { note })} disabled={note === (m.adminNote || '')}>Save note</button></div>
          </section>
        </div>
      </div>

      <Modal open={del} onClose={() => setDel(false)} title="Delete this business?">
        <div className="stack">
          <p>This permanently deletes <b>{m.businessName}</b>, its card and all {d.customers.length} customer records. It can't be undone.</p>
          <input className="plain-input" placeholder={`Type ${m.slug} to confirm`} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <div className="modal__foot">
            <button className="btn btn--ghost" onClick={() => setDel(false)}>Cancel</button>
            <button className="btn btn--danger" disabled={confirm !== m.slug} onClick={remove}><Trash2 size={15} /> Delete</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
