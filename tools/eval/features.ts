/**
 * Diagnose des Detektors: schreibt je Onset-Kandidat die Merkmale und die wahre Klasse als CSV.
 *   npx tsx tools/eval/features.ts <set> [<set> ...] > reports/features.csv
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { analyze } from '../../src/core/analyze';
import type { NoteCandidate } from '../../src/core/detect/notes';
import { Frac } from '../../src/core/fraction';
import { readWav } from './wav';

const dataDir = '/home/claude/data';
const sets = process.argv.slice(2);
const cols = ['t', 'midi', 'midiFloat', 'salience', 'peakiness', 'harmonicity', 'poly', 'residual', 'attackFrames', 'attackRise',
  'decaySlope', 'decayResid', 'pitchStd', 'peakDb', 'odf', 'pianoScore', 'released'] as const;
console.log(['case', 'label', 'truthMidi', 'kind', ...cols].join(','));
let missed = 0;
let total = 0;
for (const set of sets) {
  const dir = join(dataDir, set);
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const truth = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    const { sampleRate, samples } = readWav(join(dir, f.replace('.json', '.wav')));
    const res = analyze(samples, sampleRate, {
      key: truth.settings.key, startNote: truth.settings.startNote,
      meter: { num: truth.settings.meter[0], den: truth.settings.meter[1] }, pickup: Frac.of(truth.settings.pickup),
    });
    const cands = res.debug.candidates as NoteCandidate[];
    const ev = truth.info.pianoEvents as Array<[number, number, number, number, { type: string }]>;
    const used = new Set<number>();
    for (const c of cands) {
      let best = -1;
      let bestDt = 0.06;
      ev.forEach((e, k) => {
        const dt = Math.abs(e[0] - c.t);
        if (!used.has(k) && dt < bestDt) {
          bestDt = dt;
          best = k;
        }
      });
      const segs = truth.info.segments as Array<{ type: string; t0?: number; t1?: number }>;
      const inVoice = segs.some((g) => (g.type === 'sprache' || g.type === 'summen') && g.t0 !== undefined && g.t1 !== undefined && c.t >= g.t0 - 0.05 && c.t <= g.t1 + 0.3)
        || segs.some((g) => g.type === 'sprache-ueberlagert' && g.t0 !== undefined && c.t >= g.t0 - 0.05 && c.t <= g.t0 + 4);
      let label = inVoice ? 'voice' : 'none';
      let tm = '';
      if (best >= 0) {
        used.add(best);
        label = ev[best]![4].type === 'melodie' ? 'melody' : 'otherpiano';
        tm = String(ev[best]![2]);
      }
      console.log([f.replace('.json', ''), label, tm, c.kind, ...cols.map((k) => {
        const v = c[k as keyof NoteCandidate];
        return typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : String(v);
      })].join(','));
    }
    ev.forEach((e, k) => {
      if (e[4].type === 'melodie') {
        total++;
        if (!used.has(k)) missed++;
      }
    });
  }
}
console.error(`Melodietöne ohne Onset: ${missed}/${total}`);
