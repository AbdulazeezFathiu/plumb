/* The example review log on the landing page and /demo: rows chained by hash.

   Every hash is computed from the rows themselves, exactly as the backend computes them
   (sha256 of prev_hash + canonical JSON of the event), with a synchronous SHA-256 so the
   prerendered HTML, a printout and a browser without JavaScript all show the same real values.

   STORED holds the fingerprints as a copy kept outside the log would hold them (an export, or a
   daily emailed fingerprint). "Chain verified" is only shown when recomputing from the rows
   reproduces every stored fingerprint; the "back-date row 3" toggle shows what an edit looks
   like to someone holding that copy. */
import { useMemo, useState } from 'react';
import '../styles/home.css';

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
  { date: '02 Oct 26', item: 'Instagram post, client shout-out', channel: 'social', decision: 'With changes' },
  { date: '14 Oct 26', item: 'Coastal CPA, annual promoter check', channel: 'register', decision: 'Recorded' },
  { date: '28 Oct 26', item: 'October newsletter', channel: 'newsletter', decision: 'Approved' },
];

/* ------------------------------------------------------------- SHA-256 (FIPS 180-4) */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
  0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
  0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  dv.setUint32(padded.length - 4, bitLen >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map((x) => x.toString(16).padStart(8, '0')).join('');
}

const GENESIS = '0'.repeat(64);

/** Full hashes for the rows, chained: sha256(prev_hash + JSON event). */
export function chainHashes(rows: Row[]): string[] {
  let prev = GENESIS;
  return rows.map((r, i) => {
    const event = JSON.stringify({ seq: i + 1, date: r.date, item: r.item, channel: r.channel, decision: r.decision });
    prev = sha256Hex(prev + event);
    return prev;
  });
}

/* The fingerprints as recorded when each row was written (the copy an export or daily email holds).
   Computed once from the original rows; the toggle below edits the rows, never this copy. */
const STORED = chainHashes(ROWS);

export function ChainLog({ interactive = false }: { interactive?: boolean }) {
  const [tampered, setTampered] = useState(false);
  const rows = useMemo(
    () => (tampered ? ROWS.map((r, i) => (i === 2 ? { ...r, date: '21 Sep 26' } : r)) : ROWS),
    [tampered],
  );
  const hashes = useMemo(() => chainHashes(rows), [rows]);
  const firstBad = hashes.findIndex((h, i) => h !== STORED[i]);
  const ok = firstBad === -1;
  const short = (h: string) => h.slice(0, 8);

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
        {rows.map((r, i) => {
          const bad = !ok && i >= firstBad;
          return (
            <div
              className={'row' + (i === rows.length - 1 ? ' sealing' : '') + (bad ? ' broken' : '')}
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
              <span className="h" role="cell">{short(hashes[i])}</span>
              <span className="p" role="cell">
                <span>{i === 0 ? '00000000' : short(hashes[i - 1])}</span>
              </span>
            </div>
          );
        })}
        <div className="foot">
          {ok ? (
            <span className="ok">
              Chain verified · <b>{rows.length} of {rows.length}</b> fingerprints match
            </span>
          ) : (
            <span className="bad">
              Mismatch from row {firstBad + 1} · <b>{rows.length - firstBad} of {rows.length}</b> fingerprints differ from the saved copy
            </span>
          )}
          <span>hash = sha256(prev + event)</span>
        </div>
      </div>
      {interactive && (
        <p className="chain-try">
          <button type="button" className="button link" onClick={() => setTampered((t) => !t)} aria-pressed={tampered}>
            {tampered ? 'Undo the edit' : 'Try it: back-date row 3 by one day'}
          </button>
        </p>
      )}
    </div>
  );
}
