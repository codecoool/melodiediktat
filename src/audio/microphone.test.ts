import { describe, expect, it } from 'vitest';
import { rms, toDbfs } from './microphone';

describe('rms / toDbfs', () => {
  it('Stille', () => {
    const silence = new Float32Array(1024);
    expect(rms(silence)).toBe(0);
    expect(toDbfs(0)).toBe(-100);
  });

  it('Sinus mit Amplitude 1 hat RMS 1/√2 (≈ -3 dBFS)', () => {
    const n = 48000;
    const sine = new Float32Array(n);
    for (let i = 0; i < n; i++) sine[i] = Math.sin((2 * Math.PI * 440 * i) / 48000);
    expect(rms(sine)).toBeCloseTo(Math.SQRT1_2, 3);
    expect(toDbfs(rms(sine))).toBeCloseTo(-3.01, 1);
  });
});
