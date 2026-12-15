import http.server, os, functools
ROOT="/Users/ethan/code/wafari/dist"; MOCK=os.path.join(os.path.dirname(os.path.abspath(__file__)),"mock.js")
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def end_headers(self):
        self.send_header("Cache-Control","no-store"); super().end_headers()
    def do_GET(self):
        p=self.path.split("?")[0]
        if p in ("/","/index.html"):
            b=open(ROOT+"/index.html","rb").read().replace(b'<script src="app.js"></script>',b'<script src="__mock.js"></script><script src="app.js"></script>')
            self.send_response(200); self.send_header("Content-Type","text/html; charset=utf-8"); self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b); return
        if p=="/__mock.js":
            b=open(MOCK,"rb").read(); self.send_response(200); self.send_header("Content-Type","text/javascript; charset=utf-8"); self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b); return
        super().do_GET()
http.server.ThreadingHTTPServer(("127.0.0.1",4179),functools.partial(H,directory=ROOT)).serve_forever()
