/** Zeitangaben für die Oberfläche: „m:ss,s“ (deutsches Komma), ab einer Stunde „h:mm:ss,s“. */

/** Formatiert Sekunden, z. B. 65.34 → „1:05,3“ (Zehntel abgeschnitten, nicht gerundet). */
export function formatTime(sec: number, decimals = 1): string {
  const scale = 10 ** decimals;
  // kleine Zugabe gegen Rundungsfehler (0.3 * 10 = 2.9999…)
  const units = Math.floor(Math.max(0, sec) * scale + 1e-6);
  const whole = Math.floor(units / scale);
  const frac = units % scale;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const ss = String(s).padStart(2, '0') + (decimals > 0 ? ',' + String(frac).padStart(decimals, '0') : '');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * Liest eine eingetippte Zeit: „1:05,3“, „1:05.3“, „65,3“, „65“ oder „1:02:03“.
 * Gibt Sekunden zurück oder null, wenn der Text keine Zeit ist.
 */
export function parseTime(text: string): number | null {
  const t = text.trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^\d+(:\d{1,2}){0,2}(\.\d*)?$/.test(t)) return null;
  const parts = t.split(':');
  let sec = 0;
  for (let i = 0; i < parts.length; i++) {
    const v = Number(parts[i]);
    if (!Number.isFinite(v)) return null;
    // Minuten und Sekunden hinter einem Doppelpunkt müssen unter 60 liegen
    if (i > 0 && v >= 60) return null;
    sec = sec * 60 + v;
  }
  return sec;
}
