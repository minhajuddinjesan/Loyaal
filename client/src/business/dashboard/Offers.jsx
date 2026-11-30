import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Megaphone, Trash2, Pause, Play, Pencil, CalendarClock, GraduationCap } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.jsx';
import { useSession } from '../../shared/lib/session.jsx';
import { api, errorText } from '../../shared/lib/api.js';
import { Field, Modal, useToast } from '../../shared/components/ui.jsx';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());

function offerState(o) {
  const d = today();
  if (!o.active) return 'paused';
  if (o.startsOn > d) return 'scheduled';
  if (o.endsOn && o.endsOn < d) return 'ended';
  return 'active';
}

const empty = () => ({ title: '', description: '', type: 'double', bonusStamps: 1, badge: '', startsOn: today(), endsOn: '', active: true });

export default function Offers() {
  const { t, fmtDate } = useI18n();
  const { merchant, setMerchant } = useSession();
  const toast = useToast();
  const [editing, setEditing] = useState(null); // offer object or null
  const [busy, setBusy] = useState(false);
  const offers = merchant.offers || [];
  const [params, setParams] = useSearchParams();
  const newStudent = () => setEditing({ ...empty(), type: 'student', title: t('offers.studentTitlePh'), badge: '-10%' });
  useEffect(() => { if (params.get('new') === 'student') { newStudent(); setParams({}, { replace: true }); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn) => {
    setBusy(true);
    try { const { merchant: m } = await fn(); setMerchant(m); return true; } catch (err) { toast(errorText(t, err), 'error'); return false; } finally { setBusy(false); }
  };

  const save = async (e) => {
    e.preventDefault();
    const ok = await run(() => (editing.id
      ? api(`/merchant/offers/${editing.id}`, { method: 'PUT', body: editing })
      : api('/merchant/offers', { method: 'POST', body: editing })));
    if (ok) { setEditing(null); toast(t('common.saved')); }
  };

  const toggle = (o) => run(() => api(`/merchant/offers/${o.id}`, { method: 'PUT', body: { active: !o.active } }));
  const remove = (o) => window.confirm(t('offers.confirmDelete')) && run(() => api(`/merchant/offers/${o.id}`, { method: 'DELETE' }));
  const set = (k) => (e) => setEditing({ ...editing, [k]: e.target.value });

  return (
    <div className="page">
      <header className="page__head">
        <div><h1>{t('offers.title')}</h1><p className="muted">{t('offers.sub')}</p></div>
        <div className="row-actions">
          <button className="btn btn--soft" onClick={newStudent}><GraduationCap size={18} /> {t('offers.newStudent')}</button>
          <button className="btn btn--primary" onClick={() => setEditing(empty())}><Plus size={18} /> {t('offers.new')}</button>
        </div>
      </header>

      {offers.length === 0 ? (
        <div className="panel empty-state">
          <Megaphone size={34} />
          <p>{t('offers.empty')}</p>
          <button className="btn btn--primary" onClick={() => setEditing({ ...empty(), title: t('offers.offerTitlePh') })}><Plus size={18} /> {t('offers.new')}</button>
        </div>
      ) : (
        <div className="offers">
          {offers.map((o) => {
            const st = offerState(o);
            return (
              <article className={`offer offer--${st}`} key={o.id}>
                <div className="offer__badge">{o.type === 'double' ? '×2' : o.type === 'bonus' ? `+${o.bonusStamps}` : o.type === 'student' ? <GraduationCap size={20} /> : <Megaphone size={18} />}</div>
                <div className="offer__body">
                  <div className="offer__top"><h3>{o.title}{o.type === 'student' && o.badge ? ` · ${o.badge}` : ''}</h3><span className={`chip chip--${st}`}>{t(`offers.${st}`)}</span></div>
                  {o.description && <p>{o.description}</p>}
                  <small><CalendarClock size={14} /> {fmtDate(o.startsOn)}{o.endsOn ? ` → ${fmtDate(o.endsOn)}` : ''} · {t(`offers.types.${o.type}`)}</small>
                </div>
                <div className="offer__actions">
                  <button className="icon-btn" title={t('common.edit')} onClick={() => setEditing(o)}><Pencil size={16} /></button>
                  <button className="icon-btn" title={o.active ? t('offers.pause') : t('offers.resume')} onClick={() => toggle(o)} disabled={busy}>{o.active ? <Pause size={16} /> : <Play size={16} />}</button>
                  <button className="icon-btn danger" title={t('common.delete')} onClick={() => remove(o)} disabled={busy}><Trash2 size={16} /></button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t('common.edit') : t('offers.new')}>
        {editing && (
          <form className="stack" onSubmit={save}>
            <Field label={t('offers.offerTitle')}><input required maxLength={60} value={editing.title} placeholder={t('offers.offerTitlePh')} onChange={set('title')} /></Field>
            <Field label={t('offers.description')}><textarea rows={2} maxLength={240} value={editing.description} onChange={set('description')} /></Field>
            <div className="field">
              <span className="field__label">{t('offers.type')}</span>
              <div className="seg">
                {['double', 'bonus', 'promo', 'student'].map((x) => <button type="button" key={x} className={editing.type === x ? 'is-on' : ''} onClick={() => setEditing({ ...editing, type: x })}>{t(`offers.types.${x}`)}</button>)}
              </div>
              <span className="field__hint">{t(`offers.typeHints.${editing.type}`)}</span>
            </div>
            {editing.type === 'student' && (
              <Field label={t('offers.badge')} hint={t('offers.badgeHint')}><input maxLength={12} value={editing.badge || ''} placeholder="-15%" onChange={set('badge')} /></Field>
            )}
            {editing.type === 'bonus' && (
              <Field label={t('offers.bonusStamps')}><input type="number" min={1} max={10} value={editing.bonusStamps} onChange={(e) => setEditing({ ...editing, bonusStamps: Number(e.target.value) })} /></Field>
            )}
            <div className="row2">
              <Field label={t('offers.startsOn')}><input type="date" required value={editing.startsOn} onChange={set('startsOn')} /></Field>
              <Field label={t('offers.endsOn')} hint={t('offers.endsHint')}><input type="date" min={editing.startsOn} value={editing.endsOn} onChange={set('endsOn')} /></Field>
            </div>
            <div className="modal__foot">
              <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>{t('common.cancel')}</button>
              <button className="btn btn--primary" disabled={busy}>{t('common.save')}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
