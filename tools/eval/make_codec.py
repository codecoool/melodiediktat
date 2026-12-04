"""Testmenge mit Audio-Kompression bauen: jede WAV einer Menge als AAC (M4A) kodieren und wieder dekodieren.

  python3 tools/eval/make_codec.py <quell-ordner> <ziel-ordner> [--bitrate 128k] [--rate 48000] [--channels 2]

Danach misst `npm run eval -- <ziel-menge>`, ob die Kompression die Erkennung verändert.
Dekodiert wird mit ffmpeg auf 22050 Hz Mono, so wie die App Dateien mit decodeAudioData liest.
Die M4A-Dateien bleiben im Zielordner liegen (z. B. für den Ende-zu-Ende-Test). Echte Aufnahmen
und daraus erzeugte Dateien nie ins Repo!
"""
import argparse
import os
import shutil
import subprocess


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('dst')
    ap.add_argument('--bitrate', default='128k')
    ap.add_argument('--rate', default='48000')
    ap.add_argument('--channels', default='2')
    a = ap.parse_args()
    os.makedirs(a.dst, exist_ok=True)
    for f in sorted(os.listdir(a.src)):
        if not f.endswith('.json'):
            continue
        cid = f[:-5]
        wav = os.path.join(a.src, cid + '.wav')
        m4a = os.path.join(a.dst, cid + '.m4a')
        run = lambda *args: subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *args], check=True)
        run('-i', wav, '-ar', a.rate, '-ac', a.channels, '-c:a', 'aac', '-b:a', a.bitrate, m4a)
        run('-i', m4a, '-ar', '22050', '-ac', '1', '-c:a', 'pcm_f32le', os.path.join(a.dst, cid + '.wav'))
        shutil.copy(os.path.join(a.src, f), os.path.join(a.dst, f))
        print(cid, os.path.getsize(m4a) // 1024, 'KB')


if __name__ == '__main__':
    main()
