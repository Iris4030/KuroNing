#!/usr/bin/env python3
"""Local-only static preview, independent of the chat and the Vite native loader."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def do_GET(self):
        if self.path == '/':
            self.send_response(302)
            self.send_header('Location', '/dev/.preview-build/companion-confirmation-preview.html')
            self.end_headers()
        elif any(part.startswith('.') and part != '.preview-build' for part in self.path.split('?')[0].split('/')):
            self.send_error(404)
        else:
            super().do_GET()
if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 1420), functools.partial(Handler, directory=str(ROOT))).serve_forever()
