import { describe, expect, it } from 'vitest';
import type { PNote } from '../structure/passes';
import type { Structure } from '../structure/structure';
import { quantize, UNIT } from './quantize';

/** Struktur aus Notenwerten (in Vierteln) und Tempo; ein vollständiger Durchgang, leicht ungenau. */
function structureFrom(durs: number[], spb: number, jitter = 0.02, barVotesAt: number[] = []): Structure {
  let t = 10;
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647 - 0.5;
  };
  const notes: PNote[] = durs.map((d, i) => {
    const n = { idx: i, t, soundEnd: t + d * spb, release: NaN, midi: 60, midiFloat: 60, score: 1 } as unknown as PNote;
    t += d * spb * (1 + jitter * rnd());
    return n;
  });
  const N = durs.length;
  const votes = new Array<number>(N + 1).fill(0);
  for (const b of barVotesAt) votes[b] = 3;
  return {
    ref: durs.map(() => 60),
    support: durs.map(() => 1),
    coverage: durs.map(() => 1),
    agreement: durs.map(() => 1),
    renditions: [{ pass: 0, notes, rStart: 0, rEnd: N, matches: N, full: true }],
    boundaries: [0, N],
    boundaryVotes: votes,
    refPass: 0,
    ignoredPasses: [],
  };
}

function barSums(notes: Array<{ pos: number; dur: number; restAfter: number }>, BL: number): number[] {
  const sums = new Map<number, number>();
  for (const n of notes) {
    const bar = Math.floor((n.pos - BL) / BL);
    sums.set(bar, (sums.get(bar) ?? 0) + n.dur + n.restAfter);
  }
  return [...sums.values()];
}

describe('Rhythmus mit fester Taktanzahl (4 Takte, keine Überbindungen)', () => {
  // Nr. 36 (Test 6): E2 B2 G>F E2 | EF/G/ FE F2 B,2 | B,^DFB G>F E2 | FG/F/ E^D E2 E2
  const durs = [1, 1, 0.75, 0.25, 1, 0.5, 0.25, 0.25, 0.5, 0.5, 1, 1, 0.5, 0.5, 0.5, 0.5, 0.75, 0.25, 1, 0.5, 0.25, 0.25, 0.5, 0.5, 1, 1];

  it('trifft jeden Notenwert und füllt genau 4 Takte', () => {
    const st = structureFrom(durs, 0.85, 0.03, [5, 12, 19]);
    const r = quantize(st, 4, 0, undefined, { bars: 4, tiesAndRests: false });
    expect(r.bars).toBe(4);
    expect(r.notes.map((n) => n.dur / UNIT)).toEqual(durs);
    expect(r.notes.every((n) => n.restAfter === 0)).toBe(true);
  });

  it('jeder Takt beginnt mit einem Ton und ergibt 4 Viertel, auch ohne Stimmen für Taktgrenzen', () => {
    const st = structureFrom(durs, 0.8, 0.06);
    const r = quantize(st, 4, 0, undefined, { bars: 4, tiesAndRests: false });
    const BL = 4 * UNIT;
    for (const k of [1, 2, 3, 4]) expect(r.notes.some((n) => n.pos === k * BL)).toBe(true);
    expect(barSums(r.notes, BL)).toEqual([BL, BL, BL, BL]);
  });

  it('erkennt Triolen in einem Takt mit 4 Vierteln (Nr. 24, Takt 1)', () => {
    // E2 (3FGF (3EGc B2 | c2 de B2 G2 | A2 (3AGF BG E2 | A/G/F/E/ FF E4
    const t = 1 / 3;
    const d = [1, t, t, t, t, t, t, 1, 1, 0.5, 0.5, 1, 1, 1, t, t, t, 0.5, 0.5, 1, 0.25, 0.25, 0.25, 0.25, 0.5, 0.5, 2];
    const st = structureFrom(d, 0.7, 0.03, [7, 13, 20]);
    const r = quantize(st, 4, 0, undefined, { bars: 4, tiesAndRests: false });
    expect(r.notes.slice(0, 7).map((n) => n.dur)).toEqual([12, 4, 4, 4, 4, 4, 4]);
  });
});
