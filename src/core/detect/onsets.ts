/**
 * Onset-Erkennung nach SuperFlux (Böck & Widmer, DAFx 2013): spektraler Fluss auf einer
 * logarithmischen Filterbank, mit Maximumfilter über die Frequenz (robust gegen Vibrato)
 * und Spitzenwahl mit gleitendem Mittelwert.
 */
import type { Spectrogram } from './spectrogram';

export interface OnsetParams {
  lag: number;
  maxWidth: number;
  preMax: number;
  postMax: number;
  preAvg: number;
  postAvg: number;
  delta: number;
  combine: number;
}

export const DEFAULT_ONSET: OnsetParams = {
  lag: 2,
  maxWidth: 3,
  preMax: 3,
  postMax: 3,
  preAvg: 9,
  postAvg: 6,
  delta: 0.06,
  combine: 3,
};

export function superflux(spec: Spectrogram, p: OnsetParams = DEFAULT_ONSET): Float32Array {
  const { frames, bands, logBand } = spec;
  const odf = new Float32Array(frames);
  const half = Math.floor(p.maxWidth / 2);
  for (let n = p.lag; n < frames; n++) {
    let s = 0;
    const cur = n * bands;
    const ref = (n - p.lag) * bands;
    for (let b = 0; b < bands; b++) {
      let mx = 0;
      for (let k = Math.max(0, b - half); k <= Math.min(bands - 1, b + half); k++) {
        const v = logBand[ref + k]!;
        if (v > mx) mx = v;
      }
      const d = logBand[cur + b]! - mx;
      if (d > 0) s += d;
    }
    odf[n] = s;
  }
  return odf;
}

/** Normiert die Onset-Funktion auf ein robustes Maß der Datei (98. Perzentil). */
export function normalizeOdf(odf: Float32Array): Float32Array {
  const sorted = Float32Array.from(odf).sort();
  const ref = sorted[Math.floor(sorted.length * 0.98)] || 1;
  const out = new Float32Array(odf.length);
  for (let i = 0; i < odf.length; i++) out[i] = odf[i]! / ref;
  return out;
}

export function pickPeaks(odf: Float32Array, p: OnsetParams = DEFAULT_ONSET): number[] {
  const out: number[] = [];
  let last = -Infinity;
  for (let n = 0; n < odf.length; n++) {
    const v = odf[n]!;
    let isMax = true;
    for (let k = Math.max(0, n - p.preMax); k <= Math.min(odf.length - 1, n + p.postMax); k++) {
      if (odf[k]! > v) {
        isMax = false;
        break;
      }
    }
    if (!isMax) continue;
    let sum = 0;
    let cnt = 0;
    for (let k = Math.max(0, n - p.preAvg); k <= Math.min(odf.length - 1, n + p.postAvg); k++) {
      sum += odf[k]!;
      cnt++;
    }
    if (v < sum / cnt + p.delta) continue;
    if (n - last <= p.combine) continue;
    out.push(n);
    last = n;
  }
  return out;
}
