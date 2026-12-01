/**
 * Analyse je Onset: Tonhöhe (harmonische Summe auf dem neu hinzugekommenen Spektrum),
 * Mehrstimmigkeit, Merkmale für die Unterscheidung Klavier/Stimme und Loslass-Zeitpunkt.
 */
import { magnitudeSpectrum } from '../dsp/fft';
import type { Spectrogram } from './spectrogram';

export interface NoteCandidate {
  frame: number;
  t: number;
  /** geschätztes Ende des Klangs (Loslassen oder nächster Onset), Sekunden */
  tEnd: number;
  /** true, wenn tEnd ein erkanntes Loslassen ist (nicht nur der nächste Onset) */
  released: boolean;
  /** Zeitpunkt, an dem der Ton verklungen ist (Rauschboden erreicht), Sekunden */
  soundEnd: number;
  /** Pegel der Teiltöne direkt vor dem Onset (Minimum), dB */
  preDb: number;
  f0: number;
  midiFloat: number;
  midi: number;
  salience: number;
  /** Ausprägung der Tonhöhe: Salienz relativ zum Median aller Kandidaten */
  peakiness: number;
  /** Anteil der Energie in den Teiltönen des erkannten Grundtons */
  harmonicity: number;
  /** Anzahl gleichzeitig neu angeschlagener Töne (≥ 2 = Akkord) */
  poly: number;
  /** Energieanteil, der nach Löschen der Teiltöne übrig bleibt */
  residual: number;
  /** Frames vom Onset bis zum Maximum der Teiltonenergie */
  attackFrames: number;
  /** Pegelanstieg am Onset in dB */
  attackRise: number;
  /** Steigung der Teiltonenergie nach dem Maximum, dB/s */
  decaySlope: number;
  /** Streuung um die Abklinggerade, dB */
  decayResid: number;
  /** Schwankung der Tonhöhe während des Tons, Cent */
  pitchStd: number;
  /** Pegel der Teiltöne am Maximum, dB */
  peakDb: number;
  odf: number;
  pianoScore: number;
  kind: 'melody' | 'chord' | 'voice' | 'noise';
  /** als Oberton-Geist eines klingenden Tons erkannt */
  ghost?: boolean;
}

const PITCH_FFT = 8192;
const MIDI_MIN = 33;
const MIDI_MAX = 100;
const GRID_CENTS = 10;

function midiToHz(m: number): number {
  return 440 * 2 ** ((m - 69) / 12);
}

/** Wert des stärksten Bins um Frequenz f (± r Bins). */
function peakAt(y: Float32Array, f: number, df: number, r: number): number {
  const c = Math.round(f / df);
  let mx = 0;
  for (let k = Math.max(1, c - r); k <= Math.min(y.length - 1, c + r); k++) if (y[k]! > mx) mx = y[k]!;
  return mx;
}

function salience(y: Float32Array, f0: number, df: number, fmax: number): number {
  let s = 0;
  const H = Math.min(12, Math.floor(fmax / f0));
  for (let h = 1; h <= H; h++) s += peakAt(y, h * f0, df, 1) / h;
  return s;
}

/**
 * Löscht die Teiltöne eines Grundtons im (komprimierten) Spektrum. Berücksichtigt die
 * Inharmonizität von Klaviersaiten: f_h = h·f0·sqrt(1 + B·h²), B aus den Teiltönen geschätzt.
 */
function cancelPartials(y: Float32Array, f0: number, df: number, fmax: number): void {
  const H = Math.floor(fmax / f0);
  const bs: number[] = [];
  for (let h = 3; h <= Math.min(20, H); h++) {
    const c = (h * f0) / df;
    const r = Math.max(2, Math.round(c * 0.03));
    let k = Math.round(c);
    for (let j = Math.round(c); j <= Math.min(y.length - 1, Math.round(c) + r); j++) if (y[j]! > y[k]!) k = j;
    const ratio = (k * df) / (h * f0);
    if (ratio > 1) bs.push((ratio * ratio - 1) / (h * h));
  }
  bs.sort((a, b) => a - b);
  const B = bs.length ? Math.min(2e-3, bs[Math.floor(bs.length / 2)]!) : 0;
  for (let h = 1; h <= H; h++) {
    const c = (h * f0 * Math.sqrt(1 + B * h * h)) / df;
    const r = 1 + Math.round(c * 0.008);
    let k = Math.round(c);
    for (let j = Math.max(1, Math.round(c) - r); j <= Math.min(y.length - 1, Math.round(c) + r); j++) if (y[j]! > y[k]!) k = j;
    for (let j = Math.max(1, k - 3); j <= Math.min(y.length - 1, k + 3); j++) y[j] = 0;
  }
}

/**
 * Untertonprüfung (Oktave, Duodezime, Doppeloktave). Ein Lautsprecher, das Handymikrofon oder der
 * Raum können einzelne Frequenzbereiche stark betonen (bei Marlos Aufnahmen um 1 kHz, +15 bis
 * +25 dB) und tiefe Frequenzen fast auslöschen. Dann ist bei e' der 3. Teilton (h'') viel stärker
 * als Grundton und 2. Teilton, und die harmonische Summe wählt h''.
 * Prüfung: Hat der Zuwachs (nach minus vor dem Anschlag; ein noch klingender tieferer Ton
 * erscheint dort nicht) deutliche Spitzen bei Vielfachen von f/k, die keine Vielfachen von f
 * sind, ist f nur ein Oberton von f/k. Spitzen zählen nur, wenn sie über dem Rauschen und über
 * ihrer Umgebung liegen; ihre Stärke relativ zum Teilton bei f geht als Gewicht ein.
 */
const SUB_FLOOR = 3; // Spitze mind. 3× über dem Grundrauschen (Wurzel-Betrag, ≈ +19 dB Betrag)
const SUB_PROM = 2; // … und 2× über dem Median der Umgebung (≈ +12 dB)
const SUB_FULL = 0.3; // ab 30 % des Teiltons bei f (Wurzel-Betrag, ≈ −21 dB) zählt eine Spitze voll
const SUB_MIN_MIDI = 48; // Unterton nicht tiefer als c (C3): Melodie im Violinschlüssel
const SUB_NEW = 1.6; // nach dem Anschlag mind. 1,6× (Wurzel-Betrag, ≈ +8 dB) stärker als davor
/** Teiltöne von f/k, die keine Teiltöne von f sind (Belege für f/k). */
const SUB_EVIDENCE: Record<number, number[]> = { 4: [1, 3, 5, 7], 3: [1, 2, 4, 5], 2: [1, 3, 5] };
/** nötige Summe der Belege je k */
const SUB_NEED: Record<number, number> = { 4: 1.5, 3: 1.0, 2: 1.2 };
function median(arr: Float32Array, a: number, b: number): number {
  const v = Array.from(arr.subarray(Math.max(1, a), Math.min(arr.length, b))).sort((p, q) => p - q);
  return v.length ? v[Math.floor(v.length / 2)]! : 0;
}
function subharmonicCheck(
  y: Float32Array,
  yPost: Float32Array,
  yPre: Float32Array | null,
  f0: number,
  df: number,
  floor: number,
): { f0: number; k: number } {
  const ref = peakAt(y, f0, df, 2);
  if (ref <= 0) return { f0, k: 1 };
  const fLimit = Math.min(4500, (y.length - 3) * df);
  for (const k of [4, 3, 2]) {
    const g = f0 / k;
    if (g < midiToHz(SUB_MIN_MIDI)) continue;
    let score = 0;
    let present = 0;
    for (const j of SUB_EVIDENCE[k]!) {
      const f = j * g;
      if (f > fLimit) break;
      const v = peakAt(y, f, df, 2);
      const w = Math.max(3, Math.round((0.3 * g) / df));
      const c = Math.round(f / df);
      // Umgebung im Spektrum nach dem Anschlag (nicht im Zuwachs, der ist im Rauschen halb null)
      if (v < SUB_FLOOR * floor || v < SUB_PROM * median(yPost, c - w, c + w + 1)) continue;
      // wirklich neu angeschlagen: deutlich stärker als vor dem Onset (ein weiterklingender
      // voriger Ton mit Schwebung hinterlässt sonst Reste im Zuwachs)
      if (yPre && peakAt(yPost, f, df, 2) < SUB_NEW * peakAt(yPre, f, df, 2)) continue;
      present++;
      score += Math.min(1, v / ref / SUB_FULL);
    }
    // Oktave: zwei Belege nötig (eine einzelne schwache Unteroktave kommt bei Klavierklängen und
    // Sprache im Hintergrund vor)
    if (k === 2 && present < 2) continue;
    if (score >= SUB_NEED[k]!) return { f0: g, k };
  }
  return { f0, k: 1 };
}

export interface PitchResult {
  residual: number;
  /** Untertonprüfung: 1 = unverändert, k = Tonhöhe durch k geteilt */
  subK: number;
  f0: number;
  salience: number;
  peakiness: number;
  harmonicity: number;
  poly: number;
}

function estimatePitch(
  spos: Float32Array,
  df: number,
  fmax: number,
  floorSpec: Float32Array = spos,
  preSpec: Float32Array | null = null,
  subCheck = true,
): PitchResult {
  const y = new Float32Array(spos.length);
  for (let k = 0; k < y.length; k++) y[k] = Math.sqrt(spos[k]!);
  // Grundrauschen (Wurzel-Betrag): Median des Spektrums nach dem Anschlag, 100–4000 Hz
  const floor = Math.sqrt(median(floorSpec, Math.round(100 / df), Math.round(4000 / df)));
  const yPost = floorSpec === spos ? y : floorSpec.map((v) => Math.sqrt(v));
  const yPre = preSpec ? preSpec.map((v) => Math.sqrt(v)) : null;
  const nGrid = Math.floor(((MIDI_MAX - MIDI_MIN) * 100) / GRID_CENTS) + 1;
  const sal = new Float32Array(nGrid);
  let best = 0;
  for (let g = 0; g < nGrid; g++) {
    sal[g] = salience(y, midiToHz(MIDI_MIN + (g * GRID_CENTS) / 100), df, fmax);
    if (sal[g]! > sal[best]!) best = g;
  }
  let f0 = midiToHz(MIDI_MIN + (best * GRID_CENTS) / 100);
  // Oktavprüfung: Unteroktave mit deutlicher Energie bei ungeraden Teiltönen bevorzugen
  const sub = f0 / 2;
  if (sub >= midiToHz(MIDI_MIN)) {
    let odd = 0;
    let even = 0;
    for (let h = 1; h <= 7; h += 2) odd += peakAt(y, h * sub, df, 1);
    for (let h = 2; h <= 8; h += 2) even += peakAt(y, h * sub, df, 1);
    if (odd > 0.55 * even && salience(y, sub, df, fmax) > 0.8 * sal[best]!) f0 = sub;
  }
  const subRes = subCheck ? subharmonicCheck(y, yPost, yPre, f0, df, floor) : { f0, k: 1 };
  f0 = subRes.f0;
  // Feinbestimmung über die Teiltonfrequenzen (parabolische Interpolation)
  let num = 0;
  let den = 0;
  for (let h = 1; h <= Math.min(6, Math.floor(fmax / f0)); h++) {
    const c = Math.round((h * f0) / df);
    let k = c;
    for (let j = c - 2; j <= c + 2; j++) if (j > 0 && j < spos.length - 1 && spos[j]! > spos[k]!) k = j;
    if (k <= 0 || k >= spos.length - 1) continue;
    const a = spos[k - 1]!;
    const b = spos[k]!;
    const cc = spos[k + 1]!;
    if (b <= 0) continue;
    const denom = a - 2 * b + cc;
    const delta = denom !== 0 ? (0.5 * (a - cc)) / denom : 0;
    const fh = (k + Math.max(-0.5, Math.min(0.5, delta))) * df;
    if (Math.abs(1200 * Math.log2(fh / (h * f0))) > 60) continue;
    num += b * (fh / h);
    den += b;
  }
  if (den > 0) f0 = num / den;
  // Harmonizität
  let harm = 0;
  let total = 0;
  for (let k = 1; k < spos.length; k++) total += spos[k]! * spos[k]!;
  for (let h = 1; h <= Math.min(16, Math.floor(fmax / f0)); h++) {
    const c = Math.round((h * f0) / df);
    for (let k = Math.max(1, c - 2); k <= Math.min(spos.length - 1, c + 2); k++) harm += spos[k]! * spos[k]!;
  }
  const sorted = Float32Array.from(sal).sort();
  const med = sorted[Math.floor(sorted.length / 2)]! || 1e-9;
  // Mehrstimmigkeit: Teiltöne des Grundtons (mit Inharmonizität) löschen und neu suchen
  const rest = Float32Array.from(y);
  let poly = 1;
  const ref = sal[best]!;
  let cur = f0;
  let residual = 0;
  for (let iter = 0; iter < 3; iter++) {
    cancelPartials(rest, cur, df, fmax);
    if (iter === 0) {
      let e = 0;
      let tot = 0;
      for (let k = 1; k < rest.length; k++) {
        e += rest[k]! ** 4; // rest = sqrt(Betrag) -> ^4 = Energie
        tot += y[k]! ** 4;
      }
      residual = tot > 0 ? e / tot : 0;
    }
    let b2 = 0;
    let s2 = 0;
    for (let g = 0; g < nGrid; g++) {
      const s = salience(rest, midiToHz(MIDI_MIN + (g * GRID_CENTS) / 100), df, fmax);
      if (s > s2) {
        s2 = s;
        b2 = g;
      }
    }
    if (s2 < 0.6 * ref) break;
    poly++;
    cur = midiToHz(MIDI_MIN + (b2 * GRID_CENTS) / 100);
  }
  return { f0, salience: sal[best]!, peakiness: sal[best]! / med, harmonicity: total > 0 ? harm / total : 0, poly, residual, subK: subRes.k };
}

/** Teiltonenergie (linear) eines Grundtons im Frame n des Kurzzeitspektrums. */
export function partialEnergy(spec: Spectrogram, n: number, f0: number): number {
  const df = spec.sr / spec.fftSize;
  const off = n * spec.bins;
  let e = 0;
  for (let h = 1; h <= 6; h++) {
    const f = h * f0;
    if (f > spec.sr / 2 - 100) break;
    const c = Math.round(f / df);
    let mx = 0;
    for (let k = Math.max(1, c - 1); k <= Math.min(spec.bins - 1, c + 1); k++) {
      const v = spec.mag[off + k]!;
      if (v > mx) mx = v;
    }
    e += mx;
  }
  return e;
}

/** Stärkster Teilton (Nummer h) zwischen 250 und 3000 Hz im Frame n. */
function strongestHarmonic(spec: Spectrogram, n: number, f0: number): number {
  const df = spec.sr / spec.fftSize;
  const off = n * spec.bins;
  let bestH = 0;
  let bestV = 0;
  for (let h = 1; h <= 8; h++) {
    const f = h * f0;
    if (f < 250 || f > 3000) continue;
    const c = Math.round(f / df);
    for (let k = Math.max(2, c - 1); k <= Math.min(spec.bins - 2, c + 1); k++) {
      if (spec.mag[off + k]! > bestV) {
        bestV = spec.mag[off + k]!;
        bestH = h;
      }
    }
  }
  return bestH;
}

/** Frequenz des Teiltons h im Frame n (parabolisch interpoliert). */
function partialFreq(spec: Spectrogram, n: number, f0: number, h: number): number | null {
  const df = spec.sr / spec.fftSize;
  const off = n * spec.bins;
  let bestK = -1;
  let bestV = 0;
  {
    const c = Math.round((h * f0) / df);
    for (let k = Math.max(2, c - 1); k <= Math.min(spec.bins - 2, c + 1); k++) {
      if (spec.mag[off + k]! > bestV) {
        bestV = spec.mag[off + k]!;
        bestK = k;
      }
    }
  }
  if (bestK < 0 || bestV <= 0) return null;
  const a = spec.mag[off + bestK - 1]!;
  const b = bestV;
  const c = spec.mag[off + bestK + 1]!;
  const den = a - 2 * b + c;
  const d = den !== 0 ? (0.5 * (a - c)) / den : 0;
  return (bestK + Math.max(-0.5, Math.min(0.5, d))) * df;
}

/**
 * Loslassen erkennen: Der Dämpfer beendet den Ton schlagartig. Danach fällt die Teiltonenergie
 * (mit Raumhall) deutlich steiler ab als beim natürlichen Abklingen der Saite.
 * Gibt den Frame-Index (relativ zum Start der Hüllkurve) zurück oder -1.
 */
function findRelease(envDb: number[], peakIdx: number, sr: number, hop: number): number {
  const fps = sr / hop;
  const L = Math.min(25, Math.floor((envDb.length - peakIdx) / 2));
  if (L < 6) return -1;
  // natürliche Abklingsteigung
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let k = 0; k < L; k++) {
    const x = k / fps;
    const y = envDb[peakIdx + 2 + k] ?? envDb[envDb.length - 1]!;
    sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  const nat = (L * sxy - sx * sy) / Math.max(1e-9, L * sxx - sx * sx);
  const thr = Math.min(-55, 2.5 * Math.min(nat, -10));
  const w = 6;
  for (let k = peakIdx + 4 + w; k < envDb.length; k++) {
    const slope = (envDb[k]! - envDb[k - w]!) * (fps / w);
    if (slope < thr && envDb[k]! < envDb[peakIdx]! - 8 && envDb[k - w]! - envDb[k]! >= 6) {
      // Beginn des Abfalls: größter Einzelschritt im Fenster
      let best = k - w;
      let drop = 0;
      for (let j = k - w; j < k; j++) {
        const d = envDb[j]! - envDb[j + 1]!;
        if (d > drop) {
          drop = d;
          best = j;
        }
      }
      return best;
    }
    // neuer Anstieg (nächster Ton mit gemeinsamen Teiltönen): abbrechen
    if (envDb[k]! > envDb[k - 2]! + 4) return -1;
  }
  return -1;
}

/**
 * Tonhöhe eines Anschlags: harmonische Summe auf dem neu hinzugekommenen Spektrum (nach dem Onset
 * minus davor), mit Oktav-/Untertonprüfung und Sonderfall Tonwiederholung.
 * s0 = Onset (Samples), sPrev/sNext = vorheriger/nächster Onset.
 */
export function onsetPitch(
  x: Float32Array,
  sr: number,
  s0: number,
  sPrev: number,
  sNext: number,
  dbg?: { spos?: Float32Array; post?: Float32Array; pre?: Float32Array },
): PitchResult {
  const df = sr / PITCH_FFT;
  const fmax = Math.min(7000, sr / 2 - 200);
  const startPost = s0 + Math.round(0.01 * sr);
  let len = 4096;
  while (len > 1024 && startPost + len > sNext) len /= 2;
  const post = magnitudeSpectrum(x, startPost, len, PITCH_FFT);
  // Vergleichsspektrum direkt vor dem Onset, nicht weiter zurück als bis zum vorigen Onset
  let preLen = len;
  while (preLen > 512 && s0 - Math.round(0.005 * sr) - preLen < sPrev + Math.round(0.01 * sr)) preLen /= 2;
  const pre = magnitudeSpectrum(x, s0 - Math.round(0.005 * sr) - preLen, preLen, PITCH_FFT);
  // Der Onset liegt manchmal hinter dem Beginn des Anschlags (erst der laute Oberton löst ihn
  // aus). Dann enthält das Fenster direkt davor schon den neuen Ton. Ein zweites, früheres
  // Fenster (60 ms davor) begrenzt das Vergleichsspektrum nach oben (Minimum je Frequenz).
  const early = s0 - Math.round(0.065 * sr) - preLen;
  if (early >= sPrev + Math.round(0.03 * sr)) {
    const pre2 = magnitudeSpectrum(x, early, preLen, PITCH_FFT);
    for (let k = 0; k < pre.length; k++) if (pre2[k]! < pre[k]!) pre[k] = pre2[k]!;
  }
  const spos = new Float32Array(post.length);
  for (let k = 0; k < post.length; k++) spos[k] = Math.max(0, post[k]! - pre[k]!);
  if (dbg) Object.assign(dbg, { spos, post, pre });
  let p = estimatePitch(spos, df, fmax, post, pre);
  // Tonwiederholung: Beim erneuten Anschlag desselben Tons wachsen vor allem die oberen
  // Teiltöne. Die Tonhöhe auf dem Zuwachs landet dann auf einem Oberton (Oktave, Duodezime …).
  // Liegt sie auf einem Oberton der Tonhöhe des Gesamtspektrums, gilt die Gesamttonhöhe.
  // (ohne Untertonprüfung: im Gesamtspektrum klingen frühere Töne mit, deren Teiltöne einen
  // tieferen gemeinsamen Grundton vortäuschen, z. B. g' + d'' = Teiltöne von g)
  const pPost = estimatePitch(post, df, fmax, post, null, false);
  const ratio = p.f0 / pPost.f0;
  const k = Math.round(ratio);
  if (k >= 2 && k <= 6 && Math.abs(1200 * Math.log2(ratio / k)) < 35) {
    // nur wenn auch Grundton und ungerade Teiltöne neu angeschlagen wurden (sonst echter Sprung
    // um eine Oktave/Duodezime über einem weiterklingenden Ton)
    let a = 0;
    let b = 0;
    for (const h of [1, 3, 5]) {
      a += peakAt(post, h * pPost.f0, df, 1);
      b += peakAt(pre, h * pPost.f0, df, 1);
    }
    if (20 * Math.log10((a + 1e-9) / (b + 1e-9)) >= 3) p = { ...p, f0: pPost.f0 };
  }
  return p;
}

/**
 * Doppel-Onsets zusammenfassen: Manche Klänge (z. B. über einen Lautsprecher mit starker
 * Resonanz) lösen zwei Onsets aus, erst den Anschlag, 40–100 ms später den Anstieg eines starken
 * Obertons. Liegen zwei Onsets so dicht, ist der erste der stärkere und liegt die Tonhöhe des
 * zweiten auf einem Oberton (Oktave, Duodezime, Doppeloktave) des ersten, gehört der zweite zum
 * selben Ton.
 */
export const DOUBLE_ONSET_S = 0.1;
export function mergeDoubleOnsets(x: Float32Array, spec: Spectrogram, onsetFrames: number[], odf: Float32Array): number[] {
  const sr = spec.sr;
  const out = [...onsetFrames];
  for (let i = 0; i + 1 < out.length; i++) {
    const a = out[i]! * spec.hop;
    const b = out[i + 1]! * spec.hop;
    if (b - a > DOUBLE_ONSET_S * sr || odf[out[i]!]! < odf[out[i + 1]!]!) continue;
    // Deutlich schwächerer zweiter Onset sehr dicht hinter einem starken: kein eigener Ton
    // (zwei Melodietöne im Abstand < 80 ms kommen in Diktaten nicht vor)
    if (b - a <= 0.08 * sr && odf[out[i + 1]!]! <= 0.5 * odf[out[i]!]!) {
      out.splice(i + 1, 1);
      i--;
      continue;
    }
    const prev = i > 0 ? out[i - 1]! * spec.hop : -Infinity;
    const after = i + 2 < out.length ? out[i + 2]! * spec.hop : x.length;
    const pa = onsetPitch(x, sr, a, prev, b);
    const pb = onsetPitch(x, sr, b, a, after);
    const r = pb.f0 / pa.f0;
    const k = Math.round(r);
    if (k >= 2 && k <= 4 && Math.abs(1200 * Math.log2(r / k)) < 50) {
      out.splice(i + 1, 1);
      i--;
    }
  }
  return out;
}

export function analyzeOnsets(x: Float32Array, spec: Spectrogram, onsetFrames: number[], odf: Float32Array): NoteCandidate[] {
  const sr = spec.sr;
  const out: NoteCandidate[] = [];
  for (let i = 0; i < onsetFrames.length; i++) {
    const n0 = onsetFrames[i]!;
    const nNext = i + 1 < onsetFrames.length ? onsetFrames[i + 1]! : spec.frames;
    const s0 = n0 * spec.hop;
    const sNext = nNext * spec.hop;
    const p = onsetPitch(x, sr, s0, i > 0 ? onsetFrames[i - 1]! * spec.hop : -Infinity, sNext);
    const midiFloat = 69 + 12 * Math.log2(p.f0 / 440);

    // Zeitverlauf der Teiltonenergie (bis zum nächsten deutlichen Onset, höchstens 2,5 s)
    let nStrong = spec.frames;
    for (let j = i + 1; j < onsetFrames.length; j++) {
      if (odf[onsetFrames[j]!]! >= 0.45) {
        nStrong = onsetFrames[j]!;
        break;
      }
    }
    const end = Math.min(Math.max(nNext, Math.min(nStrong, n0 + 215)), spec.frames);
    const env: number[] = [];
    for (let n = n0 - 3; n < end; n++) env.push(n >= 0 ? partialEnergy(spec, n, p.f0) : 0);
    const envDb = env.map((e) => 20 * Math.log10(e + 1e-9));
    let peakIdx = 3;
    for (let k = 3; k < Math.min(env.length, 3 + 20); k++) if (env[k]! > env[peakIdx]!) peakIdx = k;
    const attackFrames = peakIdx - 3;
    const preMin = Math.min(...envDb.slice(0, 3));
    const attackRise = envDb[peakIdx]! - preMin;
    // Abklingen: lineare Regression ab Maximum bis Loslassen bzw. Ende (max. 70 Frames)
    const rel = findRelease(envDb, peakIdx, sr, spec.hop);
    const decEnd = Math.min(rel > 0 ? rel : envDb.length, peakIdx + 70, nNext - n0 + 3);
    const pts: Array<[number, number]> = [];
    for (let k = peakIdx; k < decEnd; k++) pts.push([(k - peakIdx) * (spec.hop / sr), envDb[k]!]);
    let slope = 0;
    let resid = 0;
    if (pts.length >= 4) {
      const mx = pts.reduce((s, q) => s + q[0], 0) / pts.length;
      const my = pts.reduce((s, q) => s + q[1], 0) / pts.length;
      let sxy = 0;
      let sxx = 0;
      for (const [a, b] of pts) {
        sxy += (a - mx) * (b - my);
        sxx += (a - mx) * (a - mx);
      }
      slope = sxx > 0 ? sxy / sxx : 0;
      resid = Math.sqrt(pts.reduce((s, [a, b]) => s + (b - (my + slope * (a - mx))) ** 2, 0) / pts.length);
    }
    // Tonhöhenstabilität
    const freqs: number[] = [];
    const hTrack = strongestHarmonic(spec, Math.min(spec.frames - 1, n0 + peakIdx - 3), p.f0);
    if (hTrack > 0) {
      for (let n = n0 + peakIdx - 3 + 1; n < Math.min(n0 + 30, decEnd + n0 - 3, nNext); n++) {
        const f = partialFreq(spec, n, p.f0, hTrack);
        if (f) freqs.push(1200 * Math.log2(f));
      }
    }
    let pitchStd = 0;
    if (freqs.length >= 3) {
      const med = [...freqs].sort((a, b) => a - b)[Math.floor(freqs.length / 2)]!;
      const dev = freqs.map((v) => Math.abs(v - med)).sort((a, b) => a - b);
      pitchStd = 1.4826 * dev[Math.floor(dev.length / 2)]!;
    }
    const tEnd = rel > 0 ? ((n0 - 3 + rel) * spec.hop) / sr : (Math.min(nStrong, spec.frames) * spec.hop) / sr;
    out.push({
      frame: n0,
      t: (n0 * spec.hop) / sr,
      tEnd,
      released: rel > 0,
      soundEnd: 0,
      preDb: preMin,
      f0: p.f0,
      midiFloat,
      midi: Math.round(midiFloat),
      salience: p.salience,
      peakiness: p.peakiness,
      harmonicity: p.harmonicity,
      poly: p.poly,
      residual: p.residual,
      attackFrames,
      attackRise,
      decaySlope: slope,
      decayResid: resid,
      pitchStd,
      peakDb: envDb[peakIdx]!,
      odf: odf[n0]!,
      pianoScore: 0,
      kind: 'noise',
    });
  }
  // Rauschboden der Teiltonenergie: 10. Perzentil der Pegel vor den Onsets
  const pre = out.map((c) => c.preDb).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const floorDb = pre.length ? pre[Math.floor(pre.length * 0.1)]! : -80;
  for (const c of out) {
    const thr = Math.max(c.peakDb - 30, floorDb + 5);
    let endFrame = Math.min(spec.frames - 1, c.frame + 215);
    for (let n = c.frame + 2; n <= Math.min(spec.frames - 1, c.frame + 215); n++) {
      if (20 * Math.log10(partialEnergy(spec, n, c.f0) + 1e-9) < thr) {
        endFrame = n;
        break;
      }
    }
    c.soundEnd = (endFrame * spec.hop) / sr;
  }
  return out;
}
