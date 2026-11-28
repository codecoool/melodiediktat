/** Aufteilung der erkannten Klaviertöne in Durchgänge (zusammenhängend gespielte Abschnitte). */
import type { NoteCandidate } from '../detect/notes';

export interface PNote {
  /** Index in der Kandidatenliste */
  idx: number;
  t: number;
  soundEnd: number;
  /** Loslassen (falls erkannt), sonst NaN */
  release: number;
  midi: number;
  midiFloat: number;
  score: number;
}

export interface Pass {
  notes: PNote[];
  t0: number;
  t1: number;
}

/**
 * Trennregel: Zwischen zwei Durchgängen liegt eine Pause, in der kein Klavier klingt.
 * Ein langer Anschlagsabstand allein reicht (Halbe/Ganze plus Pause), ein mittlerer nur
 * zusammen mit deutlicher Stille. Fälschlich getrennte Stücke fügt die Strukturerkennung
 * wieder zusammen.
 */
export const SPLIT_IOI = 3.0;
export const SPLIT_IOI_WITH_SILENCE = 1.5;
export const SPLIT_SILENCE = 1.2;

export function segmentPasses(cands: NoteCandidate[]): Pass[] {
  const mel = cands
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => c.kind === 'melody');
  const passes: Pass[] = [];
  let cur: PNote[] = [];
  let soundUntil = -Infinity;
  for (const { c, idx } of mel) {
    const note: PNote = {
      idx,
      t: c.t,
      soundEnd: c.soundEnd,
      release: c.released ? c.tEnd : NaN,
      midi: c.midi,
      midiFloat: c.midiFloat,
      score: c.pianoScore,
    };
    if (cur.length) {
      const prev = cur[cur.length - 1]!;
      const silence = c.t - soundUntil;
      const ioi = c.t - prev.t;
      if (ioi >= SPLIT_IOI || (ioi >= SPLIT_IOI_WITH_SILENCE && silence >= SPLIT_SILENCE)) {
        passes.push({ notes: cur, t0: cur[0]!.t, t1: soundUntil });
        cur = [];
        soundUntil = -Infinity;
      }
    }
    cur.push(note);
    soundUntil = Math.max(soundUntil, Math.min(c.soundEnd, c.t + 4));
  }
  if (cur.length) passes.push({ notes: cur, t0: cur[0]!.t, t1: soundUntil });
  return passes;
}
