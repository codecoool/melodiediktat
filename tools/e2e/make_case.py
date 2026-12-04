"""Testfall für prepare_e2e.py aus einem Diktat der Auswertung bauen (Dateien bleiben lokal, nie ins Repo).

  python3 tools/e2e/make_case.py <set-ordner> <id> <ziel-ordner> [--start 0:28,9 --end 3:43,4]

Erzeugt im Ziel: test.m4a (AAC 128 kbit/s, 48 kHz Stereo), small.m4a (30 s, AAC 64 kbit/s Mono, für Drag & Drop),
alac.m4a (30 s Apple Lossless, muss eine Fehlermeldung ergeben) und case.json (Angaben, Ausschnitt, erwartetes ABC).
Ohne --start/--end: synthetische Diktate sauber um die Melodie, sonst die ganze Datei.
"""
import argparse
import json
import os
import subprocess


def fmt(t):
    z = int(round(max(0.0, t) * 10))  # Zehntelsekunden
    return f'{z // 600}:{(z // 10) % 60:02d},{z % 10}'


ap = argparse.ArgumentParser()
ap.add_argument('setdir')
ap.add_argument('id')
ap.add_argument('dst')
ap.add_argument('--start')
ap.add_argument('--end')
a = ap.parse_args()
truth = json.load(open(os.path.join(a.setdir, a.id + '.json'), encoding='utf-8'))
wav = os.path.join(a.setdir, a.id + '.wav')
os.makedirs(a.dst, exist_ok=True)
ff = lambda *x: subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *x], check=True)
ff('-i', wav, '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '128k', os.path.join(a.dst, 'test.m4a'))
ff('-t', '30', '-i', wav, '-ar', '44100', '-ac', '1', '-c:a', 'aac', '-b:a', '64k', os.path.join(a.dst, 'small.m4a'))
ff('-t', '30', '-i', wav, '-ar', '44100', '-ac', '2', '-c:a', 'alac', os.path.join(a.dst, 'alac.m4a'))
k = truth['settings']['key']
first = next(n for n in truth['melody']['notes'] if not n.get('rest'))
mel = [e for e in truth['info'].get('pianoEvents', []) if e[4].get('type') == 'melodie']
start, end = a.start, a.end
if not start and mel:
    start, end = fmt(min(e[0] for e in mel) - 0.5), fmt(max(e[1] for e in mel) + 0.5)
if not start:
    start, end = '0:00,0', fmt(truth['info']['duration'])
case = {
    'keyId': f"{k['tonic']}{k['alter']}{'M' if k['mode'] == 'major' else 'm'}",
    'startMidi': str(first['midi']),
    'start': start,
    'end': end,
    'abc': ' '.join(l for l in truth['abc'].strip().split('\n') if not (len(l) > 1 and l[1] == ':')),
}
json.dump(case, open(os.path.join(a.dst, 'case.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(case, ensure_ascii=False))
