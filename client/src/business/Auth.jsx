import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useI18n, LANGS } from '../shared/i18n/index.jsx';
import { useSession } from '../shared/lib/session.jsx';
import { api, errorText } from '../shared/lib/api.js';
import { Field } from '../shared/components/ui.jsx';
import LoyaltyCard from '../shared/components/LoyaltyCard.jsx';
import LangSwitch from '../shared/components/LangSwitch.jsx';
import { Logo } from '../shared/components/Brand.jsx';

const CATEGORIES = ['restaurant', 'cafe', 'bakery', 'frituur', 'bar', 'hair', 'retail', 'fitness', 'other'];
const ICON_FOR = { restaurant: 'utensils', cafe: 'coffee', bakery: 'croissant', frituur: 'utensils', bar: 'beer', hair: 'scissors', retail: 'shopping', fitness: 'dumbbell', other: 'star' };

function AuthShell({ children, preview }) {
  return (
    <div className="auth">
      <div className="auth__form">
        <div className="auth__top"><Logo /><LangSwitch /></div>
        <div className="auth__body">{children}</div>
      </div>
      <div className="auth__side">
        <div className="hero__glow hero__glow--a" />
        <div className="auth__preview">{preview}</div>
      </div>
    </div>
  );
}

export function Login() {
  const { t } = useI18n();
  const { setMerchant } = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e, creds = form) => {
    e?.preventDefault();
    setBusy(true); setError('');
    try {
      const { merchant } = await api('/auth/login', { method: 'POST', body: creds });
      setMerchant(merchant);
      nav(loc.state?.from || '/dashboard', { replace: true });
    } catch (err) { setError(errorText(t, err)); } finally { setBusy(false); }
  };

  return (
    <AuthShell preview={<LoyaltyCard businessName="Café Mokka" stamps={7} program={{ name: 'Coffee Club', stampsRequired: 8, reward: 'Free cappuccino', icon: 'coffee', layout: 'classic', pattern: 'dots', logo: '', colors: { bg: '#3b2318', accent: '#f3b562', text: '#fff7ee' } }} labels={{ reward: t('common.reward') }} />}>
      <h1>{t('auth.loginTitle')}</h1>
      <p className="muted">{t('auth.loginSub')}</p>
      <form onSubmit={submit} className="stack">
        <Field label={t('auth.email')}><input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label={t('auth.password')}><input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn--primary btn--lg btn--block" disabled={busy}>{t('common.login')} <ArrowRight size={18} /></button>
      </form>
      {import.meta.env.DEV && (
        <button className="btn btn--soft btn--block" onClick={() => submit(null, { email: 'demo@loyaal.be', password: 'demo1234' })}>{t('auth.demo')}</button>
      )}
      <p className="auth__switch">{t('auth.noAccount')} <Link to="/signup">{t('common.signup')}</Link></p>
    </AuthShell>
  );
}

export function Signup() {
  const { t, lang } = useI18n();
  const { setMerchant, config } = useSession();
  const nav = useNavigate();
  const [form, setForm] = useState({ businessName: '', email: '', password: '', city: '', category: 'restaurant', language: lang, acceptTerms: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { merchant } = await api('/auth/signup', { method: 'POST', body: form });
      setMerchant(merchant);
      nav('/dashboard/billing', { replace: true });
    } catch (err) { setError(errorText(t, err)); } finally { setBusy(false); }
  };

  const preview = (
    <LoyaltyCard
      businessName={form.businessName || t('auth.businessName')}
      stamps={2}
      program={{ name: t(`categories.${form.category}`), stampsRequired: 5, reward: t('designer.rewardPh'), icon: ICON_FOR[form.category], layout: 'bold', pattern: 'dots', logo: '', colors: { bg: '#ff5c39', accent: '#fff1c1', text: '#ffffff' } }}
      labels={{ reward: t('common.reward') }}
    />
  );

  return (
    <AuthShell preview={preview}>
      <h1>{t('auth.signupTitle')}</h1>
      <p className="muted">{config.trialDays > 0 ? t(config.trialDays === 1 ? 'auth.signupSubOne' : 'auth.signupSub', { days: config.trialDays }) : t('auth.signupSubNoTrial')}</p>
      <form onSubmit={submit} className="stack">
        <Field label={t('auth.businessName')}><input required maxLength={60} value={form.businessName} onChange={set('businessName')} /></Field>
        <div className="row2">
          <Field label={t('auth.category')}>
            <select value={form.category} onChange={set('category')}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
            </select>
          </Field>
          <Field label={t('auth.city')}><input value={form.city} onChange={set('city')} maxLength={60} /></Field>
        </div>
        <Field label={t('auth.email')}><input type="email" autoComplete="email" required value={form.email} onChange={set('email')} /></Field>
        <Field label={t('auth.password')} hint={t('auth.passwordHint')}><input type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={set('password')} /></Field>
        <Field label={t('auth.language')}>
          <select value={form.language} onChange={set('language')}>
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </Field>
        <label className="check">
          <input type="checkbox" checked={form.acceptTerms} onChange={set('acceptTerms')} />
          <span>{t.rich('auth.acceptTerms', { terms: <Link to="/terms" target="_blank">{t('common.terms')}</Link>, privacy: <Link to="/privacy" target="_blank">{t('common.privacy')}</Link> })}</span>
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn--primary btn--lg btn--block" disabled={busy}>{t('landing.heroCta')} <ArrowRight size={18} /></button>
      </form>
      <p className="auth__switch">{t('auth.haveAccount')} <Link to="/login">{t('common.login')}</Link></p>
    </AuthShell>
  );
}
