/** Schnelle Fourier-Transformation (Radix 2) für reelle Signale, mit Hann-Fenster. */

const plans = new Map<number, { rev: Uint32Array; cos: Float64Array; sin: Float64Array }>();

function plan(n: number) {
  let p = plans.get(n);
  if (p) return p;
  if (n & (n - 1)) throw new RangeError(`FFT-Größe muss Zweierpotenz sein: ${n}`);
  const bits = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }
  p = { rev, cos, sin };
  plans.set(n, p);
  return p;
}

/** In-place komplexe FFT. */
export function fftComplex(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  const { rev, cos, sin } = plan(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i]!;
    if (j > i) {
      let t = re[i]!;
      re[i] = re[j]!;
      re[j] = t;
      t = im[i]!;
      im[i] = im[j]!;
      im[j] = t;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const wr = cos[k * step]!;
        const wi = sin[k * step]!;
        const a = start + k;
        const b = a + half;
        const xr = re[b]! * wr - im[b]! * wi;
        const xi = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
      }
    }
  }
}

const windows = new Map<number, Float64Array>();
export function hann(n: number): Float64Array {
  let w = windows.get(n);
  if (!w) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    windows.set(n, w);
  }
  return w;
}

/**
 * Betragsspektrum (n/2 + 1 Werte) eines Ausschnitts ab `start` mit Länge `winLen`
 * (Hann-gefenstert, mit Nullen auf `fftSize` aufgefüllt). Werte außerhalb des Signals = 0.
 */
export function magnitudeSpectrum(
  x: Float32Array,
  start: number,
  winLen: number,
  fftSize: number,
  out?: Float32Array,
): Float32Array {
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  const w = hann(winLen);
  for (let i = 0; i < winLen; i++) {
    const k = start + i;
    re[i] = k >= 0 && k < x.length ? x[k]! * w[i]! : 0;
  }
  fftComplex(re, im);
  const m = out ?? new Float32Array(fftSize / 2 + 1);
  const norm = 2 / winLen;
  for (let i = 0; i <= fftSize / 2; i++) m[i] = Math.hypot(re[i]!, im[i]!) * norm;
  return m;
}
