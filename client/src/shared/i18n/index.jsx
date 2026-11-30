import { createContext, useContext, useMemo, useState, useCallback, Fragment } from 'react';
import en from './en.js';
import nl from './nl.js';
import fr from './fr.js';

export const DICTS = { nl, fr, en };
export const LANGS = [
  { code: 'nl', label: 'NL', name: 'Nederlands' },
  { code: 'fr', label: 'FR', name: 'Français' },
  { code: 'en', label: 'EN', name: 'English' },
];
const KEY = 'loyaal.lang';

export function detectLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && DICTS[saved]) return saved;
  } catch { /* storage blocked */ }
  for (const l of navigator.languages || [navigator.language || '']) {
    const code = l.slice(0, 2).toLowerCase();
    if (DICTS[code]) return code;
  }
  return 'nl';
}

const lookup = (dict, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict);

export function translate(lang, key, vars) {
  let s = lookup(DICTS[lang], key) ?? lookup(en, key) ?? key;
  if (typeof s !== 'string') return s;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars && typeof vars[k] !== 'object' ? vars[k] : m));
  return s;
}

const Ctx = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(detectLang);
  const setLang = useCallback((l) => {
    setLangState(l);
    try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
    document.documentElement.lang = l;
  }, []);
  const value = useMemo(() => {
    document.documentElement.lang = lang;
    const t = (key, vars) => translate(lang, key, vars);
    // Like t(), but {placeholders} can be React elements (e.g. links)
    t.rich = (key, vars = {}) => {
      const s = translate(lang, key);
      return s.split(/(\{\w+\})/g).map((part, i) => {
        const m = /^\{(\w+)\}$/.exec(part);
        return <Fragment key={i}>{m && m[1] in vars ? vars[m[1]] : part}</Fragment>;
      });
    };
    const locale = { nl: 'nl-BE', fr: 'fr-BE', en: 'en-BE' }[lang];
    const fmtDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => (d ? new Intl.DateTimeFormat(locale, opts).format(new Date(d)) : '');
    const fmtTime = (d) => new Intl.DateTimeFormat(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(d));
    const fmtRelative = (d) => {
      if (!d) return '';
      const days = Math.round((new Date(d).getTime() - Date.now()) / 86400_000);
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
      if (Math.abs(days) < 1) {
        const hours = Math.round((new Date(d).getTime() - Date.now()) / 3600_000);
        return rtf.format(hours, 'hour');
      }
      return Math.abs(days) < 30 ? rtf.format(days, 'day') : fmtDate(d);
    };
    return { lang, setLang, t, locale, fmtDate, fmtTime, fmtRelative };
  }, [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
