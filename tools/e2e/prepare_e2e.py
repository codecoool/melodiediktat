"""Ende-zu-Ende-Test „Datei vorbereiten“ in Chrome ohne Bildschirm.

  python3 tools/e2e/prepare_e2e.py --case <ordner von make_case.py> [--url http://127.0.0.1:8123/melodiediktat/]
                                   [--sizes desk,lap,phone] [--shots <ordner>]

Prüft: M4A laden (Knopf und Drag & Drop), Abspielen/Pause, Springen, Tasten (Leertaste, Pfeile, A/E),
Griffe mit Maus, Finger (Touch über CDP) und Tastatur, Zeitfelder, Pflichtangabe Anfangston, dass der
Worker genau den Ausschnitt bekommt, ABC = Lösung, ALAC-Meldung, keine JavaScript-Fehler.
Braucht Python-Playwright und Google Chrome (/usr/bin/google-chrome; Chromium von Playwright kann kein AAC).
"""
import argparse, base64, json, math, os, subprocess, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--case', required=True)
ap.add_argument('--url', default='http://127.0.0.1:8123/melodiediktat/')
ap.add_argument('--sizes', default='desk,lap,phone')
ap.add_argument('--shots', default='')
ap.add_argument('--chrome', default='/usr/bin/google-chrome')
a = ap.parse_args()
case = json.load(open(os.path.join(a.case, 'case.json'), encoding='utf-8'))
M4A = os.path.join(a.case, 'test.m4a')
DUR = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', M4A],
                           capture_output=True, text=True, check=True).stdout)
SMALL = base64.b64encode(open(os.path.join(a.case, 'small.m4a'), 'rb').read()).decode()
GRID, SR = 256, 22050
results = []


def check(name, ok, info=''):
    results.append(ok)
    print(('OK   ' if ok else 'FEHL ') + name + (f'  ({info})' if info else ''), flush=True)


def secs(s):
    t = 0.0
    for part in s.strip().replace(',', '.').split(':'):
        t = t * 60 + float(part)
    return t


def shot(pg, name):
    if a.shots:
        os.makedirs(a.shots, exist_ok=True)
        pg.screenshot(path=os.path.join(a.shots, name + '.png'), full_page=True)


INIT = """
const orig = Worker.prototype.postMessage;
Worker.prototype.postMessage = function (msg, transfer) {
  if (msg && msg.samples) window.__lastSamples = { n: msg.samples.length, sr: msg.sampleRate };
  return orig.call(this, msg, transfer);
};
"""
DROP = """async ([b64, type]) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const dt = new DataTransfer();
  dt.items.add(new File([bytes], 'gezogen.m4a', { type: '' }));
  window.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
}"""


def run(tag, viewport, mobile):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=a.chrome, args=['--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport=viewport, device_scale_factor=2.625 if mobile else 1, is_mobile=mobile, has_touch=mobile)
        pg = ctx.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.add_init_script(INIT)
        pg.goto(a.url)
        pg.wait_for_selector('#screen-setup:not([hidden])')
        shot(pg, f'{tag}-1-start')

        pg.set_input_files('#file-input', M4A)
        pg.wait_for_selector('#screen-prepare:not([hidden])', timeout=60000)
        dur = secs(pg.inner_text('#prep-dur'))
        check(f'{tag}: M4A geladen, Länge stimmt', abs(dur - DUR) < 0.15, f'{dur} s')
        check(f'{tag}: Angaben auf dem Vorbereiten-Bildschirm', pg.locator('#settings-prep #set-key').count() == 1)
        time.sleep(0.3)
        shot(pg, f'{tag}-2-prepare')

        pg.click('#btn-pl-play'); time.sleep(1.6)
        pos = secs(pg.inner_text('#pl-pos'))
        check(f'{tag}: Abspielen, Zeit läuft', pos > 0.8, f'{pos:.1f} s')
        pg.click('#btn-pl-play')
        p1 = secs(pg.inner_text('#pl-pos')); time.sleep(0.5); p2 = secs(pg.inner_text('#pl-pos'))
        check(f'{tag}: Pause hält an', abs(p2 - p1) < 0.05)

        box = pg.locator('#wave').bounding_box()
        x_at = lambda t: box['x'] + box['width'] * t / dur
        target = min(100.0, dur * 0.5)
        pg.mouse.click(x_at(target), box['y'] + box['height'] * 0.4)
        pos = secs(pg.inner_text('#pl-pos'))
        check(f'{tag}: Klick in die Wellenform springt', abs(pos - target) < max(1.0, dur / box['width'] * 2), f'{pos:.1f} s')

        if not mobile:
            pg.locator('body').click(position={'x': 5, 'y': 5})
            pg.keyboard.press('ArrowRight'); pg.keyboard.press('Shift+ArrowRight')
            pos2 = secs(pg.inner_text('#pl-pos'))
            check(f'{tag}: Pfeiltasten spulen (+1 s, +5 s)', abs(pos2 - pos - 6) < 0.2, f'{pos2:.1f} s')
            pg.keyboard.press('a')
            check(f'{tag}: Taste A setzt den Anfang', abs(secs(pg.input_value('#sel-start')) - pos2) < 0.15)
            pg.keyboard.press('Space'); time.sleep(0.6)
            check(f'{tag}: Leertaste spielt ab', 'Pause' in pg.inner_text('#btn-pl-play'))
            pg.keyboard.press('Space')

        hb = pg.locator('#handle-start').bounding_box()
        y = hb['y'] + hb['height'] / 2
        goal = min(30.0, dur * 0.2)
        if mobile:
            cdp = ctx.new_cdp_session(pg)
            sx = hb['x'] + hb['width'] / 2
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': sx, 'y': y}]})
            for k in range(1, 11):
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': sx + (x_at(goal) - sx) * k / 10, 'y': y}]})
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        else:
            pg.mouse.move(hb['x'] + hb['width'] / 2, y); pg.mouse.down(); pg.mouse.move(x_at(goal), y, steps=8); pg.mouse.up()
        st = secs(pg.input_value('#sel-start'))
        check(f'{tag}: Anfang per {"Finger" if mobile else "Maus"} gezogen', abs(st - goal) < max(1.0, dur / box['width'] * 2), f'{st}')

        pg.locator('#handle-end').focus()
        e0 = secs(pg.input_value('#sel-end'))
        for _ in range(3):
            pg.keyboard.press('Shift+ArrowLeft')
        e1 = secs(pg.input_value('#sel-end'))
        check(f'{tag}: Ende per Tastatur (3 × −1 s)', abs((e0 - e1) - 3) < 0.11, f'{e0} → {e1}')

        hb = pg.locator('#handle-end').bounding_box()
        pg.mouse.move(hb['x'] + hb['width'] / 2, hb['y'] + 30); pg.mouse.down(); pg.mouse.move(x_at(0), hb['y'] + 30, steps=5); pg.mouse.up()
        st, en = secs(pg.input_value('#sel-start')), secs(pg.input_value('#sel-end'))
        check(f'{tag}: Griffe überholen sich nicht (≥ 3 s)', en - st >= 2.95, f'{st} – {en}')

        pg.fill('#sel-end', case['end']); pg.press('#sel-end', 'Enter')
        pg.fill('#sel-start', case['start']); pg.press('#sel-start', 'Enter')
        st, en = secs(pg.input_value('#sel-start')), secs(pg.input_value('#sel-end'))
        check(f'{tag}: Zeiten eintippen', abs(st - secs(case['start'])) < 1e-6 and abs(en - secs(case['end'])) < 1e-6, f'{st} – {en}')
        pg.fill('#sel-start', 'quatsch'); pg.press('#sel-start', 'Enter')
        check(f'{tag}: ungültige Eingabe markiert', 'invalid' in (pg.get_attribute('#sel-start', 'class') or ''))
        pg.fill('#sel-start', case['start']); pg.press('#sel-start', 'Enter')

        pg.select_option('#set-key', case['keyId'])
        pg.click('#btn-analyze')
        check(f'{tag}: ohne Anfangston: Meldung', 'Anfangston' in pg.inner_text('#prep-error'))
        pg.select_option('#set-start', case['startMidi'])
        check(f'{tag}: Meldung verschwindet mit Anfangston', not pg.is_visible('#prep-error'))
        shot(pg, f'{tag}-3-prepare-set')
        pg.click('#btn-analyze')
        pg.wait_for_selector('#screen-done:not([hidden])', timeout=180000)
        n = pg.evaluate('window.__lastSamples')
        i0 = GRID * math.ceil(secs(case['start']) * SR / GRID - 1e-6)
        i1 = min(round(secs(case['end']) * SR), round(DUR * SR))
        check(f'{tag}: Worker bekommt nur den Ausschnitt', abs(n['n'] - (i1 - i0)) <= 1 and n['sr'] == SR, f"{n['n']} statt {i1 - i0}")
        check(f'{tag}: Knopf „Ausschnitt speichern“', 'Ausschnitt' in pg.inner_text('#btn-save-1'))
        pg.click('#btn-reveal')
        abc = pg.inner_text('#abc-code')
        body = ' '.join(l for l in abc.split('\n') if l and not (len(l) > 1 and l[1] == ':')).strip()
        check(f'{tag}: ABC = Lösung', body == case['abc'], body)
        shot(pg, f'{tag}-4-result')

        pg.click('#btn-new-2')
        check(f'{tag}: Neues Diktat → Start, Angaben zurück', pg.locator('#settings-home #set-key').count() == 1)
        pg.evaluate(DROP, [SMALL, 'dragenter'])
        check(f'{tag}: Hinweis beim Hineinziehen', pg.evaluate("document.body.classList.contains('drop-target')"))
        pg.evaluate(DROP, [SMALL, 'drop'])
        pg.wait_for_selector('#screen-prepare:not([hidden])', timeout=30000)
        check(f'{tag}: Drag & Drop lädt die Datei', pg.inner_text('#prep-name') == 'gezogen.m4a')

        pg.set_input_files('#file-input', os.path.join(a.case, 'alac.m4a'))
        pg.wait_for_selector('#prep-error:not([hidden])', timeout=30000)
        msg = pg.inner_text('#prep-error')
        check(f'{tag}: ALAC: verständliche Meldung, Datei bleibt', 'Apple Lossless' in msg and pg.inner_text('#prep-name') == 'gezogen.m4a', msg)
        pg.click('#btn-prep-back')
        check(f'{tag}: Zurück → Start', pg.is_visible('#screen-setup'))
        check(f'{tag}: keine JavaScript-Fehler', not errors, '; '.join(errors)[:300])
        b.close()


SIZES = {'desk': ({'width': 1920, 'height': 1080}, False), 'lap': ({'width': 1366, 'height': 768}, False),
         'phone': ({'width': 412, 'height': 915}, True)}
for s in a.sizes.split(','):
    run(s, *SIZES[s])
print(f'\n{sum(results)}/{len(results)} Prüfungen ok')
raise SystemExit(0 if all(results) else 1)
