import { useMemo, useState, useEffect } from 'react';
import { Upload, Trash2, Gift, Paintbrush, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.jsx';
import { useSession } from '../../shared/lib/session.jsx';
import { api, errorText } from '../../shared/lib/api.js';
import { Field, Toggle, useToast } from '../../shared/components/ui.jsx';
import StampIcon, { ICONS } from '../../shared/components/StampIcon.jsx';
import { PALETTES } from '../../shared/lib/palettes.js';
import { CustomerPreview } from '../../customer/CardPage.jsx';

// Shrinks an uploaded logo to max 256px so it stays small (stored with the card)
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 256 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let url = c.toDataURL('image/png');
      if (url.length > 280_000) url = c.toDataURL('image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
      url.length > 280_000 ? reject(new Error('too_big')) : resolve(url);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export default function Designer() {
  const { t } = useI18n();
  const { merchant, setMerchant } = useSession();
  const toast = useToast();
  const [p, setP] = useState(merchant.program);
  const [tab, setTab] = useState('reward');
  const [previewStamps, setPreviewStamps] = useState(Math.min(3, merchant.program.stampsRequired - 1));
  const [busy, setBusy] = useState(false);
  const dirty = useMemo(() => JSON.stringify(p) !== JSON.stringify(merchant.program), [p, merchant.program]);
  const set = (k, v) => setP((cur) => ({ ...cur, [k]: v }));
  const big = { enabled: false, name: t('tiers.defaultName'), stampsRequired: 5, reward: '', rewardDetails: '', minAmount: 20, ...p.bigCard };
  const setBig = (k, v) => set('bigCard', { ...big, [k]: v });
  const hours = p.stampHours || { enabled: false, from: '11:00', to: '22:00' };
  const setColor = (k, v) => setP((cur) => ({ ...cur, colors: { ...cur.colors, [k]: v } }));

  useEffect(() => { if (previewStamps > p.stampsRequired) setPreviewStamps(p.stampsRequired); }, [p.stampsRequired, previewStamps]);
  useEffect(() => {
    const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async () => {
    setBusy(true);
    try {
      const { merchant: m } = await api('/merchant/program', { method: 'PUT', body: p });
      setMerchant(m); setP(m.program);
      toast(t('common.saved'));
    } catch (err) { toast(errorText(t, err), 'error'); } finally { setBusy(false); }
  };

  const onLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { set('logo', await resizeImage(file)); } catch { toast(t('designer.logoTooBig'), 'error'); }
  };

  const tabs = [['reward', Gift, t('designer.tabReward')], ['look', Paintbrush, t('designer.tabLook')], ['rules', ShieldCheck, t('designer.tabRules')]];

  return (
    <div className="page">
      <header className="page__head">
        <div><h1>{t('designer.title')}</h1><p className="muted">{t('designer.sub')}</p></div>
        <div className="page__actions">
          {dirty && <span className="unsaved">{t('designer.unsaved')}</span>}
          <button className="btn btn--primary" onClick={save} disabled={!dirty || busy}>{t('common.save')}</button>
        </div>
      </header>

      <div className="designer">
        <section className="panel designer__form">
          <div className="tabs">
            {tabs.map(([id, Icon, label]) => (
              <button key={id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}><Icon size={16} /> {label}</button>
            ))}
          </div>

          {tab === 'reward' && (
            <div className="stack">
              {big.enabled && <div className="tier-head"><span className="tier-head__n">1</span><div><b>{t('tiers.mainTitle')}</b><small>{t('tiers.mainRule', { amount: `€${big.minAmount}` })}</small></div></div>}
              <Field label={t('designer.cardName')}><input value={p.name} maxLength={60} onChange={(e) => set('name', e.target.value)} /></Field>
              <Field label={t('designer.stampsRequired')} hint={t('designer.stampsHint')}>
                <div className="stepper">
                  <input type="range" min={2} max={20} value={p.stampsRequired} onChange={(e) => set('stampsRequired', Number(e.target.value))} />
                  <b>{p.stampsRequired}</b>
                </div>
              </Field>
              <Field label={t('designer.reward')}><input value={p.reward} maxLength={80} placeholder={t('designer.rewardPh')} onChange={(e) => set('reward', e.target.value)} /></Field>
              <Field label={t('designer.rewardDetails')}><textarea rows={2} maxLength={300} value={p.rewardDetails} placeholder={t('designer.rewardDetailsPh')} onChange={(e) => set('rewardDetails', e.target.value)} /></Field>
              <div className={`tier-box ${big.enabled ? 'is-on' : ''}`}>
                <Toggle checked={big.enabled} onChange={(v) => setBig('enabled', v)} label={t('tiers.toggle')} hint={t('tiers.toggleHint')} />
                {big.enabled && (
                  <div className="stack">
                    <div className="tier-head"><span className="tier-head__n">2</span><div><b>{t('tiers.bigTitle')}</b><small>{t('tiers.bigRule', { amount: `€${big.minAmount}` })}</small></div></div>
                    <Field label={t('tiers.amount')} hint={t('tiers.amountHint')}>
                      <div className="money-input"><span>€</span><input type="number" min={1} max={1000} value={big.minAmount} onChange={(e) => setBig('minAmount', Number(e.target.value))} /></div>
                    </Field>
                    <Field label={t('designer.cardName')}><input value={big.name} maxLength={60} onChange={(e) => setBig('name', e.target.value)} /></Field>
                    <Field label={t('designer.stampsRequired')}>
                      <div className="stepper">
                        <input type="range" min={2} max={20} value={big.stampsRequired} onChange={(e) => setBig('stampsRequired', Number(e.target.value))} />
                        <b>{big.stampsRequired}</b>
                      </div>
                    </Field>
                    <Field label={t('designer.reward')}><input value={big.reward} maxLength={80} placeholder={t('tiers.rewardPh')} onChange={(e) => setBig('reward', e.target.value)} /></Field>
                    <Field label={t('designer.rewardDetails')}><textarea rows={2} maxLength={300} value={big.rewardDetails} onChange={(e) => setBig('rewardDetails', e.target.value)} /></Field>
                  </div>
                )}
              </div>
              <Field label={t('designer.welcome')}><textarea rows={2} maxLength={200} value={p.welcome} onChange={(e) => set('welcome', e.target.value)} /></Field>
              <Field label={t('designer.terms')}><textarea rows={3} maxLength={600} value={p.terms} onChange={(e) => set('terms', e.target.value)} /></Field>
            </div>
          )}

          {tab === 'look' && (
            <div className="stack">
              <Field label={t('designer.logo')} hint={t('designer.logoHint')}>
                <div className="logo-up">
                  <div className="logo-up__img" style={{ background: p.colors.bg }}>{p.logo ? <img src={p.logo} alt="" /> : <Upload size={20} color={p.colors.text} />}</div>
                  <label className="btn btn--soft btn--sm"><Upload size={15} /> {t('designer.uploadLogo')}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onLogo} /></label>
                  {p.logo && <button type="button" className="btn btn--ghost btn--sm" onClick={() => set('logo', '')}><Trash2 size={15} /> {t('designer.removeLogo')}</button>}
                </div>
              </Field>
              <div className="field">
                <span className="field__label">{t('designer.layout')}</span>
                <div className="seg">
                  {['classic', 'bold', 'minimal'].map((l) => <button key={l} type="button" className={p.layout === l ? 'is-on' : ''} onClick={() => set('layout', l)}>{t(`designer.layouts.${l}`)}</button>)}
                </div>
              </div>
              <div className="field">
                <span className="field__label">{t('designer.presets')}</span>
                <div className="palettes">
                  {PALETTES.map((pal, i) => (
                    <button key={i} type="button" className={`palette ${JSON.stringify(pal) === JSON.stringify(p.colors) ? 'is-on' : ''}`} onClick={() => set('colors', pal)} style={{ background: pal.bg }} aria-label={`Palette ${i + 1}`}>
                      <span style={{ background: pal.accent }} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="colors">
                {['bg', 'accent', 'text'].map((k) => (
                  <label key={k} className="color">
                    <input type="color" value={p.colors[k]} onChange={(e) => setColor(k, e.target.value)} />
                    <span><b>{t(`designer.${k}`)}</b><code>{p.colors[k]}</code></span>
                  </label>
                ))}
              </div>
              <div className="field">
                <span className="field__label">{t('designer.icon')}</span>
                <div className="icons">
                  {Object.keys(ICONS).map((name) => (
                    <button key={name} type="button" className={p.icon === name ? 'is-on' : ''} onClick={() => set('icon', name)} aria-label={name}><StampIcon name={name} size={20} /></button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span className="field__label">{t('designer.pattern')}</span>
                <div className="seg">
                  {['none', 'dots', 'waves', 'grid'].map((x) => <button key={x} type="button" className={p.pattern === x ? 'is-on' : ''} onClick={() => set('pattern', x)}>{t(`designer.patterns.${x}`)}</button>)}
                </div>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="stack">
              <Field label={t('designer.cooldown')} hint={t('designer.cooldownHint')}>
                <select value={p.cooldownHours} onChange={(e) => set('cooldownHours', Number(e.target.value))}>
                  <option value={0}>{t('designer.noLimit')}</option>
                  {[1, 2, 4, 8, 12, 24, 48, 72, 168].map((h) => <option key={h} value={h}>{t('designer.hours', { n: h })}</option>)}
                </select>
              </Field>
              <Toggle checked={!!p.stampHours?.enabled} onChange={(v) => set('stampHours', { ...hours, enabled: v })} label={t('designer.stampHours')} hint={t('designer.stampHoursHint')} />
              {p.stampHours?.enabled && (
                <div className="row2">
                  <Field label={t('designer.stampFrom')}><input type="time" value={hours.from} onChange={(e) => set('stampHours', { ...hours, from: e.target.value })} /></Field>
                  <Field label={t('designer.stampTo')}><input type="time" value={hours.to} onChange={(e) => set('stampHours', { ...hours, to: e.target.value })} /></Field>
                </div>
              )}
              <Toggle checked={p.requireCounterCode} onChange={(v) => set('requireCounterCode', v)} label={t('designer.requireCounter')} hint={t('designer.requireCounterHint')} />
              <Field label={t('designer.validUntil')} hint={t('designer.validUntilHint')}>
                <input type="date" value={p.validUntil} onChange={(e) => set('validUntil', e.target.value)} />
              </Field>
            </div>
          )}
        </section>

        <section className="designer__preview">
          <div className="designer__phone">
            <CustomerPreview merchant={merchant} program={p} stamps={previewStamps} />
          </div>
          <div className="designer__slider">
            <span>{t('designer.previewStamps')}</span>
            <input type="range" min={0} max={p.stampsRequired} value={previewStamps} onChange={(e) => setPreviewStamps(Number(e.target.value))} />
            <b>{previewStamps}/{p.stampsRequired}</b>
          </div>
        </section>
      </div>
    </div>
  );
}
