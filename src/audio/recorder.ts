/**
 * Aufnahme über das Mikrofon als PCM (Mono). Wenn möglich direkt mit 22050 Hz
 * (der Browser rechnet um), sonst mit der Geräte-Abtastrate.
 * Hält den Bildschirm wach (Screen Wake Lock), damit Android die Aufnahme nicht unterbricht.
 */
import { MicrophoneError } from './microphone';

export interface Recording {
  samples: Float32Array;
  sampleRate: number;
}

export class Recorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private chunks: Float32Array[] = [];
  private length = 0;
  private wakeLock: WakeLockSentinel | null = null;
  private onVisibility = () => {
    if (document.visibilityState === 'visible' && this.ctx) void this.requestWakeLock();
  };

  get seconds(): number {
    return this.ctx ? this.length / this.ctx.sampleRate : 0;
  }

  async start(): Promise<void> {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      throw new MicrophoneError('Mikrofon geht nur über HTTPS in einem aktuellen Browser.');
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError') throw new MicrophoneError('Mikrofonzugriff wurde verweigert. Bitte in den Website-Einstellungen erlauben.');
      throw new MicrophoneError(`Mikrofon konnte nicht geöffnet werden: ${String(err)}`);
    }
    try {
      this.ctx = new AudioContext({ sampleRate: 22050 });
    } catch {
      this.ctx = new AudioContext();
    }
    await this.ctx.resume();
    await this.ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}recorder-worklet.js`);
    let source: MediaStreamAudioSourceNode;
    try {
      source = this.ctx.createMediaStreamSource(this.stream);
    } catch {
      // manche Browser erlauben keine abweichende Abtastrate: Gerätetakt verwenden
      await this.ctx.close();
      this.ctx = new AudioContext();
      await this.ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}recorder-worklet.js`);
      source = this.ctx.createMediaStreamSource(this.stream);
    }
    this.node = new AudioWorkletNode(this.ctx, 'recorder-processor', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1 });
    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      this.chunks.push(e.data);
      this.length += e.data.length;
    };
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    source.connect(this.node);
    source.connect(this.analyser);
    this.chunks = [];
    this.length = 0;
    await this.requestWakeLock();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  /** Aktueller Pegel in dBFS (für die Anzeige). */
  level(): number {
    if (!this.analyser) return -100;
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    let s = 0;
    for (const v of buf) s += v * v;
    const rms = Math.sqrt(s / buf.length);
    return rms > 0 ? Math.max(-100, 20 * Math.log10(rms)) : -100;
  }

  async stop(): Promise<Recording> {
    const ctx = this.ctx;
    if (!ctx) throw new Error('Keine Aufnahme aktiv');
    this.node?.port.postMessage('flush');
    await new Promise((r) => setTimeout(r, 120));
    this.node?.disconnect();
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    await this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
    const samples = new Float32Array(this.length);
    let off = 0;
    for (const c of this.chunks) {
      samples.set(c, off);
      off += c.length;
    }
    const sampleRate = ctx.sampleRate;
    await ctx.close();
    this.ctx = null;
    this.chunks = [];
    return { samples, sampleRate };
  }

  private async requestWakeLock(): Promise<void> {
    try {
      this.wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
    } catch {
      this.wakeLock = null; // nicht unterstützt oder abgelehnt: Aufnahme läuft trotzdem
    }
  }
}

/** Audiodatei (beliebiges Format, das der Browser kennt) dekodieren und zu Mono mischen. */
export async function decodeFile(file: File): Promise<Recording> {
  const data = await file.arrayBuffer();
  // direkt mit Analyse-Abtastrate dekodieren (spart das Umrechnen)
  let ctx: AudioContext;
  try {
    ctx = new AudioContext({ sampleRate: 22050 });
  } catch {
    ctx = new AudioContext();
  }
  try {
    const buf = await ctx.decodeAudioData(data);
    const n = buf.length;
    const out = new Float32Array(n);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const ch = buf.getChannelData(c);
      for (let i = 0; i < n; i++) out[i]! += ch[i]! / buf.numberOfChannels;
    }
    return { samples: out, sampleRate: buf.sampleRate };
  } finally {
    await ctx.close();
  }
}
