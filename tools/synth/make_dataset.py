"""Erzeugt synthetische Testdiktate (WAV + JSON mit Lösung) wie in docs/ANFORDERUNGEN.md §3.

Aufruf:  python3 make_dataset.py <set-name> <anzahl> <seed> <ausgabeordner>
Sets: synth-leicht | synth-mittel | synth-schwer | synth-holdout
"""
import json
import math
import os
import random
import sys
from fractions import Fraction as F
import numpy as np
from scipy import signal

import audio
import melody as mel_mod
from music import frac

SR = audio.SR

# Störungen je Set (Werte: Vermutungen über realistische Bedingungen)
PERF = {
    'leicht': dict(bpm=(70, 92), pass_sd=0.03, drift_sd=0.008, onset_sd=0.008, rit=(0, 0.06),
                   art=(0.85, 0.97), repeat_p=0.1, speech_p=0.3, overlap_p=0.0, hum_p=0.0,
                   cadence_p=0.5, arpeggio_p=0.0, startnote_p=0.2, final_full_p=0.4,
                   noise_db=(-62, -52), rt60=(0.25, 0.5), drr=(8, 14), transient_p=0.0),
    'mittel': dict(bpm=(68, 100), pass_sd=0.05, drift_sd=0.014, onset_sd=0.015, rit=(0, 0.12),
                   art=(0.75, 0.98), repeat_p=0.25, speech_p=0.5, overlap_p=0.1, hum_p=0.2,
                   cadence_p=0.6, arpeggio_p=0.1, startnote_p=0.3, final_full_p=0.5,
                   noise_db=(-56, -44), rt60=(0.3, 0.8), drr=(4, 12), transient_p=0.2),
    'schwer': dict(bpm=(60, 110), pass_sd=0.07, drift_sd=0.02, onset_sd=0.025, rit=(0.05, 0.2),
                   art=(0.6, 1.03), repeat_p=0.35, speech_p=0.7, overlap_p=0.25, hum_p=0.4,
                   cadence_p=0.7, arpeggio_p=0.2, startnote_p=0.4, final_full_p=0.6,
                   noise_db=(-50, -38), rt60=(0.4, 1.1), drr=(2, 9), transient_p=0.4),
    # Profil wie Marlos Probediktate (1.12.2026): Wiedergabe meist über einen Lautsprecher
    # (starke Betonung um 1 kHz, kaum Tiefen), Ansage vor jedem Durchgang, leise Geräusche im Raum
    # (Stift, Stuhl) auch während der Durchgänge, Pegel ±15 dB
    'profil': dict(bpm=(52, 88), pass_sd=0.05, drift_sd=0.012, onset_sd=0.012, rit=(0, 0.1),
                   art=(0.75, 0.98), repeat_p=0.0, speech_p=0.85, overlap_p=0.05, hum_p=0.0,
                   cadence_p=0.4, arpeggio_p=0.0, startnote_p=0.2, final_full_p=1.0,
                   noise_db=(-62, -46), rt60=(0.3, 0.8), drr=(4, 12), transient_p=0.6,
                   speaker_p=0.75, click_in_pass=(0, 3)),
}


def bar_start(mel, b):
    """Position (Viertelschläge) des Taktbeginns von Takt b (1-basiert)."""
    bar_len = F(mel['meter'][0] * 4, mel['meter'][1])
    return (b - 1) * bar_len


def fragment(mel, a, b):
    """Töne für Takt a..b, wie eine Lehrkraft sie spielen würde. -> (start, ende, [(pos, dauer, midi)])"""
    bar_len = F(mel['meter'][0] * 4, mel['meter'][1])
    p0 = bar_start(mel, a) - (mel['pickup'] if a == 1 else 0)
    p1 = bar_start(mel, b) + bar_len
    if b == mel['bars'] and mel['pickup']:
        p1 -= mel['pickup']
    out = []
    for idx, n in enumerate(mel['notes']):
        s, e = n['start'], n['start'] + n['dur']
        if n['rest'] or e <= p0 or s >= p1:
            continue
        restrike = s < p0
        if restrike:  # übergebundener Ton aus dem Vortakt: neu anschlagen
            s = p0
        out.append((s - p0, min(e, p1) - s, n['midi'], idx, restrike))
    return p0, p1, out


class Timeline:
    def __init__(self):
        self.piano = []      # (start, ende, midi, velocity)
        self.tags = []       # je Klavierton: was er ist (Melodie, Kadenz, ...)
        self.voice = []      # (start, signal, gain_db)
        self.other = []      # (start, signal)
        self.segments = []   # Beschreibung für die Lösung
        self.t = 0.0


def play_pass(rng, tl, mel, a, b, bpm, P, kind, rit_on):
    p0, p1, notes = fragment(mel, a, b)
    length = float(p1 - p0)
    tau0 = 60.0 / bpm
    n_beats = int(math.ceil(length)) + 1
    w, taus = 0.0, []
    for _ in range(n_beats):
        w = max(-0.08, min(0.08, w + rng.gauss(0, P['drift_sd'])))
        taus.append(tau0 * math.exp(w))
    bar_len = float(F(mel['meter'][0] * 4, mel['meter'][1]))
    if rit_on:
        rit = rng.uniform(*P['rit'])
        for k in range(n_beats):
            x = (k - (length - bar_len)) / bar_len
            if x > 0:
                taus[k] *= 1 + rit * min(1.0, x)

    def T(p):
        k = int(math.floor(p))
        return sum(taus[:k]) + (p - k) * taus[min(k, n_beats - 1)]

    # Artikulation: Lücke vor dem nächsten Ton in Sekunden (lange Töne werden gehalten),
    # manchmal legato mit leichter Überlappung
    legato = rng.random() < 0.3
    detach = rng.uniform(0.03, 0.15 if P['art'][0] > 0.7 else 0.3)
    v0 = rng.uniform(60, 92)
    t0 = tl.t
    last_end = t0
    pass_no = len([g for g in tl.segments if g['type'] in ('komplett', 'takt', 'takte')])
    for i, (pos, dur, midi, idx, restrike) in enumerate(notes):
        pos, dur = float(pos), float(dur)
        on = t0 + T(pos) + (rng.gauss(0, P['onset_sd']) if i else 0.0)
        dur_sec = T(pos + dur) - T(pos)
        if legato:
            off = on + dur_sec + rng.uniform(0.0, 0.05)
        else:
            off = on + max(0.45 * dur_sec, dur_sec - detach * rng.uniform(0.7, 1.3))
        abs_pos = float(p0) + pos
        accent = 8 if abs(abs_pos % bar_len) < 1e-6 else (4 if abs(abs_pos % 2) < 1e-6 else 0)
        vel = max(30, min(115, v0 + accent + rng.gauss(0, 5)))
        tl.piano.append((on, max(on + 0.05, off), midi, vel))
        tl.tags.append({'type': 'melodie', 'pass': pass_no, 'note': idx, 'restrike': restrike})
        last_end = max(last_end, off)
    end = t0 + T(length)
    tl.segments.append({'type': kind, 'bars': [a, b], 't0': round(t0, 3), 't1': round(end, 3),
                        'bpm': round(bpm, 1)})
    tl.t = max(end, last_end)


def triad_pcs(mel, degree, seventh=False):
    key = mel['key']
    pcs = []
    for d in ([0, 2, 4, 6] if seventh else [0, 2, 4]):
        deg = (degree + d) % 7
        pc = (key.tonic_pc + key.scale[deg]) % 12
        if key.mode == 'minor' and deg == 6 and degree == 4:
            pc = (pc + 1) % 12  # Dur-Dominante in Moll
        pcs.append(pc)
    return pcs


def cadence(rng, tl, mel, P):
    seq = [(0, False), (3, False), (4, rng.random() < 0.5), (0, False)]
    if rng.random() < 0.3:
        seq = [(0, False)]
    for deg, sev in seq:
        pcs = triad_pcs(mel, deg, sev)
        bass = 43 + (pcs[0] - 43) % 12
        upper = sorted(60 + (pc - 60) % 12 for pc in pcs[1:] + [pcs[0]])
        dur = rng.uniform(0.7, 1.4)
        v = rng.uniform(55, 85)
        for m in [bass] + upper:
            tl.piano.append((tl.t + rng.uniform(0, 0.012), tl.t + dur, m, v))
            tl.tags.append({'type': 'kadenz'})
        tl.t += dur + rng.uniform(0.02, 0.15)
    tl.segments.append({'type': 'kadenz', 't1': round(tl.t, 3)})


def arpeggio(rng, tl, mel):
    pcs = triad_pcs(mel, 0)
    root = 55 + (pcs[0] - 55) % 12
    seq = [root, root + (pcs[1] - pcs[0]) % 12, root + (pcs[2] - pcs[0]) % 12, root + 12]
    step = rng.uniform(0.35, 0.6)
    for m in seq:
        tl.piano.append((tl.t, tl.t + step * 0.9, m, rng.uniform(55, 80)))
        tl.tags.append({'type': 'dreiklang'})
        tl.t += step
    tl.segments.append({'type': 'dreiklang', 't1': round(tl.t, 3)})


def pause(rng, tl, P, lo=2.0, hi=6.0, speech_p=None):
    sp = P['speech_p'] if speech_p is None else speech_p
    d = rng.uniform(lo, hi)
    if rng.random() < sp:
        s = audio.speech(rng)
        start = tl.t + rng.uniform(0.3, 0.8)
        tl.voice.append((start, s, rng.uniform(-6, 3)))
        tl.segments.append({'type': 'sprache', 't0': round(start, 3), 't1': round(start + len(s) / SR, 3)})
        d = max(d, start - tl.t + len(s) / SR + rng.uniform(0.4, 1.2))
    elif rng.random() < P['transient_p']:
        tl.other.append((tl.t + rng.uniform(0.2, max(0.3, d - 0.5)), audio.transient(rng)))
    tl.t += d


def make_case(seed, set_name):
    rng = random.Random(seed)
    nrng = np.random.default_rng(seed)
    level = set_name.split('-')[1] if set_name != 'synth-holdout' else rng.choice(mel_mod.LEVELS)
    P = PERF[level]
    mel = mel_mod.generate(rng, level)
    tl = Timeline()
    tl.t = rng.uniform(0.4, 1.5)
    bpm = rng.uniform(*P['bpm'])
    K = mel['bars']

    if rng.random() < P['speech_p']:
        pause(rng, tl, P, 0.5, 1.5, speech_p=1.0)
    if rng.random() < P['cadence_p']:
        cadence(rng, tl, mel, P)
        pause(rng, tl, P, 0.8, 2.5, speech_p=0.2)
    if rng.random() < P['arpeggio_p']:
        arpeggio(rng, tl, mel)
        pause(rng, tl, P, 0.8, 2.0, speech_p=0.1)
    if rng.random() < P['startnote_p']:
        m = next(n['midi'] for n in mel['notes'] if not n['rest'])
        tl.piano.append((tl.t, tl.t + rng.uniform(1.0, 2.0), m, rng.uniform(60, 85)))
        tl.tags.append({'type': 'anfangston'})
        tl.segments.append({'type': 'anfangston', 't0': round(tl.t, 3)})
        tl.t += 2.0
        pause(rng, tl, P, 1.0, 2.5)

    plan = [('komplett', 1, K)]
    if level == 'profil':
        # Reihenfolge wie bei Marlo: T1–4, 1, 1, 1–2, 2, 2–3, 3, 3–4, 4, 4, T1–4 (mit Varianten)
        for k in range(1, K + 1):
            if k > 1:
                plan.append(('takte', k - 1, k))
            reps = 2 if k in (1, K) else (2 if rng.random() < 0.15 else 1)
            plan += [('takt', k, k)] * reps
    else:
        for k in range(1, K + 1):
            reps = 1 + (1 if rng.random() < P['repeat_p'] else 0)
            plan += [('takt', k, k)] * reps
            if k < K:
                plan.append(('takte', k, k + 1))
    if rng.random() < P['final_full_p']:
        plan.append(('komplett', 1, K))

    overlaps = []
    for i, (kind, a, b) in enumerate(plan):
        pass_bpm = bpm * math.exp(rng.gauss(0, P['pass_sd'])) * (rng.uniform(0.9, 1.0) if kind != 'komplett' else 1)
        t_before = tl.t
        play_pass(rng, tl, mel, a, b, pass_bpm, P, kind, rit_on=(kind == 'komplett' or rng.random() < 0.3))
        # Geräusche während des Durchgangs (Stift, Stuhl, Kleidung)
        if 'click_in_pass' in P:
            for _ in range(rng.randint(*P['click_in_pass'])):
                tl.other.append((rng.uniform(t_before, tl.t), audio.transient(rng, quiet=True)))
                tl.segments.append({'type': 'geraeusch', 't0': round(tl.other[-1][0], 3)})
        if rng.random() < P['overlap_p']:
            s = audio.speech(rng)
            overlaps.append((rng.uniform(t_before, tl.t), s))
        if i < len(plan) - 1:
            pause(rng, tl, P)

    if rng.random() < P['hum_p']:
        pause(rng, tl, P, 1.0, 2.5, speech_p=0.3)
        female = rng.random() < 0.5
        base = (57 if female else 45)
        tonic = base + (mel['key'].tonic_pc - base) % 12
        seq = [tonic, tonic + mel['key'].scale[3], tonic + mel['key'].scale[4] - 12 * (rng.random() < 0.5), tonic] \
            if rng.random() < 0.5 else [tonic, tonic + mel['key'].scale[2], tonic + 7, tonic + mel['key'].scale[2], tonic]
        h = audio.hum(nrng, seq, female)
        tl.voice.append((tl.t, h, rng.uniform(-8, 0)))
        tl.segments.append({'type': 'summen', 't0': round(tl.t, 3), 't1': round(tl.t + len(h) / SR, 3)})
        tl.t += len(h) / SR
    if rng.random() < P['speech_p'] * 0.5:
        pause(rng, tl, P, 0.8, 1.5, speech_p=1.0)
    tl.t += rng.uniform(1.0, 2.5)

    # --- Mischen ---
    total = tl.t + 1.5
    sf_name, sf = rng.choice(audio.SOUNDFONTS)
    piano = audio.render_piano(tl.piano, sf, total)
    piano /= np.max(np.abs(piano)) + 1e-9
    active = np.abs(piano) > 0.02
    piano_rms = np.sqrt(np.mean(piano[active] ** 2)) if active.any() else 0.1
    voice = np.zeros_like(piano)
    for (start, s, gain_db) in tl.voice:
        k = int(start * SR)
        seg = s[: max(0, len(voice) - k)]
        g = piano_rms / (np.sqrt(np.mean(seg ** 2)) + 1e-9) * 10 ** (gain_db / 20)
        voice[k:k + len(seg)] += seg * g
    for (start, s) in overlaps:
        k = int(start * SR)
        seg = s[: max(0, len(voice) - k)]
        g = piano_rms / (np.sqrt(np.mean(seg ** 2)) + 1e-9) * 10 ** (rng.uniform(-14, -6) / 20)
        voice[k:k + len(seg)] += seg * g
        tl.segments.append({'type': 'sprache-ueberlagert', 't0': round(start, 3)})
    speaker = rng.random() < P.get('speaker_p', 0.0)
    if speaker:
        # Diktat kommt aus einer Aufnahme über einen kleinen Lautsprecher: Klavier und Ansagen
        g = 1.0 / (np.max(np.abs(piano)) + 1e-9)
        piano = audio.speaker(nrng, piano)
        g = 1.0 / (np.max(np.abs(piano)) + 1e-9)
        piano *= g
        voice = audio.speaker(nrng, voice) * g
    rt60 = rng.uniform(*P['rt60'])
    ir_p = audio.room_ir(nrng, rt60, rng.uniform(*P['drr']))
    ir_v = audio.room_ir(nrng, rt60, rng.uniform(*P['drr']) - 2)
    mix = signal.fftconvolve(piano, ir_p)[: len(piano)] + signal.fftconvolve(voice, ir_v)[: len(piano)]
    for (start, s) in tl.other:
        k = int(start * SR)
        seg = s[: max(0, len(mix) - k)]
        mix[k:k + len(seg)] += seg * piano_rms * rng.uniform(0.3, 1.0)
    mix /= np.max(np.abs(mix)) + 1e-9
    noise = audio.pink_noise(nrng, len(mix)) * 10 ** (rng.uniform(*P['noise_db']) / 20)
    if rng.random() < 0.2:
        t = np.arange(len(mix)) / SR
        noise += np.sin(2 * np.pi * 50 * t) * 10 ** (rng.uniform(-60, -48) / 20)
    mix = audio.phone_mic(nrng, mix * 0.5 + noise)
    peak_db = rng.uniform(-26, -4) if level == 'profil' else rng.uniform(-9, -2)
    mix *= 10 ** (peak_db / 20) / (np.max(np.abs(mix)) + 1e-9)
    if level == 'profil':
        mix += nrng.normal(0, 10 ** (-80 / 20), len(mix))  # Grundrauschen des Handys (fester Pegel)

    settings = {'key': mel['key'].to_json(), 'startNote': mel_mod.to_json(mel)['startNote'],
                'meter': list(mel['meter']), 'pickup': frac(mel['pickup'])}
    events = [[round(on, 4), round(off, 4), int(m), round(v), tag] for (on, off, m, v), tag in zip(tl.piano, tl.tags)]
    events.sort(key=lambda e: e[0])
    info = {'soundfont': sf_name, 'rt60': round(rt60, 2), 'level': level, 'bpm': round(bpm, 1), 'speaker': speaker,
            'duration': round(total, 1), 'segments': tl.segments, 'pianoEvents': events}
    return mix, mel, settings, info


def main():
    set_name, count, seed, out_dir = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    os.makedirs(out_dir, exist_ok=True)
    for i in range(count):
        case_id = f'{set_name}-{i + 1:03d}'
        x, mel, settings, info = make_case(seed * 1000 + i, set_name)
        audio.write_wav(os.path.join(out_dir, case_id + '.wav'), x)
        truth = {'id': case_id, 'settings': settings, 'melody': mel_mod.to_json(mel),
                 'abc': mel_mod.to_abc(mel), 'info': info}
        with open(os.path.join(out_dir, case_id + '.json'), 'w') as f:
            json.dump(truth, f, ensure_ascii=False, indent=1)
        print(case_id, info['level'], mel['key'].german_name(), f"{mel['meter'][0]}/{mel['meter'][1]}",
              f"{mel['bars']} Takte", f"{info['duration']} s", info['soundfont'], flush=True)


if __name__ == '__main__':
    main()
