/**
 * Dateityp und (bei MP4/M4A) Audio-Codec an den Bytes erkennen, damit eine Fehlermeldung sagen
 * kann, was nicht lesbar war (z. B. M4A mit Apple Lossless statt AAC).
 */

export interface AudioKind {
  /** Anzeige, z. B. „M4A“, „MP3“, „WAV“ */
  label: string;
  /** Codec-Kennungen der Tonspuren in MP4/M4A (z. B. „mp4a“ = AAC, „alac“ = Apple Lossless) */
  codecs: string[];
}

const ascii = (b: Uint8Array, p: number, n: number) => String.fromCharCode(...b.subarray(p, p + n));

/** Kennungen der Sample-Beschreibungen in allen „stsd“-Boxen (ein Eintrag je Spur). */
export function mp4Codecs(b: Uint8Array): string[] {
  const out: string[] = [];
  for (let p = 4; p + 20 <= b.length; p++) {
    // „stsd“: Kopf (Größe, Typ), Version/Flags, Anzahl, dann Größe und Typ des ersten Eintrags
    if (b[p] === 0x73 && b[p + 1] === 0x74 && b[p + 2] === 0x73 && b[p + 3] === 0x64) {
      const fourcc = ascii(b, p + 16, 4);
      if (/^[\x20-\x7e]{4}$/.test(fourcc) && !out.includes(fourcc)) out.push(fourcc);
      p += 19;
    }
  }
  return out;
}

export function sniffAudio(bytes: Uint8Array, fileName = ''): AudioKind {
  const ext = /\.([a-z0-9]{2,5})$/i.exec(fileName)?.[1]?.toUpperCase() ?? '';
  const b = bytes;
  if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') return { label: ext && ext !== 'MP4' ? ext : 'MP4/M4A', codecs: mp4Codecs(b) };
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') return { label: 'WAV', codecs: [] };
  if (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0 && ext !== 'AAC')) return { label: 'MP3', codecs: [] };
  if (ascii(b, 0, 4) === 'OggS') return { label: ext === 'OPUS' ? 'OPUS' : 'OGG', codecs: [] };
  if (ascii(b, 0, 4) === 'fLaC') return { label: 'FLAC', codecs: [] };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { label: 'WEBM', codecs: [] };
  if (ascii(b, 0, 6) === '#!AMR') return { label: 'AMR', codecs: ['samr'] };
  return { label: ext || 'unbekannt', codecs: [] };
}

const CODEC_NAMES: Record<string, string> = {
  alac: 'Apple Lossless (ALAC)',
  samr: 'AMR (Sprachaufnahme)',
  sawb: 'AMR-WB (Sprachaufnahme)',
  'ac-3': 'Dolby Digital (AC-3)',
  'ec-3': 'Dolby Digital Plus (E-AC-3)',
};

/** Verständliche Meldung, wenn der Browser eine Datei nicht dekodieren kann. */
export function decodeErrorMessage(fileName: string, kind: AudioKind): string {
  const special = kind.codecs.map((c) => CODEC_NAMES[c]).find((n) => n);
  const name = `„${fileName}“`;
  if (special) {
    return (
      `${name} ist eine ${kind.label}-Datei mit ${special}. Das kann der Browser nicht lesen. ` +
      'Bitte die Datei in WAV oder MP3 umwandeln (oder in der Aufnahme-App AAC statt verlustfrei wählen).'
    );
  }
  return `${name} (${kind.label}) konnte nicht gelesen werden. Bitte die Datei in WAV oder MP3 umwandeln.`;
}

/** Endungen, die als Audiodatei gelten (für Drag & Drop, falls der Browser keinen MIME-Typ liefert). */
export function looksLikeAudio(file: { name: string; type: string }): boolean {
  return (
    file.type.startsWith('audio/') ||
    file.type === 'video/mp4' ||
    /\.(m4a|mp4|aac|mp3|wav|wave|ogg|oga|opus|webm|flac|aif|aiff|caf|3gp|amr)$/i.test(file.name)
  );
}
