import { Link } from 'react-router-dom';

export const BRAND = { name: 'Loyaal', madeBy: 'M Tech', madeByUrl: '' };

export function Logo({ to = '/', light = false }) {
  return (
    <Link to={to} className={`brand ${light ? 'brand--light' : ''}`} aria-label={BRAND.name}>
      <svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#ff5c39" />
        <circle cx="32" cy="32" r="15" fill="none" stroke="#fff" strokeWidth="6" />
        <circle cx="32" cy="32" r="5.5" fill="#fff" />
      </svg>
      <span>{BRAND.name}</span>
    </Link>
  );
}
