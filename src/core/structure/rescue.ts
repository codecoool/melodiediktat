/**
 * Rettung systematisch verpasster Töne: Ein Ton, den der Klavier-Filter in jedem Durchgang
 * knapp verwirft (z. B. Tonwiederholung oder sehr kurzer Ton), taucht als schwacher Kandidat
 * an derselben Stelle in mehreren Durchgängen auf. Sprache oder Geräusche tun das nicht.
 */
import type { NoteCandidate } from '../detect/notes';
import type { Structure } from './structure';

export interface RescueParams {
  minScore: number;
  minVotes: number;
  share: number;
}

export const DEFAULT_RESCUE: RescueParams = { minScore: 0.03, minVotes: 2, share: 0.5 };

function weak(c: NoteCandidate, minScore: number, lo: number, hi: number): boolean {
  return (
    c.kind !== 'melody' &&
    c.kind !== 'chord' &&
    c.peakiness >= 2.0 &&
    c.pianoScore >= minScore &&
    c.attackRise >= 2 &&
    c.midi >= lo &&
    c.midi <= hi
  );
}

/** Markiert gerettete Kandidaten als Melodie. Gibt die Anzahl zurück. */
export function rescueMissed(cands: NoteCandidate[], st: Structure, p: RescueParams = DEFAULT_RESCUE): number {
  const N = st.ref.length;
  if (N < 2) return 0;
  const sorted = [...st.ref].sort((a, b) => a - b);
  const lo = sorted[0]! - 3;
  const hi = sorted[sorted.length - 1]! + 3;
  // Stimmen je Lücke (vor Referenzposition s) und Tonhöhe
  const votes = new Map<string, Array<{ idx: number; rel: number }>>();
  const cover = new Array<number>(N + 1).fill(0);
  for (const r of st.renditions) {
    const present: Array<{ r: number; t: number }> = [];
    r.notes.forEach((n, k) => {
      if (n) present.push({ r: k, t: n.t });
    });
    if (present.length < 2) continue;
    const slots: Array<{ s: number; t0: number; t1: number }> = [];
    for (let k = 0; k + 1 < present.length; k++) {
      const a = present[k]!;
      const b = present[k + 1]!;
      if (b.r === a.r + 1) slots.push({ s: b.r, t0: a.t, t1: b.t });
      else slots.push({ s: -1, t0: a.t, t1: b.t }); // hier fehlt schon ein Referenzton
    }
    if (present[0]!.r === r.rStart && r.rStart === 0) slots.push({ s: 0, t0: present[0]!.t - 1.2, t1: present[0]!.t });
    const last = present[present.length - 1]!;
    if (last.r === N - 1) slots.push({ s: N, t0: last.t, t1: last.t + 2.5 });
    for (const sl of slots) {
      if (sl.s < 0) continue;
      cover[sl.s]!++;
      const seen = new Set<number>();
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i]!;
        if (c.t <= sl.t0 + 0.05 || c.t >= sl.t1 - 0.05) continue;
        if (!weak(c, p.minScore, lo, hi) || seen.has(c.midi)) continue;
        seen.add(c.midi);
        const key = `${sl.s}:${c.midi}`;
        const list = votes.get(key) ?? [];
        list.push({ idx: i, rel: (c.t - sl.t0) / Math.max(1e-6, sl.t1 - sl.t0) });
        votes.set(key, list);
      }
    }
  }
  let rescued = 0;
  for (const [key, list] of votes) {
    const s = Number(key.split(':')[0]);
    if (list.length >= Math.max(p.minVotes, p.share * cover[s]!)) {
      for (const { idx } of list) {
        cands[idx]!.kind = 'melody';
        rescued++;
      }
    }
  }
  return rescued;
}
