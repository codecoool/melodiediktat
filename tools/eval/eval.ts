/**
 * Auswertung der Erkennung auf den Testmengen.
 *
 *   npm run eval -- [set ...] [--holdout] [--only <id>] [--verbose] [--data <ordner>]
 *
 * Standard: synth-leicht, synth-mittel, synth-schwer aus /home/claude/data (bzw. --data).
 * Die Holdout-Menge wird nur mit --holdout ausgewertet (nicht darauf optimieren!).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyze, type DebugEvent } from '../../src/core/analyze';
import { Frac } from '../../src/core/fraction';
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
let sets = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--only', '--data'].includes(args[i - 1]!)));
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

function detectionStats(events: DebugEvent[], truth: Truth): DetStats {
  const mel = truth.info.pianoEvents.filter((e) => e[4].type === 'melodie');
  const other = truth.info.pianoEvents.filter((e) => e[4].type !== 'melodie');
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

const rows: Row[] = [];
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
    const settings = settingsFor(truth);
    const t0 = performance.now();
    const res = analyze(samples, sampleRate, settings);
    const ms = performance.now() - t0;
    const m = compare(res.score, truthToScore(truth.melody));
    const det = detectionStats((res.debug.events as DebugEvent[] | undefined) ?? [], truth);
    const st = res.debug.structure as { ref: number[]; boundaries: number[] } | null;
    const tMidi = truth.melody.notes.filter((n) => !n.rest).map((n) => n.midi);
    const refOk = !!st && st.ref.join(',') === tMidi.join(',');
    const boundOk = !!st && st.boundaries.join(',') === truthBoundaries(truth.melody).join(',');
    rows.push({ id, set, m, det, refOk, boundOk, ms, sec: samples.length / sampleRate, abc: res.abc, truthAbc: truth.abc, warnings: res.warnings });
    const f1 = (2 * det.tp) / Math.max(1, 2 * det.tp + det.fp + det.fn);
    console.log(
      `${id.padEnd(18)} Takte ${m.barsCorrect}/${m.bars}  Töne ${m.pitchCorrect}/${m.notes}  Rhythmus ${m.rhythmCorrect}/${m.notes}` +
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
  }
}

function pct(a: number, b: number) {
  return b ? ((100 * a) / b).toFixed(1) + ' %' : '–';
}

console.log('\nZusammenfassung');
console.log('Set            | Tonhöhe  | Rhythmus | Takte    | Diktate  | Tonfolge | Det-F1 | Ref ok  | Grenzen ok | Laufzeit/min Audio');
for (const set of sets) {
  const r = rows.filter((x) => x.set === set);
  if (!r.length) continue;
  const sum = (f: (x: Row) => number) => r.reduce((s, x) => s + f(x), 0);
  const notes = sum((x) => x.m.notes);
  const tp = sum((x) => x.det.tp);
  const f1 = (2 * tp) / Math.max(1, 2 * tp + sum((x) => x.det.fp) + sum((x) => x.det.fn));
  const perMin = sum((x) => x.ms) / 1000 / (sum((x) => x.sec) / 60);
  console.log(
    `${set.padEnd(14)} | ${pct(sum((x) => x.m.pitchCorrect), notes).padEnd(8)} | ${pct(sum((x) => x.m.rhythmCorrect), notes).padEnd(8)} | ` +
      `${pct(sum((x) => x.m.barsCorrect), sum((x) => x.m.bars)).padEnd(8)} | ${pct(sum((x) => (x.m.exact ? 1 : 0)), r.length).padEnd(8)} | ` +
      `${pct(sum((x) => (x.m.pitchSeqExact ? 1 : 0)), r.length).padEnd(8)} | ${f1.toFixed(3)}  | ` +
      `${pct(sum((x) => (x.refOk ? 1 : 0)), r.length).padEnd(7)} | ${pct(sum((x) => (x.boundOk ? 1 : 0)), r.length).padEnd(10)} | ${perMin.toFixed(2)} s`,
  );
}

mkdirSync('reports', { recursive: true });
const file = join('reports', `eval-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(file, JSON.stringify(rows, null, 1));
console.log(`\nBericht: ${file}`);
