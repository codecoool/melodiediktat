/**
 * Grundlegende Umrechnungen zwischen Frequenz, MIDI-Nummer und Notennamen.
 *
 * Konventionen:
 * - MIDI 69 = A4 = Kammerton a' (Standard 440 Hz)
 * - MIDI 60 = C4 = c' (eingestrichenes c) = "C" in ABC-Notation
 */

export const A4_MIDI = 69;
export const DEFAULT_A4_HZ = 440;

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const GERMAN_NAMES = ['c', 'cis', 'd', 'dis', 'e', 'f', 'fis', 'g', 'gis', 'a', 'ais', 'h'] as const;
const ABC_LETTERS = ['C', '^C', 'D', '^D', 'E', 'F', '^F', 'G', '^G', 'A', '^A', 'B'] as const;

/** Exakte (nicht gerundete) MIDI-Tonhöhe einer Frequenz. 69.5 = Viertelton über A4. */
export function frequencyToMidi(hz: number, a4Hz = DEFAULT_A4_HZ): number {
  if (!(hz > 0)) throw new RangeError(`Frequenz muss positiv sein, war ${hz}`);
  return A4_MIDI + 12 * Math.log2(hz / a4Hz);
}

export function midiToFrequency(midi: number, a4Hz = DEFAULT_A4_HZ): number {
  return a4Hz * 2 ** ((midi - A4_MIDI) / 12);
}

/** Abweichung in Cent vom nächsten Halbton (-50 … +50). */
export function centsFromNearest(midiExact: number): number {
  return (midiExact - Math.round(midiExact)) * 100;
}

function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

/** Wissenschaftliche Schreibweise, z. B. 69 -> "A4", 61 -> "C#4". */
export function midiToScientific(midi: number): string {
  return `${SHARP_NAMES[pitchClass(midi)]}${octaveOf(midi)}`;
}

/**
 * Deutsche Schreibweise mit Helmholtz-Oktaven, z. B. 69 -> "a'", 48 -> "c", 36 -> "C", 24 -> "C,".
 * Vorzeichen werden als Kreuz geschrieben (cis, fis …); die richtige Schreibweise je nach
 * Tonart (z. B. b statt ais) kommt später.
 */
export function midiToGerman(midi: number): string {
  const name = GERMAN_NAMES[pitchClass(midi)]!;
  const octave = octaveOf(midi);
  if (octave >= 3) return name + "'".repeat(octave - 3);
  const upper = name.charAt(0).toUpperCase() + name.slice(1);
  return upper + ','.repeat(2 - octave);
}

/**
 * ABC-Tonhöhe ohne Länge, z. B. 60 -> "C", 72 -> "c", 84 -> "c'", 48 -> "C,", 61 -> "^C".
 * Vorzeichen werden immer explizit geschrieben (also wie in C-Dur gedacht).
 */
export function midiToAbcPitch(midi: number): string {
  const letter = ABC_LETTERS[pitchClass(midi)]!;
  const octave = octaveOf(midi);
  if (octave >= 5) return letter.toLowerCase() + "'".repeat(octave - 5);
  return letter + ','.repeat(4 - octave);
}
