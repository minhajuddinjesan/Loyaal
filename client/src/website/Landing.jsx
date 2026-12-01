import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import {
  ArrowRight, Palette, ScanLine, Gift, Megaphone, Users, ShieldCheck, Wallet, Lock, Check, Menu, X, Smartphone, Globe, Sparkles, Plus,
} from 'lucide-react';
import { useI18n } from '../shared/i18n/index.jsx';
import { useSession } from '../shared/lib/session.jsx';
import LoyaltyCard from '../shared/components/LoyaltyCard.jsx';
import LangSwitch from '../shared/components/LangSwitch.jsx';
import { Logo, BRAND } from '../shared/components/Brand.jsx';
import { QrImage } from '../shared/components/ui.jsx';

// Example cards for the illustrations (fictional shops)
const SAMPLE = [
  { businessName: 'Café Mokka', stamps: 6, program: { name: 'Coffee Club', stampsRequired: 8, reward: 'Free cappuccino', icon: 'coffee', layout: 'classic', pattern: 'dots', logo: '', colors: { bg: '#3b2318', accent: '#f3b562', text: '#fff7ee' } } },
  { businessName: 'Pizzeria Sole', stamps: 3, program: { name: 'Pizza Passport', stampsRequired: 5, reward: 'Free margherita', icon: 'pizza', layout: 'bold', pattern: 'waves', logo: '', colors: { bg: '#ff5c39', accent: '#fff1c1', text: '#ffffff' } } },
  { businessName: 'Studio Lou', stamps: 9, program: { name: 'Beauty Card', stampsRequired: 10, reward: '50% off a treatment', icon: 'scissors', layout: 'minimal', pattern: 'grid', logo: '', colors: { bg: '#f6efe6', accent: '#d2492a', text: '#2a1d16' } } },
];

const fade = { initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' }, transition: { duration: 0.6, ease: [0.2, 0.7, 0.2, 1] } };

function HeroCards() {
  const { t } = useI18n();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-1, 1], [14, -6]), { stiffness: 120, damping: 18 });
  const ry = useSpring(useTransform(mx, [-1, 1], [-22, 10]), { stiffness: 120, damping: 18 });
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width) * 2 - 1);
    my.set(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const [live, setLive] = useState(5);
  useEffect(() => {
    const id = setInterval(() => setLive((s) => (s >= 8 ? 4 : s + 1)), 1800);
    return () => clearInterval(id);
  }, []);
  const labels = { reward: t('common.reward'), ready: '🎉' };
  return (
    <div className="hero3d" onMouseMove={onMove} onMouseLeave={() => { mx.set(0); my.set(0); }}>
      <motion.div className="hero3d__stage" style={{ rotateX: rx, rotateY: ry }}>
        <div className="hero3d__card hero3d__card--back"><motion.div animate={{ y: [0, -10, 0] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}>
          <LoyaltyCard {...SAMPLE[2]} labels={labels} />
        </motion.div></div>
        <div className="hero3d__card hero3d__card--mid"><motion.div animate={{ y: [0, -14, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}>
          <LoyaltyCard {...SAMPLE[1]} labels={labels} />
        </motion.div></div>
        <div className="hero3d__card hero3d__card--front"><motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut', delay: 1.2 }}>
          <LoyaltyCard {...SAMPLE[0]} stamps={live} animateStamp={live - 1} key={live} labels={labels} />
        </motion.div></div>
        <div className="hero3d__qr">
          <QrImage value="https://loyaal.be" size={86} />
          <span><ScanLine size={14} /> +1</span>
        </div>
      </motion.div>
      <div className="hero3d__floor" />
    </div>
  );
}

function Nav() {
  const { t } = useI18n();
  const { merchant } = useSession();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 20);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const links = [['#how', t('nav.how')], ['#features', t('nav.features')], ['#pricing', t('nav.pricing')], ['#faq', t('nav.faq')]];
  return (
    <header className={`lnav ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <div className="lnav__inner">
        <Logo light />
        <nav className="lnav__links">
          {links.map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
        </nav>
        <div className="lnav__actions">
          <LangSwitch dark />
          {merchant ? (
            <Link className="btn btn--primary btn--sm" to="/dashboard">{t('common.dashboard')}</Link>
          ) : (
            <>
              <Link className="lnav__login" to="/login">{t('common.login')}</Link>
              <Link className="btn btn--primary btn--sm" to="/signup">{t('common.signup')}</Link>
            </>
          )}
          <button className="lnav__burger" onClick={() => setOpen((o) => !o)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
        </div>
      </div>
      {open && (
        <div className="lnav__mobile">
          {links.map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
          {!merchant && <Link to="/login">{t('common.login')}</Link>}
        </div>
      )}
    </header>
  );
}

export default function Landing() {
  const { t } = useI18n();
  const { config } = useSession();
  const trial = config.trialDays > 0;
  const labels = { reward: t('common.reward'), ready: '🎉' };

  const steps = [
    { icon: Palette, title: t('landing.how1T'), text: t('landing.how1D') },
    { icon: ScanLine, title: t('landing.how2T'), text: t('landing.how2D') },
    { icon: Gift, title: t('landing.how3T'), text: t('landing.how3D') },
  ];
  const features = [
    { icon: Palette, title: t('landing.f1T'), text: t('landing.f1D'), tone: 'coral' },
    { icon: Megaphone, title: t('landing.f2T'), text: t('landing.f2D'), tone: 'violet' },
    { icon: Users, title: t('landing.f3T'), text: t('landing.f3D'), tone: 'green' },
    { icon: ShieldCheck, title: t('landing.f4T'), text: t('landing.f4D'), tone: 'amber' },
    { icon: Wallet, title: t('landing.f5T'), text: t('landing.f5D'), tone: 'blue' },
    { icon: Lock, title: t('landing.f6T'), text: t('landing.f6D'), tone: 'pink' },
  ];
  const faqs = [1, 2, 3, 4, 5].map((n) => [t(`landing.q${n}`), t(`landing.a${n}`)]);

  return (
    <div className="landing">
      <Nav />

      <section className="hero">
        <div className="hero__glow hero__glow--a" />
        <div className="hero__glow hero__glow--b" />
        <div className="hero__inner">
          <motion.div className="hero__copy" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <span className="pill"><Sparkles size={14} /> {t('landing.badge')}</span>
            <h1>{t('landing.heroTitle')}</h1>
            <p className="hero__sub">{t('landing.heroSub')}</p>
            <div className="hero__ctas">
              <Link to="/signup" className="btn btn--primary btn--lg">{t('landing.heroCta')} <ArrowRight size={18} /></Link>
              <a href="#how" className="btn btn--ghost-light btn--lg">{t('landing.heroSecondary')}</a>
            </div>
            <p className="hero__note">{trial ? t(config.trialDays === 1 ? 'landing.heroNoteOne' : 'landing.heroNote', { days: config.trialDays }) : t('landing.heroNoteNoTrial')}</p>
          </motion.div>
          <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, delay: 0.15 }}>
            <HeroCards />
          </motion.div>
        </div>
      </section>

      <section className="section" id="how">
        <motion.h2 className="section__title" {...fade}>{t('landing.howTitle')}</motion.h2>
        <div className="steps">
          {steps.map((s, i) => (
            <motion.article className="step" key={i} {...fade} transition={{ ...fade.transition, delay: i * 0.1 }}>
              <span className="step__num">0{i + 1}</span>
              <div className="step__icon"><s.icon size={26} /></div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="section section--tint" id="features">
        <motion.div className="section__head" {...fade}>
          <h2 className="section__title">{t('landing.featTitle')}</h2>
          <p className="section__sub">{t('landing.featSub')}</p>
        </motion.div>
        <div className="features">
          {features.map((f, i) => (
            <motion.article className={`feature feature--${f.tone}`} key={i} {...fade} transition={{ ...fade.transition, delay: (i % 3) * 0.08 }}
              whileHover={{ y: -6, rotateX: 4, rotateY: -4 }}>
              <div className="feature__icon"><f.icon size={22} /></div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="section showcase">
        <motion.div className="showcase__copy" {...fade}>
          <h2 className="section__title">{t('landing.phoneTitle')}</h2>
          <p className="section__sub">{t('landing.phoneSub')}</p>
          <ul className="checks">
            <li><Smartphone size={18} /> {t('landing.phoneP1')}</li>
            <li><ScanLine size={18} /> {t('landing.phoneP2')}</li>
            <li><Globe size={18} /> {t('landing.phoneP3')}</li>
          </ul>
        </motion.div>
        <motion.div className="phone" {...fade} whileHover={{ rotateY: -8, rotateX: 4 }}>
          <div className="phone__notch" />
          <div className="phone__screen">
            <div className="phone__top">
              <small>Café Mokka</small>
              <b>{t('card.stampsLeft', { n: 2 })}</b>
            </div>
            <LoyaltyCard {...SAMPLE[0]} compact labels={labels} />
            <div className="phone__offer"><Megaphone size={15} /> <span><b>{t('offers.types.double')}</b> · {t('card.ends', { date: '31/12' })}</span></div>
            <div className="phone__wallets">
              <span className="wallet-btn wallet-btn--apple"><Wallet size={16} /> Apple Wallet</span>
              <span className="wallet-btn wallet-btn--google"><Plus size={16} /> Google Wallet</span>
            </div>
          </div>
        </motion.div>
      </section>

      <section className="section wallet-band">
        <motion.div className="wallet-band__inner" {...fade}>
          <div>
            <h2 className="section__title">{t('landing.walletTitle')}</h2>
            <p className="section__sub">{t('landing.walletSub')}</p>
          </div>
          <div className="wallet-band__stack">
            <div className="pass pass--bank">VISA •••• 4421</div>
            <div className="pass pass--loyalty" style={{ background: SAMPLE[1].program.colors.bg }}>
              <b>Pizzeria Sole</b><span>3 / 5 ★</span>
            </div>
          </div>
        </motion.div>
      </section>

      <section className="section" id="pricing">
        <motion.div className="section__head" {...fade}>
          <h2 className="section__title">{t('landing.pricingTitle')}</h2>
          <p className="section__sub">{t('landing.pricingSub')}</p>
        </motion.div>
        <motion.div className="price-card" {...fade}>
          <div className="price-card__left">
            <span className="pill pill--dark">{t('landing.planName')}</span>
            <div className="price"><span className="price__cur">€</span>20<span className="price__per">{t('common.perMonth')}</span></div>
            <small className="muted">{t('common.vatNote')}</small>
            <Link to="/signup" className="btn btn--primary btn--lg btn--block">{trial ? t('landing.planCta') : t('landing.planCtaNoTrial')} <ArrowRight size={18} /></Link>
            {trial && <small className="muted center">{t(config.trialDays === 1 ? 'landing.heroNoteOne' : 'landing.heroNote', { days: config.trialDays })}</small>}
          </div>
          <ul className="price-card__list">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <li key={n}><Check size={18} /> {t(`landing.planF${n}`)}</li>)}
          </ul>
        </motion.div>
      </section>

      <section className="section section--tint" id="faq">
        <motion.h2 className="section__title" {...fade}>{t('landing.faqTitle')}</motion.h2>
        <div className="faq">
          {faqs.map(([q, a], i) => (
            <motion.details key={i} {...fade}>
              <summary>{q}<Plus size={18} /></summary>
              <p>{a}</p>
            </motion.details>
          ))}
        </div>
      </section>

      <section className="cta">
        <motion.div className="cta__inner" {...fade}>
          <h2>{t('landing.ctaTitle')}</h2>
          <p>{t('landing.ctaSub')}</p>
          <Link to="/signup" className="btn btn--light btn--lg">{t('landing.heroCta')} <ArrowRight size={18} /></Link>
        </motion.div>
      </section>

      <SiteFooter />
    </div>
  );
}

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="sfoot">
      <div className="sfoot__inner">
        <div>
          <Logo light />
          <p className="sfoot__tag">{t('common.madeIn')} 🇧🇪 · {t('common.by')} {BRAND.madeBy}</p>
        </div>
        <nav>
          <Link to="/privacy">{t('common.privacy')}</Link>
          <Link to="/terms">{t('common.terms')}</Link>
          <Link to="/login">{t('common.login')}</Link>
          <LangSwitch dark />
        </nav>
      </div>
      <p className="sfoot__copy">© {new Date().getFullYear()} {BRAND.name}</p>
    </footer>
  );
}
