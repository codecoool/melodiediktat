/**
 * Klavier oder nicht? Einordnung der Onset-Kandidaten.
 *
 * Logistische Regression über Merkmale (Anschlag, Abklingen, Tonhöhenstabilität, Harmonik,
 * Rest-Energie nach Löschen der Teiltöne, Onset-Stärke). Gewichte am 28.11.2026 auf den
 * synthetischen Mengen leicht/mittel/schwer bestimmt (Melodietöne doppelt gewichtet),
 * geprüft auf der Holdout-Menge: Melodie-Recall 95 %, 16 % der Sprach-Onsets fälschlich
 * als Klavier (bei Schwelle 0,3). Sprach-Fehlalarme fängt die Strukturerkennung ab.
 */
import type { NoteCandidate } from './notes';

const W = [-3.339, 1.2385, 0.1871, -0.2992, 1.5918, -1.895, 0.3576, -0.0083, -0.3289, 0.925];
export const PIANO_THRESHOLD = 0.3;

function clip(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function pianoScore(c: NoteCandidate): number {
  const f = [
    clip(c.attackRise, -5, 50) / 10,
    clip(c.decaySlope, -100, 10) / 20,
    Math.log1p(clip(c.pitchStd, 0, 500)) / 2,
    c.harmonicity,
    c.residual,
    Math.log(Math.max(1, c.peakiness)),
    clip(c.decayResid, 0, 5) / 2,
    clip(c.attackFrames, 0, 15) / 5,
    clip(c.odf, 0, 6) / 2,
  ];
  let z = W[0]!;
  for (let i = 0; i < f.length; i++) z += W[i + 1]! * f[i]!;
  return 1 / (1 + Math.exp(-z));
}

export function classify(cands: NoteCandidate[], minMidi = 40, maxMidi = 96): void {
  for (const c of cands) {
    c.pianoScore = pianoScore(c);
    if (c.peakiness < 2.2) c.kind = 'noise';
    else if (c.pianoScore < PIANO_THRESHOLD) c.kind = 'voice';
    else if (c.poly >= 3 && c.residual > 0.45) c.kind = 'chord';
    else if (c.midi < minMidi || c.midi > maxMidi) c.kind = 'noise';
    else c.kind = 'melody';
  }
  // Geistertöne: Onset während ein vorheriger Ton noch klingt, Tonhöhe = Oberton davon
  // (Oktave, Duodezime, Doppeloktave …), schwacher Anschlag
  const HARM = new Set([12, 19, 24, 28, 31, 36]);
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i]!;
    if (c.kind !== 'melody') continue;
    for (let j = i - 1; j >= 0 && cands[j]!.t > c.t - 2.5; j--) {
      const p = cands[j]!;
      if (p.kind !== 'melody' || c.t > p.soundEnd) continue;
      if (HARM.has(c.midi - p.midi) && c.attackRise < 18 && c.pianoScore < 0.9) {
        c.kind = 'noise';
        break;
      }
    }
  }
  // Tonlage: Die Melodie liegt in einem engen Bereich. Weit darunter liegen meist Sprechstimme
  // (Grundton 85–160 Hz) oder Basstöne der Kadenz.
  const strong = cands.filter((c) => c.kind === 'melody' && c.pianoScore >= 0.6).map((c) => c.midi).sort((a, b) => a - b);
  if (strong.length >= 5) {
    const med = strong[Math.floor(strong.length / 2)]!;
    for (const c of cands) {
      if (c.kind !== 'melody') continue;
      if ((c.midi < med - 14 || c.midi > med + 19) && c.pianoScore < 0.85) c.kind = 'noise';
    }
  }
}
