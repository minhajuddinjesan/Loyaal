import { LANGS, useI18n } from '../i18n/index.jsx';

export default function LangSwitch({ dark = false }) {
  const { lang, setLang } = useI18n();
  return (
    <div className={`lang ${dark ? 'lang--dark' : ''}`} role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button key={l.code} type="button" className={lang === l.code ? 'is-on' : ''} onClick={() => setLang(l.code)} title={l.name} aria-pressed={lang === l.code}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
