/** Abtastratenwandlung mit gefenstertem Sinc-Tiefpass (beliebiges Verhältnis). */

function sinc(x: number): number {
  return x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}

export function resample(x: Float32Array, from: number, to: number, halfWidth = 16): Float32Array {
  if (from === to) return x;
  const ratio = to / from;
  const n = Math.floor(x.length * ratio);
  const out = new Float32Array(n);
  const cutoff = Math.min(1, ratio) * 0.95; // relativ zur Quell-Nyquistfrequenz
  const width = Math.ceil(halfWidth / Math.min(1, ratio));
  for (let i = 0; i < n; i++) {
    const center = i / ratio;
    const c = Math.floor(center);
    let acc = 0;
    let wsum = 0;
    for (let k = c - width + 1; k <= c + width; k++) {
      if (k < 0 || k >= x.length) continue;
      const d = center - k;
      const win = 0.5 + 0.5 * Math.cos((Math.PI * d) / (width + 1));
      const h = cutoff * sinc(cutoff * d) * win;
      acc += x[k]! * h;
      wsum += h;
    }
    out[i] = wsum !== 0 ? acc / wsum : 0;
  }
  return out;
}
