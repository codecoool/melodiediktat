import { describe, expect, it } from 'vitest';
import { startMidi } from '../core/types';
import { KEY_OPTIONS, START_MAX, START_MIN, startLabel, startNoteFor, toSettings } from './settings';

const key = (label: string) => KEY_OPTIONS.find((k) => k.label === label)!.key;

describe('Anfangston mit Oktave', () => {
  it('beschriftet nur hochgestellt: e¹, e², c³, kleine Oktave ohne Ziffer', () => {
    const c = key('C-Dur');
    expect(startLabel(64, c)).toBe('e¹');
    expect(startLabel(76, c)).toBe('e²');
    expect(startLabel(84, c)).toBe('c³');
    expect(startLabel(55, c)).toBe('g');
    expect(startLabel(59, c)).toBe('h');
  });

  it('Töne der Tonart mit einem Namen, andere mit beiden (Kreuz- oder b-Name zuerst)', () => {
    expect(startLabel(78, key('D-Dur'))).toBe('fis²');
    expect(startLabel(73, key('D-Dur'))).toBe('cis²');
    expect(startLabel(78, key('C-Dur'))).toBe('fis² / ges²');
    expect(startLabel(63, key('Es-Dur'))).toBe('es¹');
    expect(startLabel(70, key('Es-Dur'))).toBe('b¹');
    expect(startLabel(66, key('Es-Dur'))).toBe('ges¹ / fis¹');
    expect(startLabel(58, key('F-Dur'))).toBe('b');
  });

  it('Moll: erhöhte 6. und 7. Stufe gehören dazu', () => {
    expect(startLabel(63, key('e-Moll'))).toBe('dis¹');
    expect(startLabel(61, key('e-Moll'))).toBe('cis¹');
    expect(startLabel(66, key('g-Moll'))).toBe('fis¹');
    expect(startLabel(64, key('g-Moll'))).toBe('e¹');
    expect(startLabel(63, key('g-Moll'))).toBe('es¹');
  });

  it('keine andere Schreibweise (keine Striche, keine Buchstaben-Zahl-Namen)', () => {
    for (const k of KEY_OPTIONS) {
      for (let m = START_MIN; m <= START_MAX; m++) {
        expect(startLabel(m, k.key)).toMatch(/^[a-h][a-z]*[¹²³]?( \/ [a-h][a-z]*[¹²³]?)?$/);
      }
    }
  });

  it('deckt den Violinschlüssel ab (g bis c\'\'\')', () => {
    expect(START_MIN).toBe(55);
    expect(START_MAX).toBe(84);
  });

  it('wählt die Schreibweise passend zur Tonart (wie in der Liste), die Tonhöhe bleibt gleich', () => {
    expect(startNoteFor(63, key('Es-Dur'))).toEqual({ letter: 'E', alter: -1, octave: 4 });
    expect(startNoteFor(63, key('D-Dur'))).toEqual({ letter: 'D', alter: 1, octave: 4 });
    expect(startNoteFor(66, key('g-Moll'))).toEqual({ letter: 'F', alter: 1, octave: 4 });
    for (const k of KEY_OPTIONS) {
      for (let m = START_MIN; m <= START_MAX; m++) expect(startMidi(startNoteFor(m, k.key))).toBe(m);
    }
  });

  it('überträgt Taktanzahl und Überbindungs-Option', () => {
    const s = toSettings({ key: 'E0m', start: '64', meter: '4/4', pickup: '0/1', bars: '4', ties: false });
    expect(s.bars).toBe(4);
    expect(s.tiesAndRests).toBe(false);
    expect(s.startNote).toEqual({ letter: 'E', alter: 0, octave: 4 });
    expect(toSettings({ key: 'E0m', start: '', meter: '4/4', pickup: '0/1', bars: 'auto', ties: true }).bars).toBeNull();
  });
});
