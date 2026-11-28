/** Exakte Brüche für musikalische Zeitwerte (Positionen und Dauern in Viertelschlägen). */

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}

export class Frac {
  readonly n: number;
  readonly d: number;

  constructor(n: number, d = 1) {
    if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0) {
      throw new RangeError(`Ungültiger Bruch ${n}/${d}`);
    }
    const g = gcd(n, d) * Math.sign(d);
    this.n = n / g + 0; // +0 verhindert -0
    this.d = d / g;
  }

  static of(x: number | Frac | readonly [number, number]): Frac {
    if (x instanceof Frac) return x;
    if (Array.isArray(x)) return new Frac(x[0], x[1]);
    return Frac.approx(x as number);
  }

  /** Nächster Bruch mit Nenner ≤ maxDen (für Werte, die exakt darstellbar sein sollten). */
  static approx(x: number, maxDen = 96): Frac {
    let best = new Frac(Math.round(x), 1);
    let bestErr = Math.abs(x - best.value);
    for (let d = 2; d <= maxDen && bestErr > 1e-9; d++) {
      const n = Math.round(x * d);
      const err = Math.abs(x - n / d);
      if (err < bestErr - 1e-12) {
        best = new Frac(n, d);
        bestErr = err;
      }
    }
    return best;
  }

  get value(): number {
    return this.n / this.d;
  }

  add(o: Frac | number): Frac {
    const b = Frac.of(o);
    return new Frac(this.n * b.d + b.n * this.d, this.d * b.d);
  }

  sub(o: Frac | number): Frac {
    const b = Frac.of(o);
    return new Frac(this.n * b.d - b.n * this.d, this.d * b.d);
  }

  mul(o: Frac | number): Frac {
    const b = Frac.of(o);
    return new Frac(this.n * b.n, this.d * b.d);
  }

  div(o: Frac | number): Frac {
    const b = Frac.of(o);
    return new Frac(this.n * b.d, this.d * b.n);
  }

  cmp(o: Frac | number): number {
    const b = Frac.of(o);
    return Math.sign(this.n * b.d - b.n * this.d);
  }

  eq(o: Frac | number): boolean {
    return this.cmp(o) === 0;
  }

  lt(o: Frac | number): boolean {
    return this.cmp(o) < 0;
  }

  le(o: Frac | number): boolean {
    return this.cmp(o) <= 0;
  }

  gt(o: Frac | number): boolean {
    return this.cmp(o) > 0;
  }

  /** Abrunden auf ganze Vielfache von `unit`. */
  floorTo(unit: Frac): Frac {
    const k = Math.floor(this.div(unit).value + 1e-12);
    return unit.mul(k);
  }

  toJSON(): [number, number] {
    return [this.n, this.d];
  }

  toString(): string {
    return this.d === 1 ? `${this.n}` : `${this.n}/${this.d}`;
  }
}

export const ZERO = new Frac(0);
export const ONE = new Frac(1);
