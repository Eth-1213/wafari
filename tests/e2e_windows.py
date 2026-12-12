"""Test de bout en bout sous Windows : vraie application, vraies frappes clavier.

L'application est pilotée au clavier par l'API Windows ; le protocole DevTools de WebView2
ne sert qu'à observer son état."""
import ctypes, http.server, os, subprocess, sys, threading, time, winreg
from ctypes import wintypes
from playwright.sync_api import sync_playwright

user32 = ctypes.windll.user32
VK = {"ctrl": 0x11, "shift": 0x10, "enter": 0x0D, "t": 0x54, "w": 0x57, "v": 0x56, "l": 0x4C}
PAGE = b"""<!doctype html><title>Page test</title><body style="margin:0">
<input id="champ" style="position:fixed;left:0;top:0;width:100%;height:120px">
<div style="height:600px"></div>
<img src="http://doubleclick.net/pixel.gif"><script src="http://www.google-analytics.com/analytics.js"></script>"""


class Site(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(PAGE)

    def log_message(self, *args):
        pass


def press(*keys):
    for k in keys:
        user32.keybd_event(VK[k], 0, 0, 0)
    for k in reversed(keys):
        user32.keybd_event(VK[k], 0, 2, 0)
    time.sleep(1.2)


def click(hwnd, x, y):
    point = wintypes.POINT(x, y)
    user32.ClientToScreen(hwnd, ctypes.byref(point))
    user32.SetCursorPos(point.x, point.y)
    user32.mouse_event(1, 1, 0, 0, 0)
    user32.mouse_event(1, -1, 0, 0, 0)
    time.sleep(0.3)
    user32.mouse_event(2, 0, 0, 0, 0)
    user32.mouse_event(4, 0, 0, 0, 0)
    time.sleep(0.8)


def clipboard(text):
    subprocess.run(["powershell", "-NoProfile", "-Command", f"Set-Clipboard -Value '{text}'"], check=True)


failures = []


def enable_devtools(exe_name):
    """Règle WebView2 officielle, posée sur la machine de test uniquement."""
    key = r"Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments"
    for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        with winreg.CreateKey(hive, key) as handle:
            winreg.SetValueEx(handle, exe_name, 0, winreg.REG_SZ, "--remote-debugging-port=9222")


def screenshot(label):
    """Capture d'écran réduite, recopiée dans le journal pour pouvoir la relire."""
    import base64, io
    from PIL import ImageGrab
    image = ImageGrab.grab()
    image.thumbnail((900, 900))
    data = io.BytesIO()
    image.convert("RGB").save(data, "JPEG", quality=55)
    print(f"IMAGE {label} {base64.b64encode(data.getvalue()).decode()}", flush=True)


def stack(parent, depth=0):
    """Fenêtres enfants, de la plus haute à la plus basse."""
    for f in (user32.GetWindow,):
        f.restype = wintypes.HWND
        f.argtypes = [wintypes.HWND, ctypes.c_uint]
    child, rows = user32.GetWindow(parent, 5), []
    while child:
        name = ctypes.create_unicode_buffer(100)
        rect = wintypes.RECT()
        user32.GetClassNameW(wintypes.HWND(child), name, 100)
        user32.GetWindowRect(wintypes.HWND(child), ctypes.byref(rect))
        style = user32.GetWindowLongW(wintypes.HWND(child), -16) & 0xFFFFFFFF
        rows.append(f"{'  ' * depth}{child}:{name.value} [{rect.left},{rect.top},{rect.right},{rect.bottom}] style={style:08x}")
        if depth < 1:
            rows += stack(child, depth + 1)
        child = user32.GetWindow(child, 2)
    return rows


def check(name, ok, detail=""):
    print(f"::{'notice' if ok else 'error'}::{'ok' if ok else 'ECHEC'} {name} {detail}", flush=True)
    if not ok:
        failures.append(name)


def main(exe):
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), Site)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    enable_devtools(os.path.basename(exe))
    journal = open("app.log", "w")
    app = subprocess.Popen([exe], stderr=journal)
    try:
        with sync_playwright() as p:
            import urllib.request
            for _ in range(60):
                try:
                    targets = urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=2).read().decode()
                    if '"page"' in targets:
                        break
                except Exception as error:
                    targets = repr(error)
                time.sleep(1)
            time.sleep(3)
            print("::notice::cibles", " ".join(targets.split())[:1500], flush=True)
            print("::notice::fenetre", user32.FindWindowW(None, "Wafari"), app.poll(), flush=True)
            for _ in range(60):
                try:
                    browser = p.chromium.connect_over_cdp("http://127.0.0.1:9222")
                    break
                except Exception:
                    time.sleep(1)
            else:
                raise RuntimeError(f"DevTools injoignable (application arrêtée : {app.poll()})")
            pages = lambda: [pg for c in browser.contexts for pg in c.pages]
            time.sleep(5)
            ui = None
            for _ in range(30):
                for pg in pages():
                    try:
                        if pg.evaluate("!!document.getElementById('tabs')"):
                            ui = pg
                    except Exception:
                        pass
                if ui:
                    break
                time.sleep(1)
            print("::notice::pages DevTools", [pg.url for pg in pages()], flush=True)
            if not ui:
                raise RuntimeError("interface introuvable")
            tabs = lambda: ui.evaluate("document.querySelectorAll('#tabs .tab').length")
            focus = lambda: ui.evaluate("document.hasFocus()")
            hwnd = user32.FindWindowW(None, "Wafari")
            user32.MoveWindow(hwnd, 0, 0, 1000, 720, True)
            user32.SetForegroundWindow(hwnd)
            time.sleep(1)

            n = tabs()
            press("ctrl", "t")
            check("Ctrl+T au démarrage, sans clic", tabs() == n + 1, f"({n} -> {tabs()}, focus={focus()})")
            click(hwnd, 150, 63)
            n = tabs()
            press("ctrl", "t")
            check("Ctrl+T après un clic dans l'interface", tabs() == n + 1, f"({n} -> {tabs()}, focus={focus()})")
            n = tabs()
            press("ctrl", "w")
            check("Ctrl+W dans l'interface", tabs() == n - 1, f"({n} -> {tabs()})")

            clipboard("http://127.0.0.1:8765/")
            click(hwnd, 150, 63)
            press("ctrl", "l")
            press("ctrl", "v")
            typed = ui.evaluate("document.getElementById('url').value")
            check("Ctrl+V dans la barre d'adresse", "127.0.0.1" in typed, repr(typed))
            if "127.0.0.1" not in typed:
                ui.fill("#url", "http://127.0.0.1:8765/")
                ui.press("#url", "Enter")
            else:
                press("enter")
            time.sleep(5)
            site = None
            for _ in range(10):
                again = p.chromium.connect_over_cdp("http://127.0.0.1:9222")
                site = next((pg for c in again.contexts for pg in c.pages if "127.0.0.1" in pg.url), None)
                if site:
                    break
                time.sleep(1)
            check("la page s'ouvre", site is not None)

            clipboard("collage")
            if site:
                site.evaluate("window.__j=[];for(const t of ['mousedown','keydown','paste'])addEventListener(t,e=>__j.push(t+':'+(e.key||e.clientY)),true)")
            print("EMPILEMENT", " | ".join(stack(hwnd)), flush=True)
            click(hwnd, 600, 160)
            print("EMPILEMENT apres", " | ".join(stack(hwnd)), "overlay=", ui.evaluate("overlayOpen()"), flush=True)
            press("ctrl", "v")
            value = site.evaluate("document.getElementById('champ').value") if site else ""
            check("Ctrl+V dans une page", value == "collage", repr(value))

            check("le clic donne le clavier à la page", not focus())
            n = tabs()
            press("ctrl", "t")
            check("Ctrl+T avec le focus dans la page", tabs() == n + 1, f"({n} -> {tabs()})")
            n = tabs()
            press("ctrl", "w")
            check("Ctrl+W juste après, sans clic", tabs() == n - 1, f"({n} -> {tabs()}, focus={focus()})")

            click(hwnd, 600, 450)
            n = tabs()
            press("ctrl", "w")
            check("Ctrl+W ferme l'onglet de la page", tabs() == max(1, n - 1), f"({n} -> {tabs()})")
            n = tabs()
            press("ctrl", "t")
            check("Ctrl+T après fermeture d'une page", tabs() == n + 1, f"({n} -> {tabs()}, focus={focus()})")

            blocked = ui.evaluate("state.blocked")
            check("publicités bloquées", blocked >= 2, f"({blocked})")

            rules = 0
            for _ in range(60):
                rules = ui.evaluate("window.__TAURI__.core.invoke('filters_status').then(s => s.rules)")
                if rules > 30000:
                    break
                time.sleep(2)
            check("listes EasyList chargées", rules > 30000, f"({rules} règles)")
            ui.fill("#url", "http://127.0.0.1:8765/")
            ui.press("#url", "Enter")
            before_blocked = ui.evaluate("state.blocked")
            time.sleep(6)
            now_blocked = ui.evaluate("state.blocked")
            check("publicités bloquées par les listes", now_blocked >= before_blocked + 2, f"({before_blocked} -> {now_blocked})")

            def shortcut_opens_tab(name):
                before = tabs()
                press("ctrl", "t")
                check(name, tabs() == before + 1, f"({before} -> {tabs()}, focus interface={focus()})")

            def away_and_back():
                other = subprocess.Popen(["notepad.exe"])
                time.sleep(3)
                user32.SetForegroundWindow(user32.GetForegroundWindow())
                other.kill()
                time.sleep(1)
                user32.SetForegroundWindow(hwnd)
                time.sleep(1.5)

            away_and_back()
            shortcut_opens_tab("Ctrl+T au retour d'une autre fenêtre (page de départ)")
            user32.ShowWindow(hwnd, 6)
            time.sleep(1.5)
            user32.ShowWindow(hwnd, 9)
            user32.SetForegroundWindow(hwnd)
            time.sleep(1.5)
            shortcut_opens_tab("Ctrl+T après réduction de la fenêtre")

            ui.fill("#url", "http://127.0.0.1:8765/")
            ui.press("#url", "Enter")
            time.sleep(5)
            click(hwnd, 600, 450)
            away_and_back()
            shortcut_opens_tab("Ctrl+T au retour d'une autre fenêtre (page web)")

            ui.fill("#url", "http://127.0.0.1:8765/")
            ui.press("#url", "Enter")
            time.sleep(5)
            app.kill()
            app.wait()
            time.sleep(2)
            app = subprocess.Popen([exe], stderr=journal)
            time.sleep(12)
            browser = p.chromium.connect_over_cdp("http://127.0.0.1:9222")
            ui = next(pg for pg in pages() if "tauri" in pg.url)
            hwnd = user32.FindWindowW(None, "Wafari")
            user32.SetForegroundWindow(hwnd)
            time.sleep(1.5)
            shortcut_opens_tab("Ctrl+T après relance avec un onglet restauré")
    finally:
        app.kill()
        server.shutdown()
        journal.close()
        print(open("app.log", errors="replace").read()[:6000], flush=True)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main(sys.argv[1])
