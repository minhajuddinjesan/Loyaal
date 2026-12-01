import { useEffect, useMemo, useState } from 'react';
import { Download, Search, Plus, Gift, Trash2, Mail, Phone, History, Users, Activity } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.jsx';
import { useSession } from '../../shared/lib/session.jsx';
import { api, errorText } from '../../shared/lib/api.js';
import { Drawer, Spinner, useToast } from '../../shared/components/ui.jsx';
import LoyaltyCard from '../../shared/components/LoyaltyCard.jsx';
import ActivityFeed, { PROBLEMS } from '../../shared/components/ActivityFeed.jsx';
import { TIERS, hasBigCard, tierProgram, tierStamps, tierRule } from '../../shared/lib/tiers.js';

export function CustomerDrawer({ id, onClose, onChange }) {
  const { t, fmtDate } = useI18n();
  const { merchant } = useSession();
  const toast = useToast();
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('activity');
  const [log, setLog] = useState(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const loadLog = () => api(`/merchant/customers/${id}/activity`).then((d) => setLog(d.activity)).catch(() => setLog([]));
  useEffect(() => { setC(null); setLog(null); if (id) { api(`/merchant/customers/${id}`).then((d) => setC(d.customer)); loadLog(); } }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (path, tier) => {
    setBusy(true);
    try {
      const { membership } = await api(`/merchant/customers/${id}/${path}`, { method: 'POST', body: { tier } });
      setC((cur) => ({ ...cur, ...membership }));
      loadLog();
      onChange();
    } catch (err) { toast(errorText(t, err), 'error'); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm(t('customers.confirmRemove'))) return;
    await api(`/merchant/customers/${id}`, { method: 'DELETE' });
    onChange(); onClose();
  };
  const p = merchant.program;

  return (
    <Drawer open={!!id} onClose={onClose}>
      {!c ? <Spinner /> : (
        <div className="cdrawer">
          <header className="cdrawer__head">
            <span className="avatar avatar--lg">{(c.name || '?').slice(0, 1)}</span>
            <div><h2>{c.name || '—'}</h2><small className="muted">{t('customers.joined')}: {fmtDate(c.createdAt)}</small></div>
          </header>
          {TIERS(p).map((k) => {
            const tp = tierProgram(p, k);
            const s = tierStamps(c, k);
            return (
              <div className="cdrawer__tier" key={k}>
                {hasBigCard(p) && <div className="cdrawer__tierhead"><b>{tp.name}</b><small className="muted">{tierRule(t, p, k)}</small></div>}
                <LoyaltyCard businessName={merchant.businessName} program={tp} stamps={s} compact labels={{ reward: t('common.reward'), ready: t('customers.ready') }} />
                <div className="cdrawer__actions">
                  <button className="btn btn--soft" onClick={() => act('stamp', k)} disabled={busy}><Plus size={16} /> {t('customers.addStamp')}</button>
                  <button className="btn btn--primary" onClick={() => act('redeem', k)} disabled={busy || s < tp.stampsRequired}><Gift size={16} /> {t('customers.redeem')}</button>
                </div>
              </div>
            );
          })}
          <div className="kv">
            <div><span>{t('customers.visits')}</span><b>{c.visits}</b></div>
            <div><span>{t('customers.rewards')}</span><b>{c.rewardsRedeemed + (c.bigRewardsRedeemed || 0)}</b></div>
            <div><span>{t('customers.totalStamps')}</span><b>{c.totalStamps + (c.bigTotalStamps || 0)}</b></div>
            <div><span>{t('customers.lastVisit')}</span><b>{c.lastStampAt ? fmtDate(c.lastStampAt) : t('customers.never')}</b></div>
          </div>
          {(c.email || c.phone) && (
            <div className="cdrawer__contact">
              <h4>{t('customers.contact')}</h4>
              {c.email && <a href={`mailto:${c.email}`}><Mail size={15} /> {c.email}</a>}
              {c.phone && <a href={`tel:${c.phone}`}><Phone size={15} /> {c.phone}</a>}
              <small className="muted">{t('customers.marketing')}: {c.marketingOptIn ? t('common.yes') : t('common.no')}</small>
            </div>
          )}
          <div className="seg cdrawer__tabs">
            <button type="button" className={tab === 'activity' ? 'is-on' : ''} onClick={() => setTab('activity')}><Activity size={14} /> {t('activity.customerTab')}</button>
            <button type="button" className={tab === 'history' ? 'is-on' : ''} onClick={() => setTab('history')}><History size={14} /> {t('customers.history')}</button>
          </div>
          {tab === 'activity' && (
            <div className="stack">
              <label className="check"><input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} /><span>{t('activity.onlyProblems')}</span></label>
              {!log ? <Spinner /> : <ActivityFeed rows={onlyProblems ? log.filter((a) => PROBLEMS.includes(a.type)) : log} cardName={hasBigCard(p) ? (tier) => tierProgram(p, tier === 'big' ? 'big' : 'main').name : null} />}
            </div>
          )}
          {tab === 'history' && (
          <ul className="timeline">
            {(c.history || []).map((h, i) => (
              <li key={i} className={`timeline__item timeline__item--${h.type}`}>
                <span className="timeline__dot" />
                <div>
                  <b>{h.type === 'redeem' ? `${t('customers.histRedeem')} · ${h.reward}` : (h.amount === 1 ? t('customers.histStamp', { n: 1 }) : t('customers.histStamps', { n: h.amount }))}{hasBigCard(p) && h.type === 'stamp' ? ` · ${tierProgram(p, h.tier === 'big' ? 'big' : 'main').name}` : ''}</b>
                  <small>{fmtDate(h.at, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}{h.offer ? ` · ${h.offer}` : ''}{h.staff ? ` · ${t('customers.viaStaff')}` : ''}</small>
                </div>
              </li>
            ))}
          </ul>
          )}
          <button className="btn btn--ghost danger" onClick={remove}><Trash2 size={16} /> {t('customers.removeCustomer')}</button>
        </div>
      )}
    </Drawer>
  );
}

export default function Customers() {
  const { t, fmtRelative, fmtDate } = useI18n();
  const { merchant } = useSession();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'lastStampAt', dir: -1 });
  const [open, setOpen] = useState(null);
  const p = merchant.program;

  const load = () => api('/merchant/customers').then((d) => setRows(d.customers));
  useEffect(() => { load(); }, []);

  const list = useMemo(() => {
    if (!rows) return [];
    const needle = q.trim().toLowerCase();
    const month = new Date(Date.now() - 30 * 86400_000).toISOString();
    return rows
      .filter((r) => !needle || [r.name, r.email, r.phone].some((v) => v?.toLowerCase().includes(needle)))
      .filter((r) => filter === 'all' || (filter === 'ready' ? TIERS(p).some((k) => tierStamps(r, k) >= tierProgram(p, k).stampsRequired) : (r.lastStampAt || r.createdAt) < month))
      .sort((a, b) => {
        const av = a[sort.key] ?? '', bv = b[sort.key] ?? '';
        return (av > bv ? 1 : av < bv ? -1 : 0) * sort.dir;
      });
  }, [rows, q, filter, sort, p]);

  const th = (key, label) => (
    <th onClick={() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : -1 }))} className={sort.key === key ? 'is-sorted' : ''}>
      {label} {sort.key === key ? (sort.dir === 1 ? '↑' : '↓') : ''}
    </th>
  );

  if (!rows) return <Spinner />;
  return (
    <div className="page">
      <header className="page__head">
        <div><h1>{t('customers.title')}</h1><p className="muted">{t('customers.sub', { n: rows.length })}</p></div>
        <a className="btn btn--soft" href="/api/merchant/customers.csv"><Download size={16} /> {t('customers.export')}</a>
      </header>

      {rows.length === 0 ? (
        <div className="panel empty-state"><Users size={34} /><p>{t('customers.empty')}</p></div>
      ) : (
        <section className="panel panel--flush">
          <div className="toolbar">
            <div className="search"><Search size={16} /><input placeholder={t('customers.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="seg seg--sm">
              {['all', 'ready', 'inactive'].map((f) => <button key={f} className={filter === f ? 'is-on' : ''} onClick={() => setFilter(f)}>{t(`customers.filter${f[0].toUpperCase()}${f.slice(1)}`)}</button>)}
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>{th('name', t('customers.name'))}{th('stamps', t('customers.progress'))}{th('visits', t('customers.visits'))}{th('rewardsRedeemed', t('customers.rewards'))}{th('lastStampAt', t('customers.lastVisit'))}{th('createdAt', t('customers.joined'))}</tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r._id} onClick={() => setOpen(r._id)}>
                    <td><div className="who"><span className="avatar">{(r.name || '?').slice(0, 1)}</span><div><b>{r.name || '—'}</b><small>{r.email || r.phone}</small></div></div></td>
                    <td>
                      {TIERS(p).map((k) => {
                        const tp = tierProgram(p, k);
                        const s = tierStamps(r, k);
                        return (
                          <div key={k} className="progress-cell" title={tp.name}>
                            {hasBigCard(p) && <span className="progress-cell__tier">{k === 'big' ? '€€' : '€'}</span>}
                            {s >= tp.stampsRequired ? <span className="chip chip--ready"><Gift size={13} /> {t('customers.ready')}</span> : (
                              <><div className="mini-progress"><span style={{ width: `${(s / tp.stampsRequired) * 100}%` }} /></div><small>{s}/{tp.stampsRequired}</small></>
                            )}
                          </div>
                        );
                      })}
                    </td>
                    <td>{r.visits}</td>
                    <td>{r.rewardsRedeemed + (r.bigRewardsRedeemed || 0)}</td>
                    <td>{r.lastStampAt ? fmtRelative(r.lastStampAt) : t('customers.never')}</td>
                    <td className="muted">{fmtDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length === 0 && <p className="empty">{t('customers.noMatch')}</p>}
          </div>
        </section>
      )}
      <CustomerDrawer id={open} onClose={() => setOpen(null)} onChange={load} />
    </div>
  );
}
