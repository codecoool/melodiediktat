import { describe, expect, it } from 'vitest';
import { applyStartNote } from './startnote';
import type { Structure } from './structure';

function st(ref: number[], boundaries: number[]): Structure {
  return {
    ref,
    support: ref.map(() => 3),
    coverage: ref.map(() => 3),
    agreement: ref.map(() => 1),
    renditions: [{ pass: 0, notes: ref.map(() => null), rStart: 0, rEnd: ref.length, matches: ref.length, full: true }],
    boundaries,
    boundaryVotes: new Array(ref.length + 1).fill(0),
    refPass: 0,
    ignoredPasses: [],
  };
}

describe('Anfangston als feste Größe', () => {
  it('ersetzt einen als Duodezime gemessenen ersten Ton (h\'\' statt e\')', () => {
    const r = applyStartNote(st([83, 71, 67, 66], [0, 2, 4]), { letter: 'E', alter: 0 });
    expect(r.structure.ref).toEqual([64, 71, 67, 66]);
    expect(r.dropped).toBe(0);
    expect(r.corrected).toBe(true);
  });

  it('nutzt die angegebene Oktave', () => {
    const r = applyStartNote(st([64, 71, 67], [0, 3]), { letter: 'E', alter: 0, octave: 5 });
    expect(r.structure.ref[0]).toBe(76);
  });

  it('entfernt einen fremden Ton vor dem Anfangston (Ansage vor dem Durchgang)', () => {
    const r = applyStartNote(st([68, 67, 71, 74, 79], [0, 1, 5]), { letter: 'G', alter: 0, octave: 4 });
    expect(r.structure.ref).toEqual([67, 71, 74, 79]);
    expect(r.dropped).toBe(1);
    expect(r.structure.boundaries).toEqual([0, 4]);
    expect(r.structure.renditions[0]!.rEnd).toBe(4);
  });

  it('lässt die Melodie unverändert, wenn der Anfangston stimmt', () => {
    const r = applyStartNote(st([62, 69, 66], [0, 3]), { letter: 'D', alter: 0, octave: 4 });
    expect(r.structure.ref).toEqual([62, 69, 66]);
    expect(r.corrected).toBe(false);
  });
});
