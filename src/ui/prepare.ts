/**
 * Bildschirm „Datei vorbereiten“: Wellenform mit Abspielkopf, Abspielen, zwei Griffe für Anfang
 * und Ende des Ausschnitts (Maus, Finger, Tastatur). Ausgewertet wird später nur der Ausschnitt.
 */
import { FilePlayer } from '../audio/player';
import type { Recording } from '../audio/recorder';
import { cutSamples, fullSelection, withEnd, withStart, type Selection } from '../audio/trim';
import { buildPeaks, peakColumns, peakLevel, type Peaks } from '../audio/waveform';
import { formatTime, parseTime } from './time';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} fehlt`);
  return el as T;
};

type Drag = 'start' | 'end' | 'seek';

/** Schrittweiten (Sekunden) für die Zeitachse: so wählen, dass die Beschriftungen nicht kollidieren. */
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200];

export class PrepareScreen {
  private rec: Recording | null = null;
  private peaks: Peaks | null = null;
  private level = 1;
  private player: FilePlayer | null = null;
  private sel: Selection = { start: 0, end: 0 };
  private drag: Drag | null = null;
  private dragPointer = -1;
  private scrubTime: number | null = null;
  private raf = 0;
  private active = false;
  /** Wellenform ohne Abspielkopf (wird nur bei Größen- oder Ausschnittänderung neu gezeichnet) */
  private readonly layer = document.createElement('canvas');
  private fileName = '';

  private readonly wave = $('wave');
  private readonly canvas = $<HTMLCanvasElement>('wave-canvas');
  private readonly hStart = $('handle-start');
  private readonly hEnd = $('handle-end');
  private readonly startInput = $<HTMLInputElement>('sel-start');
  private readonly endInput = $<HTMLInputElement>('sel-end');
  private readonly playBtn = $<HTMLButtonElement>('btn-pl-play');

  constructor() {
    new ResizeObserver(() => this.resize()).observe(this.wave);
    this.wave.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.wave.addEventListener('pointermove', (e) => this.onPointerMove(e));
    this.wave.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.wave.addEventListener('pointercancel', (e) => this.onPointerUp(e));
    for (const [h, which] of [[this.hStart, 'start'], [this.hEnd, 'end']] as const) {
      h.addEventListener('keydown', (e) => this.onHandleKey(e, which));
    }
    this.playBtn.addEventListener('click', () => this.togglePlay());
    $('btn-pl-back').addEventListener('click', () => this.seekBy(-5));
    $('btn-pl-fwd').addEventListener('click', () => this.seekBy(5));
    $('btn-pl-sel').addEventListener('click', () => this.playSelection());
    $('btn-start-here').addEventListener('click', () => this.setStart(this.position));
    $('btn-end-here').addEventListener('click', () => this.setEnd(this.position));
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-nudge]')) {
      b.addEventListener('click', () => {
        const [which, d] = b.dataset.nudge!.split(':') as ['start' | 'end', string];
        if (which === 'start') this.setStart(this.sel.start + Number(d));
        else this.setEnd(this.sel.end + Number(d));
      });
    }
    for (const [input, which] of [[this.startInput, 'start'], [this.endInput, 'end']] as const) {
      input.addEventListener('change', () => this.onTimeInput(input, which));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.onTimeInput(input, which);
        if (e.key === 'Escape') this.updateInputs(true);
      });
    }
    document.addEventListener('keydown', (e) => this.onKey(e));
  }

  /** Neue Datei: ganze Datei als Ausschnitt, Abspielkopf am Anfang. */
  open(fileName: string, rec: Recording): void {
    this.close();
    this.rec = rec;
    this.fileName = fileName;
    this.peaks = buildPeaks(rec.samples);
    this.level = peakLevel(this.peaks);
    this.sel = fullSelection(this.duration);
    this.player = new FilePlayer(rec.samples, rec.sampleRate);
    this.player.onStop = () => this.updateTransport();
    $('prep-name').textContent = fileName;
    $('prep-dur').textContent = formatTime(this.duration);
    $('pl-dur').textContent = formatTime(this.duration);
    for (const h of [this.hStart, this.hEnd]) h.setAttribute('aria-valuemax', String(Math.round(this.duration * 10) / 10));
    this.updateSelection();
    this.updateTransport();
  }

  /** Datei freigeben (Wiedergabe stoppen, Speicher frei). */
  close(): void {
    cancelAnimationFrame(this.raf);
    this.player?.dispose();
    this.player = null;
    this.rec = null;
    this.peaks = null;
  }

  get name(): string {
    return this.fileName;
  }

  get selection(): Selection {
    return { ...this.sel };
  }

  /** Der Ausschnitt als eigene Aufnahme (nur Samples zwischen Anfang und Ende). */
  cut(): Recording | null {
    if (!this.rec) return null;
    return { samples: cutSamples(this.rec.samples, this.rec.sampleRate, this.sel), sampleRate: this.rec.sampleRate };
  }

  /**
   * Bildschirm sichtbar (Tastenkürzel an) oder verlassen: Wiedergabe anhalten und den Puffer für
   * Web Audio freigeben (bei langen Dateien Speicher für die Auswertung; wird beim nächsten
   * Abspielen neu angelegt).
   */
  setActive(on: boolean): void {
    this.active = on;
    if (on) {
      this.resize();
      return;
    }
    this.player?.pause();
    this.player?.dispose();
    this.updateTransport();
  }

  private get duration(): number {
    return this.rec ? this.rec.samples.length / this.rec.sampleRate : 0;
  }

  private get position(): number {
    return this.scrubTime ?? this.player?.position ?? 0;
  }

  // ---------- Ausschnitt ----------

  private setStart(t: number): void {
    this.sel = withStart(this.sel, t, this.duration);
    this.updateSelection();
  }

  private setEnd(t: number): void {
    this.sel = withEnd(this.sel, t, this.duration);
    this.updateSelection();
  }

  private updateSelection(): void {
    const d = this.duration || 1;
    const { start, end } = this.sel;
    this.hStart.style.left = `${(start / d) * 100}%`;
    this.hEnd.style.left = `${(end / d) * 100}%`;
    for (const [h, t] of [[this.hStart, start], [this.hEnd, end]] as const) {
      h.setAttribute('aria-valuenow', String(Math.round(t * 10) / 10));
      h.setAttribute('aria-valuetext', formatTime(t));
    }
    $('sel-len').textContent = `${formatTime(start)} – ${formatTime(end)} · Länge ${formatTime(end - start)}`;
    this.updateInputs(false);
    this.drawLayer();
    this.render();
  }

  /** Zeitfelder anzeigen (ein Feld, in dem gerade getippt wird, nur auf Wunsch überschreiben). */
  private updateInputs(force: boolean): void {
    for (const [input, t] of [[this.startInput, this.sel.start], [this.endInput, this.sel.end]] as const) {
      if (force || document.activeElement !== input) input.value = formatTime(t);
      input.classList.remove('invalid');
    }
  }

  private onTimeInput(input: HTMLInputElement, which: 'start' | 'end'): void {
    const t = parseTime(input.value);
    if (t === null) {
      input.classList.add('invalid');
      return;
    }
    if (which === 'start') this.setStart(t);
    else this.setEnd(t);
    this.updateInputs(true);
  }

  private onHandleKey(e: KeyboardEvent, which: 'start' | 'end'): void {
    const step = e.shiftKey ? 1 : 0.1;
    const cur = which === 'start' ? this.sel.start : this.sel.end;
    const map: Record<string, number> = {
      ArrowLeft: cur - step,
      ArrowDown: cur - step,
      ArrowRight: cur + step,
      ArrowUp: cur + step,
      PageDown: cur - 5,
      PageUp: cur + 5,
      Home: 0,
      End: this.duration,
    };
    const t = map[e.key];
    if (t === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    if (which === 'start') this.setStart(t);
    else this.setEnd(t);
  }

  // ---------- Zeiger (Maus, Finger, Stift) ----------

  private timeAt(clientX: number): number {
    const r = this.wave.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / Math.max(1, r.width))) * this.duration;
  }

  private onPointerDown(e: PointerEvent): void {
    if (!this.rec || this.drag || e.button > 0) return;
    const handle = (e.target as HTMLElement).closest('.wave-handle');
    this.drag = handle === this.hStart ? 'start' : handle === this.hEnd ? 'end' : 'seek';
    this.dragPointer = e.pointerId;
    this.wave.setPointerCapture(e.pointerId);
    if (handle) (handle as HTMLElement).focus({ preventScroll: true });
    this.wave.classList.add('dragging');
    e.preventDefault();
    this.applyDrag(e);
    this.loop();
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.drag && e.pointerId === this.dragPointer) this.applyDrag(e);
  }

  private onPointerUp(e: PointerEvent): void {
    if (!this.drag || e.pointerId !== this.dragPointer) return;
    if (this.drag === 'seek' && this.scrubTime !== null) this.player?.seek(this.scrubTime);
    this.drag = null;
    this.scrubTime = null;
    this.wave.classList.remove('dragging');
    this.render();
  }

  private applyDrag(e: PointerEvent): void {
    const t = this.timeAt(e.clientX);
    if (this.drag === 'start') this.setStart(t);
    else if (this.drag === 'end') this.setEnd(t);
    else if (this.drag === 'seek') {
      this.scrubTime = t;
      this.render();
    }
  }

  // ---------- Abspielen ----------

  private togglePlay(): void {
    if (!this.player) return;
    if (this.player.playing) this.player.pause();
    else this.player.play(this.player.position);
    this.updateTransport();
  }

  private playSelection(): void {
    if (!this.player) return;
    this.player.play(this.sel.start, this.sel.end);
    this.updateTransport();
  }

  private seekBy(d: number): void {
    if (!this.player) return;
    this.player.seek(this.player.position + d);
    this.render();
  }

  private updateTransport(): void {
    const playing = !!this.player?.playing;
    this.playBtn.textContent = playing ? '❚❚ Pause' : '▶ Abspielen';
    this.playBtn.setAttribute('aria-pressed', String(playing));
    this.render();
    if (playing) this.loop();
  }

  /** Zeichnet laufend, solange abgespielt oder gezogen wird. */
  private loop(): void {
    cancelAnimationFrame(this.raf);
    const tick = () => {
      this.render();
      if (this.player?.playing || this.drag) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  // ---------- Tastatur ----------

  private onKey(e: KeyboardEvent): void {
    if (!this.active || !this.rec || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, select, textarea')) return;
    switch (e.key) {
      case ' ':
        // ein Knopf mit Fokus reagiert selbst auf die Leertaste
        if (t?.closest('button, summary, a')) return;
        e.preventDefault();
        this.togglePlay();
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        e.preventDefault();
        this.seekBy((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 1));
        break;
      case 'a':
      case 'A':
        e.preventDefault();
        this.setStart(this.position);
        break;
      case 'e':
      case 'E':
        e.preventDefault();
        this.setEnd(this.position);
        break;
    }
  }

  // ---------- Zeichnen ----------

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(this.wave.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.wave.clientHeight * dpr));
    if (this.canvas.width === w && this.canvas.height === h && this.layer.width === w) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.drawLayer();
    this.render();
  }

  /** Wellenform, Ausschnitt und Zeitachse auf die Zwischenebene zeichnen. */
  private drawLayer(): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.layer.width = w;
    this.layer.height = h;
    const g = this.layer.getContext('2d');
    if (!g) return;
    const dpr = window.devicePixelRatio || 1;
    g.fillStyle = '#0b0d13';
    g.fillRect(0, 0, w, h);
    if (!this.peaks || !this.duration) return;
    const axis = Math.round(18 * dpr);
    const x0 = Math.round((this.sel.start / this.duration) * w);
    const x1 = Math.round((this.sel.end / this.duration) * w);
    g.fillStyle = '#18213a';
    g.fillRect(x0, 0, x1 - x0, h - axis);
    const mid = (h - axis) / 2;
    const amp = ((h - axis) / 2) * (0.92 / this.level);
    const cols = peakColumns(this.peaks, w);
    for (let x = 0; x < w; x++) {
      const top = mid - cols.max[x]! * amp;
      const bottom = mid - cols.min[x]! * amp;
      g.fillStyle = x >= x0 && x < x1 ? '#6ea8ff' : '#3a4256';
      g.fillRect(x, top, 1, Math.max(1, bottom - top));
    }
    // Zeitachse
    g.fillStyle = '#11131a';
    g.fillRect(0, h - axis, w, axis);
    const step = TICK_STEPS.find((s) => (s / this.duration) * w >= 72 * dpr) ?? TICK_STEPS[TICK_STEPS.length - 1]!;
    g.font = `${Math.round(11 * dpr)}px system-ui, sans-serif`;
    g.textBaseline = 'middle';
    for (let t = 0; t <= this.duration; t += step) {
      const x = Math.round((t / this.duration) * w);
      g.fillStyle = '#2a2f3d';
      g.fillRect(x, h - axis, Math.max(1, Math.round(dpr)), Math.round(4 * dpr));
      g.fillStyle = '#8b93a7';
      if (x < w - 30 * dpr) g.fillText(formatTime(t, 0), x + 3 * dpr, h - axis / 2 + dpr);
    }
  }

  /** Zwischenebene + Abspielkopf auf die sichtbare Fläche; Zeitanzeige aktualisieren. */
  private render(): void {
    const g = this.canvas.getContext('2d');
    if (!g) return;
    g.drawImage(this.layer, 0, 0);
    if (!this.duration) return;
    const dpr = window.devicePixelRatio || 1;
    const pos = this.position;
    const x = Math.round((pos / this.duration) * this.canvas.width);
    g.fillStyle = '#ffffff';
    g.fillRect(x - Math.round(dpr), 0, Math.max(2, Math.round(2 * dpr)), this.canvas.height - Math.round(18 * dpr));
    $('pl-pos').textContent = formatTime(pos);
  }
}
