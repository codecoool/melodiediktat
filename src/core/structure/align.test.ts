import { describe, expect, it } from 'vitest';
import { fitAlign } from './align';

const R = [60, 62, 64, 65, 67, 67, 69, 67, 65, 64, 62, 60];

describe('fitAlign', () => {
  it('findet einen Ausschnitt in der Mitte', () => {
    const a = fitAlign([67, 67, 69, 67], R);
    expect(a.rStart).toBe(4);
    expect(a.rEnd).toBe(8);
    expect(a.matches).toBe(4);
  });

  it('verkraftet einen fehlenden Ton', () => {
    const a = fitAlign([64, 65, 67, 69, 67], R); // eine 67 fehlt
    expect(a.rStart).toBe(2);
    expect(a.rEnd).toBe(8);
    expect(a.matches).toBe(5);
  });

  it('verkraftet einen zusätzlichen Ton', () => {
    const a = fitAlign([62, 64, 72, 65, 67], R);
    expect(a.rStart).toBe(1);
    expect(a.rEnd).toBe(5);
    expect(a.matches).toBe(4);
  });

  it('kann R mit Überhang verlängern', () => {
    const a = fitAlign([62, 60, 59, 57], R, true);
    expect(a.rEnd).toBe(12);
    expect(a.path.filter(([q, r]) => q >= 0 && r === -1).length).toBe(2);
  });
});
