/** Melodiediktat – Oberfläche: Angaben → Aufnahme → Auswertung → Auflösen. */
import { registerSW } from 'virtual:pwa-register';
import { MicrophoneError } from './audio/microphone';
import { play, stop as stopPlayback, type PlayNote } from './audio/playback';
import { decodeFile, Recorder, type Recording } from './audio/recorder';
import { encodeWav } from './audio/wav';
import { fillSettings, loadStored, store, toSettings, type StoredSettings } from './ui/settings';
import { mountMicTest } from './ui/mictest';
import type { WorkerRequest, WorkerResponse } from './worker';
import './style.css';

registerSW({ immediate: true });

const $ = <T extends HTMLElement = HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} fehlt`);
  return el as T;
};

type Screen = 'setup' | 'record' | 'analyze' | 'done' | 'result';
function show(s: Screen): void {
  for (const id of ['setup', 'record', 'analyze', 'done', 'result'] as const) $(`screen-${id}`).hidden = id !== s;
  window.scrollTo(0, 0);
}

// ---------- Angaben ----------
const keySel = $<HTMLSelectElement>('set-key');
const startSel = $<HTMLSelectElement>('set-start');
const meterSel = $<HTMLSelectElement>('set-meter');
const pickupSel = $<HTMLSelectElement>('set-pickup');
const barsSel = $<HTMLSelectElement>('set-bars');
const tiesBox = $<HTMLInputElement>('set-ties');
fillSettings(keySel, startSel);
const stored = loadStored();
if (stored) {
  keySel.value = stored.key;
  startSel.value = stored.start;
  meterSel.value = stored.meter;
  pickupSel.value = stored.pickup;
  barsSel.value = stored.bars;
  tiesBox.checked = stored.ties;
}
const currentStored = (): StoredSettings => ({
  key: keySel.value,
  start: startSel.value,
  meter: meterSel.value,
  pickup: pickupSel.value,
  bars: barsSel.value,
  ties: tiesBox.checked,
});
for (const el of [keySel, startSel, meterSel, pickupSel, barsSel, tiesBox]) el.addEventListener('change', () => store(currentStored()));
// Neues Diktat oder andere Tonart: Anfangston neu wählen lassen (er gilt als sicher, ein
// vergessener alter Wert würde das Ergebnis verfälschen)
function resetStart(): void {
  startSel.value = '';
  store(currentStored());
}
keySel.addEventListener('change', resetStart);
/** Prüft die Pflichtangaben; gibt eine Meldung zurück oder null. */
function missingSettings(): string | null {
  return startSel.value === '' ? 'Bitte zuerst den Anfangston mit Oktave wählen (z. B. e\' = e¹ (E4)).' : null;
}

mountMicTest($('mic-test-body'));
$('build-id').textContent = `Version ${__BUILD_ID__}`;

function setupError(msg: string | null): void {
  const el = $('setup-error');
  el.hidden = !msg;
  el.textContent = msg ?? '';
  if (!msg) $('btn-save-error').hidden = true;
}

// ---------- Aufnahme ----------
let recorder: Recorder | null = null;
let recording: Recording | null = null;
let timer = 0;

$('btn-record').addEventListener('click', async () => {
  setupError(missingSettings());
  if (missingSettings()) {
    startSel.focus();
    return;
  }
  recorder = new Recorder();
  try {
    await recorder.start();
  } catch (e) {
    recorder = null;
    setupError(e instanceof MicrophoneError ? e.message : `Aufnahme nicht möglich: ${String(e)}`);
    return;
  }
  show('record');
  const tick = () => {
    if (!recorder) return;
    const s = Math.floor(recorder.seconds);
    $('rec-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const db = recorder.level();
    $('rec-meter').style.transform = `scaleX(${Math.min(1, Math.max(0, (db + 70) / 70))})`;
    timer = requestAnimationFrame(tick);
  };
  timer = requestAnimationFrame(tick);
});

$('btn-stop').addEventListener('click', async () => {
  if (!recorder) return;
  cancelAnimationFrame(timer);
  const r = recorder;
  recorder = null;
  recording = await r.stop();
  void runAnalysis(recording);
});

$<HTMLInputElement>('file-input').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  setupError(missingSettings());
  if (missingSettings()) {
    startSel.focus();
    return;
  }
  try {
    recording = await decodeFile(file);
  } catch {
    setupError('Die Datei konnte nicht gelesen werden. Unterstützt werden z. B. WAV, MP3, M4A, OGG.');
    return;
  }
  void runAnalysis(recording);
});

// ---------- Auswertung ----------
type Done = Extract<WorkerResponse, { type: 'done' }>;
let result: Done | null = null;

function runAnalysis(rec: Recording): Promise<void> {
  show('analyze');
  $('progress-fill').style.transform = 'scaleX(0)';
  $('progress-stage').textContent = '';
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const settings = toSettings(currentStored());
    const req: WorkerRequest = {
      samples: rec.samples.slice(),
      sampleRate: rec.sampleRate,
      settings: { ...settings, pickup: settings.pickup.toJSON() },
    };
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const m = e.data;
      if (m.type === 'progress') {
        $('progress-fill').style.transform = `scaleX(${m.fraction})`;
        $('progress-stage').textContent = m.stage;
        return;
      }
      worker.terminate();
      if (m.type === 'error') {
        show('setup');
        setupError(`Fehler bei der Auswertung: ${m.message}`);
        $('btn-save-error').hidden = false;
      } else {
        result = m;
        show('done');
      }
      resolve();
    };
    worker.postMessage(req, [req.samples.buffer]);
  });
}

// ---------- Auflösen ----------
$('btn-reveal').addEventListener('click', async () => {
  if (!result) return;
  show('result');
  const warn = $('result-warnings');
  warn.hidden = result.warnings.length === 0;
  warn.replaceChildren(...result.warnings.map((w) => Object.assign(document.createElement('p'), { textContent: '⚠ ' + w })));
  $('abc-code').textContent = result.abc || '(keine Melodie erkannt)';
  const ul = $('result-uncertain');
  ul.replaceChildren(...result.uncertainties.map((u) => Object.assign(document.createElement('li'), { textContent: u.message })));
  $('result-info').textContent =
    `${result.bars} Takte · ${result.passes} Durchgänge erkannt · Tempo ≈ ${result.bpm} BPM · Auswertung ${(result.ms / 1000).toFixed(1)} s`;
  const notation = $('notation');
  notation.textContent = '';
  if (result.abc) {
    try {
      const { default: abcjs } = await import('abcjs');
      abcjs.renderAbc(notation, result.abc, { responsive: 'resize', paddingtop: 0, paddingbottom: 0, paddingleft: 0, paddingright: 0 });
    } catch {
      notation.textContent = 'Notenbild konnte nicht gezeichnet werden.';
    }
  }
});

$('btn-play').addEventListener('click', () => {
  if (!result) return;
  const notes: PlayNote[] = result.notes
    .filter((n) => !n.rest && n.midi !== undefined)
    .map((n) => ({ start: n.start[0] / n.start[1], dur: n.dur[0] / n.dur[1], midi: n.midi! }));
  if (notes.length) play(notes, result.bpm || 80);
});

$('btn-copy').addEventListener('click', async () => {
  if (!result?.abc) return;
  try {
    await navigator.clipboard.writeText(result.abc);
    $('btn-copy').textContent = 'Kopiert ✓';
    setTimeout(() => ($('btn-copy').textContent = 'ABC kopieren'), 1500);
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('abc-code'));
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
  }
});

// ---------- Speichern / Neu ----------
function saveRecording(): void {
  if (!recording) return;
  const blob = encodeWav(recording.samples, recording.sampleRate);
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `diktat-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.wav`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
$('btn-save-1').addEventListener('click', saveRecording);
$('btn-save-error').addEventListener('click', saveRecording);
$('btn-save-2').addEventListener('click', saveRecording);
const reset = () => {
  stopPlayback();
  result = null;
  resetStart();
  show('setup');
};
$('btn-new-1').addEventListener('click', reset);
$('btn-new-2').addEventListener('click', reset);
