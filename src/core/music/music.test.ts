import abcjs from 'abcjs';
import { describe, expect, it } from 'vitest';
import { Frac } from '../fraction';
import type { Key, Score, ScoreNote } from '../types';
import { toAbc } from './abc';
import { keySignature, spellSequence } from './spelling';

const C: Key = { tonic: 'C', alter: 0, mode: 'major' };
const name = (s: { letter: string; alter: number }) => s.letter + (s.alter > 0 ? '#' : s.alter < 0 ? 'b' : '');

describe('keySignature', () => {
  it('kennt Kreuz- und B-Tonarten', () => {
    expect(keySignature({ tonic: 'D', alter: 0, mode: 'major' })).toMatchObject({ F: 1, C: 1, G: 0 });
    expect(keySignature({ tonic: 'B', alter: -1, mode: 'major' })).toMatchObject({ B: -1, E: -1, A: 0 });
    expect(keySignature({ tonic: 'A', alter: 0, mode: 'minor' })).toMatchObject({ F: 0, G: 0, C: 0 });
    expect(keySignature({ tonic: 'F', alter: 1, mode: 'minor' })).toMatchObject({ F: 1, C: 1, G: 1 });
  });
});

describe('spellSequence', () => {
  it('leitereigene Töne', () => {
    expect(spellSequence([60, 62, 64, 65, 67], C).map(name)).toEqual(['C', 'D', 'E', 'F', 'G']);
    expect(spellSequence([67, 66, 67], { tonic: 'G', alter: 0, mode: 'major' }).map(name)).toEqual(['G', 'F#', 'G']);
    expect(spellSequence([65, 70, 69], { tonic: 'F', alter: 0, mode: 'major' }).map(name)).toEqual(['F', 'Bb', 'A']);
  });

  it('chromatisch aufwärts mit Kreuz, abwärts mit B', () => {
    expect(spellSequence([65, 66, 67], C).map(name)).toEqual(['F', 'F#', 'G']);
    expect(spellSequence([69, 68, 67], C).map(name)).toEqual(['A', 'Ab', 'G']);
  });

  it('Moll: erhöhter Leitton', () => {
    expect(spellSequence([69, 68, 69], { tonic: 'A', alter: 0, mode: 'minor' }).map(name)).toEqual(['A', 'G#', 'A']);
    expect(spellSequence([62, 61, 62], { tonic: 'D', alter: 0, mode: 'minor' }).map(name)).toEqual(['D', 'C#', 'D']);
    expect(spellSequence([65, 66, 68, 69], { tonic: 'A', alter: 0, mode: 'minor' }).map(name)).toEqual(['F', 'F#', 'G#', 'A']);
  });

  it('Oktavlage', () => {
    expect(spellSequence([59, 60], C).map((s) => s.octave)).toEqual([3, 4]);
  });
});

function score(key: Key, notes: Array<[number, number, number | null]>): Score {
  // [start, dauer] in Achteln, midi oder null = Pause
  const midis = notes.filter((n) => n[2] !== null).map((n) => n[2]!);
  const sp = spellSequence(midis, key);
  let k = 0;
  const ns: ScoreNote[] = notes.map(([s, d, m]) =>
    m === null
      ? { start: new Frac(s, 2), dur: new Frac(d, 2), rest: true }
      : { start: new Frac(s, 2), dur: new Frac(d, 2), rest: false, midi: m, spelling: sp[k++] },
  );
  return { key, meter: { num: 4, den: 4 }, pickup: new Frac(0), bars: 2, notes: ns };
}

function body(abc: string): string {
  return abc.trim().split('\n').slice(4).join(' ');
}

function parsesCleanly(abc: string): boolean {
  const t = abcjs.parseOnly(abc);
  return !t[0]?.warnings?.length;
}

describe('toAbc', () => {
  it('einfache Takte', () => {
    const abc = toAbc(score(C, [[0, 2, 60], [2, 2, 62], [4, 4, 64], [8, 8, 60]]));
    expect(body(abc)).toBe('C2 D2 E4 | C8 |]');
    expect(parsesCleanly(abc)).toBe(true);
  });

  it('Überbindung über den Taktstrich und Pausen', () => {
    const abc = toAbc(score(C, [[0, 2, 60], [2, 2, null], [4, 6, 64], [10, 2, 62], [12, 4, 60]]));
    expect(body(abc)).toBe('C2 z2 E4- | E2 D2 C4 |]');
    expect(parsesCleanly(abc)).toBe(true);
  });

  it('Vorzeichen gelten bis Taktende, danach neu setzen', () => {
    const abc = toAbc(score(C, [[0, 2, 65], [2, 2, 66], [4, 2, 66], [6, 2, 67], [8, 2, 66], [10, 6, 67]]));
    expect(body(abc)).toBe('F2 ^F2 ^F2 G2 | ^F2 G6 |]');
    expect(parsesCleanly(abc)).toBe(true);
  });

  it('Auflösungszeichen nach Vorzeichen im selben Takt', () => {
    const s = score(C, [[0, 2, 66], [2, 2, 65], [4, 4, 64], [8, 8, 60]]);
    s.notes[0] = { ...s.notes[0]!, spelling: { letter: 'F', alter: 1, octave: 4 } };
    expect(body(toAbc(s))).toBe('^F2 =F2 E4 | C8 |]');
  });

  it('Achteltriole und Punktierung', () => {
    const k = (n: number, d: number, m: number) => [n, d, m] as [number, number, number];
    const s = score(C, [k(0, 2, 60), k(2, 2, 62), k(4, 2, 64), k(6, 2, 65), k(8, 8, 67)]);
    s.notes[0] = { ...s.notes[0]!, start: new Frac(0), dur: new Frac(1, 3) };
    s.notes[1] = { ...s.notes[1]!, start: new Frac(1, 3), dur: new Frac(1, 3) };
    s.notes[2] = { ...s.notes[2]!, start: new Frac(2, 3), dur: new Frac(1, 3) };
    s.notes[3] = { ...s.notes[3]!, start: new Frac(1), dur: new Frac(3) };
    const abc = toAbc(s);
    expect(body(abc)).toBe('(3CDE F6 | G8 |]');
    expect(parsesCleanly(abc)).toBe(true);
  });

  it('Punktierung neben Triole im Nachbarschlag (Fehler vom 30.11.: „ungültiger Bruch 13.5/6“)', () => {
    // Schlag 1: punktierte Achtel + Sechzehntel, Schlag 2: Triole (Achtel + Viertel), dann Halbe
    const s = score(C, [[0, 2, 60], [2, 2, 62], [4, 2, 64], [6, 2, 65], [8, 4, 67], [12, 4, 65]]);
    s.notes[0] = { ...s.notes[0]!, start: new Frac(0), dur: new Frac(3, 4) };
    s.notes[1] = { ...s.notes[1]!, start: new Frac(3, 4), dur: new Frac(1, 4) };
    s.notes[2] = { ...s.notes[2]!, start: new Frac(1), dur: new Frac(1, 3) };
    s.notes[3] = { ...s.notes[3]!, start: new Frac(4, 3), dur: new Frac(2, 3) };
    s.notes[4] = { ...s.notes[4]!, start: new Frac(2), dur: new Frac(2) };
    s.notes[5] = { ...s.notes[5]!, start: new Frac(4), dur: new Frac(4) };
    const abc = toAbc(s);
    expect(body(abc)).toBe('C3/2 D/ (3:2:2EF2 G4 | F8 |]');
    expect(parsesCleanly(abc)).toBe(true);
  });

  it('wirft nie, auch bei ungewöhnlichen Dauern', () => {
    const s = score(C, [[0, 2, 60], [2, 14, 62]]);
    s.notes[0] = { ...s.notes[0]!, start: new Frac(0), dur: new Frac(5, 12) };
    s.notes[1] = { ...s.notes[1]!, start: new Frac(5, 12), dur: new Frac(43, 12) };
    expect(() => toAbc(s)).not.toThrow();
  });

  it('Moll-Tonart im Kopf', () => {
    const abc = toAbc(score({ tonic: 'F', alter: 1, mode: 'minor' }, [[0, 8, 66], [8, 8, 66]]));
    expect(abc).toContain('K:F#m');
  });
});

describe('toAbc: Triolen nach einem ganzen Schlag (Nr. 24, Takt 1)', () => {
  it('schreibt „E2 (3FGF (3EGc B2“ statt einer langen Gruppe', () => {
    const t = (n: number) => new Frac(n, 3);
    const notes: ScoreNote[] = [
      { start: new Frac(0), dur: new Frac(1), rest: false, midi: 63, spelling: { letter: 'E', alter: -1, octave: 4 } },
      { start: t(3), dur: t(1), rest: false, midi: 65, spelling: { letter: 'F', alter: 0, octave: 4 }, tuplet: 3 },
      { start: t(4), dur: t(1), rest: false, midi: 67, spelling: { letter: 'G', alter: 0, octave: 4 }, tuplet: 3 },
      { start: t(5), dur: t(1), rest: false, midi: 65, spelling: { letter: 'F', alter: 0, octave: 4 }, tuplet: 3 },
      { start: t(6), dur: t(1), rest: false, midi: 63, spelling: { letter: 'E', alter: -1, octave: 4 }, tuplet: 3 },
      { start: t(7), dur: t(1), rest: false, midi: 67, spelling: { letter: 'G', alter: 0, octave: 4 }, tuplet: 3 },
      { start: t(8), dur: t(1), rest: false, midi: 72, spelling: { letter: 'C', alter: 0, octave: 5 }, tuplet: 3 },
      { start: new Frac(3), dur: new Frac(1), rest: false, midi: 70, spelling: { letter: 'B', alter: -1, octave: 4 } },
    ];
    const abc = toAbc({ key: { tonic: 'E', alter: -1, mode: 'major' }, meter: { num: 4, den: 4 }, pickup: new Frac(0), bars: 1, notes });
    expect(abc.trim().split('\n').pop()).toBe('E2 (3FGF (3EGc B2 |]');
  });
});
