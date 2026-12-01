import { describe, expect, it } from 'vitest';
import { startMidi } from '../core/types';
import { KEY_OPTIONS, START_MAX, START_MIN, startLabel, startNoteFor, toSettings } from './settings';

describe('Anfangston mit Oktave', () => {
  it('beschriftet eindeutig (deutsch, hochgestellt, wissenschaftlich)', () => {
    expect(startLabel(76)).toBe("e'' = e² (E5)");
    expect(startLabel(64)).toBe("e' = e¹ (E4)");
    expect(startLabel(55)).toBe('g (G3)');
    expect(startLabel(78)).toBe("fis'' / ges'' = fis² / ges² (F♯5 / G♭5)");
    expect(startLabel(84)).toBe("c''' = c³ (C6)");
  });

  it('deckt den Violinschlüssel ab (g bis c\'\'\')', () => {
    expect(START_MIN).toBe(55);
    expect(START_MAX).toBe(84);
  });

  it('wählt die Schreibweise passend zur Tonart, die Tonhöhe bleibt gleich', () => {
    const esDur = KEY_OPTIONS.find((k) => k.label === 'Es-Dur')!.key;
    const dDur = KEY_OPTIONS.find((k) => k.label === 'D-Dur')!.key;
    expect(startNoteFor(63, esDur)).toEqual({ letter: 'E', alter: -1, octave: 4 });
    expect(startNoteFor(63, dDur)).toEqual({ letter: 'D', alter: 1, octave: 4 });
    expect(startMidi(startNoteFor(63, esDur))).toBe(63);
    expect(startMidi(startNoteFor(63, dDur))).toBe(63);
  });

  it('überträgt Taktanzahl und Überbindungs-Option', () => {
    const s = toSettings({ key: 'E0m', start: '64', meter: '4/4', pickup: '0/1', bars: '4', ties: false });
    expect(s.bars).toBe(4);
    expect(s.tiesAndRests).toBe(false);
    expect(s.startNote).toEqual({ letter: 'E', alter: 0, octave: 4 });
    expect(toSettings({ key: 'E0m', start: '', meter: '4/4', pickup: '0/1', bars: 'auto', ties: true }).bars).toBeNull();
  });
});
