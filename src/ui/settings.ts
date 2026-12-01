/** Angaben vor dem Diktat: Auswahllisten, Voreinstellungen, Speichern im Browser. */
import { Frac } from '../core/fraction';
import { keySignature } from '../core/music/spelling';
import type { Key, Letter, Settings, StartNote } from '../core/types';

interface KeyOption {
  id: string;
  label: string;
  key: Key;
}

const MAJOR: Array<[string, Letter, number]> = [
  ['C', 'C', 0], ['G', 'G', 0], ['D', 'D', 0], ['A', 'A', 0], ['E', 'E', 0], ['H', 'B', 0], ['Fis', 'F', 1],
  ['F', 'F', 0], ['B', 'B', -1], ['Es', 'E', -1], ['As', 'A', -1], ['Des', 'D', -1], ['Ges', 'G', -1],
];
const MINOR: Array<[string, Letter, number]> = [
  ['a', 'A', 0], ['e', 'E', 0], ['h', 'B', 0], ['fis', 'F', 1], ['cis', 'C', 1], ['gis', 'G', 1],
  ['d', 'D', 0], ['g', 'G', 0], ['c', 'C', 0], ['f', 'F', 0], ['b', 'B', -1], ['es', 'E', -1],
];

export const KEY_OPTIONS: KeyOption[] = [
  ...MAJOR.map(([n, l, a]) => ({ id: `${l}${a}M`, label: `${n}-Dur`, key: { tonic: l, alter: a, mode: 'major' as const } })),
  ...MINOR.map(([n, l, a]) => ({ id: `${l}${a}m`, label: `${n}-Moll`, key: { tonic: l, alter: a, mode: 'minor' as const } })),
];

// ---------- Anfangston mit Oktave (Violinschlüssel: g bis c''') ----------

/** Tonnamen je Halbton: [deutsch, Buchstabe, Vorzeichen] – bei schwarzen Tasten Kreuz- und b-Name. */
const PC_NAMES: Array<Array<[string, Letter, number]>> = [
  [['c', 'C', 0]],
  [['cis', 'C', 1], ['des', 'D', -1]],
  [['d', 'D', 0]],
  [['dis', 'D', 1], ['es', 'E', -1]],
  [['e', 'E', 0]],
  [['f', 'F', 0]],
  [['fis', 'F', 1], ['ges', 'G', -1]],
  [['g', 'G', 0]],
  [['gis', 'G', 1], ['as', 'A', -1]],
  [['a', 'A', 0]],
  [['ais', 'A', 1], ['b', 'B', -1]],
  [['h', 'B', 0]],
];
const SCI: Record<string, string> = { C: 'C', D: 'D', E: 'E', F: 'F', G: 'G', A: 'A', B: 'B' };
const SUP = ['⁰', '¹', '²', '³', '⁴'];
export const START_MIN = 55; // g (G3)
export const START_MAX = 84; // c''' (C6)

function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

/** „e'' = e² (E5)“ bzw. „fis'' / ges'' = fis² / ges² (F♯5 / G♭5)“, kleine Oktave ohne Striche. */
export function startLabel(midi: number): string {
  const oct = octaveOf(midi);
  const names = PC_NAMES[((midi % 12) + 12) % 12]!;
  const primes = oct >= 4 ? "'".repeat(oct - 3) : '';
  const german = names.map(([n]) => n + primes).join(' / ');
  const sup = oct >= 4 ? names.map(([n]) => n + SUP[oct - 3]).join(' / ') : '';
  const sci = names.map(([, l, a]) => SCI[l] + (a > 0 ? '♯' : a < 0 ? '♭' : '') + oct).join(' / ');
  return sup ? `${german} = ${sup} (${sci})` : `${german} (${sci})`;
}

const GROUPS: Array<[string, number, number]> = [
  ['kleine Oktave (g – h)', 55, 59],
  ["eingestrichene Oktave (c' – h')", 60, 71],
  ["zweigestrichene Oktave (c'' – h'')", 72, 83],
  ["dreigestrichene Oktave (c''')", 84, 84],
];

/** Schreibweise des Anfangstons passend zur Tonart (Kreuz- oder b-Tonart). */
export function startNoteFor(midi: number, key: Key): StartNote {
  const names = PC_NAMES[((midi % 12) + 12) % 12]!;
  let pick = names[0]!;
  if (names.length > 1) {
    const flats = Object.values(keySignature(key)).some((a) => a < 0);
    pick = flats ? names[1]! : names[0]!;
  }
  const [, letter, alter] = pick;
  // Oktave des notierten Buchstabens (bei Ces/His wäre sie verschoben, kommt hier nicht vor)
  return { letter, alter, octave: octaveOf(midi) };
}

export function fillSettings(keySel: HTMLSelectElement, startSel: HTMLSelectElement): void {
  const g1 = document.createElement('optgroup');
  g1.label = 'Dur';
  const g2 = document.createElement('optgroup');
  g2.label = 'Moll';
  for (const k of KEY_OPTIONS) {
    const o = new Option(k.label, k.id);
    (k.key.mode === 'major' ? g1 : g2).append(o);
  }
  keySel.append(g1, g2);
  const ph = new Option('– bitte mit Oktave wählen –', '');
  ph.disabled = true;
  startSel.append(ph);
  for (const [label, lo, hi] of GROUPS) {
    const g = document.createElement('optgroup');
    g.label = label;
    for (let m = lo; m <= hi; m++) g.append(new Option(startLabel(m), String(m)));
    startSel.append(g);
  }
  startSel.value = '';
}

export interface StoredSettings {
  key: string;
  /** MIDI-Nummer des Anfangstons als Text, '' = noch nicht gewählt */
  start: string;
  meter: string;
  pickup: string;
  /** Anzahl Takte als Text, 'auto' = automatisch */
  bars: string;
  ties: boolean;
}

const STORE = 'melodiediktat.settings.v2';
const STORE_V1 = 'melodiediktat.settings.v1';

export function loadStored(): StoredSettings | null {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) return JSON.parse(raw) as StoredSettings;
    // alte Version: Tonart, Taktart, Auftakt übernehmen; Anfangston neu wählen (jetzt mit Oktave)
    const old = localStorage.getItem(STORE_V1);
    if (old) {
      const o = JSON.parse(old) as { key?: string; meter?: string; pickup?: string };
      return { key: o.key ?? 'C0M', start: '', meter: o.meter ?? '4/4', pickup: o.pickup ?? '0/1', bars: '4', ties: false };
    }
    return null;
  } catch {
    return null;
  }
}

export function store(s: StoredSettings): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(s));
  } catch {
    /* Speicher nicht verfügbar: egal */
  }
}

export function toSettings(s: StoredSettings): Settings {
  const k = KEY_OPTIONS.find((o) => o.id === s.key) ?? KEY_OPTIONS[0]!;
  const midi = Number(s.start);
  const start = s.start !== '' && Number.isFinite(midi) ? startNoteFor(midi, k.key) : null;
  const [num, den] = s.meter.split('/').map(Number) as [number, number];
  const [pn, pd] = s.pickup.split('/').map(Number) as [number, number];
  const bars = s.bars === 'auto' ? null : Number(s.bars) || 4;
  return {
    key: k.key,
    startNote: start,
    meter: { num, den },
    pickup: new Frac(pn, pd),
    bars,
    tiesAndRests: s.ties,
  };
}
