import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Trash2, ShoppingBag, Star } from 'lucide-react';
import { useI18n, LANGS } from '../../shared/i18n/index.jsx';
import { useSession } from '../../shared/lib/session.jsx';
import { api, errorText } from '../../shared/lib/api.js';
import { Field, useToast } from '../../shared/components/ui.jsx';

const CATEGORIES = ['restaurant', 'cafe', 'bakery', 'frituur', 'bar', 'hair', 'retail', 'fitness', 'other'];

export default function Settings() {
  const { t } = useI18n();
  const { merchant, setMerchant } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [profile, setProfile] = useState({
    businessName: merchant.businessName, city: merchant.city, category: merchant.category, language: merchant.language,
    address: merchant.address, phone: merchant.phone, website: merchant.website, vatNumber: merchant.vatNumber,
  });
  const [links, setLinks] = useState({ orderUrl: merchant.orderUrl || '', reviewUrl: merchant.reviewUrl || '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [confirm, setConfirm] = useState('');
  const set = (k) => (e) => setProfile({ ...profile, [k]: e.target.value });

  const saveProfile = async (e) => {
    e.preventDefault();
    try { const { merchant: m } = await api('/merchant/profile', { method: 'PUT', body: profile }); setMerchant(m); toast(t('common.saved')); } catch (err) { toast(errorText(t, err), 'error'); }
  };
  const saveLinks = async (e) => {
    e.preventDefault();
    try { const { merchant: m } = await api('/merchant/profile', { method: 'PUT', body: links }); setMerchant(m); setLinks({ orderUrl: m.orderUrl || '', reviewUrl: m.reviewUrl || '' }); toast(t('common.saved')); } catch (err) { toast(errorText(t, err), 'error'); }
  };
  const savePw = async (e) => {
    e.preventDefault();
    try { await api('/auth/password', { method: 'PUT', body: pw }); setPw({ current: '', next: '' }); toast(t('settings.pwChanged')); } catch (err) { toast(errorText(t, err), 'error'); }
  };
  const del = async () => {
    try { await api('/merchant/account', { method: 'DELETE', body: { confirm } }); setMerchant(null); nav('/'); } catch (err) { toast(errorText(t, err), 'error'); }
  };

  return (
    <div className="page page--narrow">
      <header className="page__head"><div><h1>{t('settings.title')}</h1></div></header>

      <form className="panel stack" onSubmit={saveProfile}>
        <h2>{t('settings.profile')}</h2>
        <Field label={t('auth.businessName')}><input required value={profile.businessName} onChange={set('businessName')} maxLength={60} /></Field>
        <div className="row2">
          <Field label={t('auth.category')}><select value={profile.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}</select></Field>
          <Field label={t('auth.language')}><select value={profile.language} onChange={set('language')}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select></Field>
        </div>
        <div className="row2">
          <Field label={t('settings.address')}><input value={profile.address} onChange={set('address')} maxLength={160} /></Field>
          <Field label={t('auth.city')}><input value={profile.city} onChange={set('city')} maxLength={60} /></Field>
        </div>
        <div className="row2">
          <Field label={t('settings.phone')}><input value={profile.phone} onChange={set('phone')} maxLength={30} /></Field>
          <Field label={t('settings.website')}><input value={profile.website} onChange={set('website')} maxLength={120} /></Field>
        </div>
        <Field label={t('settings.vat')}><input value={profile.vatNumber} onChange={set('vatNumber')} placeholder="BE0123.456.789" maxLength={30} /></Field>
        <div><button className="btn btn--primary">{t('common.save')}</button></div>
      </form>

      <form className="panel stack" onSubmit={saveLinks}>
        <div><h2>{t('settings.links')}</h2><p className="muted small">{t('settings.linksSub')}</p></div>
        <Field label={<><ShoppingBag size={14} /> {t('settings.orderUrl')}</>} hint={t('settings.orderHint')}>
          <input type="url" inputMode="url" placeholder="https://www.your-shop.be" value={links.orderUrl} onChange={(e) => setLinks({ ...links, orderUrl: e.target.value })} maxLength={400} />
        </Field>
        <Field label={<><Star size={14} /> {t('settings.reviewUrl')}</>} hint={t('settings.reviewHint')}>
          <input inputMode="url" placeholder="https://g.page/r/…/review" value={links.reviewUrl} onChange={(e) => setLinks({ ...links, reviewUrl: e.target.value })} maxLength={400} />
        </Field>
        <div><button className="btn btn--primary">{t('common.save')}</button></div>
      </form>

      <form className="panel stack" onSubmit={savePw}>
        <h2>{t('settings.password')}</h2>
        <div className="row2">
          <Field label={t('settings.currentPw')}><input type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label={t('settings.newPw')} hint={t('auth.passwordHint')}><input type="password" autoComplete="new-password" minLength={8} required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
        </div>
        <div><button className="btn btn--soft">{t('settings.changePw')}</button></div>
      </form>

      <section className="panel stack">
        <h2>{t('settings.data')}</h2>
        <div><a className="btn btn--soft" href="/api/merchant/export"><Download size={16} /> {t('settings.exportData')}</a></div>
        <div className="danger-zone">
          <h3>{t('settings.deleteAccount')}</h3>
          <p className="muted small">{t('settings.deleteD')}</p>
          <div className="inline-form">
            <input placeholder={t('settings.deleteConfirm', { slug: merchant.slug })} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <button className="btn btn--danger" disabled={confirm !== merchant.slug} onClick={del}><Trash2 size={16} /> {t('common.delete')}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
