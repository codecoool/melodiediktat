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

export interface QuantizeOptions {
  /** Anzahl der Takte (ohne Auftakt), falls bekannt */
  bars?: number | null;
  /** Überbindungen und Pausen erlaubt (sonst: jeder Takt beginnt mit einem Ton, Pausen selten) */
  tiesAndRests?: boolean;
}

export function quantize(
  st: Structure,
  barQuarters: number,
  pickupQuarters: number,
  p: RhythmParams = DEFAULT_RHYTHM,
  opts: QuantizeOptions = {},
): RhythmResult {
  const free = !!opts.tiesAndRests || opts.tiesAndRests === undefined;
  if (opts.bars && opts.bars > 0) {
    const r = quantizeFixed(st, barQuarters, pickupQuarters, opts.bars, free, p);
    if (r) return r;
  }
  return quantizeFree(st, barQuarters, pickupQuarters, p, free);
}

/** Konsens-Abstände je Tonpaar (Median über alle Durchgänge nach Tempo-Normierung). */
function consensusIoi(st: Structure): { ioi: number[]; nObs: number[] } {
  const N = st.ref.length;
  const scales = renditionScales(st);
  const ioi: number[] = [];
  const nObs: number[] = [];
  for (let i = 0; i + 1 < N; i++) {
    // Abstände aus Durchgängen mit eingeschobener Zusatznote nur, wenn es keine anderen gibt
    const clean: number[] = [];
    const all: number[] = [];
    st.renditions.forEach((r, k) => {
      const a = r.notes[i];
      const b = r.notes[i + 1];
      if (!a || !b) return;
      const v = (b.t - a.t) / scales[k]!;
      all.push(v);
      if (!r.cleanNext || r.cleanNext[i]) clean.push(v);
    });
    const v = clean.length ? clean : all;
    ioi.push(v.length ? median(v) : NaN);
    nObs.push(v.length);
  }
  return { ioi, nObs };
}

/**
 * Pausen aus Loslass-Lücken: Ton deutlich vor dem nächsten Anschlag losgelassen.
 * minGap in Schlägen (Mitte / letzter Ton).
 */
function restsFromReleases(st: Structure, posOut: number[], tauOut: number[], endPos: number, minGapMid: number, minGapLast: number): QuantNote[] {
  const N = st.ref.length;
  const notes: QuantNote[] = [];
  for (let i = 0; i < N; i++) {
    const next = i + 1 < N ? posOut[i + 1]! : endPos;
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
        gaps.push(d / UNIT - (a.release - a.t) / tauOut[i]!);
      }
    });
    let dur = d;
    if (gaps.length && gaps.length >= 0.5 * present) {
      const g = median(gaps);
      const minGap = i === N - 1 ? minGapLast : minGapMid;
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
  return notes;
}

/** Unsichere Takte: beobachteter Abstand passt schlecht zum gewählten Notenwert. */
function uncertainBars(ioi: number[], posOut: number[], tauOut: number[], BL: number): number[] {
  const uncertain = new Set<number>();
  for (let i = 0; i + 1 < posOut.length; i++) {
    const obs = ioi[i]!;
    if (!Number.isFinite(obs)) continue;
    const beats = obs / tauOut[i + 1]!;
    const d = (posOut[i + 1]! - posOut[i]!) / UNIT;
    if (Math.abs(Math.log(beats / d)) > 0.18) uncertain.add(Math.floor((posOut[i]! - BL) / BL) + 1);
  }
  return [...uncertain].filter((b) => b >= 1).sort((a, b) => a - b);
}

function tempoGrid(p: RhythmParams): { tauBins: number[]; logTau: number[]; tempoPrior: number[]; moveCost: number[]; moves: number } {
  const tauBins: number[] = [];
  for (let t = p.tauMin; t <= p.tauMax; t *= 1 + p.tauStep) tauBins.push(t);
  // Tempo-Vorwissen: Diktate werden meist mit 55–120 Schlägen pro Minute gespielt
  const tempoPrior = tauBins.map((t) => {
    const x = Math.max(0, Math.log(0.5 / t), Math.log(t / 1.1));
    return 30 * x * x;
  });
  const moves = 3;
  const moveCost: number[] = [];
  for (let dt = -moves; dt <= moves; dt++) {
    const step = dt * Math.log(1 + p.tauStep);
    moveCost.push((step * step) / (2 * p.tempoSigma * p.tempoSigma));
  }
  return { tauBins, logTau: tauBins.map(Math.log), tempoPrior, moveCost, moves };
}

/**
 * Rhythmus bei bekannter Taktanzahl (Normalfall bei Marlo: 4 Takte 4/4).
 * Ein gemeinsamer Viterbi über alle Töne: Die Melodie füllt genau `bars` Takte. Ohne
 * Überbindungen darf kein Ton über einen Taktstrich reichen, d. h. jeder Takt beginnt mit
 * einem Ton auf der Eins, und jeder Takt ergibt genau seine Länge. Die Anfänge und Enden der
 * Ausschnitte (Stimmen für Taktgrenzen) gehen als weiche Belohnung ein.
 * Gibt null zurück, wenn es keine passende Lösung gibt (dann allgemeines Verfahren).
 */
function quantizeFixed(st: Structure, barQuarters: number, pickupQuarters: number, bars: number, free: boolean, p: RhythmParams): RhythmResult | null {
  const N = st.ref.length;
  const BL = Math.round(barQuarters * UNIT);
  const P = Math.round(pickupQuarters * UNIT);
  const start = BL - P; // erster Ton: Beginn des Auftakts bzw. Eins von Takt 1
  const end = BL + bars * BL - P; // Ende des letzten (um den Auftakt verkürzten) Takts
  const MIN_D = 3;
  if (N < 1 || (end - start) < N * MIN_D) return null;
  if (!free && N < bars) return null; // jeder Takt braucht mindestens einen Ton
  const { ioi, nObs } = consensusIoi(st);
  const { tauBins, logTau, tempoPrior, moveCost, moves } = tempoGrid(p);
  const T = tauBins.length;
  const metric = (a: number) => a - BL;
  const isBar = (a: number) => a >= BL && (a - BL) % BL === 0;
  // nächster Taktstrich echt nach a
  const nextBar = (a: number) => (a < BL ? BL : BL + (Math.floor((a - BL) / BL) + 1) * BL);
  const votes = (i: number) => Math.min(4, st.boundaryVotes[i] ?? 0);
  const VOTE_W = 1.2;
  const lo = (i: number) => start + i * MIN_D;
  const hi = (i: number) => end - (N - i) * MIN_D + 1; // exklusiv

  type Layer = { lo: number; hi: number; cost: Float64Array; back: Int32Array };
  const layers: Layer[] = [];
  {
    const l0 = start;
    const h0 = free ? Math.min(hi(0), start + BL) : start + 1;
    const cost = new Float64Array((h0 - l0) * T).fill(Infinity);
    for (let a = l0; a < h0; a++) {
      const pc = positionCost(metric(a), BL);
      if (pc >= 9) continue;
      // Pause vor dem ersten Ton: selten, je länger desto unwahrscheinlicher
      const c = (a > l0 ? 2.5 + (2 * (a - l0)) / UNIT : 0) + Math.max(0, pc);
      for (let t = 0; t < T; t++) cost[(a - l0) * T + t] = c;
    }
    layers.push({ lo: l0, hi: h0, cost, back: new Int32Array((h0 - l0) * T).fill(-1) });
  }
  const statCache = new Map<number, number>();
  for (let i = 0; i + 1 < N; i++) {
    const prev = layers[i]!;
    const L = lo(i + 1);
    const H = hi(i + 1);
    if (H <= L) return null;
    const cost = new Float64Array((H - L) * T).fill(Infinity);
    const back = new Int32Array((H - L) * T).fill(-1);
    const obs = ioi[i]!;
    const n = Math.min(4, nObs[i]!);
    const sig = p.sigma + (Number.isFinite(obs) ? 0.02 / Math.max(0.1, obs) : 0);
    const w = n > 0 ? Math.sqrt(n) / (2 * sig * sig) : 0;
    const logObs = Number.isFinite(obs) ? Math.log(obs) : 0;
    const v = votes(i + 1);
    // Beam: nur Zustände nahe am bisher besten weiterverfolgen
    let best = Infinity;
    for (let k = 0; k < prev.cost.length; k++) if (prev.cost[k]! < best) best = prev.cost[k]!;
    const limit = best + 40;
    for (let a = prev.lo; a < prev.hi; a++) {
      const rowA = (a - prev.lo) * T;
      let anyFinite = false;
      for (let t = 0; t < T; t++) if (prev.cost[rowA + t]! <= limit) { anyFinite = true; break; }
      if (!anyFinite) continue;
      const ta = subType(metric(a));
      const bMax = Math.min(H - 1, a + BL, free ? Infinity : nextBar(a));
      for (let b = Math.max(L, a + 1); b <= bMax; b++) {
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
        // Taktgrenzen-Stimmen aus den Ausschnitten (mit Pausen/Überbindungen kann der erste Ton
        // eines Ausschnitts auch nach der Eins liegen: dann keine Strafe)
        if (v > 0) stat += isBar(b) ? -VOTE_W * v : free ? 0 : 0.5 * VOTE_W * v;
        const logD = Math.log(d / UNIT);
        const rowB = (b - L) * T;
        for (let t = 0; t < T; t++) {
          const base = prev.cost[rowA + t]!;
          if (base > limit) continue;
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
    layers.push({ lo: L, hi: H, cost, back });
  }
  // Ende: letzter Ton reicht bis zum Ende des letzten Takts (ohne Überbindung: im letzten Takt)
  const last = layers[N - 1]!;
  let bestIdx = -1;
  let bestCost = Infinity;
  for (let a = last.lo; a < last.hi; a++) {
    const d = end - a;
    if (d <= 0 || d > (free ? 2 * BL : BL)) continue;
    if (!free && nextBar(a) < end) continue;
    const c0 = durationCost(Math.min(d, 48)) * 0.5 + (d > BL ? 2 : 0);
    for (let t = 0; t < T; t++) {
      const c = last.cost[(a - last.lo) * T + t]! + c0;
      if (c < bestCost) {
        bestCost = c;
        bestIdx = (a - last.lo) * T + t;
      }
    }
  }
  if (bestIdx < 0 || !Number.isFinite(bestCost)) return null;
  const posOut = new Array<number>(N);
  const tauOut = new Array<number>(N);
  let idx = bestIdx;
  for (let i = N - 1; i >= 0; i--) {
    const Lr = layers[i]!;
    posOut[i] = Lr.lo + Math.floor(idx / T);
    tauOut[i] = tauBins[idx % T]!;
    idx = Lr.back[idx]!;
  }
  // Pausen: ohne Überbindungen/Pausen-Option nur bei sehr deutlicher Lücke
  const notes = free ? restsFromReleases(st, posOut, tauOut, end, 0.6, 0.75) : restsFromReleases(st, posOut, tauOut, end, 1.5, 2.0);
  return {
    notes,
    leadRest: Math.max(0, posOut[0]! - start),
    bars,
    barUnits: BL,
    pickupUnits: P,
    tau: tauOut,
    uncertainBars: uncertainBars(ioi, posOut, tauOut, BL),
  };
}

/** Allgemeines Verfahren (Taktanzahl unbekannt): Taktgrenzen aus der Strukturerkennung. */
function quantizeFree(
  st: Structure,
  barQuarters: number,
  pickupQuarters: number,
  p: RhythmParams,
  rests: boolean,
): RhythmResult {
  const N = st.ref.length;
  const BL = Math.round(barQuarters * UNIT);
  const P = Math.round(pickupQuarters * UNIT);
  // Konsens-Abstände (in Sekunden des Bezugs-Durchgangs)
  const { ioi, nObs } = consensusIoi(st);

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

  // Pausen: Ton deutlich vor dem nächsten Anschlag losgelassen
  const notes = rests ? restsFromReleases(st, posOut, tauOut, bestEnd, 0.6, 0.75) : restsFromReleases(st, posOut, tauOut, bestEnd, 1.5, 2.0);
  const leadRest = Math.max(0, posOut[0]! - (BL - P));

  return {
    notes,
    leadRest,
    bars,
    barUnits: BL,
    pickupUnits: P,
    tau: tauOut,
    uncertainBars: uncertainBars(ioi, posOut, tauOut, BL),
  };
}
