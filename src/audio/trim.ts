/**
 * Ausschnitt einer Audiodatei: Anfang und Ende in Sekunden, Umrechnung in Samples, Kopieren.
 * Reine Logik ohne DOM, damit sie in Node getestet und im Auswertungsskript benutzt werden kann.
 */
import { ANALYSIS_SR } from '../core/analyze';
import { HOP } from '../core/detect/spectrogram';

/** Raster der Analyse in Sekunden: Abstand zweier Spektrum-Frames (256 Samples bei 22050 Hz ≈ 11,6 ms). */
export const ANALYSIS_GRID = HOP / ANALYSIS_SR;

/** Ausschnitt in Sekunden, Ende exklusiv. */
export interface Selection {
  start: number;
  end: number;
}

/** Kürzester Ausschnitt in Sekunden: Anfang und Ende können sich nicht näher kommen. */
export const MIN_SELECTION = 3;

/** Mindestlänge für eine Datei dieser Dauer (sehr kurze Dateien: die ganze Datei). */
export function minLength(duration: number): number {
  return Math.min(MIN_SELECTION, Math.max(0, duration));
}

/** Voreinstellung: die ganze Datei. */
export function fullSelection(duration: number): Selection {
  return { start: 0, end: Math.max(0, duration) };
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Anfang setzen. Er bleibt mindestens `minLength` vor dem Ende und nicht vor 0. */
export function withStart(sel: Selection, t: number, duration: number): Selection {
  const end = clamp(sel.end, minLength(duration), duration);
  const start = clamp(Number.isFinite(t) ? t : sel.start, 0, end - minLength(duration));
  return { start, end };
}

/** Ende setzen. Es bleibt mindestens `minLength` hinter dem Anfang und nicht hinter dem Dateiende. */
export function withEnd(sel: Selection, t: number, duration: number): Selection {
  const start = clamp(sel.start, 0, duration - minLength(duration));
  const end = clamp(Number.isFinite(t) ? t : sel.end, start + minLength(duration), duration);
  return { start, end };
}

/** Sample-Indizes [i0, i1) des Ausschnitts, gerundet und auf die Datei begrenzt. */
export function selectionIndices(sel: Selection, sampleRate: number, length: number): [number, number] {
  const i0 = clamp(Math.round(sel.start * sampleRate), 0, length);
  const i1 = clamp(Math.round(sel.end * sampleRate), i0, length);
  return [i0, i1];
}

/** Indizes, die `cutSamples` mit diesen Einstellungen tatsächlich kopiert. */
export function cutIndices(sel: Selection, sampleRate: number, length: number, opts: CutOptions = APP_CUT): [number, number] {
  const start = opts.snap ? Math.min(snapStart(sel.start), sel.end) : sel.start;
  return selectionIndices({ start, end: sel.end }, sampleRate, length);
}

export interface CutOptions {
  /**
   * Anfang auf das Analyse-Raster der Datei legen (aufrunden, also nie früher als gewählt).
   * Dann sieht die Analyse im Ausschnitt dieselben Frames wie in der ganzen Datei.
   */
  snap?: boolean;
  /** kurzes Ein- und Ausblenden an den Schnittkanten (Millisekunden, 0 = harter Schnitt) */
  fadeMs?: number;
  /** Stille vor und nach dem Ausschnitt (Sekunden) */
  padSec?: number;
}

/**
 * Einstellungen, mit denen die App schneidet. Gemessen am 4.12. mit `npm run eval -- echt --trim`
 * (siehe docs/TESTERGEBNISSE.md): Anfang aufs Raster, sonst harter Schnitt ohne Vorbehandlung.
 */
export const APP_CUT: CutOptions = { snap: true, fadeMs: 0, padSec: 0 };

/** Anfang, auf das Analyse-Raster aufgerundet (höchstens 11,6 ms später). */
export function snapStart(start: number): number {
  return Math.max(0, Math.ceil(start / ANALYSIS_GRID - 1e-6) * ANALYSIS_GRID);
}

/**
 * Kopiert den Ausschnitt [Anfang, Ende) als eigenes Array. Nichts davor oder danach gelangt in
 * das Ergebnis. Optional werden die Kanten kurz ein-/ausgeblendet und Stille angehängt.
 */
export function cutSamples(samples: Float32Array, sampleRate: number, sel: Selection, opts: CutOptions = APP_CUT): Float32Array {
  const [i0, i1] = cutIndices(sel, sampleRate, samples.length, opts);
  const n = i1 - i0;
  const pad = Math.max(0, Math.round((opts.padSec ?? 0) * sampleRate));
  const out = new Float32Array(n + 2 * pad);
  out.set(samples.subarray(i0, i1), pad);
  const fade = Math.min(Math.floor(n / 2), Math.max(0, Math.round(((opts.fadeMs ?? 0) / 1000) * sampleRate)));
  for (let k = 0; k < fade; k++) {
    // halbe Kosinus-Rampe: weicher als eine Gerade, endet ohne Knick
    const g = 0.5 - 0.5 * Math.cos((Math.PI * (k + 0.5)) / fade);
    out[pad + k]! *= g;
    out[pad + n - 1 - k]! *= g;
  }
  return out;
}
