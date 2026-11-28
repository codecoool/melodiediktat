import { readFileSync } from 'node:fs';
import { computeSpectrogram } from '../../src/core/detect/spectrogram';
import { readWav } from './wav';
const id = process.argv[2]!;
const set = id.replace(/-\d+$/, '');
const dir = `/home/claude/data/${set}/`;
const truth = JSON.parse(readFileSync(dir + id + '.json', 'utf8'));
const { samples } = readWav(dir + id + '.wav');
const spec = computeSpectrogram(samples, 22050);
const ev = (truth.info.pianoEvents as any[]).filter((e) => e[4].type === 'melodie').slice(0, Number(process.argv[3] ?? 12));
for (const e of ev) {
  const f0 = 440 * 2 ** ((e[2] - 69) / 12);
  const n0 = Math.round((e[0] * 22050) / 256);
  const nOff = Math.round((e[1] * 22050) / 256);
  const row: string[] = [];
  for (let n = n0 - 2; n < n0 + 90 && n < spec.frames; n += 3) {
    let s = 0;
    for (let h = 1; h <= 6; h++) {
      const k = Math.round((h * f0) / (22050 / 1024));
      let mx = 0;
      for (let j = k - 1; j <= k + 1; j++) mx = Math.max(mx, spec.mag[n * spec.bins + j]!);
      s += mx;
    }
    row.push((n >= nOff && n < nOff + 3 ? '|' : '') + (20 * Math.log10(s + 1e-9)).toFixed(0));
  }
  console.log(e[0].toFixed(2), e[2], 'off', (e[1] - e[0]).toFixed(2), row.join(' '));
}
