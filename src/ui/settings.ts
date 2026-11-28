/** Angaben vor dem Diktat: Auswahllisten, Voreinstellungen, Speichern im Browser. */
import { Frac } from '../core/fraction';
import type { Key, Letter, Settings } from '../core/types';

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

export const NOTE_OPTIONS: Array<{ id: string; label: string; letter: Letter; alter: number }> = [
  ['c', 'C', 0], ['cis', 'C', 1], ['des', 'D', -1], ['d', 'D', 0], ['dis', 'D', 1], ['es', 'E', -1], ['e', 'E', 0],
  ['f', 'F', 0], ['fis', 'F', 1], ['ges', 'G', -1], ['g', 'G', 0], ['gis', 'G', 1], ['as', 'A', -1], ['a', 'A', 0],
  ['ais', 'A', 1], ['b', 'B', -1], ['h', 'B', 0],
].map(([label, letter, alter]) => ({ id: `${letter}${alter}`, label: label as string, letter: letter as Letter, alter: alter as number }));

const STORE = 'melodiediktat.settings.v1';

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
  startSel.append(new Option('Grundton der Tonart', 'auto'));
  for (const n of NOTE_OPTIONS) startSel.append(new Option(n.label, n.id));
}

export interface StoredSettings {
  key: string;
  start: string;
  meter: string;
  pickup: string;
}

export function loadStored(): StoredSettings | null {
  try {
    const raw = localStorage.getItem(STORE);
    return raw ? (JSON.parse(raw) as StoredSettings) : null;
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
  const start = s.start === 'auto' ? { letter: k.key.tonic, alter: k.key.alter } : NOTE_OPTIONS.find((n) => n.id === s.start) ?? null;
  const [num, den] = s.meter.split('/').map(Number) as [number, number];
  const [pn, pd] = s.pickup.split('/').map(Number) as [number, number];
  return {
    key: k.key,
    startNote: start ? { letter: start.letter, alter: start.alter } : null,
    meter: { num, den },
    pickup: new Frac(pn, pd),
  };
}
