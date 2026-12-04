/**
 * Melodiediktat – Oberfläche: Angaben → Aufnahme (oder Datei vorbereiten) → Auswertung → Auflösen.
 */
import { registerSW } from 'virtual:pwa-register';
import { MicrophoneError } from './audio/microphone';
import { play, stop as stopPlayback, type PlayNote } from './audio/playback';
import { decodeFile, Recorder, type Recording } from './audio/recorder';
import { decodeErrorMessage, looksLikeAudio, sniffAudio } from './audio/sniff';
import { encodeWav } from './audio/wav';
import { fillSettings, labelStartOptions, loadStored, store, toSettings, type StoredSettings } from './ui/settings';
import { mountMicTest } from './ui/mictest';
import { PrepareScreen } from './ui/prepare';
import type { WorkerRequest, WorkerResponse } from './worker';
import './style.css';

registerSW({ immediate: true });

const $ = <T extends HTMLElement = HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} fehlt`);
  return el as T;
};

const prepare = new PrepareScreen();

type Screen = 'setup' | 'prepare' | 'record' | 'analyze' | 'done' | 'result';
const SCREENS: readonly Screen[] = ['setup', 'prepare', 'record', 'analyze', 'done', 'result'];
let current: Screen = 'setup';
function show(s: Screen): void {
  for (const id of SCREENS) $(`screen-${id}`).hidden = id !== s;
  current = s;
  // Die Angaben gibt es nur einmal: auf dem Bildschirm „Datei vorbereiten“ werden sie dorthin verschoben
  const host = $(s === 'prepare' ? 'settings-prep' : 'settings-home');
  const form = $('settings-form');
  if (form.parentElement !== host) host.append(form);
  prepare.setActive(s === 'prepare');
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
// Namen der Anfangstöne passend zur Tonart (fis² in D-Dur, ges² in Es-Dur)
labelStartOptions(startSel, keySel.value);
keySel.addEventListener('change', () => labelStartOptions(startSel, keySel.value));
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
const MISSING_START = 'Bitte zuerst den Anfangston wählen (mit Oktave, z. B. e¹).';
/** Prüft die Pflichtangaben; gibt eine Meldung zurück oder null. */
function missingSettings(): string | null {
  return startSel.value === '' ? MISSING_START : null;
}
// Hinweis „Anfangston fehlt“ verschwindet, sobald einer gewählt ist
startSel.addEventListener('change', () => {
  for (const id of ['setup-error', 'prep-error']) if (startSel.value && $(id).textContent === MISSING_START) showMessage(id, null);
});

mountMicTest($('mic-test-body'));
$('build-id').textContent = `Version ${__BUILD_ID__}`;

function showMessage(id: string, msg: string | null): void {
  const el = $(id);
  el.hidden = !msg;
  el.textContent = msg ?? '';
}
function setupError(msg: string | null): void {
  showMessage('setup-error', msg);
  if (!msg) $('btn-save-error').hidden = true;
}
const prepError = (msg: string | null) => showMessage('prep-error', msg);
/** Fehler dort anzeigen, wo man gerade ist (Startbildschirm oder „Datei vorbereiten“). */
const screenError = (msg: string | null) => (current === 'prepare' ? prepError(msg) : setupError(msg));

// ---------- Aufnahme ----------
let recorder: Recorder | null = null;
/** Was ausgewertet wird bzw. wurde (Aufnahme oder Ausschnitt einer Datei) */
let recording: Recording | null = null;
let source: 'mic' | 'file' = 'mic';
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
  source = 'mic';
  void runAnalysis(recording);
});

// ---------- Datei laden (Knopf oder Drag & Drop) ----------
const fileInput = $<HTMLInputElement>('file-input');
let loading = false;

async function openFile(file: File): Promise<void> {
  if (loading) return;
  loading = true;
  $('loading-toast').hidden = false;
  screenError(null);
  try {
    let rec: Recording;
    try {
      rec = await decodeFile(file);
    } catch {
      // erneut lesen: decodeAudioData hat die Daten übernommen
      const bytes = new Uint8Array(await file.arrayBuffer());
      throw new Error(decodeErrorMessage(file.name, sniffAudio(bytes, file.name)));
    }
    if (rec.samples.length < rec.sampleRate * 0.5) throw new Error(`„${file.name}“ enthält keinen oder fast keinen Ton.`);
    prepare.open(file.name, rec);
    prepError(null);
    show('prepare');
  } catch (e) {
    screenError(e instanceof Error ? e.message : String(e));
  } finally {
    loading = false;
    $('loading-toast').hidden = true;
  }
}

$('drop-zone').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  fileInput.click();
});
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (file) void openFile(file);
});

// Dateien dürfen auf dem Startbildschirm und beim Vorbereiten hineingezogen werden
const dropAllowed = () => !loading && (current === 'setup' || current === 'prepare');
const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  document.body.classList.toggle('drop-target', dropAllowed());
});
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  // auch dort, wo nichts abgelegt werden darf, verhindern, dass der Browser die Datei öffnet
  e.preventDefault();
  e.dataTransfer!.dropEffect = dropAllowed() ? 'copy' : 'none';
});
window.addEventListener('dragleave', (e) => {
  if (!hasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) document.body.classList.remove('drop-target');
});
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('drop-target');
  if (!dropAllowed()) return;
  const files = [...(e.dataTransfer?.files ?? [])];
  const file = files.find(looksLikeAudio);
  if (file) void openFile(file);
  else if (files.length) screenError(`„${files[0]!.name}“ ist keine Audiodatei. Unterstützt werden z. B. WAV, MP3, M4A (AAC) und OGG.`);
});

// ---------- Datei vorbereiten ----------
$('btn-prep-other').addEventListener('click', () => fileInput.click());
$('btn-prep-back').addEventListener('click', () => {
  prepare.close();
  setupError(null);
  show('setup');
});
$('btn-analyze').addEventListener('click', () => {
  const miss = missingSettings();
  prepError(miss);
  if (miss) {
    startSel.focus();
    return;
  }
  const cut = prepare.cut();
  if (!cut) return;
  recording = cut;
  source = 'file';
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
        if (source === 'file') {
          show('prepare');
          prepError(`Fehler bei der Auswertung: ${m.message}`);
        } else {
          show('setup');
          setupError(`Fehler bei der Auswertung: ${m.message}`);
          $('btn-save-error').hidden = false;
        }
      } else {
        result = m;
        const label = source === 'file' ? 'Ausschnitt speichern (WAV)' : 'Aufnahme speichern';
        $('btn-save-1').textContent = label;
        $('btn-save-2').textContent = label;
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
  a.download =
    source === 'file'
      ? `${prepare.name.replace(/\.[^.]*$/, '') || 'datei'}-ausschnitt.wav`
      : `diktat-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.wav`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
$('btn-save-1').addEventListener('click', saveRecording);
$('btn-save-error').addEventListener('click', saveRecording);
$('btn-save-2').addEventListener('click', saveRecording);
const reset = () => {
  stopPlayback();
  result = null;
  prepare.close();
  resetStart();
  setupError(null);
  show('setup');
};
$('btn-new-1').addEventListener('click', reset);
$('btn-new-2').addEventListener('click', reset);
