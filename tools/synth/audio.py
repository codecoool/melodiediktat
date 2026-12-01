"""Klangerzeugung für Testdiktate: Klavier (FluidSynth), Sprache (espeak-ng/MBROLA),
Summen (Stimm-Synthese), Raumhall, Geräusche, Handy-Mikrofon."""
import os
import subprocess
import tempfile
import numpy as np
from scipy import signal
import pretty_midi

SR = 22050
SOUNDFONTS = [
    ('FluidR3', '/usr/share/sounds/sf2/FluidR3_GM.sf2'),
    ('TimGM6mb', '/usr/share/sounds/sf2/TimGM6mb.sf2'),
    ('MuseScore', '/usr/share/sounds/sf3/MuseScore_General_Lite.sf3'),
]


def read_wav(path):
    import wave
    with wave.open(path, 'rb') as w:
        n, ch, sw, sr = w.getnframes(), w.getnchannels(), w.getsampwidth(), w.getframerate()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype=np.int16 if sw == 2 else np.int32).astype(np.float64)
    x /= 32768.0 if sw == 2 else 2147483648.0
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    if sr != SR:
        x = signal.resample_poly(x, SR, sr)
    return x


def write_wav(path, x):
    import wave
    y = np.clip(x, -1, 1)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((y * 32767).astype(np.int16).tobytes())


def render_piano(events, soundfont, total_sec):
    """events: Liste (start, ende, midi, velocity). Gibt Mono-Signal mit SR zurück."""
    pm = pretty_midi.PrettyMIDI(initial_tempo=120)
    inst = pretty_midi.Instrument(program=0)
    for (s, e, m, v) in events:
        inst.notes.append(pretty_midi.Note(velocity=int(v), pitch=int(m), start=float(s), end=float(e)))
    pm.instruments.append(inst)
    with tempfile.TemporaryDirectory() as d:
        mid, wav = os.path.join(d, 'p.mid'), os.path.join(d, 'p.wav')
        pm.write(mid)
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR),
                        '-F', wav, soundfont, mid], check=True, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL)
        x = read_wav(wav)
    out = np.zeros(int(total_sec * SR))
    n = min(len(out), len(x))
    out[:n] = x[:n]
    return out


SENTENCES = [
    'So, hört bitte gut zu.', 'Ich spiele euch das Diktat jetzt einmal ganz vor.',
    'Jetzt kommt der erste Takt.', 'Noch einmal.', 'Und jetzt Takt eins und zwei.',
    'Habt ihr das?', 'Achtet auf den Rhythmus.', 'Jetzt der dritte Takt.',
    'Zum Schluss spiele ich noch einmal alles.', 'Seid bitte leise.', 'Das war es.',
    'Ich gebe euch zuerst den Anfangston.', 'Schreibt mit, was ihr hört.', 'Gleich geht es weiter.',
    'Wer ist noch nicht fertig?', 'Takt zwei und drei.', 'Und der letzte Takt.', 'Okay, weiter.',
    'Konzentriert euch.', 'Hier kommt die Kadenz.', 'Passt auf die Pausen auf.',
]
VOICES = ['mb-de2', 'mb-de6', 'de']


def speech(rng, text=None):
    text = text or rng.choice(SENTENCES)
    voice = rng.choice(VOICES)
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, 's.wav')
        subprocess.run(['espeak-ng', '-v', voice, '-s', str(rng.randint(130, 175)), '-p',
                        str(rng.randint(25, 75)), text, '-w', wav], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        x = read_wav(wav)
    return x / (np.max(np.abs(x)) + 1e-9)


def hum(rng, midis, female):
    """Summen (geschlossener Mund) einer Tonfolge: weicher Einsatz, Vibrato, Gleiten."""
    parts, prev_f = [], None
    for m in midis:
        dur = rng.uniform(0.5, 0.95)
        n = int(dur * SR)
        t = np.arange(n) / SR
        f_target = 440 * 2 ** ((m - 69) / 12)
        f0 = np.full(n, f_target)
        if prev_f is not None:  # Gleiten zum neuen Ton
            g = min(n, int(rng.uniform(0.04, 0.09) * SR))
            f0[:g] = np.geomspace(prev_f, f_target, g)
        vib = 1 + rng.uniform(0.008, 0.02) * np.sin(2 * np.pi * rng.uniform(4.8, 6.2) * t) * np.minimum(1, t / 0.25)
        drift = np.cumsum(rng.normal(0, 0.0004, n))
        f = f0 * vib * np.exp(drift - drift.mean())
        phase = 2 * np.pi * np.cumsum(f) / SR
        # Stimmquelle: Obertöne mit -12 dB/Oktave
        src = sum((1 / k ** 2) * np.sin(k * phase) for k in range(1, 16))
        env = np.minimum(1, t / rng.uniform(0.08, 0.16)) * np.minimum(1, (dur - t) / 0.08)
        env *= 1 + 0.05 * np.sin(2 * np.pi * rng.uniform(3, 5) * t)
        parts.append(src * env)
        prev_f = f_target
    x = np.concatenate(parts)
    # Nasal-Formanten "mmm": starker tiefer Formant, Nullstelle um 1 kHz
    b, a = signal.iirpeak(250 if female else 220, 2.5, SR)
    y = signal.lfilter(b, a, x) * 3 + 0.3 * x
    b2, a2 = signal.iirnotch(1000, 1.5, SR)
    y = signal.lfilter(b2, a2, y)
    b3, a3 = signal.butter(2, 3000, 'low', fs=SR)
    y = signal.lfilter(b3, a3, y)
    y += rng.normal(0, 0.002, len(y))  # Atem
    return y / (np.max(np.abs(y)) + 1e-9)


def room_ir(rng, rt60, drr_db):
    n = int(rt60 * 1.2 * SR)
    t = np.arange(n) / SR
    tail = rng.normal(0, 1, n) * np.exp(-t * 6.9 / rt60)
    b, a = signal.butter(1, rng.uniform(3000, 7000), 'low', fs=SR)
    tail = signal.lfilter(b, a, tail)
    tail[: int(0.004 * SR)] = 0
    ir = tail / np.sqrt(np.sum(tail ** 2) + 1e-12) * 10 ** (-drr_db / 20)
    ir[0] += 1.0
    for _ in range(int(rng.integers(3, 8))):  # frühe Reflexionen
        k = int(rng.uniform(0.003, 0.03) * SR)
        ir[k] += rng.uniform(0.15, 0.5) * rng.choice([1, -1])
    return ir


def pink_noise(rng, n):
    white = rng.normal(0, 1, n)
    b = [0.049922035, -0.095993537, 0.050612699, -0.004408786]
    a = [1, -2.494956002, 2.017265875, -0.522189400]
    p = signal.lfilter(b, a, white)
    return p / (np.std(p) + 1e-12)


def speaker(rng, x):
    """Kleiner Lautsprecher (Handy/Laptop): kaum Tiefen, starke Resonanz um 1 kHz, wenig Höhen.
    Nachgebildet nach Marlos Aufnahmen (Langzeitspektrum: Maximum bei 0,8–1,2 kHz, 300–500 Hz
    rund 20 dB leiser)."""
    b, a = signal.butter(int(rng.integers(3, 6)), rng.uniform(350, 700), 'high', fs=SR)
    y = signal.lfilter(b, a, x)
    for _ in range(2):
        f0 = rng.uniform(750, 1300)
        b, a = signal.iirpeak(f0, rng.uniform(1.5, 3.0), SR)
        y = y + signal.lfilter(b, a, y) * 10 ** (rng.uniform(12, 22) / 20)
    b, a = signal.butter(2, rng.uniform(2500, 4500), 'low', fs=SR)
    return signal.lfilter(b, a, y)


def transient(py_rng, quiet=False):
    rng = np.random.default_rng(py_rng.randint(0, 2 ** 31))
    kinds = ['stift', 'stift', 'stuhl', 'papier', 'kleidung'] if quiet else ['papier', 'stuhl', 'husten']
    kind = py_rng.choice(kinds)
    if kind == 'stift':  # Kugelschreiber-Klicken: zwei sehr kurze, helle Klicks
        n = int(0.06 * SR)
        x = np.zeros(n)
        for k in (0, int(rng.uniform(0.015, 0.04) * SR)):
            m = int(0.003 * SR)
            x[k:k + m] += rng.normal(0, 1, m) * np.exp(-np.arange(m) / (0.0007 * SR))
        b, a = signal.butter(2, [1500, 7000], 'band', fs=SR)
        return signal.lfilter(b, a, x) * rng.uniform(0.3, 1.0)
    if kind == 'kleidung':
        n = int(rng.uniform(0.3, 0.8) * SR)
        x = rng.normal(0, 1, n) * np.hanning(n)
        b, a = signal.butter(2, [400, 4000], 'band', fs=SR)
        return signal.lfilter(b, a, x) * 0.15
    if kind == 'papier':
        n = int(rng.uniform(0.2, 0.6) * SR)
        x = rng.normal(0, 1, n) * np.hanning(n)
        b, a = signal.butter(2, [1500, 8000], 'band', fs=SR)
        return signal.lfilter(b, a, x) * 0.3
    if kind == 'stuhl':
        n = int(0.15 * SR)
        t = np.arange(n) / SR
        x = np.sin(2 * np.pi * rng.uniform(70, 140) * t) * np.exp(-t * 30)
        return x * 0.8
    n = int(rng.uniform(0.25, 0.45) * SR)
    x = rng.normal(0, 1, n) * np.exp(-np.arange(n) / SR * 12)
    b, a = signal.butter(2, [300, 3000], 'band', fs=SR)
    return signal.lfilter(b, a, x) * 0.6


def phone_mic(rng, x):
    b, a = signal.butter(2, rng.uniform(80, 140), 'high', fs=SR)
    y = signal.lfilter(b, a, x)
    b, a = signal.butter(2, rng.uniform(7500, 10000), 'low', fs=SR)
    return signal.lfilter(b, a, y)
