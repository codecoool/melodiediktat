/**
 * Analysekern: Aufnahme + Angaben → erkannte Melodie (siehe docs/ARCHITEKTUR.md).
 * Plattformunabhängig (kein DOM), läuft im Web Worker und in Node.
 */
import { resample } from './dsp/resample';
import { classify } from './detect/classify';
import { analyzeOnsets, mergeDoubleOnsets, type NoteCandidate } from './detect/notes';
import { normalizeOdf, pickPeaks, superflux } from './detect/onsets';
import { computeSpectrogram } from './detect/spectrogram';
import { segmentPasses } from './structure/passes';
import { applyStartNote } from './structure/startnote';
import { rescueMissed, rescueRepeats } from './structure/rescue';
import { inferStructure, mergeAdjacent } from './structure/structure';
import { Frac } from './fraction';
import { toAbc } from './music/abc';
import { keySignature, spellSequence } from './music/spelling';
import { DEFAULT_RHYTHM, quantize, UNIT } from './rhythm/quantize';
import { barLength, type AnalysisResult, type Score, type ScoreNote, type Settings, type Uncertainty } from './types';

export const ANALYSIS_SR = 22050;

export interface DebugEvent {
  t: number;
  tEnd: number;
  midi: number;
  kind: NoteCandidate['kind'];
  pianoScore: number;
  poly: number;
}

export type ProgressFn = (fraction: number, stage: string) => void;

export function analyze(samples: Float32Array, sampleRate: number, settings: Settings, progress?: ProgressFn): AnalysisResult {
  const timings: Record<string, number> = {};
  let t = performance.now();
  const lap = (name: string) => {
    const now = performance.now();
    timings[name] = Math.round(now - t);
    t = now;
  };

  progress?.(0, 'Vorbereitung');
  const x = sampleRate === ANALYSIS_SR ? samples : resample(samples, sampleRate, ANALYSIS_SR);
  lap('resample');
  progress?.(0.1, 'Spektrum');
  const spec = computeSpectrogram(x, ANALYSIS_SR);
  lap('spectrogram');
  const odf = normalizeOdf(superflux(spec));
  const onsets = mergeDoubleOnsets(x, spec, pickPeaks(odf), odf);
  lap('onsets');
  progress?.(0.4, 'Töne');
  const cands = analyzeOnsets(x, spec, onsets, odf);
  classify(cands);
  lap('notes');
  progress?.(0.6, 'Struktur');
  let passes = segmentPasses(cands);
  let structure = inferStructure(passes);
  for (let round = 0; round < 2 && structure; round++) {
    // Töne, die in keinem Durchgang zur Melodie passen (Einfügungen), aussortieren und neu aufteilen
    const aligned = new Set<number>();
    for (const r of structure.renditions) for (const n of r.notes) if (n) aligned.add(n.idx);
    let removed = 0;
    if (structure.ref.length >= 4) {
      const lo = Math.min(...structure.ref) - 4;
      const hi = Math.max(...structure.ref) + 4;
      for (const c of cands) {
        if (c.kind === 'melody' && (c.midi < lo || c.midi > hi)) {
          c.kind = 'noise';
          removed++;
        }
      }
    }
    for (const r of structure.renditions) {
      const pn = passes[r.pass]!.notes;
      pn.forEach((n, k) => {
        const c = cands[n.idx]!;
        if (aligned.has(n.idx) || c.kind !== 'melody') return;
        // Kräftig angeschlagene Tonwiederholung behalten: Wiederholungen fehlen in manchen
        // Durchgängen und damit oft in der ersten Referenz
        const repeat = (k > 0 && pn[k - 1]!.midi === n.midi) || (k + 1 < pn.length && pn[k + 1]!.midi === n.midi);
        if (repeat && c.pianoScore >= 0.75) return;
        c.kind = 'noise';
        removed++;
      });
    }
    let next = removed ? segmentPasses(cands) : passes;
    let st2 = removed ? inferStructure(next) : structure;
    const merged = st2 ? mergeAdjacent(next, st2) : null;
    if (merged) {
      next = merged;
      st2 = inferStructure(next);
    }
    if (!removed && !merged) break;
    passes = next;
    structure = st2;
  }
  // Systematisch verpasste Töne retten und Struktur neu bestimmen
  if (structure && rescueMissed(cands, structure) + rescueRepeats(cands, structure, spec) > 0) {
    passes = segmentPasses(cands);
    structure = inferStructure(passes);
    const merged = structure ? mergeAdjacent(passes, structure) : null;
    if (merged) {
      passes = merged;
      structure = inferStructure(passes);
    }
  }
  // Anfangston ist sicher: Töne davor entfernen, Tonhöhe des ersten Tons festlegen
  let startInfo: { dropped: number; corrected: boolean } | null = null;
  if (structure && settings.startNote && structure.ref.length >= 2) {
    const r = applyStartNote(structure, settings.startNote);
    structure = r.structure;
    startInfo = { dropped: r.dropped, corrected: r.corrected };
  }
  lap('structure');
  progress?.(0.8, 'Rhythmus');

  const warnings: string[] = [];
  const uncertainties: Uncertainty[] = [];
  let score: Score | null = null;
  let abc = '';
  let bpm = 0;
  if (structure && structure.ref.length >= 2) {
    const rh = quantize(structure, barLength(settings.meter), settings.pickup.value, DEFAULT_RHYTHM, {
      bars: settings.bars ?? null,
      tiesAndRests: settings.tiesAndRests ?? false,
    });
    lap('rhythm');
    const spell = spellSequence(structure.ref, settings.key);
    const BL = rh.barUnits;
    const notes: ScoreNote[] = [];
    const toQ = (units: number) => new Frac(units - BL, UNIT); // Viertel ab Takt-1-Eins
    if (rh.leadRest > 0) notes.push({ start: toQ(BL - rh.pickupUnits), dur: new Frac(rh.leadRest, UNIT), rest: true });
    rh.notes.forEach((q, i) => {
      notes.push({ start: toQ(q.pos), dur: new Frac(q.dur, UNIT), rest: false, midi: structure!.ref[i], spelling: spell[i] });
      if (q.restAfter > 0) notes.push({ start: toQ(q.pos + q.dur), dur: new Frac(q.restAfter, UNIT), rest: true });
    });
    for (const n of notes) {
      const u = n.start.add(n.dur).mul(UNIT);
      const s0 = n.start.mul(UNIT);
      if (u.d !== 1 || s0.d !== 1) continue;
      const a = s0.n % 12;
      const b = n.dur.mul(UNIT).n;
      if (a % 3 !== 0 || b % 3 !== 0) n.tuplet = 3;
    }
    score = { key: settings.key, meter: settings.meter, pickup: settings.pickup, bars: rh.bars, notes };
    const taus = [...rh.tau].sort((a, b) => a - b);
    bpm = Math.round(60 / taus[Math.floor(taus.length / 2)]!);
    try {
      abc = toAbc(score);
    } catch (err) {
      // Sicherheitsnetz: Notation vereinfachen (Raster Sechzehntel) statt die Auswertung abzubrechen
      const q = (f: Frac) => Frac.approx(Math.round(f.value * 4) / 4);
      const simple: Score = { ...score, notes: score.notes.map((n) => ({ ...n, start: q(n.start), dur: q(n.dur), tuplet: undefined })).filter((n) => n.dur.gt(0)) };
      abc = toAbc(simple);
      warnings.push(`Der Rhythmus wurde für die Notation vereinfacht (interner Fehler: ${String(err)}).`);
    }
    for (const b of rh.uncertainBars) uncertainties.push({ bar: b, message: `Takt ${b}: Rhythmus unsicher` });
    // Plausibilität der Angaben (der Anfangston gilt als sicher und wird nicht angezweifelt)
    const sig = keySignature(settings.key);
    const foreign = spell.filter((s0) => s0.alter !== sig[s0.letter]).length;
    if (spell.length >= 6 && foreign / spell.length > 0.3) {
      warnings.push('Viele Töne passen nicht zur angegebenen Tonart. Stimmt die Tonart?');
    }
  } else {
    warnings.push('Keine Melodie gefunden. War das Klavier gut zu hören?');
  }

  const events: DebugEvent[] = cands.map((c) => ({
    t: c.t,
    tEnd: c.tEnd,
    midi: c.midi,
    kind: c.kind,
    pianoScore: c.pianoScore,
    poly: c.poly,
  }));
  progress?.(1, 'Fertig');
  return { score, abc, warnings, uncertainties, debug: { events, candidates: cands, passes, structure, timings, bpm, startInfo } };
}

const GERMAN: Record<string, string> = {
  'C0': 'c', 'C1': 'cis', 'C-1': 'ces', 'D0': 'd', 'D1': 'dis', 'D-1': 'des', 'E0': 'e', 'E1': 'eis', 'E-1': 'es',
  'F0': 'f', 'F1': 'fis', 'F-1': 'fes', 'G0': 'g', 'G1': 'gis', 'G-1': 'ges', 'A0': 'a', 'A1': 'ais', 'A-1': 'as',
  'B0': 'h', 'B1': 'his', 'B-1': 'b',
};

export function germanName(letter: string, alter: number): string {
  return GERMAN[`${letter}${alter}`] ?? `${letter}${alter > 0 ? '#'.repeat(alter) : 'b'.repeat(-alter)}`;
}
