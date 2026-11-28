import { describe, expect, it } from 'vitest';
import {
  centsFromNearest,
  frequencyToMidi,
  midiToAbcPitch,
  midiToFrequency,
  midiToGerman,
  midiToScientific,
} from './notes';

describe('frequencyToMidi / midiToFrequency', () => {
  it('kennt den Kammerton', () => {
    expect(frequencyToMidi(440)).toBeCloseTo(69, 10);
    expect(midiToFrequency(69)).toBeCloseTo(440, 10);
  });

  it('kennt das eingestrichene c', () => {
    expect(frequencyToMidi(261.6256)).toBeCloseTo(60, 3);
  });

  it('ist umkehrbar', () => {
    for (let midi = 21; midi <= 108; midi++) {
      expect(frequencyToMidi(midiToFrequency(midi))).toBeCloseTo(midi, 9);
    }
  });

  it('berücksichtigt eine andere Stimmung', () => {
    expect(frequencyToMidi(443, 443)).toBeCloseTo(69, 10);
  });

  it('lehnt ungültige Frequenzen ab', () => {
    expect(() => frequencyToMidi(0)).toThrow(RangeError);
    expect(() => frequencyToMidi(-5)).toThrow(RangeError);
  });
});

describe('centsFromNearest', () => {
  it('misst die Abweichung vom nächsten Halbton', () => {
    expect(centsFromNearest(69)).toBeCloseTo(0);
    expect(centsFromNearest(69.2)).toBeCloseTo(20);
    expect(centsFromNearest(68.75)).toBeCloseTo(-25);
  });
});

describe('Notennamen', () => {
  it('wissenschaftlich', () => {
    expect(midiToScientific(69)).toBe('A4');
    expect(midiToScientific(60)).toBe('C4');
    expect(midiToScientific(61)).toBe('C#4');
    expect(midiToScientific(21)).toBe('A0');
    expect(midiToScientific(108)).toBe('C8');
  });

  it('deutsch mit Helmholtz-Oktaven', () => {
    expect(midiToGerman(69)).toBe("a'");
    expect(midiToGerman(60)).toBe("c'");
    expect(midiToGerman(72)).toBe("c''");
    expect(midiToGerman(48)).toBe('c');
    expect(midiToGerman(36)).toBe('C');
    expect(midiToGerman(24)).toBe('C,');
    expect(midiToGerman(71)).toBe("h'");
    expect(midiToGerman(54)).toBe('fis');
  });

  it('ABC-Tonhöhen', () => {
    expect(midiToAbcPitch(60)).toBe('C');
    expect(midiToAbcPitch(71)).toBe('B');
    expect(midiToAbcPitch(72)).toBe('c');
    expect(midiToAbcPitch(83)).toBe('b');
    expect(midiToAbcPitch(84)).toBe("c'");
    expect(midiToAbcPitch(59)).toBe('B,');
    expect(midiToAbcPitch(48)).toBe('C,');
    expect(midiToAbcPitch(61)).toBe('^C');
    expect(midiToAbcPitch(73)).toBe('^c');
  });
});
