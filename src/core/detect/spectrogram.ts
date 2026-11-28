/** Kurzzeitspektrum mit logarithmischer Filterbank (Grundlage für Onsets und Merkmale). */
import { magnitudeSpectrum } from '../dsp/fft';

export interface Spectrogram {
  sr: number;
  hop: number;
  win: number;
  fftSize: number;
  frames: number;
  bins: number;
  /** linearer Betrag, frames × bins */
  mag: Float32Array;
  bands: number;
  /** komprimierter Betrag je Band, frames × bands */
  logBand: Float32Array;
  /** Mittenfrequenz je Band */
  bandFreq: Float32Array;
  /** Gesamtpegel je Frame in dB */
  levelDb: Float32Array;
}

export const HOP = 256;
export const WIN = 1024;

export function frameTime(spec: Spectrogram, n: number): number {
  return (n * spec.hop) / spec.sr;
}

function filterbank(sr: number, fftSize: number, fmin: number, fmax: number, perOctave: number) {
  const df = sr / fftSize;
  const centers: number[] = [];
  for (let f = fmin; f <= fmax; f *= 2 ** (1 / perOctave)) centers.push(f);
  const filters: Array<{ from: number; w: Float32Array; f: number }> = [];
  let lastKey = '';
  for (let i = 1; i < centers.length - 1; i++) {
    const lo = centers[i - 1]! / df;
    const c = centers[i]! / df;
    const hi = centers[i + 1]! / df;
    const from = Math.max(1, Math.floor(lo));
    const to = Math.max(from + 1, Math.ceil(hi));
    const w = new Float32Array(to - from + 1);
    let sum = 0;
    for (let k = from; k <= to; k++) {
      let v = k <= c ? (k - lo) / Math.max(1e-9, c - lo) : (hi - k) / Math.max(1e-9, hi - c);
      v = Math.max(0, Math.min(1, v));
      if (to - from <= 2) v = Math.abs(k - c) < 1 ? 1 - Math.abs(k - c) : 0; // sehr schmale Bänder
      w[k - from] = v;
      sum += v;
    }
    if (sum <= 0) continue;
    for (let k = 0; k < w.length; k++) w[k]! /= sum;
    const key = `${from}-${to}-${Math.round(c)}`;
    if (key === lastKey) continue;
    lastKey = key;
    filters.push({ from, w, f: centers[i]! });
  }
  return filters;
}

export function computeSpectrogram(x: Float32Array, sr: number): Spectrogram {
  const hop = HOP;
  const win = WIN;
  const fftSize = WIN;
  const frames = Math.ceil(x.length / hop) + 1;
  const bins = fftSize / 2 + 1;
  const mag = new Float32Array(frames * bins);
  const fb = filterbank(sr, fftSize, 40, Math.min(9000, sr / 2 - 200), 24);
  const bands = fb.length;
  const logBand = new Float32Array(frames * bands);
  const bandFreq = Float32Array.from(fb.map((f) => f.f));
  const levelDb = new Float32Array(frames);
  const tmp = new Float32Array(bins);
  for (let n = 0; n < frames; n++) {
    magnitudeSpectrum(x, n * hop - win / 2, win, fftSize, tmp);
    mag.set(tmp, n * bins);
    let e = 0;
    for (let k = 1; k < bins; k++) e += tmp[k]! * tmp[k]!;
    levelDb[n] = 10 * Math.log10(e + 1e-12);
    for (let b = 0; b < bands; b++) {
      const { from, w } = fb[b]!;
      let s = 0;
      for (let k = 0; k < w.length; k++) s += w[k]! * tmp[from + k]!;
      logBand[n * bands + b] = Math.log10(1 + 500 * s);
    }
  }
  return { sr, hop, win, fftSize, frames, bins, mag, bands, logBand, bandFreq, levelDb };
}
