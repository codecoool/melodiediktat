"""Zufallsmelodien für Testdiktate nach docs/ANFORDERUNGEN.md §4.

Eine Melodie ist eine Liste von Tönen bzw. Pausen mit Position und Dauer in Viertelschlägen
(Fraction). Töne, die über einen Taktstrich gehen, bleiben ein Ton (Überbindung entsteht
erst beim Notieren).
"""
from fractions import Fraction as F
import random
from music import Key, LETTERS, NATURAL_PC, MAJOR_KEYS, MINOR_KEYS, frac, spelling_json

Q, H, W, E, S = F(1), F(2), F(4), F(1, 2), F(1, 4)
DQ, DH, DE = F(3, 2), F(3), F(3, 4)


def R(d):
    return ('r', d)


T8, T4 = 't8', 't4'  # Achtel-Triole (3 x 1/3) bzw. Viertel-Triole (3 x 2/3)

# Rhythmus-Bausteine je Takt (4/4): Liste aus Dauern, Pausen R(d) und Triolen
PATTERNS_44 = {
    'leicht': [([Q, Q, Q, Q], 5), ([H, Q, Q], 3), ([Q, Q, H], 3), ([H, H], 2), ([Q, H, Q], 1),
               ([DH, Q], 1), ([Q, Q, Q, R(Q)], 1)],
    'mittel': [([E, E, Q, Q, Q], 2), ([Q, E, E, H], 2), ([DQ, E, Q, Q], 2), ([Q, Q, DQ, E], 1),
               ([E, E, E, E, H], 1), ([DQ, E, H], 2), ([H, E, E, Q], 1), ([R(Q), Q, Q, Q], 1),
               ([Q, R(Q), Q, Q], 1), ([Q, Q, E, E, Q], 2)],
    'schwer': [([T8, Q, H], 2), ([Q, T8, Q, Q], 2), ([E, Q, E, H], 2), ([E, Q, Q, Q, E], 1),
               ([T4, H], 1), ([DE, S, Q, H], 2), ([S, S, E, Q, H], 1), ([Q, E, R(E), Q, Q], 1),
               ([E, E, T8, H], 1), ([DQ, E, T8, Q], 1), ([Q, DQ, E, Q], 1)],
}
FINAL_44 = {
    'leicht': [([Q, Q, H], 3), ([H, H], 2), ([W], 2), ([DH, R(Q)], 1)],
    'mittel': [([E, E, Q, H], 2), ([DQ, E, H], 2)],
    'schwer': [([T8, Q, H], 1), ([DE, S, Q, H], 1), ([E, Q, E, H], 1)],
}
# Profil „Marlo“ (echte Probediktate, 1.12.2026): 4/4, 4 Takte, keine Pausen, keine
# Überbindungen; Achtel, Sechzehntel, Punktierungen und Triolen innerhalb des Takts
ES, SE, SS = 'es', 'se', 'ss'  # Achtel+2 Sechzehntel, 2 Sechzehntel+Achtel, 4 Sechzehntel (je 1 Viertel)
DES = 'des'  # punktierte Achtel + Sechzehntel
PATTERNS_PROFIL = [([Q, Q, Q, Q], 3), ([Q, E, E, Q, Q], 3), ([E, E, E, E, Q, Q], 2), ([Q, Q, DES, Q], 3),
                   ([Q, ES, E, E, Q], 2), ([E, E, SS, Q, Q], 2), ([DQ, E, Q, Q], 3), ([Q, T8, T8, Q], 2),
                   ([E, E, SE, E, E, Q], 2), ([SS, E, E, Q, Q], 2), ([E, DES, E, E, E, Q], 1),
                   ([DES, E, E, Q, Q], 2), ([Q, Q, E, E, E, E], 2), ([DQ, E, E, E, Q], 2),
                   ([Q, T8, E, E, Q], 1), ([E, E, Q, DES, Q], 1)]
FINAL_PROFIL = [([Q, Q, H], 3), ([E, E, Q, H], 3), ([SS, E, E, H], 2), ([E, Q, E, H], 2),
                ([E, E, E, E, Q, Q], 2), ([E, E, E, E, H], 2), ([DES, Q, H], 1), ([W], 1)]

PATTERNS_34 = [([Q, Q, Q], 4), ([H, Q], 3), ([Q, H], 2), ([E, E, Q, Q], 2), ([DQ, E, Q], 2),
               ([Q, E, E, Q], 2), ([T8, Q, Q], 1)]
FINAL_34 = [([DH], 2), ([Q, H], 2)]

LEVELS = ['leicht', 'mittel', 'schwer']


def weighted(rng, items):
    total = sum(w for _, w in items)
    x = rng.uniform(0, total)
    for item, w in items:
        x -= w
        if x <= 0:
            return item
    return items[-1][0]


def pool(table, level):
    """Bausteine bis einschließlich der Schwierigkeit `level`."""
    out = []
    for lv in LEVELS[:LEVELS.index(level) + 1]:
        out += table[lv]
    return out


def expand(pattern):
    """Pattern -> Liste von (dauer, ist_pause, triole) mit triole = None | 'start' | 'mid'."""
    out = []
    for tok in pattern:
        if tok == ES:
            out += [(E, False, None), (S, False, None), (S, False, None)]
        elif tok == SE:
            out += [(S, False, None), (S, False, None), (E, False, None)]
        elif tok == SS:
            out += [(S, False, None)] * 4
        elif tok == DES:
            out += [(DE, False, None), (S, False, None)]
        elif tok == T8 or tok == T4:
            d = F(1, 3) if tok == T8 else F(2, 3)
            out += [(d, False, 3), (d, False, 3), (d, False, 3)]
        elif isinstance(tok, tuple):
            out.append((tok[1], True, None))
        else:
            out.append((tok, False, None))
    return out


def scale_midi(key: Key, step: int, tonic_midi: int) -> int:
    """Diatonische Stufe (0 = Grundton, 7 = Oktave darüber, negativ = darunter) -> MIDI."""
    octave, deg = divmod(step, 7)
    return tonic_midi + 12 * octave + key.scale[deg]


def spell(key: Key, step: int, midi: int, chroma: int = 0):
    letter, alter = key.degree_spelling(step % 7)
    alter += chroma
    octave = (midi - alter - NATURAL_PC[letter]) // 12 - 1
    return letter, alter, octave


def choose_key(rng, level):
    minor_p = {'leicht': 0.0, 'mittel': 0.12, 'schwer': 0.25, 'profil': 0.5}[level]
    if rng.random() < minor_p:
        (l, a) = weighted(rng, MINOR_KEYS)
        return Key(l, a, 'minor')
    (l, a) = weighted(rng, MAJOR_KEYS)
    return Key(l, a, 'major')


def generate(rng: random.Random, level: str) -> dict:
    if level == 'profil':
        return generate_profil(rng)
    key = choose_key(rng, level)
    meter = (4, 4)
    if level == 'schwer' and rng.random() < 0.1:
        meter = (3, 4)
    bar_len = F(meter[0] * 4, meter[1])
    n_bars = 4
    if level != 'leicht' and rng.random() < 0.1:
        n_bars = rng.choice([5, 6, 8])
    pickup = F(0)
    if level == 'schwer' and meter == (4, 4) and rng.random() < 0.1:
        pickup = Q

    # --- Rhythmus ---
    slots = []  # (start, dauer, pause, triole)
    t = -pickup
    if pickup:
        slots.append((t, pickup, False, None))
        t += pickup
    for b in range(n_bars):
        final = b == n_bars - 1
        if meter == (3, 4):
            pat = weighted(rng, FINAL_34 if final else PATTERNS_34)
        else:
            pat = weighted(rng, pool(FINAL_44, level) if final else pool(PATTERNS_44, level))
        items = expand(pat)
        if final and pickup:  # Schlusstakt um den Auftakt verkürzen
            items = [(Q, False, None), (H, False, None)]
        if b == 0 and items[0][1] and pickup == 0 and rng.random() < 0.7:
            items = expand([Q, Q, Q, Q]) if meter == (4, 4) else expand([Q, Q, Q])
        for d, is_rest, tup in items:
            slots.append((t, d, is_rest, tup))
            t += d

    # --- Tonhöhen (diatonischer Zufallsweg) ---
    tonic_midi = key.tonic_pc + 12 * 4 + 12  # Oktave 4
    while tonic_midi > 68:
        tonic_midi -= 12
    while tonic_midi < 57:
        tonic_midi += 12
    note_idx = [i for i, s in enumerate(slots) if not s[2]]
    r = rng.random()
    step = 0 if r < 0.8 else (2 if r < 0.9 else rng.choice([4, -3]))
    if pickup:
        step = -3  # Quinte unter dem Grundton
    steps = []
    for k, _ in enumerate(note_idx):
        if k == 0:
            steps.append(step)
            continue
        if k == len(note_idx) - 1:
            prev = steps[-1]
            steps.append(0 if abs(prev) <= abs(prev - 7) else 7)
            continue
        if k == len(note_idx) - 2 and rng.random() < 0.7:
            target = 0 if abs(steps[-1]) <= abs(steps[-1] - 7) else 7
            steps.append(target + rng.choice([1, -1]))
            continue
        iv = weighted(rng, [(0, 12), (1, 26), (-1, 26), (2, 10), (-2, 10), (3, 4), (-3, 4),
                            (4, 2), (-4, 3), (5, 0.5), (-5, 0.5), (7, 0.5), (-7, 0.5)])
        nxt = steps[-1] + iv
        if nxt > 9 or nxt < -4:
            nxt = steps[-1] - iv
        steps.append(max(-4, min(9, nxt)))

    chroma_p = {'leicht': 0.0, 'mittel': 0.03, 'schwer': 0.08}[level]
    notes = []
    k = 0
    for (start, d, is_rest, tup) in slots:
        if is_rest:
            notes.append({'start': start, 'dur': d, 'rest': True, 'tuplet': tup})
            continue
        st = steps[k]
        midi = scale_midi(key, st, tonic_midi)
        chroma = 0
        # Moll: Leitton vor dem Grundton erhöhen (harmonisch Moll)
        if key.mode == 'minor' and k + 1 < len(steps):
            nxt = steps[k + 1]
            if st % 7 == 6 and nxt % 7 == 0 and nxt > st and rng.random() < 0.85:
                chroma = 1
            elif st % 7 == 5 and nxt % 7 == 6 and nxt > st and rng.random() < 0.5:
                chroma = 1  # melodisch Moll aufwärts
        # chromatische Durchgangs-/Leittöne
        if chroma == 0 and 0 < k < len(steps) - 1 and rng.random() < chroma_p:
            nmidi = scale_midi(key, steps[k + 1], tonic_midi)
            if nmidi - midi == 2:
                chroma = 1
            elif nmidi - midi == -2:
                chroma = -1
        midi += chroma
        letter, alter, octave = spell(key, st, midi, chroma)
        if (letter, alter) in [('E', 1), ('B', 1), ('F', -1), ('C', -1)] or abs(alter) > 1 and chroma:
            midi -= chroma
            letter, alter, octave = spell(key, st, midi, 0)
        notes.append({'start': start, 'dur': d, 'rest': False, 'tuplet': tup, 'midi': midi,
                      'spelling': (letter, alter, octave)})
        k += 1

    # Überbindung über den Taktstrich (Synkope) erzeugen
    if level == 'schwer' and rng.random() < 0.2 and n_bars > 1:
        cands = []
        for i in range(len(notes) - 1):
            a, b = notes[i], notes[i + 1]
            if (not a['rest'] and not b['rest'] and not a['tuplet'] and not b['tuplet']
                    and (b['start'] % bar_len) == 0 and b['start'] > 0 and a['dur'] <= 1
                    and b['dur'] <= 1 and i + 2 < len(notes)):
                cands.append(i)
        if cands:
            i = rng.choice(cands)
            notes[i]['dur'] += notes[i + 1]['dur']
            del notes[i + 1]

    return {'key': key, 'meter': meter, 'pickup': pickup, 'bars': n_bars, 'notes': notes,
            'start_note': notes[0]['spelling'] if not notes[0]['rest'] else notes[1]['spelling']}


PROFIL_MAJOR = [(('C', 0), 10), (('G', 0), 12), (('D', 0), 14), (('F', 0), 10), (('B', -1), 8),
                (('E', -1), 8), (('A', 0), 8), (('E', 0), 3)]
PROFIL_MINOR = [(('A', 0), 10), (('E', 0), 14), (('D', 0), 10), (('G', 0), 10), (('B', 0), 10),
                (('C', 0), 6), (('F', 1), 4)]


def generate_profil(rng: random.Random) -> dict:
    """Melodie wie in Marlos Probediktaten: 4/4, 4 Takte, Violinschlüssel (c' bis a''),
    Dur oder harmonisch Moll, Anfang meist auf Grundton (sonst Terz/Quinte), keine Pausen und
    keine Überbindungen."""
    if rng.random() < 0.5:
        (l, a) = weighted(rng, PROFIL_MINOR)
        key = Key(l, a, 'minor')
    else:
        (l, a) = weighted(rng, PROFIL_MAJOR)
        key = Key(l, a, 'major')
    slots = []
    t = F(0)
    for b in range(4):
        pat = weighted(rng, FINAL_PROFIL if b == 3 else PATTERNS_PROFIL)
        for d, is_rest, tup in expand(pat):
            slots.append((t, d, False, tup))
            t += d
    # Grundton zwischen d' und d'' (wie bei Marlo: e', es', g', h', d')
    tonic_midi = 60 + key.tonic_pc
    if tonic_midi < 62:
        tonic_midi += 12 if rng.random() < 0.3 else 0
    while tonic_midi > 74:
        tonic_midi -= 12
    r = rng.random()
    step = 0 if r < 0.7 else (4 if r < 0.85 else 2)
    if step == 4 and rng.random() < 0.5:
        step = -3  # Quinte unter dem Grundton
    steps = [step]
    n = len(slots)
    for k in range(1, n):
        if k == n - 1:
            prev = steps[-1]
            steps.append(0 if abs(prev) <= abs(prev - 7) else 7)
            continue
        if k == n - 2 and rng.random() < 0.6:
            target = 0 if abs(steps[-1]) <= abs(steps[-1] - 7) else 7
            steps.append(target + rng.choice([1, -1]))
            continue
        iv = weighted(rng, [(0, 8), (1, 28), (-1, 28), (2, 12), (-2, 12), (3, 5), (-3, 5),
                            (4, 2), (-4, 2), (5, 0.5), (-5, 0.5)])
        nxt = steps[-1] + iv
        lo = -3 if tonic_midi >= 65 else -1
        hi = 8 if tonic_midi <= 67 else 5
        if nxt > hi or nxt < lo:
            nxt = steps[-1] - iv
        steps.append(max(lo, min(hi, nxt)))
    notes = []
    for k, (start, d, _, tup) in enumerate(slots):
        st = steps[k]
        midi = scale_midi(key, st, tonic_midi)
        chroma = 0
        if key.mode == 'minor' and st % 7 == 6:
            chroma = 1  # harmonisch Moll: Leitton immer erhöht
        midi += chroma
        letter, alter, octave = spell(key, st, midi, chroma)
        notes.append({'start': start, 'dur': d, 'rest': False, 'tuplet': tup, 'midi': midi,
                      'spelling': (letter, alter, octave)})
    return {'key': key, 'meter': (4, 4), 'pickup': F(0), 'bars': 4, 'notes': notes,
            'start_note': notes[0]['spelling']}


# ------------------------------------------------------------------------------------------
# ABC (nur zur Anzeige der Lösung; verglichen wird strukturiert)

def abc_pitch(letter, alter, octave, show_acc):
    acc = {-2: '__', -1: '_', 0: '=', 1: '^', 2: '^^'}[alter] if show_acc else ''
    if octave >= 5:
        return acc + letter.lower() + "'" * (octave - 5)
    return acc + letter + ',' * (4 - octave)


def abc_len(d: F) -> str:
    x = d * 2  # L:1/8
    if x == 1:
        return ''
    if x.denominator == 1:
        return str(x.numerator)
    if x.numerator == 1:
        return '/' * 1 if x.denominator == 2 else f'/{x.denominator}'
    return f'{x.numerator}/{x.denominator}'


def key_signature(key: Key):
    sig = {}
    for deg in range(7):
        letter, alter = key.degree_spelling(deg)
        sig[letter] = alter
    return sig


def to_abc(mel: dict, title='Lösung') -> str:
    key, meter, pickup = mel['key'], mel['meter'], mel['pickup']
    bar_len = F(meter[0] * 4, meter[1])
    sig = key_signature(key)
    # Töne an Taktstrichen aufteilen
    segs = []
    for n in mel['notes']:
        s, e = n['start'], n['start'] + n['dur']
        while True:
            bar_end = (s // bar_len + 1) * bar_len if s >= 0 else F(0)
            if e <= bar_end:
                segs.append((s, e - s, n, False))
                break
            segs.append((s, bar_end - s, n, not n['rest']))
            s = bar_end
    out, bar, used, tcount = [], None, {}, 0
    for i, (s, d, n, tie) in enumerate(segs):
        b = s // bar_len if s >= 0 else -1
        if bar is not None and b != bar:
            out.append(' | ')
            used = {}
        elif out:
            out.append('' if (n.get('tuplet') and tcount % 3 != 0) else ' ')
        bar = b
        if n.get('tuplet') == 3:
            if tcount % 3 == 0:
                out.append('(3')
            tcount += 1
        else:
            tcount = 0
        scale = F(3, 2) if n.get('tuplet') else F(1)
        if n['rest']:
            out.append('z' + abc_len(d * scale))
        else:
            letter, alter, octave = n['spelling']
            show = alter != sig[letter] or letter in used
            if show:
                used[letter] = True
            out.append(abc_pitch(letter, alter, octave, show) + abc_len(d * scale) + ('-' if tie else ''))
    body = ''.join(out).strip() + ' |]'
    return (f"X:1\nT:{title}\nM:{meter[0]}/{meter[1]}\nL:1/8\nK:{key.abc_name()}\n{body}\n")




def to_json(mel: dict) -> dict:
    notes = []
    for n in mel['notes']:
        item = {'start': frac(n['start']), 'dur': frac(n['dur'])}
        if n['rest']:
            item['rest'] = True
        else:
            l, a, o = n['spelling']
            item['midi'] = n['midi']
            item['spelling'] = spelling_json(l, a, o)
        if n.get('tuplet'):
            item['tuplet'] = 3
        notes.append(item)
    l, a, o = mel['start_note']
    return {'key': mel['key'].to_json(), 'meter': list(mel['meter']), 'pickup': frac(mel['pickup']),
            'bars': mel['bars'], 'notes': notes, 'startNote': {'letter': l, 'alter': a}}


if __name__ == '__main__':
    import sys
    rng = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 1)
    for lv in LEVELS:
        m = generate(rng, lv)
        print(lv, m['key'].german_name(), m['meter'], 'Takte:', m['bars'])
        print(to_abc(m))
