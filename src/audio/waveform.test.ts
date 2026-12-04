import { describe, expect, it } from 'vitest';
import { buildPeaks, peakColumns, peakLevel } from './waveform';

describe('Hüllkurve', () => {
  const x = new Float32Array(1000);
  x[10] = 0.5;
  x[20] = -0.25;
  x[999] = 0.9;

  it('Minimum/Maximum je Block', () => {
    const p = buildPeaks(x, 100);
    expect(p.min.length).toBe(10);
    expect(p.max[0]).toBeCloseTo(0.5);
    expect(p.min[0]).toBeCloseTo(-0.25);
    expect(p.max[9]).toBeCloseTo(0.9);
    expect(p.max[5]).toBe(0);
  });

  it('Spalten fassen Blöcke zusammen, Spitzen gehen nicht verloren', () => {
    const p = buildPeaks(x, 10);
    const c = peakColumns(p, 4);
    expect(c.max.length).toBe(4);
    expect(c.max[0]).toBeCloseTo(0.5);
    expect(c.min[0]).toBeCloseTo(-0.25);
    expect(c.max[3]).toBeCloseTo(0.9);
    expect(c.max[1]).toBe(0);
  });

  it('mehr Spalten als Blöcke', () => {
    const p = buildPeaks(x, 500);
    const c = peakColumns(p, 8);
    expect(c.max.length).toBe(8);
    expect(c.max[0]).toBeCloseTo(0.5);
    expect(c.max[7]).toBeCloseTo(0.9);
  });

  it('Pegel für die Skalierung', () => {
    expect(peakLevel(buildPeaks(x))).toBeCloseTo(0.9);
    expect(peakLevel(buildPeaks(new Float32Array(50)))).toBe(1e-4);
  });
});
