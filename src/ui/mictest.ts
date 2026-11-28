/** Mikrofon-Test: zeigt live den gespielten Ton (aus dem Setup-Test übernommen). */
import { PitchDetector } from 'pitchy';
import { MicrophoneError, openMicrophone, rms, toDbfs, type MicInput } from '../audio/microphone';
import { centsFromNearest, frequencyToMidi, midiToAbcPitch, midiToGerman } from '../music/notes';

export function mountMicTest(root: HTMLElement): void {
  root.innerHTML = `
    <div class="note-card small-card">
      <div class="note-big" data-k="note">–</div>
      <div class="note-meta"><span data-k="abc">–</span><span data-k="freq">–</span><span data-k="cents">–</span></div>
      <div class="meter"><div class="meter-fill" data-k="meter"></div></div>
    </div>
    <button type="button" class="secondary" data-k="btn">Mikrofon starten</button>
    <p class="error" data-k="err" hidden></p>`;
  const q = (k: string) => root.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
  let mic: MicInput | null = null;
  let raf = 0;
  const stop = async () => {
    cancelAnimationFrame(raf);
    await mic?.stop();
    mic = null;
    q('btn').textContent = 'Mikrofon starten';
  };
  q('btn').addEventListener('click', async () => {
    if (mic) return stop();
    try {
      mic = await openMicrophone(2048);
      q('btn').textContent = 'Mikrofon stoppen';
      q('err').hidden = true;
      const det = PitchDetector.forFloat32Array(mic.analyser.fftSize);
      const buf = new Float32Array(det.inputLength);
      const tick = () => {
        if (!mic) return;
        mic.analyser.getFloatTimeDomainData(buf);
        const db = toDbfs(rms(buf));
        q('meter').style.transform = `scaleX(${Math.min(1, Math.max(0, (db + 80) / 80))})`;
        const [hz, clarity] = det.findPitch(buf, mic.context.sampleRate);
        if (db > -55 && clarity > 0.9 && hz > 50 && hz < 2100) {
          const m = frequencyToMidi(hz);
          q('note').textContent = midiToGerman(Math.round(m));
          q('abc').textContent = `ABC ${midiToAbcPitch(Math.round(m))}`;
          q('freq').textContent = `${hz.toFixed(1)} Hz`;
          const c = centsFromNearest(m);
          q('cents').textContent = `${c >= 0 ? '+' : ''}${c.toFixed(0)} ct`;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch (e) {
      q('err').hidden = false;
      q('err').textContent = e instanceof MicrophoneError ? e.message : String(e);
    }
  });
  root.closest('details')?.addEventListener('toggle', (e) => {
    if (!(e.target as HTMLDetailsElement).open) void stop();
  });
}
