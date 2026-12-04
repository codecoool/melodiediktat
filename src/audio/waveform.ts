/**
 * Hüllkurve für die Wellenform-Anzeige: einmal Minimum/Maximum je Block berechnen, danach für
 * jede Breite schnell zu Spalten zusammenfassen (ohne erneut über alle Samples zu laufen).
 */

export interface Peaks {
  /** Samples je Block */
  block: number;
  /** Anzahl Samples der Datei */
  length: number;
  min: Float32Array;
  max: Float32Array;
}

/** Minimum und Maximum je Block (Standard 256 Samples ≈ 12 ms bei 22050 Hz). */
export function buildPeaks(samples: Float32Array, block = 256): Peaks {
  const n = Math.ceil(samples.length / block);
  const min = new Float32Array(n);
  const max = new Float32Array(n);
  for (let b = 0; b < n; b++) {
    let lo = Infinity;
    let hi = -Infinity;
    const end = Math.min(samples.length, (b + 1) * block);
    for (let i = b * block; i < end; i++) {
      const v = samples[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    min[b] = lo;
    max[b] = hi;
  }
  return { block, length: samples.length, min, max };
}

/** Fasst die Blöcke zu `width` Spalten zusammen (jede Spalte: Minimum und Maximum ihres Zeitbereichs). */
export function peakColumns(p: Peaks, width: number): { min: Float32Array; max: Float32Array } {
  const w = Math.max(1, Math.floor(width));
  const min = new Float32Array(w);
  const max = new Float32Array(w);
  const n = p.min.length;
  for (let x = 0; x < w; x++) {
    const b0 = Math.floor((x * n) / w);
    const b1 = Math.max(b0 + 1, Math.floor(((x + 1) * n) / w));
    let lo = 0;
    let hi = 0;
    for (let b = b0; b < b1 && b < n; b++) {
      if (p.min[b]! < lo) lo = p.min[b]!;
      if (p.max[b]! > hi) hi = p.max[b]!;
    }
    min[x] = lo;
    max[x] = hi;
  }
  return { min, max };
}

/** Größter Ausschlag der Datei (für die Skalierung leiser Aufnahmen), mindestens 1e-4. */
export function peakLevel(p: Peaks): number {
  let m = 1e-4;
  for (let b = 0; b < p.min.length; b++) m = Math.max(m, -p.min[b]!, p.max[b]!);
  return m;
}
