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

// ---------- Anfangston mit Oktave (Violinschlüssel: g bis c³) ----------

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
const LETTERS: Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
/** Oktave hochgestellt: kleine Oktave ohne Ziffer, dann ¹ (eingestrichen), ² und ³. */
const SUP = ['', '¹', '²', '³'];
export const START_MIN = 55; // g (G3)
export const START_MAX = 84; // c³ (C6)

function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

/** Gehört der Ton zur Tonart? In Moll zählen auch die erhöhte 6. und 7. Stufe (z. B. cis und dis in e-Moll). */
function inKey(letter: Letter, alter: number, key: Key): boolean {
  const sig = keySignature(key);
  if (sig[letter] === alter) return true;
  if (key.mode !== 'minor') return false;
  const degree = (LETTERS.indexOf(letter) - LETTERS.indexOf(key.tonic) + 7) % 7;
  return (degree === 5 || degree === 6) && alter === sig[letter] + 1;
}

/**
 * Namen eines Halbtons in der Tonart, der verwendete zuerst: Töne der Tonart haben genau einen
 * Namen (fis in D-Dur, es in Es-Dur), andere beide (Kreuz- oder b-Name zuerst, je nach Tonart).
 */
function namesIn(midi: number, key: Key): Array<[string, Letter, number]> {
  const all = PC_NAMES[((midi % 12) + 12) % 12]!;
  const own = all.find(([, l, a]) => inKey(l, a, key));
  if (own) return [own];
  const flats = Object.values(keySignature(key)).some((a) => a < 0);
  return flats ? [...all].reverse() : all;
}

/** Beschriftung nur in einer Schreibweise: „e¹“, „fis²“, „c³“, kleine Oktave „g“; Nicht-Leitertöne „dis¹ / es¹“. */
export function startLabel(midi: number, key: Key): string {
  const oct = octaveOf(midi);
  return namesIn(midi, key)
    .map(([n]) => n + (SUP[oct - 3] ?? ''))
    .join(' / ');
}

const GROUPS: Array<[string, number, number]> = [
  ['kleine Oktave: g – h', 55, 59],
  ['eingestrichene Oktave: c¹ – h¹', 60, 71],
  ['zweigestrichene Oktave: c² – h²', 72, 83],
  ['dreigestrichene Oktave: c³', 84, 84],
];

/** Schreibweise des Anfangstons in der Tonart (dieselbe wie in der Auswahlliste). */
export function startNoteFor(midi: number, key: Key): StartNote {
  const [, letter, alter] = namesIn(midi, key)[0]!;
  // Oktave des notierten Buchstabens (bei Ces/His wäre sie verschoben, kommt hier nicht vor)
  return { letter, alter, octave: octaveOf(midi) };
}

const keyById = (id: string): Key => (KEY_OPTIONS.find((o) => o.id === id) ?? KEY_OPTIONS[0]!).key;

/** Beschriftet die Anfangstöne passend zur gewählten Tonart. */
export function labelStartOptions(startSel: HTMLSelectElement, keyId: string): void {
  const key = keyById(keyId);
  for (const o of startSel.options) if (o.value !== '') o.text = startLabel(Number(o.value), key);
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
  const ph = new Option('– bitte wählen –', '');
  ph.disabled = true;
  startSel.append(ph);
  for (const [label, lo, hi] of GROUPS) {
    const g = document.createElement('optgroup');
    g.label = label;
    for (let m = lo; m <= hi; m++) g.append(new Option('', String(m)));
    startSel.append(g);
  }
  labelStartOptions(startSel, keySel.value);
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
  const key = keyById(s.key);
  const midi = Number(s.start);
  const start = s.start !== '' && Number.isFinite(midi) ? startNoteFor(midi, key) : null;
  const [num, den] = s.meter.split('/').map(Number) as [number, number];
  const [pn, pd] = s.pickup.split('/').map(Number) as [number, number];
  const bars = s.bars === 'auto' ? null : Number(s.bars) || 4;
  return {
    key,
    startNote: start,
    meter: { num, den },
    pickup: new Frac(pn, pd),
    bars,
    tiesAndRests: s.ties,
  };
}
