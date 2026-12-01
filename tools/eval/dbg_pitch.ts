/**
 * Tonhöhe einzelner Anschläge im Detail (echte Aufnahmen):
 *   npx tsx tools/eval/dbg_pitch.ts <set/id> <t1> <t2> …
 * Zeigt je Onset: Tonhöhe, Untertonprüfung (k), Teiltonpegel relativ zum stärksten Teilton.
 */
import { onsetPitch } from '../../src/core/detect/notes';
import { normalizeOdf, pickPeaks, superflux } from '../../src/core/detect/onsets';
import { computeSpectrogram } from '../../src/core/detect/spectrogram';
import { magnitudeSpectrum } from '../../src/core/dsp/fft';
import { readWav } from './wav';

const [setId, ...ts] = process.argv.slice(2);
const [set, id] = setId!.includes('/') ? setId!.split('/') : [setId!.replace(/-\d+$/, ''), setId!];
const { sampleRate: sr, samples: x } = readWav(`/home/claude/data/${set}/${id}.wav`);
const spec = computeSpectrogram(x, sr);
const on = pickPeaks(normalizeOdf(superflux(spec)));
const name = (m: number) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
for (const tq of ts.map(Number)) {
  let i = 0;
  for (let k = 0; k < on.length; k++) if (Math.abs(on[k]! * spec.hop / sr - tq) < Math.abs(on[i]! * spec.hop / sr - tq)) i = k;
  const s0 = on[i]! * spec.hop;
  const sPrev = i > 0 ? on[i - 1]! * spec.hop : -Infinity;
  const sNext = i + 1 < on.length ? on[i + 1]! * spec.hop : x.length;
  const p = onsetPitch(x, sr, s0, sPrev, sNext);
  const midi = Math.round(69 + 12 * Math.log2(p.f0 / 440));
  const post = magnitudeSpectrum(x, s0 + Math.round(0.01 * sr), 2048, 8192);
  const df = sr / 8192;
  const pk = (f: number) => {
    const c = Math.round(f / df);
    let m = 0;
    for (let k = c - 2; k <= c + 2; k++) m = Math.max(m, post[k] ?? 0);
    return m;
  };
  const amps = Array.from({ length: 8 }, (_, h) => pk((h + 1) * p.f0));
  const mx = Math.max(...amps);
  console.log(
    `${(s0 / sr).toFixed(2)} ${name(midi).padEnd(4)} (${midi}) k=${p.subK} | Teiltöne dB: ` +
      amps.map((a) => (20 * Math.log10(a / mx + 1e-9)).toFixed(0).padStart(4)).join(''),
  );
}

// Detail der Untertonprüfung (Spektren aus onsetPitch), SUB=<Frequenz der gefundenen Tonhöhe>
if (process.env.SUB) {
  for (const tq of ts.map(Number)) {
    let i = 0;
    for (let k = 0; k < on.length; k++) if (Math.abs(on[k]! * spec.hop / sr - tq) < Math.abs(on[i]! * spec.hop / sr - tq)) i = k;
    const s0 = on[i]! * spec.hop;
    const sPrev = i > 0 ? on[i - 1]! * spec.hop : -Infinity;
    const sNext = i + 1 < on.length ? on[i + 1]! * spec.hop : x.length;
    const d: { spos?: Float32Array; post?: Float32Array } = {};
    onsetPitch(x, sr, s0, sPrev, sNext, d);
    const df = sr / 8192;
    const y = d.spos!.map((v) => Math.sqrt(v));
    const v2 = Array.from(d.post!.subarray(Math.round(100 / df), Math.round(4000 / df))).sort((p, q) => p - q);
    const floor = Math.sqrt(v2[Math.floor(v2.length / 2)]!);
    const pk = (f: number) => { const c = Math.round(f / df); let m = 0; for (let k = c - 2; k <= c + 2; k++) m = Math.max(m, y[k] ?? 0); return m; };
    const f0 = Number(process.env.SUB);
    const ref = pk(f0);
    let s = `${(s0 / sr).toFixed(2)} f ${f0.toFixed(0)} ref/floor ${(ref / floor).toFixed(1)} |`;
    for (const k of [2, 3, 4]) {
      const g = f0 / k;
      const r: string[] = [];
      for (let j = 1; j < k; j++) r.push(`${(pk(j * g) / ref).toFixed(2)}/${(pk(j * g) / floor).toFixed(1)}`);
      s += ` k${k}: ${r.join(' ')} |`;
    }
    console.log(s);
  }
}
