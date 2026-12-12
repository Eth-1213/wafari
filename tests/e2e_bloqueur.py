"""Vérifie le bloqueur dans la vraie application, sous Windows.

L'interface et la page sont pilotées par le protocole DevTools de WebView2 ; ce test ne
couvre donc ni la souris ni le clavier."""
import http.server, os, subprocess, sys, threading, time, urllib.request, winreg
from playwright.sync_api import sync_playwright

PAGE = b"""<!doctype html><title>Page test</title><body><p>Bonjour</p>
<img src="http://doubleclick.net/pixel.gif?1">
<script src="http://www.google-analytics.com/analytics.js?1"></script>
<script>setTimeout(function () {
  new Image().src = "http://doubleclick.net/pixel.gif?2";
  var s = document.createElement("script");
  s.src = "http://www.google-analytics.com/analytics.js?2";
  document.body.appendChild(s);
}, 2000);</script>"""


class Site(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(PAGE)

    def log_message(self, *args):
        pass


failures = []


def check(name, ok, detail=""):
    print(f"::{'notice' if ok else 'error'}::{'ok' if ok else 'ECHEC'} {name} {detail}", flush=True)
    if not ok:
        failures.append(name)


def main(exe):
    # Règle WebView2 officielle, posée sur la machine de test uniquement.
    key = r"Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments"
    for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        with winreg.CreateKey(hive, key) as handle:
            winreg.SetValueEx(handle, os.path.basename(exe), 0, winreg.REG_SZ, "--remote-debugging-port=9222")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), Site)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    app = subprocess.Popen([exe])
    try:
        for _ in range(60):
            try:
                if '"page"' in urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=2).read().decode():
                    break
            except OSError:
                pass
            time.sleep(1)
        time.sleep(3)
        with sync_playwright() as p:
            browser = p.chromium.connect_over_cdp("http://127.0.0.1:9222")
            ui = None
            for _ in range(30):
                for pg in (pg for c in browser.contexts for pg in c.pages):
                    if pg.evaluate("!!document.getElementById('tabs')"):
                        ui = pg
                if ui:
                    break
                time.sleep(1)

            rules = 0
            for _ in range(60):
                rules = ui.evaluate("window.__TAURI__.core.invoke('filters_status').then(s => s.rules)")
                if rules > 30000:
                    break
                time.sleep(2)
            check("listes chargées", rules > 30000, f"({rules} règles)")

            blocked = lambda: ui.evaluate("state.blocked")
            ui.fill("#url", "http://127.0.0.1:8765/")
            ui.press("#url", "Enter")
            time.sleep(8)
            check("publicités bloquées dès la première page", blocked() >= 4, f"({blocked()} sur 4)")
            check("pas de page vide dans l'historique", ui.locator("#back").is_disabled())

            again = p.chromium.connect_over_cdp("http://127.0.0.1:9222")
            site = next((pg for c in again.contexts for pg in c.pages if "127.0.0.1" in pg.url), None)
            check("la page est chargée", site is not None and site.evaluate("document.title") == "Page test")
            if site:
                size = site.evaluate("[...document.querySelectorAll('style')].reduce((n, s) => n + s.textContent.length, 0)")
                check("règles de masquage injectées", size > 1000, f"({size} caractères)")

            ui.evaluate("SET.shield = false; pushShield()")
            time.sleep(1)
            before = blocked()
            ui.click("#reloadBtn")
            time.sleep(8)
            check("bloqueur désactivable", blocked() == before, f"({before} -> {blocked()})")
            ui.evaluate("SET.shield = true; pushShield()")
    finally:
        app.kill()
        server.shutdown()
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main(sys.argv[1])
