import { PitchDetector } from 'pitchy';
import { registerSW } from 'virtual:pwa-register';
import { MicrophoneError, openMicrophone, rms, toDbfs, type MicInput } from './audio/microphone';
import {
  centsFromNearest,
  frequencyToMidi,
  midiToAbcPitch,
  midiToGerman,
  midiToScientific,
} from './music/notes';
import './style.css';

registerSW({ immediate: true });

// Ab diesem Pegel und dieser Klarheit gilt ein Ton als erkannt.
const MIN_DBFS = -55;
const MIN_CLARITY = 0.9;
// Klaviertöne, die in Diktaten realistisch vorkommen (A0 bis C8 wäre der ganze Flügel).
const MIN_HZ = 50;
const MAX_HZ = 2100;

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Element #${id} fehlt`);
  return node as T;
}

const ui = {
  toggle: el<HTMLButtonElement>('toggle'),
  error: el<HTMLParagraphElement>('error'),
  german: el('note-german'),
  scientific: el('note-scientific'),
  abc: el('note-abc'),
  freq: el('freq'),
  cents: el('cents'),
  clarity: el('clarity'),
  needle: el('tuner-needle'),
  meterFill: el('meter-fill'),
  levelDb: el('level-db'),
  diag: el<HTMLDListElement>('diag-list'),
};

let mic: MicInput | null = null;
let rafId = 0;

function showError(message: string | null): void {
  ui.error.hidden = message === null;
  ui.error.textContent = message ?? '';
}

function resetNote(): void {
  ui.german.textContent = '–';
  ui.scientific.textContent = '–';
  ui.abc.textContent = '–';
  ui.freq.textContent = '–';
  ui.cents.textContent = '–';
  ui.clarity.textContent = '–';
  ui.needle.style.setProperty('--offset', '0');
  ui.german.classList.remove('active');
}

function renderDiagnostics(extra: Record<string, string> = {}): void {
  const rows: Record<string, string> = {
    Build: __BUILD_ID__,
    'Sicherer Kontext (HTTPS)': window.isSecureContext ? 'ja' : 'nein',
    'Als App installiert': window.matchMedia('(display-mode: standalone)').matches ? 'ja' : 'nein',
    ...extra,
    Browser: navigator.userAgent,
  };
  ui.diag.replaceChildren(
    ...Object.entries(rows).flatMap(([k, v]) => {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      return [dt, dd];
    }),
  );
}

function startLoop(input: MicInput): void {
  const detector = PitchDetector.forFloat32Array(input.analyser.fftSize);
  const buffer = new Float32Array(detector.inputLength);
  const sampleRate = input.context.sampleRate;

  const tick = (): void => {
    input.analyser.getFloatTimeDomainData(buffer);
    const db = toDbfs(rms(buffer));
    const meter = Math.min(1, Math.max(0, (db + 80) / 80));
    ui.meterFill.style.transform = `scaleX(${meter})`;
    ui.levelDb.textContent = `${db.toFixed(0)} dB`;

    const [hz, clarity] = detector.findPitch(buffer, sampleRate);
    if (db >= MIN_DBFS && clarity >= MIN_CLARITY && hz >= MIN_HZ && hz <= MAX_HZ) {
      const midiExact = frequencyToMidi(hz);
      const midi = Math.round(midiExact);
      const cents = centsFromNearest(midiExact);
      ui.german.textContent = midiToGerman(midi);
      ui.german.classList.add('active');
      ui.scientific.textContent = midiToScientific(midi);
      ui.abc.textContent = midiToAbcPitch(midi);
      ui.freq.textContent = `${hz.toFixed(1)} Hz`;
      ui.cents.textContent = `${cents >= 0 ? '+' : ''}${cents.toFixed(0)} ct`;
      ui.clarity.textContent = clarity.toFixed(2);
      ui.needle.style.setProperty('--offset', String(cents / 50));
    } else {
      ui.german.classList.remove('active');
    }
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

async function start(): Promise<void> {
  showError(null);
  ui.toggle.disabled = true;
  try {
    mic = await openMicrophone(2048);
    const settings = mic.stream.getAudioTracks()[0]?.getSettings() ?? {};
    renderDiagnostics({
      Abtastrate: `${mic.context.sampleRate} Hz`,
      Fenstergröße: `${mic.analyser.fftSize} Samples (${((mic.analyser.fftSize / mic.context.sampleRate) * 1000).toFixed(0)} ms)`,
      'Echo-Unterdrückung': String(settings.echoCancellation ?? 'unbekannt'),
      Rauschunterdrückung: String(settings.noiseSuppression ?? 'unbekannt'),
      'Autom. Verstärkung': String(settings.autoGainControl ?? 'unbekannt'),
    });
    startLoop(mic);
    ui.toggle.textContent = 'Mikrofon stoppen';
  } catch (err) {
    showError(err instanceof MicrophoneError ? err.message : `Unerwarteter Fehler: ${String(err)}`);
    mic = null;
  } finally {
    ui.toggle.disabled = false;
  }
}

async function stop(): Promise<void> {
  cancelAnimationFrame(rafId);
  await mic?.stop();
  mic = null;
  resetNote();
  ui.meterFill.style.transform = 'scaleX(0)';
  ui.levelDb.textContent = '–';
  ui.toggle.textContent = 'Mikrofon starten';
}

ui.toggle.addEventListener('click', () => {
  void (mic ? stop() : start());
});

renderDiagnostics();
