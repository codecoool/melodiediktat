import { readFileSync } from 'node:fs';

/** Liest eine PCM-WAV-Datei (16/24/32 Bit oder Float, auch WAVE_FORMAT_EXTENSIBLE) als Mono-Float32. */
export function readWav(path: string): { sampleRate: number; samples: Float32Array } {
  const b = readFileSync(path);
  let p = 12;
  let fmt: { ch: number; sr: number; bits: number; tag: number } | null = null;
  let data: Buffer | null = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') {
      let tag = b.readUInt16LE(p + 8);
      // WAVE_FORMAT_EXTENSIBLE (z. B. Float-WAV von ffmpeg): eigentlicher Typ steht am Anfang des SubFormat-GUID
      if (tag === 0xfffe && size >= 40) tag = b.readUInt16LE(p + 8 + 24);
      fmt = { tag, ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    } else if (id === 'data') {
      data = b.subarray(p + 8, p + 8 + size);
    }
    p += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`Keine gültige WAV-Datei: ${path}`);
  const bytes = fmt.bits / 8;
  const n = Math.floor(data.length / bytes / fmt.ch);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < fmt.ch; c++) {
      const o = (i * fmt.ch + c) * bytes;
      if (fmt.tag === 3) s += bytes === 4 ? data.readFloatLE(o) : data.readDoubleLE(o);
      else if (bytes === 2) s += data.readInt16LE(o) / 32768;
      else if (bytes === 3) s += data.readIntLE(o, 3) / 8388608;
      else s += data.readInt32LE(o) / 2147483648;
    }
    out[i] = s / fmt.ch;
  }
  return { sampleRate: fmt.sr, samples: out };
}
