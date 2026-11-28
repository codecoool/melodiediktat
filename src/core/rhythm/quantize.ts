/**
 * Rhythmus: aus Anschlagszeiten (mehrere Durchgänge) die notierten Positionen bestimmen.
 *
 * Wahrscheinlichkeitsmodell wie bei Raphael (2001) / Cemgil u. a.: Rhythmus- und Tempo-Prozess
 * gemeinsam, gelöst mit Viterbi. Raster: 1/12 Viertel (enthält Sechzehntel und Triolen).
 * Erweiterungen: Konsens-Abstände über alle Durchgänge (Median nach Tempo-Normierung),
 * Taktgrenzen aus der Strukturerkennung als harte Nebenbedingung, Taktart und Auftakt aus
 * den Angaben.
 */
import type { Structure } from '../structure/structure';

export const UNIT = 12; // Rasterpunkte je Viertel

export interface RhythmParams {
  sigma: number;
  tempoSigma: number;
  tauMin: number;
  tauMax: number;
  tauStep: number;
}

export const DEFAULT_RHYTHM: RhythmParams = { sigma: 0.075, tempoSigma: 0.035, tauMin: 0.27, tauMax: 1.5, tauStep: 0.02 };

export interface QuantNote {
  /** Position in Rastereinheiten; 0 = Beginn von Takt 0, Takt 1 beginnt bei barUnits */
  pos: number;
  /** Klingende Dauer in Rastereinheiten (ohne folgende Pause) */
  dur: number;
  /** Pause nach dem Ton in Rastereinheiten */
  restAfter: number;
}

export interface RhythmResult {
  notes: QuantNote[];
  /** Pause vor dem ersten Ton (Rastereinheiten) */
  leadRest: number;
  bars: number;
  barUnits: number;
  pickupUnits: number;
  /** Sekunden pro Viertel je Ton (geschätztes Tempo) */
  tau: number[];
  uncertainBars: number[];
}

const VALUE_COST = new Map<number, number>([
  [48, 0.8], [36, 0.9], [24, 0.2], [18, 0.7], [12, 0], [9, 1.4], [6, 0.3], [3, 1.6], [8, 1.5], [4, 1.1],
  [30, 1.6], [42, 2.0], [15, 2.4], [21, 2.4], [16, 2.6], [20, 2.8], [60, 2.0], [72, 2.0], [96, 2.4],
]);

export function durationCost(d: number): number {
  const v = VALUE_COST.get(d);
  if (v !== undefined) return v;
  if (d % 3 === 0) return 2.6 + 0.01 * d;
  if (d % 4 === 0) return 3.2 + 0.01 * d;
  return 9;
}

function subType(m: number): '0' | 'b' | 't' | 'x' {
  const r = ((m % 12) + 12) % 12;
  if (r === 0) return '0';
  if (r % 3 === 0) return 'b';
  if (r % 4 === 0) return 't';
  return 'x';
}

export function positionCost(m: number, barUnits: number): number {
  const r = ((m % barUnits) + barUnits) % barUnits;
  if (r === 0) return -0.2;
  if (r % 12 === 0) return 0;
  if (r % 6 === 0) return 0.6;
  if (r % 3 === 0) return 1.8;
  if (r % 4 === 0) return 2.0;
  if (r % 2 === 0) return 5;
  return 9;
}

function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)]! : NaN;
}

/** Tempo-Faktor je Durchgang relativ zum vollständigsten Durchgang. */
function renditionScales(st: Structure): number[] {
  const N = st.ref.length;
  let base = 0;
  st.renditions.forEach((r, k) => {
    if (r.notes.filter(Boolean).length > st.renditions[base]!.notes.filter(Boolean).length) base = k;
  });
  const b = st.renditions[base]!;
  return st.renditions.map((r) => {
    const ratios: number[] = [];
    for (let i = 0; i + 1 < N; i++) {
      const a0 = r.notes[i];
      const a1 = r.notes[i + 1];
      const b0 = b.notes[i];
      const b1 = b.notes[i + 1];
      if (a0 && a1 && b0 && b1) ratios.push((a1.t - a0.t) / (b1.t - b0.t));
    }
    return ratios.length ? median(ratios) : 1;
  });
}

export function quantize(
  st: Structure,
  barQuarters: number,
  pickupQuarters: number,
  p: RhythmParams = DEFAULT_RHYTHM,
): RhythmResult {
  const N = st.ref.length;
  const BL = Math.round(barQuarters * UNIT);
  const P = Math.round(pickupQuarters * UNIT);
  const scales = renditionScales(st);

  // Konsens-Abstände (in Sekunden des Bezugs-Durchgangs)
  const ioi: number[] = [];
  const nObs: number[] = [];
  for (let i = 0; i + 1 < N; i++) {
    const v: number[] = [];
    st.renditions.forEach((r, k) => {
      const a = r.notes[i];
      const b = r.notes[i + 1];
      if (a && b) v.push((b.t - a.t) / scales[k]!);
    });
    ioi.push(v.length ? median(v) : NaN);
    nObs.push(v.length);
  }

  // Erlaubte Positionen je Ton aus den Taktgrenzen. Ursprung = Beginn von Takt 0 (Auftakt-Takt),
  // d. h. Takt 1 beginnt bei BL; ein Auftakt der Länge P liegt in [BL − P, BL).
  const K = st.boundaries.length - 1;
  const constrained = K >= 2;
  const barOf = new Array<number>(N).fill(0);
  if (constrained) {
    for (let k = 1; k < K; k++) for (let i = st.boundaries[k]!; i < N; i++) barOf[i] = k;
  }
  const maxBars = constrained ? K : 8;
  const range = (i: number): [number, number] => {
    if (!constrained) return [BL - P, 2 * BL + maxBars * BL];
    const k = barOf[i]!;
    if (k === 0) return [BL - P, 2 * BL];
    return [(k + 1) * BL, (k + 2) * BL];
  };
  const metric = (a: number) => a - BL; // Position relativ zur Eins von Takt 1
  const barStart = new Array<boolean>(N).fill(false);
  if (constrained) for (let k = 1; k < K; k++) barStart[st.boundaries[k]!] = true;

  // Tempo-Raster
  const tauBins: number[] = [];
  for (let t = p.tauMin; t <= p.tauMax; t *= 1 + p.tauStep) tauBins.push(t);
  const T = tauBins.length;
  const logTau = tauBins.map(Math.log);
  // Tempo-Vorwissen: Diktate werden meist mit 55–120 Schlägen pro Minute gespielt
  const tempoPrior = tauBins.map((t) => {
    const x = Math.max(0, Math.log(0.5 / t), Math.log(t / 1.1));
    return 30 * x * x;
  });
  const moves = 3;
  const maxD = constrained ? 2 * BL : BL;
  const moveCost: number[] = [];
  for (let dt = -moves; dt <= moves; dt++) {
    const step = dt * Math.log(1 + p.tauStep);
    moveCost.push((step * step) / (2 * p.tempoSigma * p.tempoSigma));
  }

  // Viterbi über dichte Positionsbereiche
  type Layer = { lo: number; hi: number; cost: Float64Array; back: Int32Array };
  const layers: Layer[] = [];
  {
    const [lo, hi0] = range(0);
    const hi = Math.min(hi0, lo + (P > 0 ? P : BL));
    const cost = new Float64Array((hi - lo) * T).fill(Infinity);
    for (let a = lo; a < hi; a++) {
      const pc = positionCost(metric(a), BL);
      if (pc >= 9) continue;
      const c = (a > lo ? 2.5 : 0) + Math.max(0, pc);
      for (let t = 0; t < T; t++) cost[(a - lo) * T + t] = c;
    }
    layers.push({ lo, hi, cost, back: new Int32Array((hi - lo) * T).fill(-1) });
  }
  const statCache = new Map<number, number>();
  for (let i = 0; i + 1 < N; i++) {
    const prev = layers[i]!;
    const [lo, hi] = range(i + 1);
    const cost = new Float64Array((hi - lo) * T).fill(Infinity);
    const back = new Int32Array((hi - lo) * T).fill(-1);
    const obs = ioi[i]!;
    const n = Math.min(4, nObs[i]!);
    const sig = p.sigma + (Number.isFinite(obs) ? 0.02 / Math.max(0.1, obs) : 0);
    const w = n > 0 ? Math.sqrt(n) / (2 * sig * sig) : 0;
    const logObs = Number.isFinite(obs) ? Math.log(obs) : 0;
    for (let a = prev.lo; a < prev.hi; a++) {
      const rowA = (a - prev.lo) * T;
      let anyFinite = false;
      for (let t = 0; t < T; t++) if (prev.cost[rowA + t]! < Infinity) { anyFinite = true; break; }
      if (!anyFinite) continue;
      const ta = subType(metric(a));
      for (let b = Math.max(lo, a + 1); b < Math.min(hi, a + maxD + 1); b++) {
        const d = b - a;
        const tb = subType(metric(b));
        const sameBeat = Math.floor(metric(a) / 12) === Math.floor(metric(b) / 12);
        if (sameBeat && ta !== '0' && tb !== '0' && ta !== tb) continue;
        const key = d * 100000 + (((metric(b) % BL) + BL) % BL);
        let stat = statCache.get(key);
        if (stat === undefined) {
          stat = durationCost(d) + Math.max(-0.2, positionCost(metric(b), BL));
          statCache.set(key, stat);
        }
        if (stat >= 9) continue;
        // Erster Ton eines Takts liegt fast immer auf der Eins (sonst Pause/Überbindung am Taktanfang)
        if (barStart[i + 1] && (((metric(b) % BL) + BL) % BL) !== 0) stat += 2.5;
        const logD = Math.log(d / UNIT);
        const rowB = (b - lo) * T;
        for (let t = 0; t < T; t++) {
          const base = prev.cost[rowA + t]!;
          if (base === Infinity) continue;
          const bc = base + stat;
          for (let k = 0; k <= 2 * moves; k++) {
            const t2 = t + k - moves;
            if (t2 < 0 || t2 >= T) continue;
            const dev = logObs - logD - logTau[t2]!;
            const c = bc + moveCost[k]! + tempoPrior[t2]! + (n > 0 ? w * dev * dev : 0);
            const idx = rowB + t2;
            if (c < cost[idx]!) {
              cost[idx] = c;
              back[idx] = rowA + t;
            }
          }
        }
      }
    }
    layers.push({ lo, hi, cost, back });
  }

  // Ende: letzter Ton füllt bis zum Taktende (bei Auftakt ist der letzte Takt verkürzt)
  const last = layers[N - 1]!;
  let bestIdx = -1;
  let bestCost = Infinity;
  let bestEnd = 0;
  for (let a = last.lo; a < last.hi; a++) {
    let end: number;
    if (constrained) end = (K + 1) * BL - P;
    else {
      end = Math.ceil((a + 1 + P) / BL) * BL - P;
    }
    const d = end - a;
    if (d <= 0) continue;
    const c0 = durationCost(Math.min(d, 48)) * 0.5;
    for (let t = 0; t < T; t++) {
      const c = last.cost[(a - last.lo) * T + t]! + c0;
      if (c < bestCost) {
        bestCost = c;
        bestIdx = (a - last.lo) * T + t;
        bestEnd = end;
      }
    }
  }
  const posOut = new Array<number>(N);
  const tauOut = new Array<number>(N);
  let idx = bestIdx;
  for (let i = N - 1; i >= 0; i--) {
    const L = layers[i]!;
    posOut[i] = L.lo + Math.floor(idx / T);
    tauOut[i] = tauBins[idx % T]!;
    idx = L.back[idx]!;
  }
  const bars = constrained ? K : Math.max(1, Math.round((bestEnd + P - BL) / BL));

  // Pausen: Ton deutlich (≥ 0,6 Schläge) vor dem nächsten Anschlag losgelassen
  const notes: QuantNote[] = [];
  for (let i = 0; i < N; i++) {
    const next = i + 1 < N ? posOut[i + 1]! : bestEnd;
    const d = next - posOut[i]!;
    const gaps: number[] = [];
    let present = 0;
    st.renditions.forEach((r) => {
      const a = r.notes[i];
      if (!a) return;
      present++;
      if (!Number.isFinite(a.release)) return;
      const b = i + 1 < N ? r.notes[i + 1] : null;
      if (b) {
        const span = b.t - a.t;
        if (span > 0) gaps.push(((b.t - a.release) / span) * (d / UNIT));
      } else if (i === N - 1) {
        gaps.push(d / UNIT - (a.release - a.t) / (tauOut[i]! * (r.notes[i] ? 1 : 1)));
      }
    });
    let dur = d;
    if (gaps.length && gaps.length >= 0.5 * present) {
      const g = median(gaps);
      const minGap = i === N - 1 ? 0.75 : 0.6;
      if (g >= minGap && d >= 6) {
        let best = 0;
        let bc = Infinity;
        for (const rest of [3, 6, 9, 12, 18, 24, 36]) {
          const n = d - rest;
          if (n < 3 || durationCost(n) >= 3) continue;
          const c = Math.abs(rest / UNIT - g) + 0.4 * durationCost(n) + 0.4 * durationCost(rest);
          if (c < bc) {
            bc = c;
            best = rest;
          }
        }
        if (best > 0) dur = d - best;
      }
    }
    notes.push({ pos: posOut[i]!, dur, restAfter: d - dur });
  }
  const leadRest = Math.max(0, posOut[0]! - (BL - P));

  // Unsichere Takte: Abstand liegt zwischen zwei plausiblen Werten
  const uncertain = new Set<number>();
  for (let i = 0; i + 1 < N; i++) {
    const obs = ioi[i]!;
    if (!Number.isFinite(obs)) continue;
    const beats = obs / tauOut[i + 1]!;
    const d = (posOut[i + 1]! - posOut[i]!) / UNIT;
    const err = Math.abs(Math.log(beats / d));
    if (err > 0.18) uncertain.add(Math.floor(metric(posOut[i]!) / BL) + 1);
  }
  return {
    notes,
    leadRest,
    bars,
    barUnits: BL,
    pickupUnits: P,
    tau: tauOut,
    uncertainBars: [...uncertain].filter((b) => b >= 1).sort((a, b) => a - b),
  };
}
