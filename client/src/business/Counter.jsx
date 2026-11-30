// Full-screen rotating QR code for a tablet at the counter.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Maximize, PauseCircle } from 'lucide-react';
import { useI18n } from '../shared/i18n/index.jsx';
import { useSession, subscriptionInfo } from '../shared/lib/session.jsx';
import { api } from '../shared/lib/api.js';
import { QrImage } from '../shared/components/ui.jsx';
import StampIcon from '../shared/components/StampIcon.jsx';
import { hasBigCard, tierProgram, tierRule } from '../shared/lib/tiers.js';

export default function Counter() {
  const { t } = useI18n();
  const { merchant } = useSession();
  const [code, setCode] = useState(null);
  const [left, setLeft] = useState(30);
  const p = merchant.program;
  const live = subscriptionInfo(merchant).live;

  useEffect(() => {
    let timer;
    let expiresAt = 0;
    const load = async () => {
      try {
        const d = await api('/merchant/counter-token');
        setCode(d);
        expiresAt = Date.now() + d.expiresInMs;
        timer = setTimeout(load, d.expiresInMs + 150);
      } catch { timer = setTimeout(load, 5000); }
    };
    load();
    const tick = setInterval(() => setLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))), 250);
    let wake;
    navigator.wakeLock?.request('screen').then((w) => { wake = w; }).catch(() => {});
    return () => { clearTimeout(timer); clearInterval(tick); wake?.release?.(); };
  }, []);

  const two = hasBigCard(p) && code?.big;
  const link = (token) => `${window.location.origin}/c/${code.slug}?t=${token}`;
  const ring = (
    <svg className="counter__ring" viewBox="0 0 100 100" aria-hidden="true">
      <rect x="2" y="2" width="96" height="96" rx="10" pathLength="100" style={{ strokeDashoffset: 100 - (left / 30) * 100 }} />
    </svg>
  );
  const full = () => document.documentElement.requestFullscreen?.().catch(() => {});

  return (
    <div className="counter" style={{ '--bg': p.colors.bg, '--accent': p.colors.accent, '--fg': p.colors.text }}>
      <div className="counter__tools">
        <button onClick={full} aria-label="Fullscreen"><Maximize size={18} /></button>
        <Link to="/dashboard/qr" aria-label={t('counter.exit')}><X size={20} /></Link>
      </div>
      <div className="counter__brand">
        {p.logo ? <img src={p.logo} alt="" /> : <span className="counter__icon"><StampIcon name={p.icon} size={34} /></span>}
        <h1>{merchant.businessName}</h1>
      </div>
      <h2 className="counter__title">{t('counter.scan')}</h2>
      {two ? (
        <div className="counter__pair">
          {[['main', code.token], ['big', code.big.token]].map(([k, token]) => {
            const tp = tierProgram(p, k);
            return (
              <div className="counter__tier" key={k}>
                <span className="counter__rule">{tierRule(t, p, k)}</span>
                <div className="counter__qr counter__qr--sm"><QrImage value={link(token)} size={250} key={token} />{ring}</div>
                <b className="counter__tiername">{tp.name}</b>
                <p className="counter__reward">{t('qr.posterReward', { n: tp.stampsRequired, reward: tp.reward })}</p>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <div className="counter__qr">
            {code ? <QrImage value={link(code.token)} size={320} key={code.token} /> : <div style={{ width: 320, height: 320 }} />}
            {ring}
          </div>
        </>
      )}
      <p className="counter__refresh">{t('counter.refresh', { s: left })}</p>
      {!two && <p className="counter__reward">{t('qr.posterReward', { n: p.stampsRequired, reward: p.reward })}</p>}
      {!live && <p className="counter__paused"><PauseCircle size={18} /> {t('counter.paused')}</p>}
    </div>
  );
}
