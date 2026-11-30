import { useState } from 'react';
import { Monitor, Printer, Download, KeyRound, Copy, RotateCcw, Info, ExternalLink } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.jsx';
import { useSession } from '../../shared/lib/session.jsx';
import { api, errorText } from '../../shared/lib/api.js';
import { QrImage, Field, useToast } from '../../shared/components/ui.jsx';
import StampIcon from '../../shared/components/StampIcon.jsx';
import { TIERS, hasBigCard, tierProgram, tierRule } from '../../shared/lib/tiers.js';

export default function QrCodes() {
  const { t } = useI18n();
  const { merchant, setMerchant } = useSession();
  const toast = useToast();
  const [pin, setPin] = useState('');
  const origin = window.location.origin;
  const cardUrl = `${origin}/c/${merchant.slug}`;
  const posterUrl = `${cardUrl}?s=poster`;
  const p = merchant.program;

  const savePin = async (e) => {
    e.preventDefault();
    try { const { merchant: m } = await api('/merchant/staff-pin', { method: 'PUT', body: { pin } }); setMerchant(m); setPin(''); toast(t('common.saved')); } catch (err) { toast(errorText(t, err), 'error'); }
  };
  const rotate = async () => {
    const { merchant: m } = await api('/merchant/rotate-qr-secret', { method: 'POST' });
    setMerchant(m); toast(t('common.saved'));
  };
  const two = hasBigCard(p);
  const posterFor = (k) => (k === 'big' ? `${posterUrl}&k=big` : posterUrl);
  const downloadQr = async () => {
    const QR = await import('qrcode');
    for (const k of TIERS(p)) {
      const url = await QR.toDataURL(posterFor(k), { width: 1200, margin: 2 });
      const a = document.createElement('a');
      a.href = url; a.download = `${merchant.slug}-qr${k === 'big' ? '-big-orders' : ''}.png`; a.click();
    }
  };
  const copy = async () => { await navigator.clipboard.writeText(cardUrl); toast(t('common.copied')); };

  return (
    <div className="page">
      <header className="page__head no-print">
        <div><h1>{t('qr.title')}</h1><p className="muted">{t('qr.sub')}</p></div>
      </header>

      <div className="qr-grid">
        <section className="panel qr-counter no-print">
          <div className="qr-counter__icon"><Monitor size={26} /></div>
          <h2>{t('qr.counterT')}</h2>
          <p className="muted">{t('qr.counterD')}</p>
          <a className="btn btn--primary btn--lg" href="/counter" target="_blank" rel="noreferrer"><Monitor size={18} /> {t('qr.openCounter')}</a>
          <div className="qr-counter__mock">
            <div className="qr-counter__screen" style={{ background: p.colors.bg, color: p.colors.text }}>
              <small>{merchant.businessName}</small>
              <div className="qr-counter__qr"><QrImage value={`${cardUrl}?t=preview`} size={92} /></div>
              <small>{t('counter.scan')}</small>
            </div>
          </div>
          <hr />
          <div className="pin-box">
            <h3><KeyRound size={18} /> {t('qr.pinT')}</h3>
            <p className="muted small">{t('qr.pinD')}</p>
            <div className="pin-box__value">{merchant.staffPin}</div>
            <form onSubmit={savePin} className="inline-form">
              <input inputMode="numeric" pattern="\d{4,6}" maxLength={6} placeholder={t('qr.newPin')} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
              <button className="btn btn--soft btn--sm" disabled={pin.length < 4}>{t('qr.changePin')}</button>
            </form>
          </div>
          <button className="btn btn--ghost btn--sm" onClick={rotate} title={t('qr.rotateD')}><RotateCcw size={15} /> {t('qr.rotate')}</button>
        </section>

        <section className="panel qr-poster-panel">
          <div className="no-print">
            <h2>{t('qr.posterT')}</h2>
            <p className="muted">{t('qr.posterD')}</p>
            {p.requireCounterCode && <p className="note"><Info size={16} /> {t('qr.posterOff')}</p>}
          </div>

          {two && <p className="note no-print"><Info size={16} /> {t('tiers.postersNote')}</p>}
          <div className={two ? 'poster-pair' : ''}>
            {TIERS(p).map((k) => {
              const tp = tierProgram(p, k);
              return (
                <div className="poster" key={k} style={{ '--bg': p.colors.bg, '--accent': p.colors.accent, '--fg': p.colors.text }}>
                  <div className="poster__top">
                    {p.logo ? <img src={p.logo} alt="" className="poster__logo" /> : <div className="poster__icon"><StampIcon name={p.icon} size={30} /></div>}
                    <strong>{merchant.businessName}</strong>
                  </div>
                  {two && <div className="poster__rule">{tierRule(t, p, k)}</div>}
                  <h2 className="poster__headline">{two ? tp.name : t('qr.posterHeadline')}</h2>
                  <div className="poster__qr"><QrImage value={posterFor(k)} size={two ? 180 : 220} /></div>
                  <p className="poster__sub">{t('qr.posterSub')}</p>
                  <div className="poster__reward">{t('qr.posterReward', { n: tp.stampsRequired, reward: tp.reward })}</div>
                </div>
              );
            })}
          </div>

          <div className="row-actions no-print">
            <button className="btn btn--primary" onClick={() => window.print()}><Printer size={16} /> {t('qr.print')}</button>
            <button className="btn btn--soft" onClick={downloadQr}><Download size={16} /> {t('qr.download')}</button>
          </div>
          <Field label={t('qr.link')} className="no-print">
            <div className="copy-field">
              <input readOnly value={cardUrl} onFocus={(e) => e.target.select()} />
              <button type="button" className="icon-btn" onClick={copy} title={t('common.copy')}><Copy size={16} /></button>
              <a className="icon-btn" href={cardUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} /></a>
            </div>
          </Field>
        </section>
      </div>
    </div>
  );
}
