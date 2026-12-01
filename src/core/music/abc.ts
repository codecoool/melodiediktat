/**
 * ABC-Ausgabe (ABC 2.1). Einheit L:1/8.
 * - Töne über Taktstriche werden geteilt und übergebunden (`-`).
 * - Nicht darstellbare Dauern werden in übergebundene Standardwerte zerlegt.
 * - Triolen: Abschnitte mit triolischen Positionen/Dauern als `(3:2:n`.
 * - Vorzeichen gelten in ABC bis Taktende; ein Vorzeichen wird gesetzt, wenn es von der
 *   Vorzeichnung abweicht oder der Buchstabe im Takt schon ein Vorzeichen hatte (eindeutig,
 *   egal ob ein Leser Vorzeichen oktavweise oder für alle Oktaven fortgelten lässt).
 */
import { Frac } from '../fraction';
import { keySignature } from './spelling';
import type { Key, Letter, Score, Spelling } from '../types';

const U = 12; // Raster je Viertel
const SINGLE = [48, 36, 24, 18, 12, 9, 6, 3]; // darstellbare Werte (binär)

export function abcKeyName(key: Key): string {
  const acc = key.alter === 1 ? '#' : key.alter === -1 ? 'b' : '';
  return `${key.tonic}${acc}${key.mode === 'minor' ? 'm' : ''}`;
}

function pitch(s: Spelling, showAcc: boolean): string {
  const acc = showAcc ? ({ [-2]: '__', [-1]: '_', 0: '=', 1: '^', 2: '^^' } as Record<number, string>)[s.alter] ?? '' : '';
  if (s.octave >= 5) return acc + s.letter.toLowerCase() + "'".repeat(s.octave - 5);
  return acc + s.letter + ','.repeat(Math.max(0, 4 - s.octave));
}

/** Länge in Achteln als ABC-Text (units = Raster-Einheiten der *geschriebenen* Dauer). */
function len(units: number): string {
  // 6 Einheiten = 1 Achtel; Frac.approx statt new Frac, damit nie ein Fehler fliegt
  const f = Number.isInteger(units) ? new Frac(units, 6) : Frac.approx(units / 6, 96);
  if (f.eq(1)) return '';
  if (f.d === 1) return String(f.n);
  if (f.n === 1 && f.d === 2) return '/';
  if (f.n === 1) return `/${f.d}`;
  return `${f.n}/${f.d}`;
}

/** Zerlegt eine binäre Dauer in darstellbare Werte (größte zuerst). */
function splitBinary(d: number): number[] {
  const out: number[] = [];
  let rest = d;
  while (rest > 0) {
    const v = SINGLE.find((x) => x <= rest) ?? rest;
    out.push(v);
    rest -= v;
  }
  return out;
}

interface Ev {
  start: number; // Einheiten ab Takt-1-Eins
  dur: number;
  rest: boolean;
  spelling?: Spelling;
  tieNext: boolean;
}

export function toAbc(score: Score, title = ''): string {
  const BL = (score.meter.num * 4 * U) / score.meter.den;
  const P = Math.round(score.pickup.value * U);
  const sig = keySignature(score.key);
  // 1. In Einheiten umrechnen, an Taktstrichen teilen
  const evs: Ev[] = [];
  for (const n of score.notes) {
    let s = Math.round(n.start.value * U);
    const e = Math.round(n.start.add(n.dur).value * U);
    while (s < e) {
      const barEnd = s < 0 ? 0 : (Math.floor(s / BL) + 1) * BL;
      const segEnd = Math.min(e, barEnd);
      evs.push({ start: s, dur: segEnd - s, rest: n.rest, spelling: n.spelling, tieNext: !n.rest && segEnd < e });
      s = segEnd;
    }
  }
  evs.sort((a, b) => a.start - b.start);
  // 2. Takte bilden
  const bars = new Map<number, Ev[]>();
  for (const e of evs) {
    const b = e.start < 0 ? 0 : Math.floor(e.start / BL) + 1;
    const list = bars.get(b) ?? [];
    list.push(e);
    bars.set(b, list);
  }
  const barTexts: string[] = [];
  const order = [...bars.keys()].sort((a, b) => a - b);
  for (const b of order) {
    const list = bars.get(b)!;
    const barStart = b === 0 ? -P : (b - 1) * BL;
    const used = new Set<Letter>();
    const parts: string[] = [];
    const ternary = (x: number) => x % 3 !== 0;
    const noteText = (g: Ev, writtenUnits: number, tie: boolean) => {
      if (g.rest) return 'z' + len(writtenUnits);
      const sp = g.spelling!;
      const show = sp.alter !== sig[sp.letter] || used.has(sp.letter);
      if (show) used.add(sp.letter);
      return pitch(sp, show) + len(writtenUnits) + (tie ? '-' : '');
    };
    let i = 0;
    while (i < list.length) {
      const e = list[i]!;
      const rel = e.start - barStart;
      // Triolenabschnitt (1 oder 2 Schläge), beginnt auf einem Schlag
      if (rel % U === 0) {
        let done = false;
        for (const L of [U, 2 * U]) {
          // Zwei-Schläge-Gruppe nicht mit einem ganzen (binären) Schlag beginnen: „E2 (3FGF“
          // statt „(3:2:4E3FGF“
          if (L === 2 * U && e.dur % U === 0) continue;
          let j = i;
          let fits = true;
          let tern = false;
          while (j < list.length && list[j]!.start - barStart < rel + L) {
            const g = list[j]!;
            if (g.start + g.dur > e.start + L) fits = false;
            // in einer Triole liegen alle Töne auf dem Triolenraster (Vielfache von 1/3 Schlag);
            // binäre Werte wie punktierte Achtel gehören nicht hinein
            if ((g.start - e.start) % 4 !== 0 || g.dur % 4 !== 0) fits = false;
            if (ternary(g.start - barStart) || ternary(g.dur)) tern = true;
            j++;
          }
          const last = list[j - 1]!;
          if (fits && tern && last.start + last.dur === e.start + L) {
            const group = list.slice(i, j);
            // drei gleich lange Töne: einfache Triole „(3ABC“, sonst ausführlich „(3:2:n“
            const simple = group.length === 3 && group.every((g) => g.dur === group[0]!.dur);
            parts.push((simple ? '(3' : `(3:2:${group.length}`) + group.map((g) => noteText(g, (g.dur * 3) / 2, g.tieNext)).join(''));
            i = j;
            done = true;
            break;
          }
        }
        if (done) continue;
      }
      if (ternary(e.dur)) {
        parts.push(noteText(e, e.dur, e.tieNext)); // nicht als Triole darstellbar: Bruchlänge
        i++;
        continue;
      }
      const pieces = splitBinary(e.dur);
      pieces.forEach((pd, k) => parts.push(noteText(e, pd, k < pieces.length - 1 || e.tieNext)));
      i++;
    }
    barTexts.push(parts.join(' '));
  }
  const body = barTexts.join(' | ') + ' |]';
  const t = title ? `T:${title}\n` : '';
  return `X:1\n${t}M:${score.meter.num}/${score.meter.den}\nL:1/8\nK:${abcKeyName(score.key)}\n${body}\n`;
}
