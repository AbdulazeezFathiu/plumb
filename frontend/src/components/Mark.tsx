import { Link } from 'react-router-dom';

/* A plumb bob: a line and a weight. */
export function Bob() {
  return (
    <svg className="bob" viewBox="0 0 11 18" aria-hidden="true">
      <line x1="5.5" y1="0" x2="5.5" y2="9" stroke="currentColor" strokeWidth="1.2" />
      <path d="M1.5 9 H9.5 L5.5 17.5 Z" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({ to = '/' }: { to?: string }) {
  return (
    <Link className="wordmark" to={to} aria-label="Plumb, home">
      <Bob />
      PLUMB
    </Link>
  );
}
