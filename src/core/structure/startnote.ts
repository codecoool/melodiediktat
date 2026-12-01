/**
 * Anfangston als feste Größe (Marlo, 1.12.2026: „Der eingegebene Anfangston ist IMMER korrekt“).
 *
 * - Passt der erste Ton der Referenz nicht, aber der zweite oder dritte, waren die Töne davor
 *   keine Melodie (z. B. Ansage oder Geräusch direkt vor jedem kompletten Durchgang): weg damit.
 * - Der erste Ton bekommt die angegebene Tonhöhe. Ohne Oktavangabe wird die Oktave gewählt, auf
 *   deren Teiltonreihe der gemessene Ton liegt (Messfehler sind fast immer Obertöne), sonst die
 *   nächstgelegene.
 */
import { NATURAL_PC, startMidi, type StartNote } from '../types';
import type { Structure } from './structure';

/** Abstände eines Obertons zum Grundton in Halbtönen (Oktave, Duodezime, 2 Oktaven, …). */
const OVERTONES = [0, 12, 19, 24, 28];

function fits(m: number, pc: number): boolean {
  return OVERTONES.some((h) => (((m - h) % 12) + 12) % 12 === pc);
}

/** Entfernt die ersten n Töne der Referenz samt Zuordnungen und Taktgrenzen. */
export function dropLeading(st: Structure, n: number): Structure {
  if (n <= 0) return st;
  const boundaries = [0, ...st.boundaries.map((b) => b - n).filter((b) => b > 0)];
  return {
    ...st,
    ref: st.ref.slice(n),
    support: st.support.slice(n),
    coverage: st.coverage.slice(n),
    agreement: st.agreement.slice(n),
    renditions: st.renditions.map((r) => ({
      ...r,
      notes: r.notes.slice(n),
      rStart: Math.max(0, r.rStart - n),
      rEnd: Math.max(0, r.rEnd - n),
    })),
    boundaries: boundaries.filter((b, i) => i === 0 || b > boundaries[i - 1]!),
    boundaryVotes: st.boundaryVotes.slice(n),
  };
}

export function applyStartNote(st: Structure, sn: StartNote): { structure: Structure; dropped: number; corrected: boolean } {
  const pc = (((NATURAL_PC[sn.letter] + sn.alter) % 12) + 12) % 12;
  const N = st.ref.length;
  let lead = -1;
  // Der erste Ton darf ein Oberton des Anfangstons sein (typischer Messfehler); weiter hinten
  // zählt nur dieselbe Tonklasse, sonst passt zu oft zufällig etwas.
  for (let i = 0; i < Math.min(3, N - 1); i++) {
    const m = st.ref[i]!;
    if (i === 0 ? fits(m, pc) : ((m % 12) + 12) % 12 === pc) {
      lead = i;
      break;
    }
  }
  if (lead < 0) return { structure: st, dropped: 0, corrected: false };
  const s2 = dropLeading(st, lead);
  const measured = s2.ref[0]!;
  let target = startMidi(sn);
  if (target === null) {
    // Oktave wählen: Messung auf der Teiltonreihe des Ziels, sonst nächstgelegen
    target = measured;
    let best = Infinity;
    for (let m = measured - 30; m <= measured + 12; m++) {
      if (((m % 12) + 12) % 12 !== pc) continue;
      const d = measured - m;
      const cost = OVERTONES.includes(d) ? OVERTONES.indexOf(d) : 10 + Math.abs(d);
      if (cost < best) {
        best = cost;
        target = m;
      }
    }
  }
  const corrected = target !== measured;
  const ref = [...s2.ref];
  ref[0] = target;
  return { structure: { ...s2, ref }, dropped: lead, corrected };
}
