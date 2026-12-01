import { describe, expect, it } from 'vitest';
import { onsetPitch } from './notes';

const SR = 22050;

/** Ton mit gegebenen Teiltonamplituden (Index 0 = Grundton), ab 0,5 s, mit leisem Rauschen. */
function tone(f0: number, amps: number[], seconds = 1.5, seed = 1): Float32Array {
  const x = new Float32Array(Math.round(seconds * SR));
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647 - 0.5;
  };
  const start = Math.round(0.5 * SR);
  for (let i = 0; i < x.length; i++) {
    let v = 1e-4 * rnd();
    if (i >= start) {
      const t = (i - start) / SR;
      const env = Math.exp(-2 * t) * Math.min(1, t / 0.005);
      amps.forEach((a, h) => {
        v += a * env * Math.sin(2 * Math.PI * f0 * (h + 1) * t);
      });
    }
    x[i] = 0.3 * v;
  }
  return x;
}

const midiOf = (f: number) => Math.round(69 + 12 * Math.log2(f / 440));
const at = (x: Float32Array) => onsetPitch(x, SR, Math.round(0.5 * SR), -Infinity, x.length);

describe('Tonhöhe je Anschlag (Untertonprüfung)', () => {
  it('e\' mit sehr schwachem Grundton und starkem 3. Teilton (Lautsprecher-Resonanz) bleibt e\'', () => {
    // Grundton und 2. Teilton −28 dB, 3. Teilton 0 dB (wie bei Marlos Aufnahmen)
    const x = tone(329.63, [0.04, 0.04, 1, 0.01, 0.005, 0.05]);
    const p = at(x);
    expect(midiOf(p.f0)).toBe(64);
    expect(p.subK).toBe(3);
  });

  it('a\' mit starkem 2. Teilton bleibt a\'', () => {
    const x = tone(440, [0.15, 1, 0.1, 0.05]);
    expect(midiOf(at(x).f0)).toBe(69);
  });

  it('echtes h\'\' ohne Teiltöne darunter wird nicht nach unten verschoben', () => {
    const x = tone(987.77, [1, 0.3, 0.1]);
    const p = at(x);
    expect(midiOf(p.f0)).toBe(83);
    expect(p.subK).toBe(1);
  });

  it('schwache Unteroktave allein (−36 dB, ohne 3. Teilton von f/2) ändert die Tonhöhe nicht', () => {
    // cis'' mit einer leisen Komponente eine Oktave tiefer
    const f = 554.37;
    const x = tone(f / 2, [0.016, 1, 0, 0.2, 0, 0.1]);
    expect(midiOf(at(x).f0)).toBe(73);
  });
});
