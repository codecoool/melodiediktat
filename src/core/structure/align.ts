/**
 * Ausrichtung von Tonfolgen (dynamische Programmierung).
 * Ein Durchgang (Abfrage Q) wird in die Referenzmelodie R eingepasst: Q muss ganz
 * ausgerichtet werden, R darf vorne und hinten überstehen („fitting alignment“).
 */

export const MATCH = 3;
export const GAP_Q = -2; // Ton im Durchgang, der in R fehlt (Einfügung)
export const GAP_R = -1.5; // Ton aus R, der im Durchgang fehlt (verpasst)

export function substitution(a: number, b: number): number {
  if (a === b) return MATCH;
  const d = Math.abs(a - b);
  if (d === 1 || d === 12) return -1;
  return -2;
}

export interface Alignment {
  score: number;
  /** Paare [qi, ri]; -1 = Lücke */
  path: Array<[number, number]>;
  /** erster und letzter (exklusiv) R-Index, der einem Ton aus Q zugeordnet ist */
  rStart: number;
  rEnd: number;
  matches: number;
}

/**
 * @param overhangQ  erlaubt, dass Q vorne/hinten über R hinausragt (für das Verlängern von R)
 */
export function fitAlign(q: readonly number[], r: readonly number[], overhangQ = false): Alignment {
  const n = q.length;
  const m = r.length;
  const W = m + 1;
  const D = new Float64Array((n + 1) * W);
  const B = new Uint8Array((n + 1) * W); // 0 diag, 1 up (Lücke in R), 2 left (Lücke in Q)
  for (let j = 0; j <= m; j++) {
    D[j] = 0; // R darf vorne überstehen
    B[j] = 2;
  }
  for (let i = 1; i <= n; i++) {
    D[i * W] = overhangQ ? 0 : i * GAP_Q;
    B[i * W] = 1;
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = D[(i - 1) * W + j - 1]! + substitution(q[i - 1]!, r[j - 1]!);
      const up = D[(i - 1) * W + j]! + GAP_Q;
      const left = D[i * W + j - 1]! + GAP_R;
      let best = diag;
      let b = 0;
      if (up > best) {
        best = up;
        b = 1;
      }
      if (left > best) {
        best = left;
        b = 2;
      }
      D[i * W + j] = best;
      B[i * W + j] = b;
    }
  }
  // Ende: R darf hinten überstehen -> bestes j in Zeile n; bei Überhang auch beste Zeile in Spalte m
  let bi = n;
  let bj = 0;
  for (let j = 0; j <= m; j++) if (D[n * W + j]! > D[n * W + bj]!) bj = j;
  if (overhangQ) {
    for (let i = 0; i <= n; i++) {
      if (D[i * W + m]! > D[bi * W + bj]!) {
        bi = i;
        bj = m;
      }
    }
  }
  const score = D[bi * W + bj]!;
  const path: Array<[number, number]> = [];
  for (let i = n; i > bi; i--) path.push([i - 1, -1]); // Überhang hinten (nur bei overhangQ)
  let i = bi;
  let j = bj;
  while (i > 0 && j > 0) {
    const b = B[i * W + j]!;
    if (b === 0) {
      path.push([i - 1, j - 1]);
      i--;
      j--;
    } else if (b === 1) {
      path.push([i - 1, -1]);
      i--;
    } else {
      path.push([-1, j - 1]);
      j--;
    }
  }
  while (i > 0) {
    path.push([i - 1, -1]);
    i--;
  }
  path.reverse();
  // Lücken in R am Rand gehören nicht zur Ausrichtung
  while (path.length && path[0]![0] === -1) path.shift();
  while (path.length && path[path.length - 1]![0] === -1) path.pop();
  let rStart = -1;
  let rEnd = -1;
  let matches = 0;
  for (const [qi, ri] of path) {
    if (qi >= 0 && ri >= 0) {
      if (rStart < 0) rStart = ri;
      rEnd = ri + 1;
      if (q[qi] === r[ri]) matches++;
    }
  }
  return { score, path, rStart: Math.max(0, rStart), rEnd: Math.max(0, rEnd), matches };
}

/**
 * Alle annähernd gleich guten Einpassungen (Score ≥ best − tol), als [rStart, rEnd, score].
 * Für kurze Ausschnitte, die in der Melodie mehrfach vorkommen (z. B. „59 60“).
 */
export function placements(q: readonly number[], r: readonly number[], tol = 0.5): Array<[number, number, number]> {
  const n = q.length;
  const m = r.length;
  const W = m + 1;
  const D = new Float64Array((n + 1) * W);
  const B = new Uint8Array((n + 1) * W);
  for (let i = 1; i <= n; i++) {
    D[i * W] = i * GAP_Q;
    B[i * W] = 1;
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = D[(i - 1) * W + j - 1]! + substitution(q[i - 1]!, r[j - 1]!);
      const up = D[(i - 1) * W + j]! + GAP_Q;
      const left = D[i * W + j - 1]! + GAP_R;
      let best = diag;
      let b = 0;
      if (up > best) [best, b] = [up, 1];
      if (left > best) [best, b] = [left, 2];
      D[i * W + j] = best;
      B[i * W + j] = b;
    }
  }
  let best = -Infinity;
  for (let j = 0; j <= m; j++) best = Math.max(best, D[n * W + j]!);
  const out: Array<[number, number, number]> = [];
  for (let j = 1; j <= m; j++) {
    const sc = D[n * W + j]!;
    if (sc < best - tol) continue;
    // nur Endpunkte, an denen ein Ton zugeordnet ist (kein Lückenende)
    if (B[n * W + j] === 2) continue;
    let i = n;
    let jj = j;
    let first = -1;
    while (i > 0 && jj > 0) {
      const b = B[i * W + jj]!;
      if (b === 0) {
        first = jj - 1;
        i--;
        jj--;
      } else if (b === 1) i--;
      else jj--;
    }
    if (first >= 0) out.push([first, j, sc]);
  }
  return out;
}
