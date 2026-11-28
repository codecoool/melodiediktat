/** Vergleich erkannter Melodie mit der richtigen Lösung (Kennzahlen für docs/TESTERGEBNISSE.md). */
import { Frac } from '../../src/core/fraction';
import { barLength, type Score, type ScoreNote, type Spelling } from '../../src/core/types';

export interface TruthMelody {
  key: { tonic: string; alter: number; mode: 'major' | 'minor' };
  meter: [number, number];
  pickup: [number, number];
  bars: number;
  notes: Array<{
    start: [number, number];
    dur: [number, number];
    rest?: boolean;
    midi?: number;
    spelling?: Spelling;
    tuplet?: 3;
  }>;
}

export function truthToScore(t: TruthMelody): Score {
  return {
    key: t.key as Score['key'],
    meter: { num: t.meter[0], den: t.meter[1] },
    pickup: Frac.of(t.pickup),
    bars: t.bars,
    notes: t.notes.map((n) => ({
      start: Frac.of(n.start),
      dur: Frac.of(n.dur),
      rest: !!n.rest,
      midi: n.midi,
      spelling: n.spelling,
      tuplet: n.tuplet,
    })),
  };
}

interface Seg {
  start: Frac;
  dur: Frac;
  what: string;
}

function spellStr(s?: Spelling): string {
  return s ? `${s.letter}${s.alter}${s.octave}` : '?';
}

/** Zerlegt eine Partitur in Takte (Auftakt = Takt 0) mit normalisierten Segmenten (als Text). */
export function barSegments(score: Score): Map<number, string> {
  const bl = new Frac(score.meter.num * 4, score.meter.den);
  const bars = new Map<number, Seg[]>();
  for (const n of score.notes) {
    let s = n.start;
    const e = n.start.add(n.dur);
    while (s.lt(e)) {
      const bar = s.lt(0) ? 0 : Math.floor(s.div(bl).value + 1e-9) + 1;
      const barStart = bar === 0 ? score.pickup.mul(-1) : bl.mul(bar - 1);
      const barEnd = bar === 0 ? new Frac(0) : bl.mul(bar);
      const segEnd = e.lt(barEnd) ? e : barEnd;
      const list = bars.get(bar) ?? [];
      const what = n.rest ? 'z' : spellStr(n.spelling);
      const prev = list[list.length - 1];
      if (n.rest && prev && prev.what === 'z') {
        prev.dur = prev.dur.add(segEnd.sub(s)); // aufeinanderfolgende Pausen zusammenfassen
      } else {
        list.push({ start: s.sub(barStart), dur: segEnd.sub(s), what });
      }
      bars.set(bar, list);
      s = segEnd;
    }
  }
  const out = new Map<number, string>();
  for (const [bar, segs] of bars) out.set(bar, segs.map((g) => `${g.start}+${g.dur}:${g.what}`).join(' '));
  return out;
}

function alignNotes(a: ScoreNote[], b: ScoreNote[]): Array<[number, number]> {
  // Needleman-Wunsch auf Tonhöhen, gibt Paare (i in a, j in b) zurück
  const n = a.length;
  const m = b.length;
  const D: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i + j) * 1));
  const B: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++) B[i]![0] = 1;
  for (let j = 1; j <= m; j++) B[0]![j] = 2;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sub = D[i - 1]![j - 1]! + (a[i - 1]!.midi === b[j - 1]!.midi ? 0 : 1);
      const del = D[i - 1]![j]! + 1;
      const ins = D[i]![j - 1]! + 1;
      const best = Math.min(sub, del, ins);
      D[i]![j] = best;
      B[i]![j] = best === sub ? 0 : best === del ? 1 : 2;
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const bt = B[i]![j]!;
    if (i > 0 && j > 0 && bt === 0) {
      pairs.push([i - 1, j - 1]);
      i--;
      j--;
    } else if (i > 0 && (j === 0 || bt === 1)) i--;
    else j--;
  }
  return pairs.reverse();
}

export interface CaseMetrics {
  bars: number;
  barsCorrect: number;
  notes: number;
  pitchCorrect: number;
  rhythmCorrect: number;
  spellingCorrect: number;
  pitchSeqExact: boolean;
  exact: boolean;
  barCountOk: boolean;
}

export function compare(pred: Score | null, truth: Score): CaseMetrics {
  const tBars = barSegments(truth);
  const tNotes = truth.notes.filter((n) => !n.rest);
  const base: CaseMetrics = {
    bars: tBars.size,
    barsCorrect: 0,
    notes: tNotes.length,
    pitchCorrect: 0,
    rhythmCorrect: 0,
    spellingCorrect: 0,
    pitchSeqExact: false,
    exact: false,
    barCountOk: false,
  };
  if (!pred) return base;
  const pBars = barSegments(pred);
  for (const [bar, segs] of tBars) {
    if ((pBars.get(bar) ?? '') === segs) base.barsCorrect++;
  }
  const pNotes = pred.notes.filter((n) => !n.rest);
  for (const [i, j] of alignNotes(pNotes, tNotes)) {
    const p = pNotes[i]!;
    const t = tNotes[j]!;
    if (p.midi !== t.midi) continue;
    base.pitchCorrect++;
    if (p.start.eq(t.start) && p.dur.eq(t.dur)) base.rhythmCorrect++;
    if (spellStr(p.spelling) === spellStr(t.spelling)) base.spellingCorrect++;
  }
  base.pitchSeqExact = pNotes.length === tNotes.length && pNotes.every((p, k) => p.midi === tNotes[k]!.midi);
  base.barCountOk = pred.bars === truth.bars && pBars.size === tBars.size;
  base.exact = base.barCountOk && base.barsCorrect === base.bars;
  return base;
}

export function barLen(score: Score): number {
  return barLength(score.meter);
}
