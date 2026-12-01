"""Testmenge „echt“ aus Marlos Probediktaten bauen (Aufnahmen und Lösungen bleiben privat).

  python3 tools/eval/make_echt.py <loesungen.json> <ordner mit diktat-TestN.wav> /home/claude/data/echt

loesungen.json (liegt nur in Marlos Ordner Testdiktate/): je Test Tonart, Anfangston und die
abgeschriebene Lösung als ABC-Teilmenge (L:1/8, Triolen „(3“, Punktierung „>“ bzw. „3/2 /“).
Prüft, dass jeder Takt genau 4 Viertel ergibt.
"""
import json, os, re, shutil, sys, wave
from fractions import Fraction as F

KEYSIG = {'Eb': {'B': -1, 'E': -1, 'A': -1}, 'D': {'F': 1, 'C': 1}, 'Bm': {'F': 1, 'C': 1}, 'Gm': {'B': -1, 'E': -1},
          'Em': {'F': 1}, 'G': {'F': 1}, 'C': {}, 'Am': {}, 'F': {'B': -1}, 'Dm': {'B': -1}, 'A': {'F': 1, 'C': 1, 'G': 1},
          'Bb': {'B': -1, 'E': -1}, 'Cm': {'B': -1, 'E': -1, 'A': -1}, 'F#m': {'F': 1, 'C': 1, 'G': 1}, 'E': {'F': 1, 'C': 1, 'G': 1, 'D': 1}}
PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def parse(abc, K):
    sig = KEYSIG[K]
    notes, t, bar, acc_bar, trip, broken = [], F(0), 0, {}, 0, False
    tok = re.compile(r"\(3|\||\]|>|([_^=]?)([A-Ga-g])([,']*)(\d*)(/?)(\d*)")
    s, pos = abc.replace(' ', ''), 0
    while pos < len(s):
        m = tok.match(s, pos)
        if not m:
            raise ValueError('Nicht lesbar ab: ' + s[pos:])
        pos = m.end()
        g = m.group(0)
        if g == '(3':
            trip = 3
            continue
        if g in ('|', ']'):
            if g == '|':
                bar += 1
                acc_bar = {}
                assert t == bar * 4, f'Takt {bar}: Summe {t - (bar - 1) * 4} statt 4 Viertel'
            continue
        if g == '>':
            d = notes[-1]['durF']
            notes[-1]['durF'] = d * F(3, 2)
            t += d * F(1, 2)
            broken = True
            continue
        accs, letter, octs, num, slash, den = m.groups()
        L = letter.upper()
        octave = (4 if letter.isupper() else 5) + octs.count("'") - octs.count(',')
        if accs:
            alter = {'^': 1, '_': -1, '=': 0}[accs]
            acc_bar[(L, octave)] = alter
        else:
            alter = acc_bar.get((L, octave), sig.get(L, 0))
        n = int(num) if num else 1
        d = F(n, int(den) if den else 2) if slash else F(n)
        dur = d * F(1, 2)
        tup = None
        if trip:
            dur *= F(2, 3)
            trip -= 1
            tup = 3
        if broken:
            dur *= F(1, 2)
            broken = False
        notes.append({'startF': t, 'durF': dur, 'midi': 12 * (octave + 1) + PC[L] + alter,
                      'spelling': {'letter': L, 'alter': alter, 'octave': octave}, 'tuplet': tup})
        t += dur
    assert t == 16, f'Gesamtdauer {t} statt 16 Viertel'
    out = []
    for n in notes:
        e = {'start': [n['startF'].numerator, n['startF'].denominator], 'dur': [n['durF'].numerator, n['durF'].denominator],
             'midi': n['midi'], 'spelling': n['spelling']}
        if n['tuplet']:
            e['tuplet'] = 3
        out.append(e)
    return out


def main():
    sol_path, wav_dir, dst = sys.argv[1], sys.argv[2], sys.argv[3]
    sols = json.load(open(sol_path, encoding='utf-8'))
    os.makedirs(dst, exist_ok=True)
    for name, v in sols.items():
        k = int(name.replace('Test', ''))
        notes = parse(v['abc'], v['tonart'])
        sn = v['anfangston']
        assert notes[0]['spelling']['letter'] == sn['letter'] and notes[0]['spelling']['alter'] == sn['alter'], name
        wav = os.path.join(wav_dir, f'diktat-Test{k}.wav')
        with wave.open(wav) as w:
            dur, sr = w.getnframes() / w.getframerate(), w.getframerate()
        truth = {'id': f'echt-{k}', 'settings': {'key': v['key'], 'startNote': sn, 'meter': [4, 4], 'pickup': [0, 1]},
                 'melody': {'key': v['key'], 'meter': [4, 4], 'pickup': [0, 1], 'bars': 4, 'notes': notes, 'startNote': sn},
                 'abc': f"X:1\nT:Nr. {v['nr']}\nM:4/4\nL:1/8\nK:{v['tonart']}\n{v['abc']}\n",
                 'info': {'level': 'echt', 'nr': v['nr'], 'duration': dur, 'sampleRate': sr, 'pianoEvents': []}}
        json.dump(truth, open(os.path.join(dst, f'echt-{k}.json'), 'w'), ensure_ascii=False)
        shutil.copy(wav, os.path.join(dst, f'echt-{k}.wav'))
        print(name, f"Nr. {v['nr']}", v['tonart'], len(notes), 'Töne', round(dur), 's')


if __name__ == '__main__':
    main()
