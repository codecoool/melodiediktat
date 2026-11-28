"""Musikalische Grundlagen für den Testdaten-Generator: Tonarten, Schreibweise, Brüche.

Konventionen (identisch zur App, siehe src/core/types.ts):
- Positionen und Dauern in Viertelschlägen als Bruch [zähler, nenner]
- Position 0 = Eins von Takt 1; Auftakt-Töne haben negative Positionen
- MIDI 60 = c' = C4 = ABC "C"
"""
from fractions import Fraction as F

LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
NATURAL_PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
MAJOR = [0, 2, 4, 5, 7, 9, 11]
NAT_MINOR = [0, 2, 3, 5, 7, 8, 10]


def frac(x) -> list:
    x = F(x).limit_denominator(96)
    return [x.numerator, x.denominator]


class Key:
    """Tonart, z. B. Key('D', 0, 'major') oder Key('F', 1, 'minor') = fis-Moll."""

    def __init__(self, letter: str, alter: int, mode: str):
        self.letter, self.alter, self.mode = letter, alter, mode
        self.tonic_pc = (NATURAL_PC[letter] + alter) % 12
        self.scale = MAJOR if mode == 'major' else NAT_MINOR

    def to_json(self):
        return {'tonic': self.letter, 'alter': self.alter, 'mode': self.mode}

    def degree_spelling(self, degree: int):
        """Buchstabe und Vorzeichen der Stufe (0 = Grundton), leitereigen."""
        idx = LETTERS.index(self.letter)
        letter = LETTERS[(idx + degree) % 7]
        pc = (self.tonic_pc + self.scale[degree % 7]) % 12
        alter = (pc - NATURAL_PC[letter] + 6) % 12 - 6
        return letter, alter

    def abc_name(self) -> str:
        acc = {-1: 'b', 0: '', 1: '#'}[self.alter]
        return f"{self.letter}{acc}{'m' if self.mode == 'minor' else ''}"

    def german_name(self) -> str:
        names = {('C', 0): 'C', ('D', 0): 'D', ('E', 0): 'E', ('F', 0): 'F', ('G', 0): 'G', ('A', 0): 'A',
                 ('B', 0): 'H', ('B', -1): 'B', ('E', -1): 'Es', ('A', -1): 'As', ('D', -1): 'Des',
                 ('F', 1): 'Fis', ('C', 1): 'Cis', ('G', -1): 'Ges', ('G', 1): 'Gis', ('D', 1): 'Dis'}
        n = names[(self.letter, self.alter)]
        return f"{n}-Dur" if self.mode == 'major' else f"{n.lower()}-Moll"


def spelled_midi(letter: str, alter: int, octave: int) -> int:
    return 12 * (octave + 1) + NATURAL_PC[letter] + alter


def spelling_json(letter: str, alter: int, octave: int) -> dict:
    return {'letter': letter, 'alter': alter, 'octave': octave}


# Häufigkeiten der Tonarten in Schuldiktaten (Vermutung): einfache Tonarten bevorzugt
MAJOR_KEYS = [(('C', 0), 30), (('G', 0), 18), (('F', 0), 18), (('D', 0), 12), (('B', -1), 8),
              (('A', 0), 5), (('E', -1), 5), (('E', 0), 2), (('A', -1), 2)]
MINOR_KEYS = [(('A', 0), 30), (('E', 0), 20), (('D', 0), 20), (('G', 0), 10), (('B', 0), 8),
              (('C', 0), 7), (('F', 1), 5)]
