/**
 * Struktur des Diktats: Welche Durchgänge gehören zur Melodie, wie lautet die Melodie
 * (Konsens über alle Durchgänge), und wo liegen die Taktgrenzen?
 *
 * Idee: Die Lehrkraft spielt die ganze Melodie und danach Ausschnitte (T1, T1–T2, T2, …).
 * Jeder Ausschnitt wird in die Referenzmelodie eingepasst. Anfänge und Enden der Ausschnitte
 * markieren die Taktgrenzen; die vielen Wiederholungen ergeben per Mehrheitsentscheid die Töne.
 */
import { fitAlign, placements } from './align';
import type { Pass, PNote } from './passes';

export interface Rendition {
  pass: number;
  /** Notenbelegung je Referenzindex (oder null) */
  notes: Array<PNote | null>;
  /**
   * true, wenn auf den Ton an Referenzindex r im Durchgang direkt der Ton r+1 folgt (keine
   * eingeschobene Zusatznote, z. B. doppelter Onset): Nur dann ist der Abstand verlässlich.
   */
  cleanNext?: boolean[];
  rStart: number;
  rEnd: number;
  matches: number;
  full: boolean;
}

export interface Structure {
  ref: number[];
  /** Stimmen je Referenzton: wie viele Durchgänge ihn enthalten / abdecken */
  support: number[];
  coverage: number[];
  /** Anteil der Stimmen für die gewählte Tonhöhe */
  agreement: number[];
  renditions: Rendition[];
  /** Notenindex, an dem jeder Takt beginnt (erstes Element 0, letztes = Anzahl Töne) */
  boundaries: number[];
  boundaryVotes: number[];
  refPass: number;
  ignoredPasses: number[];
}

export type PitchPreference = (midi: number) => number;

function seq(p: Pass): number[] {
  return p.notes.map((n) => n.midi);
}

function accepted(matches: number, len: number): boolean {
  return matches >= 2 && matches >= 0.6 * len;
}

export function inferStructure(passes: Pass[], prefer: PitchPreference = () => 0): Structure | null {
  const usable = passes.map((p, i) => ({ p, i })).filter(({ p }) => p.notes.length >= 2);
  if (!usable.length) return null;
  const seqs = usable.map(({ p }) => seq(p));

  // 1. Referenz: der Durchgang, in den die anderen am besten hineinpassen
  let refK = 0;
  let bestCover = -Infinity;
  usable.forEach((_, k) => {
    let cover = seqs[k]!.length * 0.5;
    seqs.forEach((q, j) => {
      if (j !== k) cover += Math.max(0, fitAlign(q, seqs[k]!).score);
    });
    if (cover > bestCover) {
      bestCover = cover;
      refK = k;
    }
  });
  let R = [...seqs[refK]!];

  // 2. Verlängern, falls Ausschnitte über die Referenz hinausgehen. Ein Vorschlag wird
  //    übernommen, wenn er die Ausrichtung der *anderen* Durchgänge verbessert.
  const total = (ref: number[], skip: number) =>
    seqs.reduce((acc, q, k) => (k === skip ? acc : acc + Math.max(0, fitAlign(q, ref).score)), 0);
  for (let iter = 0; iter < 3; iter++) {
    const proposals: Array<{ ref: number[]; from: number }> = [];
    seqs.forEach((q, k) => {
      if (k === refK) return;
      const a = fitAlign(q, R, true);
      if (a.matches < 3) return;
      const lead: number[] = [];
      for (const [qi, ri] of a.path) {
        if (ri !== -1) break;
        lead.push(q[qi]!);
      }
      const trail: number[] = [];
      for (let x = a.path.length - 1; x >= 0; x--) {
        const [qi, ri] = a.path[x]!;
        if (ri !== -1) break;
        trail.unshift(q[qi]!);
      }
      if (lead.length && a.rStart === 0) proposals.push({ ref: [...lead, ...R], from: k });
      if (trail.length && a.rEnd === R.length) proposals.push({ ref: [...R, ...trail], from: k });
    });
    let best: number[] | null = null;
    let bestGain = 0;
    for (const pr of proposals) {
      const gain = total(pr.ref, pr.from) - total(R, pr.from);
      if (gain >= 5 && gain > bestGain) {
        bestGain = gain;
        best = pr.ref;
      }
    }
    if (!best) break;
    R = best;
  }

  // 3. Konsens per Mehrheitsentscheid
  let support: number[] = [];
  let coverage: number[] = [];
  let agreement: number[] = [];
  for (let iter = 0; iter < 3; iter++) {
    const N = R.length;
    const votes: Array<Map<number, number>> = Array.from({ length: N }, () => new Map());
    const present = new Array<number>(N).fill(0);
    const cov = new Array<number>(N).fill(0);
    const ins: Array<Map<number, number>> = Array.from({ length: N + 1 }, () => new Map());
    const covOther = new Array<number>(N).fill(0);
    const covFrag = new Array<number>(N).fill(0);
    // Tonwiederholung in der Referenz (R[r] = R[r+1]): wie viele Durchgänge haben beide Töne,
    // wie viele nur einen? (Bei Wiederholungen ist die Zuordnung zu r oder r+1 beliebig.)
    const dupBoth = new Array<number>(N).fill(0);
    const dupOne = new Array<number>(N).fill(0);
    let others = 0;
    let frags = 0;
    seqs.forEach((q, k) => {
      const a = fitAlign(q, R);
      if (!accepted(a.matches, q.length)) return;
      if (k !== refK) {
        others++;
        for (let r = a.rStart; r < a.rEnd; r++) covOther[r]!++;
      }
      if (a.rEnd - a.rStart < 0.8 * N) {
        frags++;
        for (let r = a.rStart; r < a.rEnd; r++) covFrag[r]!++;
      }
      for (let r = a.rStart; r < a.rEnd; r++) cov[r]!++;
      {
        const matched = new Set<number>();
        for (const [qi, ri] of a.path) if (qi >= 0 && ri >= 0 && q[qi] === R[ri]) matched.add(ri);
        for (let r = Math.max(0, a.rStart); r + 1 < Math.min(N, a.rEnd); r++) {
          if (R[r] !== R[r + 1]) continue;
          const n = (matched.has(r) ? 1 : 0) + (matched.has(r + 1) ? 1 : 0);
          if (n === 2) dupBoth[r]!++;
          else if (n === 1) dupOne[r]!++;
        }
      }
      let lastR = a.rStart - 1;
      const voted = new Set<number>();
      for (const [qi, ri] of a.path) {
        if (ri >= 0 && qi >= 0) {
          present[ri]!++;
          votes[ri]!.set(q[qi]!, (votes[ri]!.get(q[qi]!) ?? 0) + 1);
          lastR = ri;
        } else if (ri >= 0) {
          lastR = ri;
        } else if (qi >= 0 && lastR >= a.rStart - 1 && lastR < a.rEnd) {
          // je Durchgang höchstens eine Stimme pro Lücke und Tonhöhe
          const slot = lastR + 1;
          const key = slot * 1000 + q[qi]!;
          if (!voted.has(key)) {
            voted.add(key);
            ins[slot]!.set(q[qi]!, (ins[slot]!.get(q[qi]!) ?? 0) + 1);
          }
        }
      }
    });
    // Ränder der Referenz, die kein anderer Durchgang bestätigt (z. B. Kadenz direkt davor), entfernen
    let lo = 0;
    let hi = N;
    if (others >= 2) {
      while (lo < N && covOther[lo] === 0) lo++;
      while (hi > lo && covOther[hi - 1] === 0) hi--;
    }
    // Ausschnitte decken jeden Takt ab: Ränder, die kein Ausschnitt enthält, gehören nicht zur
    // Melodie (z. B. Anfangston oder Sprachsilbe direkt am kompletten Durchgang)
    if (frags >= 3) {
      while (lo < hi && covFrag[lo] === 0 && hi - lo > 2) lo++;
      while (hi > lo && covFrag[hi - 1] === 0 && hi - lo > 2) hi--;
    }
    const next: number[] = [];
    const nextSupport: number[] = [];
    const nextCov: number[] = [];
    const nextAgree: number[] = [];
    for (let r = 0; r <= N; r++) {
      // Einfügung vor Position r
      if (r > lo && r < hi) {
        const c = Math.min(cov[r - 1]!, cov[r]!);
        let bestM = -1;
        let bestC = 0;
        for (const [m, cnt] of ins[r]!) if (cnt > bestC) [bestM, bestC] = [m, cnt];
        if (bestM >= 0 && bestC >= Math.max(2, 0.5 * c + 0.01)) {
          next.push(bestM);
          nextSupport.push(bestC);
          nextCov.push(c);
          nextAgree.push(1);
        }
      }
      if (r === N) break;
      if (r < lo || r >= hi) continue;
      // doppelter Ton, den die Mehrheit nur einmal spielt: zweiten weglassen
      if (r > 0 && R[r - 1] === R[r] && dupOne[r - 1]! > dupBoth[r - 1]! && next[next.length - 1] === R[r]) continue;
      if (present[r]! >= Math.max(1, 0.5 * cov[r]!)) {
        let bestM = R[r]!;
        let bestScore = -Infinity;
        for (const [m, cnt] of votes[r]!) {
          const s = cnt + 0.01 * prefer(m) + (m === R[r] ? 0.001 : 0);
          if (s > bestScore) [bestM, bestScore] = [m, s];
        }
        next.push(bestM);
        nextSupport.push(present[r]!);
        nextCov.push(cov[r]!);
        nextAgree.push(present[r]! ? (votes[r]!.get(bestM) ?? 0) / present[r]! : 0);
      }
    }
    const changed = next.join(',') !== R.join(',');
    R = next;
    support = nextSupport;
    coverage = nextCov;
    agreement = nextAgree;
    if (!changed) break;
  }

  // 4. Zuordnung der Durchgänge zur Referenz. Kurze Ausschnitte, die an mehreren Stellen
  //    passen, werden nach der Spielreihenfolge zugeordnet (Ausschnitte wandern nach hinten).
  const N = R.length;
  const renditions: Rendition[] = [];
  const ignored: number[] = [];
  let lastFragStart = 0;
  usable.forEach(({ p, i }, k) => {
    const q = seqs[k]!;
    let a = fitAlign(q, R);
    if (!accepted(a.matches, q.length)) {
      ignored.push(i);
      return;
    }
    const full = a.rEnd - a.rStart >= 0.8 * N;
    if (!full) {
      const pl = placements(q, R).filter(([s0]) => s0 >= lastFragStart);
      if (pl.length > 1 || (pl.length === 1 && pl[0]![0] !== a.rStart)) {
        pl.sort((x, y) => x[0] - y[0]);
        const [s0, e0] = pl[0]!;
        // Ausrichtung auf den gewählten Bereich beschränken
        const sub = fitAlign(q, R.slice(s0, e0));
        if (accepted(sub.matches, q.length)) {
          a = {
            ...sub,
            path: sub.path.map(([qi, ri]) => [qi, ri >= 0 ? ri + s0 : -1] as [number, number]),
            rStart: sub.rStart + s0,
            rEnd: sub.rEnd + s0,
          };
        }
      }
      lastFragStart = a.rStart;
    }
    const notes: Array<PNote | null> = new Array(N).fill(null);
    const qOf = new Array<number>(N).fill(-1);
    for (const [qi, ri] of a.path) {
      if (qi >= 0 && ri >= 0) {
        notes[ri] = p.notes[qi]!;
        qOf[ri] = qi;
      }
    }
    const cleanNext = qOf.map((qi, r) => qi >= 0 && r + 1 < N && qOf[r + 1] === qi + 1);
    renditions.push({ pass: i, notes, rStart: a.rStart, rEnd: a.rEnd, matches: a.matches, full, cleanNext });
  });
  passes.forEach((p, i) => {
    if (p.notes.length < 2) ignored.push(i);
  });

  // 5. Taktgrenzen aus Anfängen und Enden der Ausschnitte
  const bv = new Array<number>(N + 1).fill(0);
  const frags = renditions.filter((r) => !r.full);
  for (const f of frags) {
    bv[f.rStart]!++;
    bv[f.rEnd]!++;
  }
  const minVotes = frags.length >= 3 ? 2 : 1;
  const cand: number[] = [];
  for (let b = 1; b < N; b++) if (bv[b]! >= minVotes) cand.push(b);
  // benachbarte Kandidaten: nur den stärkeren behalten
  const chosen: number[] = [];
  for (const b of cand) {
    const last = chosen[chosen.length - 1];
    if (last !== undefined && b - last <= 1) {
      if (bv[b]! > bv[last]!) chosen[chosen.length - 1] = b;
    } else chosen.push(b);
  }
  const boundaries = correctBoundaries([0, ...chosen, N], bv, renditions, N);
  return {
    ref: R,
    support,
    coverage,
    agreement,
    renditions,
    boundaries,
    boundaryVotes: bv,
    refPass: usable[refK]!.i,
    ignoredPasses: ignored.sort((a, b) => a - b),
  };
}

/**
 * Fügt aufeinanderfolgende Durchgänge zusammen, die direkt aneinander anschließende Teile der
 * Referenz enthalten und zeitlich nah beieinander liegen (fälschlich getrennter Durchgang,
 * z. B. bei einem lang ausklingenden Ton).
 */
export function mergeAdjacent(passes: Pass[], st: Structure, maxGap = 3.5): Pass[] | null {
  const byPass = new Map(st.renditions.map((r) => [r.pass, r]));
  const out: Pass[] = [];
  let changed = false;
  for (let i = 0; i < passes.length; i++) {
    const p = passes[i]!;
    const prev = out[out.length - 1];
    const ra = prev ? byPass.get(passes.indexOf(prev) >= 0 ? passes.indexOf(prev) : -1) : undefined;
    const rb = byPass.get(i);
    if (prev && ra && rb && Math.abs(rb.rStart - ra.rEnd) <= 0 && p.t0 - prev.notes[prev.notes.length - 1]!.t < maxGap) {
      out[out.length - 1] = { notes: [...prev.notes, ...p.notes], t0: prev.t0, t1: p.t1 };
      changed = true;
      continue;
    }
    out.push(p);
  }
  return changed ? out : null;
}

/** Mittlere Anschlagszeit je Referenzton relativ zum ersten Ton, über alle vollständigen Durchgänge. */
function onsetProfile(renditions: Rendition[], N: number): number[] | null {
  const full = renditions.filter((r) => r.full);
  if (!full.length) return null;
  // Zeit relativ zum ersten vorhandenen Ton, auf gemeinsames Tempo normiert
  const base = full[0]!;
  const prof: number[] = new Array(N).fill(NaN);
  for (let i = 0; i < N; i++) {
    const vals: number[] = [];
    for (const r of full) {
      const a = r.notes[i];
      const first = r.notes.find((x) => x);
      if (!a || !first) continue;
      // Tempo-Faktor gegenüber base
      let num = 0;
      let den = 0;
      for (let k = 0; k + 1 < N; k++) {
        const x0 = r.notes[k], x1 = r.notes[k + 1], y0 = base.notes[k], y1 = base.notes[k + 1];
        if (x0 && x1 && y0 && y1) {
          num += x1.t - x0.t;
          den += y1.t - y0.t;
        }
      }
      const sc = den > 0 ? num / den : 1;
      const bFirst = base.notes[r.notes.indexOf(first)];
      const offset = bFirst ? bFirst.t - base.notes.find((x) => x)!.t : 0;
      vals.push((a.t - first.t) / sc + offset);
    }
    vals.sort((x, y) => x - y);
    if (vals.length) prof[i] = vals[Math.floor(vals.length / 2)]!;
  }
  // Lücken linear füllen
  for (let i = 0; i < N; i++) {
    if (Number.isFinite(prof[i]!)) continue;
    let a = i - 1;
    while (a >= 0 && !Number.isFinite(prof[a]!)) a--;
    let b = i + 1;
    while (b < N && !Number.isFinite(prof[b]!)) b++;
    if (a >= 0 && b < N) prof[i] = prof[a]! + ((prof[b]! - prof[a]!) * (i - a)) / (b - a);
    else if (a >= 0) prof[i] = prof[a]!;
    else if (b < N) prof[i] = prof[b]!;
  }
  return prof.every(Number.isFinite) ? prof : null;
}

/**
 * Taktgrenzen mit der Zeit abgleichen: Alle Takte (außer dem letzten) dauern gleich lang.
 * Ein Takt, der etwa doppelt so lang ist, bekommt eine zusätzliche Grenze (bevorzugt dort,
 * wo schon ein Ausschnitt begann oder endete).
 */
function correctBoundaries(b: number[], votes: number[], renditions: Rendition[], N: number): number[] {
  const prof = onsetProfile(renditions, N);
  if (!prof || b.length < 3) return b;
  // Taktdauern (ohne letzten Takt, dessen Ende unbekannt ist)
  const durs: number[] = [];
  for (let k = 0; k + 2 < b.length; k++) durs.push(prof[b[k + 1]!]! - prof[b[k]!]!);
  if (!durs.length) return b;
  // D wählen: jede Taktdauer ≈ m·D (m = 1…3); große D bevorzugt (wenige Teilungen)
  let bestD = durs[0]!;
  let bestScore = Infinity;
  for (const d of durs) {
    for (const m of [1, 2, 3]) {
      const D = d / m;
      if (D <= 0) continue;
      let score = 0;
      for (const x of durs) {
        const r = x / D;
        const mm = Math.max(1, Math.round(r));
        // kürzer als ein Takt ist normal, wenn der Takt mit Pause oder Überbindung beginnt
        score += r < 1 ? (1 - r) * 1.2 : Math.abs(r - mm) * 3 + 0.35 * (mm - 1);
      }
      if (score < bestScore - 1e-9 || (Math.abs(score - bestScore) < 1e-9 && D > bestD)) {
        bestScore = score;
        bestD = D;
      }
    }
  }
  // Zu kurze Takte (Grenze durch Ausschnitt mit verpasstem ersten Ton) mit dem Nachbarn verbinden
  const bb = [...b];
  for (let iter = 0; iter < 3; iter++) {
    let merged = false;
    for (let k = 0; k + 2 < bb.length; k++) {
      const dur = prof[bb[k + 1]!]! - prof[bb[k]!]!;
      if (dur >= 0.6 * bestD) continue;
      // mit dem folgenden Takt verbinden, wenn die Summe ungefähr eine Taktdauer ergibt
      const nextEnd = k + 2 < bb.length - 1 ? prof[bb[k + 2]!]! : NaN;
      const sum = nextEnd - prof[bb[k]!]!;
      if (k + 2 === bb.length - 1 || Math.abs(sum / bestD - Math.round(sum / bestD)) < 0.2) {
        bb.splice(k + 1, 1);
        merged = true;
        break;
      }
    }
    if (!merged) break;
  }
  b = bb;
  const out: number[] = [b[0]!];
  for (let k = 0; k + 1 < b.length; k++) {
    const lo = b[k]!;
    const hi = b[k + 1]!;
    const isLast = k + 2 === b.length;
    const dur = isLast ? NaN : prof[hi]! - prof[lo]!;
    const m = Number.isFinite(dur) ? Math.round(dur / bestD) : 1;
    for (let part = 1; part < m; part++) {
      const target = prof[lo]! + part * bestD;
      let best = -1;
      let bestCost = Infinity;
      for (let i = out[out.length - 1]! + 1; i < hi; i++) {
        const dev = Math.abs(prof[i]! - target) / bestD;
        const c = dev - 0.1 * (votes[i] ?? 0);
        if (dev < 0.2 && c < bestCost) {
          bestCost = c;
          best = i;
        }
      }
      if (best > 0) out.push(best);
    }
    // letzter Takt: wenn er deutlich länger ist als ein Takt, ebenfalls teilen
    if (isLast) {
      const lastDur = prof[N - 1]! - prof[lo]!;
      const extra = Math.floor(lastDur / bestD + 0.05);
      for (let part = 1; part <= extra; part++) {
        const target = prof[lo]! + part * bestD;
        let best = -1;
        let bestCost = Infinity;
        for (let i = out[out.length - 1]! + 1; i < hi; i++) {
          const dev = Math.abs(prof[i]! - target) / bestD;
          if (dev < 0.15 && dev < bestCost) {
            bestCost = dev;
            best = i;
          }
        }
        if (best > 0) out.push(best);
      }
    }
    out.push(hi);
  }
  return out;
}
