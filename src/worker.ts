/// <reference lib="webworker" />
/** Auswertung im Hintergrund, damit die Oberfläche nicht einfriert. */
import { analyze } from './core/analyze';
import { Frac } from './core/fraction';
import type { Settings } from './core/types';

export interface WorkerRequest {
  samples: Float32Array;
  sampleRate: number;
  settings: Omit<Settings, 'pickup'> & { pickup: [number, number] };
}

export interface SerializedNote {
  start: [number, number];
  dur: [number, number];
  rest: boolean;
  midi?: number;
  spelling?: { letter: string; alter: number; octave: number };
}

export type WorkerResponse =
  | { type: 'progress'; fraction: number; stage: string }
  | {
      type: 'done';
      abc: string;
      warnings: string[];
      uncertainties: Array<{ bar: number; message: string }>;
      notes: SerializedNote[];
      bpm: number;
      bars: number;
      passes: number;
      ms: number;
    }
  | { type: 'error'; message: string };

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { samples, sampleRate, settings } = e.data;
  const t0 = performance.now();
  try {
    const res = analyze(samples, sampleRate, { ...settings, pickup: Frac.of(settings.pickup) }, (fraction, stage) =>
      (self as unknown as Worker).postMessage({ type: 'progress', fraction, stage } satisfies WorkerResponse),
    );
    const st = res.debug.structure as { renditions?: unknown[] } | null;
    const msg: WorkerResponse = {
      type: 'done',
      abc: res.abc,
      warnings: res.warnings,
      uncertainties: res.uncertainties,
      notes: (res.score?.notes ?? []).map((n) => ({
        start: n.start.toJSON(),
        dur: n.dur.toJSON(),
        rest: n.rest,
        midi: n.midi,
        spelling: n.spelling,
      })),
      bpm: (res.debug.bpm as number | undefined) ?? 80,
      bars: res.score?.bars ?? 0,
      passes: st?.renditions?.length ?? 0,
      ms: Math.round(performance.now() - t0),
    };
    (self as unknown as Worker).postMessage(msg);
  } catch (err) {
    (self as unknown as Worker).postMessage({ type: 'error', message: String(err) } satisfies WorkerResponse);
  }
};
