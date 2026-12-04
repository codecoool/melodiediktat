"""Aufnahme-Ablauf mit Fake-Mikrofon (Chrome ohne Bildschirm): Angaben → Aufnahme → Stopp → sofort ausgewertet.

  python3 tools/e2e/mic_e2e.py --wav <kurze WAV, z. B. 25 s> [--url …] [--key E-1M --start 63]
"""
import argparse, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--wav', required=True)
ap.add_argument('--url', default='http://127.0.0.1:8123/melodiediktat/')
ap.add_argument('--key', default='C0M')
ap.add_argument('--start', default='60')
ap.add_argument('--seconds', type=float, default=20)
ap.add_argument('--chrome', default='/usr/bin/google-chrome')
a = ap.parse_args()
ok = []


def check(n, c, i=''):
    ok.append(c)
    print(('OK   ' if c else 'FEHL ') + n + (f'  ({i})' if i else ''), flush=True)


for tag, vp, mobile in [('desk', {'width': 1366, 'height': 768}, False), ('phone', {'width': 412, 'height': 915}, True)]:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=a.chrome, args=[
            '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
            f'--use-file-for-fake-audio-capture={a.wav}%noloop', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile)
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(a.url)
        pg.select_option('#set-key', a.key)
        pg.click('#btn-record')
        check(f'{tag}: ohne Anfangston: Meldung', 'Anfangston' in pg.inner_text('#setup-error'))
        pg.select_option('#set-start', a.start)
        pg.click('#btn-record')
        pg.wait_for_selector('#screen-record:not([hidden])', timeout=10000)
        time.sleep(a.seconds)
        check(f'{tag}: Aufnahme läuft', pg.inner_text('#rec-time') != '0:00', pg.inner_text('#rec-time'))
        pg.click('#btn-stop')
        pg.wait_for_selector('#screen-done:not([hidden])', timeout=120000)
        check(f'{tag}: nach Stopp sofort ausgewertet, „Aufnahme speichern“', pg.inner_text('#btn-save-1') == 'Aufnahme speichern')
        pg.click('#btn-reveal')
        check(f'{tag}: Ergebnis angezeigt', pg.inner_text('#abc-code') != '', pg.inner_text('#result-info'))
        check(f'{tag}: keine JavaScript-Fehler', not errs, '; '.join(errs))
        b.close()
print(f'{sum(ok)}/{len(ok)} ok')
raise SystemExit(0 if all(ok) else 1)
