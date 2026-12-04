/**
 * Wiedergabe einer geladenen Datei über Web Audio. Abgespielt werden genau die dekodierten
 * Samples, die auch ausgewertet werden (kein zweiter Dekoder wie bei einem <audio>-Element),
 * damit die Zeitleiste exakt zum Ausschnitt passt.
 */
export class FilePlayer {
  private ctx: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private src: AudioBufferSourceNode | null = null;
  /** ctx.currentTime beim Start der laufenden Wiedergabe */
  private startedAt = 0;
  /** Position (s) beim Start bzw. beim Anhalten */
  private offset = 0;
  /** Ende der laufenden Wiedergabe (s), z. B. Ende des Ausschnitts */
  private until = 0;
  /** wird aufgerufen, wenn die Wiedergabe von selbst endet oder angehalten wird */
  onStop: (() => void) | null = null;

  constructor(
    private readonly samples: Float32Array,
    private readonly sampleRate: number,
  ) {}

  get duration(): number {
    return this.samples.length / this.sampleRate;
  }

  get playing(): boolean {
    return this.src !== null;
  }

  /** Aktuelle Position in Sekunden. */
  get position(): number {
    if (!this.src || !this.ctx) return this.offset;
    return Math.min(this.until, this.offset + Math.max(0, this.ctx.currentTime - this.startedAt));
  }

  /** Spielt ab `from` bis `until` (Standard: bis zum Dateiende). */
  play(from = this.position, until = this.duration): void {
    this.halt();
    const end = Math.min(Math.max(0, until), this.duration);
    let start = Math.min(Math.max(0, from), this.duration);
    // am Ende angekommen: von vorn beginnen
    if (end - start < 0.05) start = 0;
    this.ctx ??= new AudioContext({ latencyHint: 'interactive' });
    void this.ctx.resume();
    if (!this.buffer) {
      // Kopie für Web Audio (die Samples selbst bleiben für die Auswertung unverändert)
      this.buffer = this.ctx.createBuffer(1, this.samples.length, this.sampleRate);
      this.buffer.getChannelData(0).set(this.samples);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.ctx.destination);
    src.onended = () => {
      if (this.src !== src) return;
      this.offset = this.until;
      this.src = null;
      this.onStop?.();
    };
    this.offset = start;
    this.until = end;
    this.startedAt = this.ctx.currentTime;
    src.start(0, start, Math.max(0, end - start));
    this.src = src;
  }

  pause(): void {
    if (!this.src) return;
    this.offset = this.position;
    this.halt();
    this.onStop?.();
  }

  /**
   * Springt zu `t`. Läuft die Wiedergabe, geht sie dort weiter: bis zum bisherigen Ende (z. B.
   * des Ausschnitts), wenn `t` davor liegt, sonst bis zum Dateiende.
   */
  seek(t: number): void {
    const pos = Math.min(Math.max(0, t), this.duration);
    if (this.src) this.play(pos, pos < this.until - 0.05 ? this.until : this.duration);
    else this.offset = pos;
  }

  /** Gibt Audio-Ressourcen frei (danach kann wieder abgespielt werden, der Puffer entsteht neu). */
  dispose(): void {
    this.halt();
    this.buffer = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }

  private halt(): void {
    const s = this.src;
    this.src = null;
    if (!s) return;
    s.onended = null;
    try {
      s.stop();
    } catch {
      /* schon beendet */
    }
    s.disconnect();
  }
}
