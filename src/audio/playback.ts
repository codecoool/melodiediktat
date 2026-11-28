/** Abspielen der erkannten Melodie mit einem einfachen Klavierklang (offline, ohne Downloads). */

export interface PlayNote {
  /** Start in Vierteln */
  start: number;
  dur: number;
  midi: number;
}

let ctx: AudioContext | null = null;
let active: AudioScheduledSourceNode[] = [];

function pianoWave(c: AudioContext): PeriodicWave {
  const n = 12;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let h = 1; h < n; h++) imag[h] = (1 / h ** 1.4) * (h === 2 ? 1.2 : 1);
  return c.createPeriodicWave(real, imag);
}

export function stop(): void {
  for (const s of active) {
    try {
      s.stop();
    } catch {
      /* schon beendet */
    }
  }
  active = [];
}

/** Spielt die Töne; gibt die Dauer in Sekunden zurück. */
export function play(notes: PlayNote[], bpm: number): number {
  stop();
  ctx ??= new AudioContext();
  void ctx.resume();
  const c = ctx;
  const wave = pianoWave(c);
  const spb = 60 / bpm;
  const t0 = c.currentTime + 0.15;
  const first = Math.min(...notes.map((n) => n.start));
  const master = c.createGain();
  master.gain.value = 0.25;
  master.connect(c.destination);
  let end = 0;
  for (const n of notes) {
    const on = t0 + (n.start - first) * spb;
    const len = Math.max(0.08, n.dur * spb * 0.95);
    const osc = c.createOscillator();
    osc.setPeriodicWave(wave);
    osc.frequency.value = 440 * 2 ** ((n.midi - 69) / 12);
    const g = c.createGain();
    g.gain.setValueAtTime(0, on);
    g.gain.linearRampToValueAtTime(1, on + 0.008);
    g.gain.exponentialRampToValueAtTime(0.35, on + Math.min(len, 0.5));
    g.gain.setValueAtTime(0.35 * Math.exp(-Math.max(0, len - 0.5) * 1.2), on + len);
    g.gain.exponentialRampToValueAtTime(0.0001, on + len + 0.12);
    osc.connect(g).connect(master);
    osc.start(on);
    osc.stop(on + len + 0.15);
    active.push(osc);
    end = Math.max(end, on + len + 0.15 - c.currentTime);
  }
  return end;
}
