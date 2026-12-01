import type { Frac } from './fraction';

export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const NATURAL_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Tonart, z. B. { tonic: 'F', alter: 1, mode: 'minor' } = fis-Moll. */
export interface Key {
  tonic: Letter;
  alter: number; // -1 = b, 0, +1 = Kreuz
  mode: 'major' | 'minor';
}

/** Notierter Ton: Buchstabe, Vorzeichen (-2…+2), Oktave (4 = eingestrichen, C4 = c'). */
export interface Spelling {
  letter: Letter;
  alter: number;
  octave: number;
}

export interface Meter {
  num: number;
  den: number;
}

/** Anfangston: Buchstabe, Vorzeichen und (wenn bekannt) Oktave (4 = eingestrichen). */
export interface StartNote {
  letter: Letter;
  alter: number;
  octave?: number;
}

/** Angaben vor dem Diktat. */
export interface Settings {
  key: Key;
  /** Anfangston; ist er angegeben, gilt er als sicher (Marlo, 1.12.2026). null = nicht angegeben */
  startNote: StartNote | null;
  meter: Meter;
  /** Auftakt in Viertelschlägen (0 = kein Auftakt) */
  pickup: Frac;
  /** Anzahl der Takte ohne Auftakt; null/fehlend = automatisch erkennen */
  bars?: number | null;
  /**
   * true: Überbindungen über den Taktstrich und Pausen kommen vor.
   * false/fehlend: keine Überbindungen (jeder Takt beginnt mit einem Ton auf der Eins),
   * Pausen nur bei sehr deutlicher Lücke.
   */
  tiesAndRests?: boolean;
}

/** MIDI-Nummer des Anfangstons, falls die Oktave angegeben ist. */
export function startMidi(s: StartNote): number | null {
  return s.octave === undefined || s.octave === null ? null : 12 * (s.octave + 1) + NATURAL_PC[s.letter] + s.alter;
}

/** Ton oder Pause der erkannten bzw. richtigen Melodie. */
export interface ScoreNote {
  /** Position in Viertelschlägen; 0 = Eins von Takt 1, Auftakt negativ */
  start: Frac;
  dur: Frac;
  rest: boolean;
  midi?: number;
  spelling?: Spelling;
  /** 3 = Teil einer Triole */
  tuplet?: 3;
}

export interface Score {
  key: Key;
  meter: Meter;
  pickup: Frac;
  bars: number;
  notes: ScoreNote[];
}

export interface Uncertainty {
  bar: number; // 1-basiert; 0 = Auftakt / allgemein
  message: string;
}

export interface AnalysisResult {
  score: Score | null;
  abc: string;
  warnings: string[];
  uncertainties: Uncertainty[];
  /** Zwischenergebnisse für Tests und Fehlersuche */
  debug: Record<string, unknown>;
}

export function barLength(meter: Meter): number {
  return (meter.num * 4) / meter.den;
}
