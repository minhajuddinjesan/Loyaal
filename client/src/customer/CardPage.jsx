// What a customer sees after scanning the QR code: join, collect stamps, claim the reward.
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Gift, Megaphone, Wallet, Plus, History, Lock, PartyPopper, Info, AlertTriangle, PauseCircle, MapPin, Phone, Globe, Delete, GraduationCap, ShoppingBag, Star, ArrowUpRight, Sparkles } from 'lucide-react';
import { useI18n } from '../shared/i18n/index.jsx';
import { useSession } from '../shared/lib/session.jsx';
import { api, customerStore, errorText } from '../shared/lib/api.js';
import LoyaltyCard from '../shared/components/LoyaltyCard.jsx';
import LangSwitch from '../shared/components/LangSwitch.jsx';
import { Field, Modal, Spinner, useToast } from '../shared/components/ui.jsx';
import { BRAND } from '../shared/components/Brand.jsx';
import { hasBigCard, tierProgram, tierStamps, tierRule } from '../shared/lib/tiers.js';

const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
const isAndroid = () => /Android/i.test(navigator.userAgent);

/** Pick which of the two cards to look at (only when the business has a second card). */
function TierSwitch({ program, membership, tier, onTier }) {
  const { t } = useI18n();
  return (
    <div className="ctiers" role="tablist">
      {['main', 'big'].map((k) => {
        const tp = tierProgram(program, k);
        const s = tierStamps(membership, k);
        const ready = membership && s >= tp.stampsRequired;
        return (
          <button key={k} type="button" role="tab" aria-selected={tier === k} className={`ctier ${tier === k ? 'is-on' : ''}`} onClick={() => onTier(k)}>
            {tier === k && <motion.span layoutId="ctier-pill" className="ctier__pill" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
            <b>{tp.name}</b>
            <small>{tierRule(t, program, k)}</small>
            <span className="ctier__count">{ready ? <Gift size={13} /> : null}{membership ? `${s}/${tp.stampsRequired}` : t('tiers.stampsN', { n: tp.stampsRequired })}</span>
          </button>
        );
      })}
    </div>
  );
}

function Progress({ program, stamps }) {
  const { t } = useI18n();
  const left = Math.max(0, program.stampsRequired - stamps);
  const pct = Math.min(100, (stamps / program.stampsRequired) * 100);
  return (
    <div className="cprog">
      <div className="cprog__text">
        {left === 0 ? <b className="cprog__ready"><Gift size={18} /> {t('card.ready')}</b> : <b>{left === 1 ? t('card.stampLeft') : t('card.stampsLeft', { n: left })}</b>}
      </div>
      <div className="cprog__bar"><motion.span initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: 'easeOut' }} /></div>
    </div>
  );
}

const GoogleG = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
    <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.9-6.2z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
  </svg>
);

/** Student deal: an eye-catching animated banner. Staff check the student card at the counter. */
function StudentOffer({ offer, preview }) {
  const { t, fmtDate } = useI18n();
  return (
    <motion.div className="cstudent" initial={preview ? false : { opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 170, damping: 16, delay: 0.35 }}>
      <span className="cstudent__shine" aria-hidden="true" />
      {[0, 1, 2, 3].map((i) => <Sparkles key={i} className={`cstudent__spark cstudent__spark--${i}`} size={14} aria-hidden="true" />)}
      <motion.div className="cstudent__cap" animate={{ rotate: [-8, 8, -8], y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}>
        <GraduationCap size={30} />
      </motion.div>
      <div className="cstudent__body">
        <span className="cstudent__tag">{t('card.studentTag')}</span>
        <b>{offer.title}</b>
        {offer.description && <p>{offer.description}</p>}
        {offer.endsOn ? <small>{t('card.ends', { date: fmtDate(offer.endsOn, { day: 'numeric', month: 'long' }) })}</small> : !offer.description && <small>{t('card.studentShow')}</small>}
      </div>
      {offer.badge && (
        <motion.div className="cstudent__badge" initial={preview ? false : { scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: -8 }} transition={{ type: 'spring', stiffness: 300, damping: 12, delay: 0.7 }}>
          {offer.badge}
        </motion.div>
      )}
    </motion.div>
  );
}

/** "Order online" + "Review us on Google" buttons, when the business has set those links. */
function CardLinks({ card }) {
  const { t } = useI18n();
  if (!card.orderUrl && !card.reviewUrl) return null;
  return (
    <div className="clinks">
      {card.orderUrl && (
        <a className="clink clink--order" href={card.orderUrl} target="_blank" rel="noopener noreferrer">
          <ShoppingBag size={20} />
          <span><b>{t('card.orderMore')}</b><small>{t('card.orderSub')}</small></span>
          <ArrowUpRight size={18} className="clink__arrow" />
        </a>
      )}
      {card.reviewUrl && (
        <a className="clink clink--review" href={card.reviewUrl} target="_blank" rel="noopener noreferrer">
          <GoogleG />
          <span><b>{t('card.review')}</b><small className="clink__stars">{[0, 1, 2, 3, 4].map((i) => <Star key={i} size={13} fill="currentColor" style={{ animationDelay: `${i * 0.12}s` }} />)}</small></span>
          <ArrowUpRight size={18} className="clink__arrow" />
        </a>
      )}
    </div>
  );
}

/** The customer screen itself (also rendered inside the designer's phone preview). */
export function CardView({ card, membership, animateStamp = -1, onClaim, wallet, preview = false, activeTier = 'main', children }) {
  const { t, fmtDate } = useI18n();
  const two = hasBigCard(card.program);
  const [tier, setTier] = useState(two ? activeTier : 'main');
  useEffect(() => { setTier(two ? activeTier : 'main'); }, [activeTier, two]);
  const p = tierProgram(card.program, tier);
  const stamps = tierStamps(membership, tier);
  const ready = stamps >= p.stampsRequired;
  return (
    <div className="cview" style={{ '--brand': p.colors.bg, '--brand-accent': p.colors.accent, '--brand-fg': p.colors.text }}>
      <div className="cview__bgblob" />
      <header className="cview__head">
        <span className="cview__biz">{card.businessName}</span>
        {!preview && <LangSwitch />}
      </header>

      {card.paused && <div className="cnote cnote--warn"><PauseCircle size={18} /> {t('card.paused')}</div>}
      {card.expired && <div className="cnote cnote--warn"><AlertTriangle size={18} /> {t('card.expired')}</div>}

      {two && <TierSwitch program={card.program} membership={membership} tier={tier} onTier={setTier} />}

      <motion.div key={tier} initial={preview ? false : { rotateX: 25, y: 30, opacity: 0 }} animate={{ rotateX: 0, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 16 }} className="cview__card">
        <LoyaltyCard businessName={card.businessName} program={p} stamps={stamps} animateStamp={tier === activeTier ? animateStamp : -1} labels={{ reward: t('common.reward'), ready: t('customers.ready') }} />
      </motion.div>

      {membership ? <Progress program={p} stamps={stamps} /> : <p className="cview__welcome">{p.welcome}</p>}

      {children}

      {membership && ready && (
        <motion.button className="btn btn--brand btn--lg btn--block cview__claim" onClick={() => onClaim(tier)} initial={{ scale: 0.9 }} animate={{ scale: [1, 1.04, 1] }} transition={{ repeat: Infinity, duration: 1.8 }}>
          <Gift size={20} /> {t('card.claim')}
        </motion.button>
      )}

      {membership && <CardLinks card={card} />}

      {membership && card.offers?.filter((o) => o.type === 'student').map((o) => <StudentOffer key={o.id} offer={o} preview={preview} />)}

      {card.offers?.filter((o) => o.type !== 'student').map((o) => (
        <div className="coffer" key={o.id}>
          <Megaphone size={18} />
          <div>
            <b>{o.title}</b>
            {o.description && <p>{o.description}</p>}
            {o.endsOn && <small>{t('card.ends', { date: fmtDate(o.endsOn, { day: 'numeric', month: 'long' }) })}</small>}
          </div>
        </div>
      ))}

      {membership && wallet}

      {membership && !preview && (
        <div className="csection">
          <div className="cstats">
            <span><b>{membership.visits}</b>{t('customers.visits')}</span>
            <span><b>{membership.rewardsRedeemed + (membership.bigRewardsRedeemed || 0)}</b>{t('customers.rewards')}</span>
            <span><b>{membership.totalStamps + (membership.bigTotalStamps || 0)}</b>{t('common.stamps')}</span>
          </div>
          {membership.history?.length > 0 && (
            <details className="chistory">
              <summary><History size={16} /> {t('card.history')}</summary>
              <ul>
                {membership.history.map((h, i) => (
                  <li key={i}>
                    <span>{h.type === 'redeem' ? <><Gift size={14} /> {t('customers.histRedeem')}</> : (h.amount === 1 ? t('customers.histStamp', { n: 1 }) : t('customers.histStamps', { n: h.amount }))}{two && ` · ${tierProgram(card.program, h.tier === 'big' ? 'big' : 'main').name}`}</span>
                    <small>{fmtDate(h.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {(p.rewardDetails || p.terms) && (
        <div className="csection cinfo">
          {p.rewardDetails && <><h4><Info size={15} /> {t('card.rewardDetails')}</h4><p>{p.rewardDetails}</p></>}
          {p.terms && <><h4>{t('card.termsTitle')}</h4><p>{p.terms}</p></>}
        </div>
      )}

      {(card.address || card.phone || card.website) && !preview && (
        <div className="ccontact">
          {card.address && <a href={`https://maps.google.com/?q=${encodeURIComponent(card.address)}`} target="_blank" rel="noreferrer"><MapPin size={15} /> {card.address}</a>}
          {card.phone && <a href={`tel:${card.phone}`}><Phone size={15} /> {card.phone}</a>}
          {card.website && <a href={card.website.startsWith('http') ? card.website : `https://${card.website}`} target="_blank" rel="noreferrer"><Globe size={15} /> {card.website.replace(/^https?:\/\//, '')}</a>}
        </div>
      )}
    </div>
  );
}

export function CustomerPreview({ merchant, program, stamps }) {
  const { t } = useI18n();
  const active = (merchant.offers || []).filter((o) => o.active);
  const offers = [...active.filter((o) => o.type === 'student').slice(0, 1), ...active.filter((o) => o.type !== 'student').slice(0, 1)];
  const card = { businessName: merchant.businessName, program, offers, orderUrl: merchant.orderUrl, reviewUrl: merchant.reviewUrl };
  const membership = { stamps, visits: stamps, rewardsRedeemed: 0, totalStamps: stamps, bigStamps: Math.min(2, program.bigCard?.stampsRequired || 0) };
  return (
    <div className="phone phone--sm">
      <div className="phone__notch" />
      <div className="phone__screen phone__screen--live">
        <CardView card={card} membership={membership} preview onClaim={() => {}}
          wallet={<div className="cwallet"><span className="wallet-btn wallet-btn--apple"><Wallet size={16} /> {t('card.addApple')}</span></div>} />
      </div>
    </div>
  );
}

function PinPad({ onSubmit, busy, error }) {
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  const press = (d) => setPin((p) => (p.length < 6 ? p + d : p));
  return (
    <div className="pinpad">
      <div className="pinpad__dots">{Array.from({ length: Math.max(4, pin.length) }, (_, i) => <span key={i} className={i < pin.length ? 'is-on' : ''} />)}</div>
      {error && <p className="form-error center">{error}</p>}
      <div className="pinpad__keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" onClick={() => press(d)}>{d}</button>)}
        <button type="button" onClick={() => setPin('')} aria-label="Clear" className="pinpad__muted">C</button>
        <button type="button" onClick={() => press('0')}>0</button>
        <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Delete" className="pinpad__muted"><Delete size={20} /></button>
      </div>
      <button className="btn btn--brand btn--lg btn--block" disabled={pin.length < 4 || busy} onClick={() => onSubmit(pin, () => setPin(''))}>
        <Lock size={16} /> {t('card.confirm')}
      </button>
    </div>
  );
}

function Celebration({ show, title, text, onDone }) {
  useEffect(() => { if (show) { const id = setTimeout(onDone, 3200); return () => clearTimeout(id); } }, [show, onDone]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="celebrate" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onDone}>
          {Array.from({ length: 28 }, (_, i) => (
            <motion.i key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, background: ['#ff5c39', '#ffd84d', '#5b3df5', '#22c55e', '#ff7ab6'][i % 5] }}
              initial={{ y: -40, rotate: 0 }} animate={{ y: '110vh', rotate: 360 * (i % 2 ? 1 : -1) }} transition={{ duration: 2.2 + (i % 5) * 0.3, delay: (i % 7) * 0.08, ease: 'easeIn' }} />
          ))}
          <motion.div className="celebrate__box" initial={{ scale: 0.6, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
            <PartyPopper size={44} />
            <h2>{title}</h2>
            {text && <p>{text}</p>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function CardPage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const { t, lang, fmtTime } = useI18n();
  const { config } = useSession();
  const toast = useToast();
  const scan = useRef({ token: params.get('t') || '', poster: params.get('s') === 'poster', tier: params.get('k') === 'big' ? 'big' : 'main' });
  const handled = useRef(false);

  const [state, setState] = useState({ loading: true });
  const [notice, setNotice] = useState(null);
  const [animateStamp, setAnimateStamp] = useState(-1);
  const [celebrate, setCelebrate] = useState(null);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimTier, setClaimTier] = useState('main');
  const [activeTier, setActiveTier] = useState(scan.current.tier);
  const [pinError, setPinError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', consent: false, marketingOptIn: false });

  // If this page crashes on a customer's phone, tell the business (shows in their activity log).
  useEffect(() => {
    const report = (message) => {
      try {
        const ct = customerStore.get();
        fetch(`/api/public/cards/${slug}/client-error`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', ...(ct && { 'x-customer-token': ct }) }, body: JSON.stringify({ message: String(message).slice(0, 300), where: 'card' }) }).catch(() => {});
      } catch { /* never let reporting break the page */ }
    };
    const onError = (e) => report(e.message || 'Script error');
    const onRejection = (e) => report(e.reason?.message || String(e.reason || 'Unhandled promise'));
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection); };
  }, [slug]);

  const applyStamp = (res) => {
    setState((s) => ({ ...s, card: res.card, membership: res.membership }));
    if (res.stamp?.ok) {
      const tier = res.stamp.tier || 'main';
      const tp = tierProgram(res.card.program, tier);
      setActiveTier(tier);
      setAnimateStamp(Math.min(tierStamps(res.membership, tier), tp.stampsRequired) - 1);
      const where = hasBigCard(res.card.program) ? t('tiers.addedTo', { card: tp.name }) : '';
      setCelebrate({ title: res.stamp.added > 1 ? t('card.stampsAdded', { n: res.stamp.added }) : t('card.stampAdded'), text: [where, res.stamp.offer ? t('card.offerApplied', { offer: res.stamp.offer }) : ''].filter(Boolean).join(' · ') });
    } else if (res.stamp && res.stamp.reason !== 'no_scan') {
      setNotice({ kind: 'warn', text: errorText(t, { code: res.stamp.reason }, { time: res.stamp.retryAt ? fmtTime(res.stamp.retryAt) : '', ...res.stamp.hours }) });
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await api(`/public/cards/${slug}${scan.current.token || scan.current.poster ? '?scan=1' : ''}`, { customer: true });
        if (!alive) return;
        setState({ loading: false, card: data.card, membership: data.membership });
        const { token, poster, tier } = scan.current;
        if ((token || poster) && params.toString()) setParams({}, { replace: true }); // don't re-stamp on refresh
        if (data.membership && (token || poster) && !handled.current) {
          handled.current = true;
          applyStamp(await api(`/public/cards/${slug}/stamp`, { method: 'POST', body: { token, poster, tier }, customer: true }));
        }
      } catch (err) {
        if (alive) setState({ loading: false, error: err.code });
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const join = async (e) => {
    e.preventDefault();
    setBusy(true); setNotice(null);
    try {
      const res = await api(`/public/cards/${slug}/join`, { method: 'POST', customer: true, body: { ...form, lang, ...scan.current } });
      customerStore.set(res.customerToken);
      handled.current = true;
      applyStamp(res);
      if (!res.stamp?.ok && res.stamp?.reason === 'no_scan') setNotice({ kind: 'info', text: t('card.howTo') });
    } catch (err) { setNotice({ kind: 'error', text: errorText(t, err) }); } finally { setBusy(false); }
  };

  const redeem = async (pin, clear) => {
    setBusy(true); setPinError('');
    try {
      const res = await api(`/public/cards/${slug}/redeem`, { method: 'POST', customer: true, body: { pin, tier: claimTier } });
      setState((s) => ({ ...s, card: res.card, membership: res.membership }));
      setClaimOpen(false);
      setAnimateStamp(-1);
      setCelebrate({ title: t('card.enjoy'), text: `${res.reward} — ${t('card.renewed')}` });
    } catch (err) { setPinError(errorText(t, err)); clear(); } finally { setBusy(false); }
  };

  const leave = async () => {
    if (!window.confirm(t('card.leaveConfirm'))) return;
    await api(`/public/cards/${slug}/me`, { method: 'DELETE', customer: true });
    setState((s) => ({ ...s, membership: null }));
  };

  const walletClick = (kind) => (e) => {
    if (!config[kind === 'apple' ? 'appleWallet' : 'googleWallet']) { e.preventDefault(); toast(t('card.walletSoon'), 'ok'); }
  };

  if (state.loading) return <div className="page-center"><Spinner /></div>;
  if (state.error) {
    return (
      <div className="page-center cempty">
        <AlertTriangle size={36} />
        <p>{state.error === 'card_not_found' ? t('card.notFound') : errorText(t, { code: state.error })}</p>
        <Link to="/wallet" className="btn btn--soft">{t('card.myCards')}</Link>
      </div>
    );
  }

  const { card, membership } = state;
  const ct = encodeURIComponent(customerStore.get());
  const showApple = !isAndroid();
  const showGoogle = !isIOS();
  const wallet = (
    <div className="cwallet">
      {showApple && <a className="wallet-btn wallet-btn--apple" href={`/api/wallet/${slug}/apple?ct=${ct}`} onClick={walletClick('apple')}><Wallet size={17} /> {t('card.addApple')}</a>}
      {showGoogle && <a className="wallet-btn wallet-btn--google" href={`/api/wallet/${slug}/google?ct=${ct}`} onClick={walletClick('google')}><Plus size={17} /> {t('card.addGoogle')}</a>}
    </div>
  );

  return (
    <div className="cpage">
      <CardView card={card} membership={membership} animateStamp={animateStamp} activeTier={activeTier} onClaim={(tier) => { setPinError(''); setClaimTier(tier); setClaimOpen(true); }} wallet={wallet}>
        {notice && <div className={`cnote cnote--${notice.kind}`}>{notice.kind === 'info' ? <Info size={18} /> : <AlertTriangle size={18} />} {notice.text}</div>}

        {!membership && !card.paused && !card.expired && (
          <form className="cjoin" onSubmit={join}>
            <h2>{t('card.joinTitle', { name: card.businessName })}</h2>
            <p className="muted">{t('card.joinSub', { n: card.program.stampsRequired, reward: card.program.reward })}</p>
            <Field label={t('card.yourName')}><input required maxLength={60} autoComplete="given-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label={t('card.email')} hint={t('card.emailHint')}><input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <label className="check">
              <input type="checkbox" required checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
              <span>{t.rich('card.consent', { name: card.businessName, privacy: <Link to="/privacy" target="_blank">{t('common.privacy')}</Link> })}</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={form.marketingOptIn} onChange={(e) => setForm({ ...form, marketingOptIn: e.target.checked })} />
              <span>{t('card.marketing', { name: card.businessName })}</span>
            </label>
            <button className="btn btn--brand btn--lg btn--block" disabled={busy}>{t('card.joinCta')}</button>
          </form>
        )}

        {membership && !scan.current.token && !scan.current.poster && (
          <p className="cview__hint">{t('card.scanAgain')}</p>
        )}
      </CardView>

      <footer className="cfoot">
        <Link to="/wallet">{t('card.myCards')}</Link>
        {membership && <button onClick={leave}>{t('card.leave')}</button>}
        <Link to="/privacy">{t('common.privacy')}</Link>
        <span className="cfoot__brand">{BRAND.name}</span>
      </footer>

      <Modal open={claimOpen} onClose={() => setClaimOpen(false)} title={t('card.claimTitle')}>
        <div className="claim">
          <div className="claim__reward" style={{ background: card.program.colors.bg, color: card.program.colors.text }}>
            <Gift size={26} /><b>{tierProgram(card.program, claimTier).reward}</b>
          </div>
          <p className="muted center">{t('card.claimSub', { reward: tierProgram(card.program, claimTier).reward })}</p>
          <PinPad onSubmit={redeem} busy={busy} error={pinError} />
        </div>
      </Modal>

      <Celebration show={!!celebrate} title={celebrate?.title} text={celebrate?.text} onDone={() => setCelebrate(null)} />
    </div>
  );
}
