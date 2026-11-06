/* "Book a 15-minute call": a link to /call, carrying where the visitor came from. */
import { Link } from 'react-router-dom';
import { track } from '../track';

export function callHref(where: string): string {
  return `/call?from=${encodeURIComponent(where)}`;
}

export function CallLink({ where, className = 'button outline', children = 'Book a 15-minute call' }: { where: string; className?: string; children?: React.ReactNode }) {
  return (
    <Link className={className} to={callHref(where)} onClick={() => track('call_cta', { where })}>
      {children}
    </Link>
  );
}

export function CallCta({ where, text = 'Want to ask before you pay? Talk to the founder.' }: { where: string; text?: string }) {
  return (
    <div className="call-cta">
      <p>
        <b>{text}</b> Fifteen minutes by video. Pick an open time and the invitation arrives by email straight away.
      </p>
      <CallLink where={where} />
    </div>
  );
}
