/**
 * Schreibweise (Pitch Spelling): MIDI-Töne → Notennamen passend zur Tonart.
 * Kostenmodell (Idee u. a. nach ntrocado/music-spelling, Apache-2.0): Vorzeichen außerhalb
 * der Vorzeichnung, Abstand im Quintenzirkel, übermäßige/verminderte Schritte, Eis/His/Fes/Ces,
 * aufwärts mit B bzw. abwärts mit Kreuz. Lösung per Viterbi über die Tonfolge.
 */
import { LETTERS, NATURAL_PC, type Key, type Letter, type Spelling } from '../types';

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const LOF_BASE: Record<Letter, number> = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 };

export function keySignature(key: Key): Record<Letter, number> {
  const scale = key.mode === 'major' ? MAJOR : MINOR;
  const tonicPc = (NATURAL_PC[key.tonic] + key.alter + 12) % 12;
  const ti = LETTERS.indexOf(key.tonic);
  const sig = {} as Record<Letter, number>;
  for (let d = 0; d < 7; d++) {
    const letter = LETTERS[(ti + d) % 7]!;
    const pc = (tonicPc + scale[d]!) % 12;
    sig[letter] = ((pc - NATURAL_PC[letter] + 18) % 12) - 6;
  }
  return sig;
}

/** Stufe (0–6) eines Buchstabens in der Tonart. */
function degreeOf(key: Key, letter: Letter): number {
  return (LETTERS.indexOf(letter) - LETTERS.indexOf(key.tonic) + 7) % 7;
}

function candidates(midi: number): Spelling[] {
  const out: Spelling[] = [];
  for (const letter of LETTERS) {
    const alter = ((midi - NATURAL_PC[letter]) % 12 + 18) % 12 - 6;
    if (Math.abs(alter) > 2) continue;
    const octave = (midi - alter - NATURAL_PC[letter]) / 12 - 1;
    out.push({ letter, alter, octave });
  }
  return out;
}

function unaryCost(s: Spelling, key: Key, sig: Record<Letter, number>, center: number): number {
  let c = 0;
  const sa = sig[s.letter];
  if (s.alter !== sa) {
    const deg = degreeOf(key, s.letter);
    if (key.mode === 'minor' && (deg === 5 || deg === 6) && s.alter === sa + 1) c += 0.3;
    else c += 1;
  }
  if (Math.abs(s.alter) === 2) c += 3;
  if ((s.alter === 1 && (s.letter === 'E' || s.letter === 'B')) || (s.alter === -1 && (s.letter === 'F' || s.letter === 'C'))) {
    if (s.alter !== sa) c += 1.5;
  }
  const lof = LOF_BASE[s.letter] + 7 * s.alter;
  c += 0.15 * Math.max(0, Math.abs(lof - center) - 4);
  return c;
}

function stepCost(a: Spelling, b: Spelling, ma: number, mb: number, key: Key, sig: Record<Letter, number>): number {
  let c = 0;
  const semis = mb - ma;
  const letterSteps = LETTERS.indexOf(b.letter) - LETTERS.indexOf(a.letter) + 7 * (b.octave - a.octave);
  // erwartete Halbtonzahl der reinen/großen/kleinen Intervalle je Buchstabenabstand
  const generic = Math.abs(letterSteps) % 7;
  const allowed: Record<number, number[]> = { 0: [0], 1: [1, 2], 2: [3, 4], 3: [5], 4: [7], 5: [8, 9], 6: [10, 11] };
  const absSemis = Math.abs(semis) % 12;
  const ok = (allowed[generic] ?? []).includes(absSemis) || (generic === 3 && absSemis === 6 && false);
  if (letterSteps !== 0 && semis !== 0 && Math.sign(semis) !== Math.sign(letterSteps)) c += 2;
  if (!ok) {
    // übermäßige Sekunde zwischen 6. und erhöhter 7. Stufe in Moll ist typisch
    const da = degreeOf(key, a.letter);
    const db = degreeOf(key, b.letter);
    const harmonic = key.mode === 'minor' && generic === 1 && absSemis === 3 && ((da === 5 && db === 6) || (da === 6 && db === 5));
    c += harmonic ? 0.1 : 0.7;
  }
  // chromatischer Ton: aufwärts eher erhöht, abwärts eher erniedrigt
  if (a.alter !== sig[a.letter]) {
    if (semis > 0 && a.alter < sig[a.letter]) c += 0.8;
    if (semis < 0 && a.alter > sig[a.letter]) c += 0.8;
  }
  return c;
}

export function spellSequence(midis: number[], key: Key): Spelling[] {
  if (!midis.length) return [];
  const sig = keySignature(key);
  const tonicLof = LOF_BASE[key.tonic] + 7 * key.alter;
  const center = key.mode === 'major' ? tonicLof + 2 : tonicLof + 5;
  const cand = midis.map(candidates);
  const cost: number[][] = [cand[0]!.map((s) => unaryCost(s, key, sig, center))];
  const back: number[][] = [cand[0]!.map(() => -1)];
  for (let i = 1; i < midis.length; i++) {
    const row: number[] = [];
    const brow: number[] = [];
    cand[i]!.forEach((s) => {
      const u = unaryCost(s, key, sig, center);
      let best = Infinity;
      let bi = -1;
      cand[i - 1]!.forEach((p, j) => {
        const c = cost[i - 1]![j]! + stepCost(p, s, midis[i - 1]!, midis[i]!, key, sig);
        if (c < best) {
          best = c;
          bi = j;
        }
      });
      row.push(best + u);
      brow.push(bi);
    });
    cost.push(row);
    back.push(brow);
  }
  const out: Spelling[] = new Array(midis.length);
  let j = cost[midis.length - 1]!.indexOf(Math.min(...cost[midis.length - 1]!));
  for (let i = midis.length - 1; i >= 0; i--) {
    out[i] = cand[i]![j]!;
    j = back[i]![j]!;
  }
  return out;
}
