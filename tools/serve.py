# Local test server with caching off (so edited ES modules always reload). Usage: python tools/serve.py [port]
import sys, os, http.server, functools
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
H.extensions_map.update({'.webp': 'image/webp', '.mjs': 'text/javascript', '.js': 'text/javascript'})
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8796
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=root)).serve_forever()
