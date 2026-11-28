/**
 * Mikrofonzugriff über die Web Audio API.
 *
 * Wichtig für Musik: Echo-Unterdrückung, Rauschunterdrückung und automatische
 * Verstärkung abschalten. Diese Filter sind für Sprache gebaut und verfälschen
 * Klaviertöne (z. B. werden ausklingende Töne weggeregelt).
 */

export interface MicInput {
  readonly context: AudioContext;
  readonly analyser: AnalyserNode;
  readonly stream: MediaStream;
  stop(): Promise<void>;
}

export class MicrophoneError extends Error {}

export async function openMicrophone(fftSize = 2048): Promise<MicInput> {
  if (!window.isSecureContext) {
    throw new MicrophoneError('Mikrofon geht nur über HTTPS (oder localhost).');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new MicrophoneError('Dieser Browser unterstützt keinen Mikrofonzugriff.');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError') {
      throw new MicrophoneError('Mikrofonzugriff wurde verweigert. In den Website-Einstellungen erlauben.');
    }
    if (name === 'NotFoundError') {
      throw new MicrophoneError('Kein Mikrofon gefunden.');
    }
    throw new MicrophoneError(`Mikrofon konnte nicht geöffnet werden: ${String(err)}`);
  }

  const context = new AudioContext();
  await context.resume();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = fftSize;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser);

  return {
    context,
    analyser,
    stream,
    async stop() {
      for (const track of stream.getTracks()) track.stop();
      source.disconnect();
      await context.close();
    },
  };
}

/** Effektivwert (RMS) eines Signalblocks. */
export function rms(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}

/** Pegel in dBFS (0 = Vollaussteuerung), nach unten bei -100 begrenzt. */
export function toDbfs(rmsValue: number): number {
  return rmsValue > 0 ? Math.max(-100, 20 * Math.log10(rmsValue)) : -100;
}
