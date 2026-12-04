import { describe, expect, it } from 'vitest';
import { decodeErrorMessage, looksLikeAudio, mp4Codecs, sniffAudio } from './sniff';

/** Minimales MP4: ftyp-Box und eine stsd-Box mit einem Eintrag des angegebenen Typs. */
function fakeMp4(fourcc: string): Uint8Array {
  const enc = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const ftyp = [...be32(16), ...enc('ftypM4A '), 0, 0, 0, 0];
  const entry = [...be32(16), ...enc(fourcc), 0, 0, 0, 0, 0, 0, 0, 1];
  const stsd = [...be32(16 + entry.length), ...enc('stsd'), 0, 0, 0, 0, ...be32(1), ...entry];
  return Uint8Array.from([...ftyp, ...stsd, 0, 0, 0, 0]);
}

describe('Dateityp erkennen', () => {
  it('M4A mit AAC bzw. Apple Lossless', () => {
    expect(sniffAudio(fakeMp4('mp4a'), 'diktat.m4a')).toEqual({ label: 'M4A', codecs: ['mp4a'] });
    expect(mp4Codecs(fakeMp4('alac'))).toEqual(['alac']);
    expect(sniffAudio(fakeMp4('mp4a'), 'video.mp4').label).toBe('MP4/M4A');
  });

  it('WAV, MP3, OGG', () => {
    const riff = Uint8Array.from([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WAVE'].map((c) => c.charCodeAt(0))));
    expect(sniffAudio(riff, 'a.wav').label).toBe('WAV');
    expect(sniffAudio(Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0]), 'a.mp3').label).toBe('MP3');
    expect(sniffAudio(Uint8Array.from([0xff, 0xfb, 0x90, 0x64]), 'x').label).toBe('MP3');
    expect(sniffAudio(Uint8Array.from([0x4f, 0x67, 0x67, 0x53, 0]), 'a.ogg').label).toBe('OGG');
    expect(sniffAudio(Uint8Array.from([1, 2, 3, 4]), 'notiz.xyz').label).toBe('XYZ');
  });

  it('Meldung nennt Dateityp und schlägt WAV/MP3 vor', () => {
    const alac = decodeErrorMessage('memo.m4a', sniffAudio(fakeMp4('alac'), 'memo.m4a'));
    expect(alac).toContain('M4A');
    expect(alac).toContain('Apple Lossless');
    expect(alac).toContain('WAV oder MP3');
    const other = decodeErrorMessage('kaputt.m4a', sniffAudio(fakeMp4('mp4a'), 'kaputt.m4a'));
    expect(other).toBe('„kaputt.m4a“ (M4A) konnte nicht gelesen werden. Bitte die Datei in WAV oder MP3 umwandeln.');
  });

  it('Audiodateien für Drag & Drop', () => {
    expect(looksLikeAudio({ name: 'a.m4a', type: '' })).toBe(true);
    expect(looksLikeAudio({ name: 'a.M4A', type: 'audio/x-m4a' })).toBe(true);
    expect(looksLikeAudio({ name: 'noten.pdf', type: 'application/pdf' })).toBe(false);
  });
});
