/* The block-broken edge between two grounds.

   Kiitan's sections do not end on a straight line: the neighbour bites in as
   a run of whole blocks. The path is a seeded random walk, so each edge is
   different from the others but the same on every render. */
import { useMemo } from 'react';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function path(seed: number, edge: 'top' | 'bottom'): string {
  const r = rng(seed);
  const W = 1200;
  const steps = 72;
  const w = W / steps;
  let level = 2 + Math.floor(r() * 3);
  const pts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const roll = r();
    if (roll < 0.33) level = Math.max(0, level - 1);
    else if (roll < 0.66) level = Math.min(6, level + 1);
    const y = level * 8;
    const x0 = (i * w).toFixed(1);
    const x1 = ((i + 1) * w).toFixed(1);
    pts.push(`L${x0},${y} L${x1},${y}`);
  }
  return edge === 'top' ? `M0,0 ${pts.join(' ')} L1200,0 Z` : `M0,48 ${pts.join(' ')} L1200,48 Z`;
}

export function Break({ edge, seed }: { edge: 'top' | 'bottom'; seed: number }) {
  const d = useMemo(() => path(seed, edge), [seed, edge]);
  return (
    <svg className={`break ${edge}`} viewBox="0 0 1200 48" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  );
}
