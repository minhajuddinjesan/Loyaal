// The card customers see. Used on the landing page, in the designer preview and on the customer page.
import { motion } from 'framer-motion';
import { Gift } from 'lucide-react';
import StampIcon from './StampIcon.jsx';

const patternCss = (pattern, color) => {
  const c = encodeURIComponent(color);
  switch (pattern) {
    case 'dots': return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18'%3E%3Ccircle cx='2' cy='2' r='1.4' fill='${c}' fill-opacity='.16'/%3E%3C/svg%3E")`;
    case 'grid': return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22'%3E%3Cpath d='M22 0H0v22' fill='none' stroke='${c}' stroke-opacity='.12'/%3E%3C/svg%3E")`;
    case 'waves': return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='20'%3E%3Cpath d='M0 10c10 0 10-8 20-8s10 8 20 8 10-8 20-8' fill='none' stroke='${c}' stroke-opacity='.14' stroke-width='1.5'/%3E%3C/svg%3E")`;
    default: return 'none';
  }
};

export default function LoyaltyCard({
  businessName, program, stamps = 0, animateStamp = -1, compact = false, className = '', style, labels = {},
}) {
  const { colors, stampsRequired, icon, layout, pattern, logo, reward, name } = program;
  const filled = Math.min(stamps, stampsRequired);
  const cols = stampsRequired <= 5 ? stampsRequired : stampsRequired <= 8 ? 4 : stampsRequired <= 10 ? 5 : 6;
  const ready = stamps >= stampsRequired;
  const initials = (businessName || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div
      className={`lcard lcard--${layout} ${compact ? 'lcard--compact' : ''} ${className}`}
      style={{ '--bg': colors.bg, '--accent': colors.accent, '--fg': colors.text, backgroundImage: patternCss(pattern, colors.text), ...style }}
    >
      <div className="lcard__fx"><div className="lcard__shine" /></div>
      <header className="lcard__head">
        <div className="lcard__logo">
          {logo ? <img src={logo} alt="" /> : <span>{initials}</span>}
        </div>
        <div className="lcard__titles">
          <strong>{businessName}</strong>
          <span>{name}</span>
        </div>
        <div className="lcard__count">
          <b>{filled}</b>/{stampsRequired}
        </div>
      </header>

      <div className="lcard__stamps" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, '--rows': Math.ceil(stampsRequired / cols) }}>
        {Array.from({ length: stampsRequired }, (_, i) => {
          const on = i < filled;
          const isLast = i === stampsRequired - 1;
          return (
            <motion.div
              key={i}
              className={`lcard__stamp ${on ? 'is-on' : ''} ${isLast ? 'is-last' : ''}`}
              initial={i === animateStamp ? { scale: 2.4, rotate: -25, opacity: 0 } : false}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 380, damping: 16, delay: i === animateStamp ? 0.25 : 0 }}
            >
              {isLast && !on ? <Gift size="52%" strokeWidth={2} /> : <StampIcon name={icon} size="52%" strokeWidth={2.2} />}
            </motion.div>
          );
        })}
      </div>

      <footer className="lcard__foot">
        <span className="lcard__reward-label">{labels.reward || 'Reward'}</span>
        <span className="lcard__reward">{reward}</span>
        {ready && <span className="lcard__ready">{labels.ready || '🎉'}</span>}
      </footer>
    </div>
  );
}
