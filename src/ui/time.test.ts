import { describe, expect, it } from 'vitest';
import { formatTime, parseTime } from './time';

describe('Zeitformat', () => {
  it('m:ss,s mit deutschem Komma', () => {
    expect(formatTime(0)).toBe('0:00,0');
    expect(formatTime(5.26)).toBe('0:05,3');
    expect(formatTime(65.34)).toBe('1:05,3');
    expect(formatTime(0.3)).toBe('0:00,3');
    expect(formatTime(29.99995)).toBe('0:30,0');
    expect(formatTime(599.96)).toBe('10:00,0');
    expect(formatTime(3725.5)).toBe('1:02:05,5');
    expect(formatTime(125.4, 0)).toBe('2:05');
    expect(formatTime(-3)).toBe('0:00,0');
  });

  it('liest eingetippte Zeiten', () => {
    expect(parseTime('1:05,3')).toBeCloseTo(65.3, 9);
    expect(parseTime('1:05.3')).toBeCloseTo(65.3, 9);
    expect(parseTime(' 65,3 ')).toBeCloseTo(65.3, 9);
    expect(parseTime('65')).toBe(65);
    expect(parseTime('0:5')).toBe(5);
    expect(parseTime('1:02:03')).toBe(3723);
  });

  it('lehnt Unsinn ab', () => {
    expect(parseTime('')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(parseTime('1:75')).toBeNull();
    expect(parseTime('-3')).toBeNull();
    expect(parseTime('1:2:3:4')).toBeNull();
  });

  it('Format und Lesen passen zusammen', () => {
    for (const s of [0, 0.4, 9.9, 59.9, 60, 61.2, 754.8]) expect(parseTime(formatTime(s))).toBeCloseTo(s, 6);
  });
});
