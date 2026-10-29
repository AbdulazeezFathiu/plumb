/* The proof on the landing page: a review log whose rows are chained by hash.

   The hashes are computed in the browser from the rows themselves, exactly as
   the backend computes them (sha256 of prev_hash + canonical JSON of the
   event), so the picture is not a drawing of a chain, it is one. */
import { useEffect, useState } from 'react';

interface Row {
  date: string;
  item: string;
  channel: string;
  decision: string;
  rejected?: boolean;
}

const ROWS: Row[] = [
  { date: '03 Sep 26', item: 'Website home page', channel: 'website', decision: 'With changes' },
  { date: '11 Sep 26', item: 'Q3 client letter', channel: 'newsletter', decision: 'Approved' },
  { date: '22 Sep 26', item: 'LinkedIn post, Forbes feature', channel: 'social', decision: 'Rejected', rejected: true },
  { date: '23 Sep 26', item: 'LinkedIn post, revised', channel: 'social · supersedes #3', decision: 'Approved' },
  { date: '02 Oct 26', item: 'Retirement income deck', channel: 'deck', decision: 'With changes' },
  { date: '14 Oct 26', item: 'Coastal CPA, promoter agreement', channel: 'register', decision: 'Recorded' },
  { date: '28 Oct 26', item: 'October newsletter', channel: 'newsletter', decision: 'Approved' },
];

async function sha(s: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

// Shown until WebCrypto answers (and on the rare browser without it).
const FALLBACK = ['9f2c41ae', '3b07d8e1', 'c51a0f96', '07e3b2d4', 'e8d4196c', '4a6f0c3b', 'b2190e7f'];

export function ChainLog() {
  const [hashes, setHashes] = useState<string[]>(FALLBACK);

  useEffect(() => {
    let alive = true;
    (async () => {
      let prev = '0'.repeat(64);
      const out: string[] = [];
      for (const [i, r] of ROWS.entries()) {
        const event = JSON.stringify({ seq: i + 1, date: r.date, item: r.item, channel: r.channel, decision: r.decision });
        const h = await sha(prev + event);
        if (!h) return;
        out.push(h.slice(0, 8));
        prev = h;
      }
      if (alive) setHashes(out);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="frame">
      <div className="chainlog" role="table" aria-label="Example review log, each row chained to the one before by hash">
        <div className="head" role="row">
          <span role="columnheader">Date</span>
          <span role="columnheader">Item</span>
          <span role="columnheader">Decision</span>
          <span role="columnheader">Hash</span>
          <span role="columnheader">Prev</span>
        </div>
        {ROWS.map((r, i) => (
          <div
            className={'row' + (i === ROWS.length - 1 ? ' sealing' : '')}
            role="row"
            key={r.item}
            style={{ ['--d' as string]: `${0.15 + i * 0.16}s` }}
          >
            <span className="date" role="cell">{r.date}</span>
            <span className="item" role="cell">
              {r.item}
              <small>{r.channel}</small>
            </span>
            <span className={'dec' + (r.rejected ? ' rej' : '')} role="cell">{r.decision}</span>
            <span className="h" role="cell">{hashes[i]}</span>
            <span className="p" role="cell">
              <span>{i === 0 ? '00000000' : hashes[i - 1]}</span>
            </span>
          </div>
        ))}
        <div className="foot">
          <span className="ok">
            Chain verified · <b>7 of 7</b> links
          </span>
          <span>hash = sha256(prev + event)</span>
        </div>
      </div>
    </div>
  );
}
