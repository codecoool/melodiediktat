import { describe, expect, it } from 'vitest';
import { ANALYSIS_GRID, cutIndices, cutSamples, fullSelection, MIN_SELECTION, selectionIndices, snapStart, withEnd, withStart } from './trim';

describe('Ausschnitt: Griffe', () => {
  it('beginnt mit der ganzen Datei', () => {
    expect(fullSelection(120)).toEqual({ start: 0, end: 120 });
  });

  it('Anfang und Ende bleiben in der Datei', () => {
    const sel = fullSelection(100);
    expect(withStart(sel, -5, 100).start).toBe(0);
    expect(withEnd(sel, 130, 100).end).toBe(100);
  });

  it('Griffe können sich nicht überholen (Mindestabstand)', () => {
    const sel = { start: 10, end: 50 };
    expect(withStart(sel, 49, 100)).toEqual({ start: 50 - MIN_SELECTION, end: 50 });
    expect(withEnd(sel, 5, 100)).toEqual({ start: 10, end: 10 + MIN_SELECTION });
  });

  it('sehr kurze Datei: ganze Datei, kein negativer Ausschnitt', () => {
    expect(withStart(fullSelection(2), 1, 2)).toEqual({ start: 0, end: 2 });
    expect(withEnd(fullSelection(2), 0.5, 2)).toEqual({ start: 0, end: 2 });
  });

  it('ungültige Werte werden ignoriert', () => {
    expect(withStart({ start: 4, end: 20 }, Number.NaN, 30)).toEqual({ start: 4, end: 20 });
    expect(withEnd({ start: 4, end: 20 }, Number.POSITIVE_INFINITY, 30)).toEqual({ start: 4, end: 20 });
  });
});

describe('Ausschnitt: Samples', () => {
  const sr = 22050;
  const x = Float32Array.from({ length: sr * 10 }, (_, i) => i);

  it('Indizes gerundet und begrenzt', () => {
    expect(selectionIndices({ start: 1.00002, end: 2.99998 }, sr, x.length)).toEqual([22050, 66150]);
    expect(selectionIndices({ start: -1, end: 99 }, sr, x.length)).toEqual([0, x.length]);
  });

  it('kopiert genau (Ende − Anfang) · Abtastrate Samples, nichts davor oder danach', () => {
    const sel = { start: 2.5, end: 7.5 };
    const y = cutSamples(x, sr, sel, { snap: false });
    expect(y.length).toBe((sel.end - sel.start) * sr);
    expect(y[0]).toBe(2.5 * sr);
    expect(y[y.length - 1]).toBe(7.5 * sr - 1);
    // eigene Kopie: Ändern des Ausschnitts lässt die Datei unverändert
    y[0] = -1;
    expect(x[2.5 * sr]).toBe(2.5 * sr);
  });

  it('Raster: Anfang auf ein Vielfaches von 256 Samples aufgerundet, nie früher als gewählt', () => {
    expect(ANALYSIS_GRID).toBeCloseTo(256 / 22050, 12);
    expect(snapStart(0)).toBe(0);
    expect(snapStart(ANALYSIS_GRID * 7)).toBeCloseTo(ANALYSIS_GRID * 7, 12);
    const sel = { start: 2.5, end: 7.5 };
    const [i0, i1] = cutIndices(sel, sr, x.length);
    expect(i0 % 256).toBe(0);
    expect(i0).toBeGreaterThanOrEqual(2.5 * sr);
    expect(i0 - 2.5 * sr).toBeLessThan(256);
    expect(i1).toBe(7.5 * sr);
    const y = cutSamples(x, sr, sel);
    expect(y.length).toBe(i1 - i0);
    expect(y[0]).toBe(i0);
  });

  it('optional: Ein-/Ausblenden und Stille', () => {
    const one = new Float32Array(sr).fill(1);
    const y = cutSamples(one, sr, { start: 0, end: 1 }, { fadeMs: 10, padSec: 0.5 });
    expect(y.length).toBe(sr * 2);
    expect(y[0]).toBe(0);
    expect(y[sr / 2]!).toBeLessThan(0.01);
    expect(y[sr / 2 + 220]!).toBeGreaterThan(0.99);
    expect(y[sr]).toBe(1);
    expect(y[sr + sr / 2 - 1]!).toBeLessThan(0.01);
  });
});
