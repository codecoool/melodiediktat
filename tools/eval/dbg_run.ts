/**
 * Fehlersuche an einer Aufnahme (echt oder synthetisch):
 *   npx tsx tools/eval/dbg_run.ts <set/id> passes            Durchgänge, Zuordnung, Referenz
 *   npx tsx tools/eval/dbg_run.ts <set/id> cands <t0> <t1>   alle Kandidaten mit Merkmalen
 * <set/id> z. B. echt/echt-8 oder synth-mittel/synth-mittel-008 (ohne Set: echt).
 */
import { readFileSync } from 'node:fs';
import { analyze } from '../../src/core/analyze';
import type { NoteCandidate } from '../../src/core/detect/notes';
import { Frac } from '../../src/core/fraction';
import { readWav } from './wav';

const [setId, mode, a, b] = process.argv.slice(2);
const [set, id] = setId!.includes('/') ? setId!.split('/') : ['echt', setId!];
const dir = `/home/claude/data/${set}/`;
const truth = JSON.parse(readFileSync(dir + id + '.json', 'utf8'));
const { sampleRate, samples } = readWav(dir + id + '.wav');
const first = truth.melody.notes.find((n: { rest?: boolean }) => !n.rest);
const res = analyze(samples, sampleRate, {
  key: truth.settings.key,
  startNote: { ...truth.settings.startNote, octave: first?.spelling?.octave },
  meter: { num: truth.settings.meter[0], den: truth.settings.meter[1] },
  pickup: Frac.of(truth.settings.pickup),
  bars: truth.melody.bars,
});
if (mode === 'cands') {
  for (const x of res.debug.candidates as NoteCandidate[]) {
    if (x.t < Number(a) || x.t > Number(b)) continue;
    console.log(
      x.t.toFixed(3), String(x.midi).padStart(3), x.kind.padEnd(6), 'score', x.pianoScore.toFixed(2), 'rise', x.attackRise.toFixed(1),
      'odf', x.odf.toFixed(2), 'peaky', x.peakiness.toFixed(1), 'harm', x.harmonicity.toFixed(2), 'res', x.residual.toFixed(2),
      'poly', x.poly, 'end', x.soundEnd.toFixed(2), x.ghost ? 'GEIST' : '',
    );
  }
} else {
  const st = res.debug.structure as { renditions: Array<{ pass: number; rStart: number; rEnd: number }>; ignoredPasses: number[]; ref: number[]; boundaries: number[] } | null;
  (res.debug.passes as Array<{ t0: number; notes: Array<{ midi: number }> }>).forEach((p, i) => {
    const r = st?.renditions.find((x) => x.pass === i);
    const tag = r ? `[${r.rStart}-${r.rEnd}]` : st?.ignoredPasses.includes(i) ? 'ign' : '';
    console.log(String(i).padStart(2), p.t0.toFixed(1).padStart(6), tag.padEnd(8), p.notes.map((n) => n.midi).join(' '));
  });
  console.log('Referenz', st?.ref.join(' '), '| Grenzen', st?.boundaries.join(','));
  console.log('Wahrheit', truth.melody.notes.filter((n: { rest?: boolean }) => !n.rest).map((n: { midi: number }) => n.midi).join(' '));
  console.log(res.abc.split('\n').slice(3).join(' '));
  if (res.warnings.length) console.log('Warnungen:', res.warnings.join(' / '));
}
