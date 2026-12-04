/**
 * Auswertung der Erkennung auf den Testmengen.
 *
 *   npm run eval -- [set ...] [--holdout] [--only <id>] [--verbose] [--data <ordner>]
 *                   [--trim [--no-snap] [--fade <ms>] [--pad <s>]]
 *
 * Standard: synth-leicht, synth-mittel, synth-schwer aus /home/claude/data (bzw. --data).
 * Die Holdout-Menge wird nur mit --holdout ausgewertet (nicht darauf optimieren!).
 *
 * --trim: zusätzlich zugeschnittene Fassungen auswerten, so wie die App schneidet
 * (src/audio/trim.ts): a sauber vor dem ersten / nach dem letzten Melodieton, b mitten in
 * Tönen, c genau am ersten Anschlag, d nur der erste komplette Durchgang. --no-snap/--fade/--pad:
 * Vorbehandlung der Schnittkanten (Standard: wie die App, siehe APP_CUT).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_CUT, cutIndices, cutSamples, type CutOptions, type Selection } from '../../src/audio/trim';
import { analyze, type DebugEvent } from '../../src/core/analyze';
import { Frac } from '../../src/core/fraction';
import type { PNote } from '../../src/core/structure/passes';
import type { Structure } from '../../src/core/structure/structure';
import type { Settings } from '../../src/core/types';
import { compare, truthToScore, type CaseMetrics, type TruthMelody } from './metrics';
import { readWav } from './wav';

interface Truth {
  id: string;
  settings: { key: Settings['key']; startNote: Settings['startNote']; meter: [number, number]; pickup: [number, number] };
  melody: TruthMelody;
  abc: string;
  info: { level: string; duration: number; pianoEvents: Array<[number, number, number, number, { type: string; pass?: number; note?: number }]> };
}

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dataDir = opt('--data') ?? '/home/claude/data';
const only = opt('--only');
const verbose = flag('--verbose');
const trim = flag('--trim');
const cutOpts: CutOptions = {
  snap: flag('--no-snap') ? false : APP_CUT.snap,
  fadeMs: opt('--fade') !== undefined ? Number(opt('--fade')) : APP_CUT.fadeMs,
  padSec: opt('--pad') !== undefined ? Number(opt('--pad')) : APP_CUT.padSec,
};
let sets = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--only', '--data', '--fade', '--pad'].includes(args[i - 1]!)));
if (sets.length === 0) sets = ['synth-leicht', 'synth-mittel', 'synth-schwer'];
if (flag('--holdout')) sets.push('synth-holdout');

interface DetStats {
  tp: number;
  fp: number;
  fn: number;
  pitchOk: number;
  fpVoice: number;
  fpOtherPiano: number;
}

/** offset: Zeit in der Originaldatei, die im (zugeschnittenen) Signal bei 0 liegt. */
function detectionStats(events: DebugEvent[], truth: Truth, offset = 0): DetStats {
  const mel = truth.info.pianoEvents.filter((e) => e[4].type === 'melodie').map((e) => [e[0] - offset, e[1], e[2]] as const);
  const other = truth.info.pianoEvents.filter((e) => e[4].type !== 'melodie').map((e) => [e[0] - offset] as const);
  const det = events.filter((e) => e.kind === 'melody');
  const used = new Set<number>();
  const st: DetStats = { tp: 0, fp: 0, fn: 0, pitchOk: 0, fpVoice: 0, fpOtherPiano: 0 };
  for (const d of det) {
    let best = -1;
    let bestDt = 0.06;
    mel.forEach((m, k) => {
      const dt = Math.abs(m[0] - d.t);
      if (!used.has(k) && dt < bestDt) {
        best = k;
        bestDt = dt;
      }
    });
    if (best >= 0) {
      used.add(best);
      st.tp++;
      if (mel[best]![2] === d.midi) st.pitchOk++;
    } else {
      st.fp++;
      if (other.some((o) => Math.abs(o[0] - d.t) < 0.08)) st.fpOtherPiano++;
      else st.fpVoice++;
    }
  }
  st.fn = mel.length - used.size;
  return st;
}

function truthBoundaries(mel: TruthMelody): number[] {
  const bl = (mel.meter[0] * 4) / mel.meter[1];
  const notes = mel.notes.filter((n) => !n.rest);
  const b: number[] = [0];
  for (let bar = 1; bar < mel.bars; bar++) {
    const pos = bar * bl;
    const idx = notes.findIndex((n) => n.start[0] / n.start[1] >= pos - 1e-9);
    b.push(idx < 0 ? notes.length : idx);
  }
  b.push(notes.length);
  return b;
}

interface Row {
  id: string;
  set: string;
  /** '' = ganze Datei, sonst Schnitt-Fall von --trim */
  variant: string;
  sel?: Selection;
  m: CaseMetrics;
  det: DetStats;
  refOk: boolean;
  boundOk: boolean;
  ms: number;
  sec: number;
  abc: string;
  truthAbc: string;
  warnings: string[];
}

/**
 * Angaben wie in der App: Anfangston mit Oktave, Taktanzahl, und ob Überbindungen/Pausen
 * vorkommen (so würde man es bei diesem Diktat einstellen).
 */
function settingsFor(truth: Truth): Settings {
  const mel = truth.melody;
  const first = mel.notes.find((n) => !n.rest);
  const bl = (mel.meter[0] * 4) / mel.meter[1];
  const crosses = mel.notes.some((n) => {
    if (n.rest) return false;
    const a = n.start[0] / n.start[1];
    const e = a + n.dur[0] / n.dur[1];
    return Math.floor(a / bl + 1e-9) !== Math.floor(e / bl - 1e-9);
  });
  const rests = mel.notes.some((n) => n.rest);
  return {
    key: truth.settings.key,
    startNote: truth.settings.startNote ? { ...truth.settings.startNote, octave: first?.spelling?.octave } : null,
    meter: { num: truth.settings.meter[0], den: truth.settings.meter[1] },
    pickup: Frac.of(truth.settings.pickup),
    bars: flag('--auto-bars') ? null : mel.bars,
    tiesAndRests: crosses || rests,
  };
}

/** Zeitpunkte für die Schnitt-Fälle: erster/zweiter Melodieton, letzter Ton, Ende des ersten Durchgangs. */
interface Span {
  first: number;
  second: number;
  lastOnset: number;
  lastEnd: number;
  /** erster kompletter Durchgang */
  pass1Start: number;
  pass1End: number;
}

/** Synthetische Diktate: Zeiten aus der Wahrheit (jeder Klavierton ist bekannt). */
function spanFromTruth(truth: Truth): Span | null {
  const mel = truth.info.pianoEvents.filter((e) => e[4].type === 'melodie').sort((a, b) => a[0] - b[0]);
  if (mel.length < 2) return null;
  // erster kompletter Durchgang = erster Durchgang mit den meisten Tönen
  const passes = new Map<number | undefined, typeof mel>();
  for (const e of mel) passes.set(e[4].pass, [...(passes.get(e[4].pass) ?? []), e]);
  const most = Math.max(...[...passes.values()].map((p) => p.length));
  const p1 = [...passes.values()].find((p) => p.length === most)!;
  const last = mel.reduce((a, e) => (e[0] > a[0] ? e : a));
  return {
    first: mel[0]![0],
    second: mel[1]![0],
    lastOnset: last[0],
    lastEnd: Math.max(...mel.map((e) => e[1])),
    pass1Start: p1[0]![0],
    pass1End: Math.max(...p1.map((e) => e[1])),
  };
}

/** Echte Diktate (Lösung ohne Zeiten): Zeiten aus der Erkennung der ungeschnittenen Datei. */
function spanFromStructure(st: Structure | null): Span | null {
  if (!st) return null;
  const end = (n: PNote) => (Number.isFinite(n.release) ? n.release : n.soundEnd);
  const notesOf = (r: Structure['renditions'][number]) => r.notes.filter((n): n is PNote => !!n).sort((a, b) => a.t - b.t);
  const rs = st.renditions
    .map((r) => ({ full: r.full, ns: notesOf(r) }))
    .filter((r) => r.ns.length >= 2)
    .sort((a, b) => a.ns[0]!.t - b.ns[0]!.t);
  if (!rs.length) return null;
  const all = rs.flatMap((r) => r.ns);
  const lastNote = all.reduce((a, n) => (n.t > a.t ? n : a));
  const p1 = (rs.find((r) => r.full) ?? rs[0]!).ns;
  return {
    first: rs[0]!.ns[0]!.t,
    second: rs[0]!.ns[1]!.t,
    lastOnset: lastNote.t,
    lastEnd: Math.max(...all.map(end)),
    pass1Start: p1[0]!.t,
    pass1End: Math.max(...p1.map(end)),
  };
}

const TRIM_CASES: Array<[string, (s: Span) => Selection]> = [
  ['a sauber', (s) => ({ start: s.first - 0.5, end: s.lastEnd + 0.5 })],
  ['b mitten', (s) => ({ start: (s.first + s.second) / 2, end: s.lastOnset + Math.min(0.4, (s.lastEnd - s.lastOnset) / 2) })],
  ['c Anschlag', (s) => ({ start: s.first, end: s.lastEnd + 0.5 })],
  ['d 1 Durchgang', (s) => ({ start: s.pass1Start - 0.5, end: s.pass1End + 0.5 })],
];

const rows: Row[] = [];

function evaluate(set: string, variant: string, id: string, truth: Truth, samples: Float32Array, sampleRate: number, sel?: Selection) {
  const settings = settingsFor(truth);
  const t0 = performance.now();
  const res = analyze(samples, sampleRate, settings);
  const ms = performance.now() - t0;
  const m = compare(res.score, truthToScore(truth.melody));
  const offset = sel ? cutIndices(sel, sampleRate, Infinity, cutOpts)[0] / sampleRate - (cutOpts.padSec ?? 0) : 0;
  const det = detectionStats((res.debug.events as DebugEvent[] | undefined) ?? [], truth, offset);
  const st = res.debug.structure as Structure | null;
  const tMidi = truth.melody.notes.filter((n) => !n.rest).map((n) => n.midi);
  const refOk = !!st && st.ref.join(',') === tMidi.join(',');
  const boundOk = !!st && st.boundaries.join(',') === truthBoundaries(truth.melody).join(',');
  rows.push({ id, set, variant, sel, m, det, refOk, boundOk, ms, sec: samples.length / sampleRate, abc: res.abc, truthAbc: truth.abc, warnings: res.warnings });
  const f1 = (2 * det.tp) / Math.max(1, 2 * det.tp + det.fp + det.fn);
  const label = variant ? `  ${variant} ${sel ? `[${sel.start.toFixed(2)}–${sel.end.toFixed(2)} s]` : ''}` : id;
  console.log(
    `${label.padEnd(18)} Takte ${m.barsCorrect}/${m.bars}  Töne ${m.pitchCorrect}/${m.notes}  Rhythmus ${m.rhythmCorrect}/${m.notes}` +
      `  ${m.exact ? 'EXAKT' : m.pitchSeqExact ? 'Tonfolge ok' : ''}`.padEnd(14) +
      ` | Det F1 ${f1.toFixed(2)} (FP ${det.fp}: ${det.fpVoice} Stimme/Geräusch, ${det.fpOtherPiano} Kadenz; FN ${det.fn}; Tonhöhe ${det.pitchOk}/${det.tp})` +
      ` | Ref ${refOk ? 'ok' : 'FEHLER'} Takte ${boundOk ? 'ok' : 'FEHLER'}` +
      ` | ${(ms / 1000).toFixed(2)} s`,
  );
  if (verbose && st) {
    console.log('  Ref:      ' + st.ref.join(' ') + '  Grenzen ' + st.boundaries.join(','));
    console.log('  Wahrheit: ' + tMidi.join(' ') + '  Grenzen ' + truthBoundaries(truth.melody).join(','));
  }
  if (verbose) {
    console.log('  Lösung:  ' + truth.abc.split('\n').slice(4).join(' ').trim());
    console.log('  Erkannt: ' + res.abc.split('\n').slice(3).join(' ').trim());
    if (res.warnings.length) console.log('  Warnungen: ' + res.warnings.join(' / '));
  }
  return st;
}

for (const set of sets) {
  const dir = join(dataDir, set);
  if (!existsSync(dir)) {
    console.error(`Fehlt: ${dir}`);
    continue;
  }
  const ids = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .filter((id) => !only || id === only)
    .sort();
  for (const id of ids) {
    const truth = JSON.parse(readFileSync(join(dir, id + '.json'), 'utf8')) as Truth;
    const { sampleRate, samples } = readWav(join(dir, id + '.wav'));
    const st = evaluate(set, '', id, truth, samples, sampleRate);
    if (!trim) continue;
    const span = spanFromTruth(truth) ?? spanFromStructure(st);
    if (!span) {
      console.log('  (keine Zeiten für --trim gefunden)');
      continue;
    }
    for (const [name, f] of TRIM_CASES) {
      const sel = f(span);
      evaluate(set, name, id, truth, cutSamples(samples, sampleRate, sel, cutOpts), sampleRate, sel);
    }
  }
}

function pct(a: number, b: number) {
  return b ? ((100 * a) / b).toFixed(1) + ' %' : '–';
}

console.log('\nZusammenfassung' + (trim ? ` (Schnitt: Ausblenden ${cutOpts.fadeMs ?? 0} ms, Stille ${cutOpts.padSec ?? 0} s)` : ''));
const groups = sets.flatMap((set) => ['', ...(trim ? TRIM_CASES.map(([n]) => n) : [])].map((variant) => [set, variant] as const));
const lw = Math.max(14, ...groups.map(([set, v]) => (v ? `${set} ${v}` : set).length));
console.log(
  `${'Set'.padEnd(lw)} | Tonhöhe  | Rhythmus | Takte    | Diktate  | Tonfolge | Det-F1 | Ref ok  | Grenzen ok | Laufzeit/min Audio`,
);
for (const [set, variant] of groups) {
  const r = rows.filter((x) => x.set === set && x.variant === variant);
  if (!r.length) continue;
  const sum = (f: (x: Row) => number) => r.reduce((s, x) => s + f(x), 0);
  const notes = sum((x) => x.m.notes);
  const tp = sum((x) => x.det.tp);
  const f1 = (2 * tp) / Math.max(1, 2 * tp + sum((x) => x.det.fp) + sum((x) => x.det.fn));
  const perMin = sum((x) => x.ms) / 1000 / (sum((x) => x.sec) / 60);
  console.log(
    `${(variant ? `${set} ${variant}` : set).padEnd(lw)} | ${pct(sum((x) => x.m.pitchCorrect), notes).padEnd(8)} | ${pct(sum((x) => x.m.rhythmCorrect), notes).padEnd(8)} | ` +
      `${pct(sum((x) => x.m.barsCorrect), sum((x) => x.m.bars)).padEnd(8)} | ${pct(sum((x) => (x.m.exact ? 1 : 0)), r.length).padEnd(8)} | ` +
      `${pct(sum((x) => (x.m.pitchSeqExact ? 1 : 0)), r.length).padEnd(8)} | ${f1.toFixed(3)}  | ` +
      `${pct(sum((x) => (x.refOk ? 1 : 0)), r.length).padEnd(7)} | ${pct(sum((x) => (x.boundOk ? 1 : 0)), r.length).padEnd(10)} | ${perMin.toFixed(2)} s`,
  );
}

mkdirSync('reports', { recursive: true });
const file = join('reports', `eval-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(file, JSON.stringify(rows, null, 1));
console.log(`\nBericht: ${file}`);
