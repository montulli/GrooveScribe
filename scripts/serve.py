"""Local dev server for GrooveScribe (`npm run serve` -> http://localhost:8000).

Like `python3 -m http.server`, plus a `Cache-Control: no-cache` header, so the browser checks every file
with the server on each page load: an edited stylesheet or script shows up on a plain refresh instead of
the browser reusing a stale cached copy. Unchanged files still come back as a cheap 304.
Threaded, so the large soundfont files do not hold up other requests.
"""

import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class NoCacheHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    print(f"Serving GrooveScribe at http://localhost:{PORT}/", flush=True)
    ThreadingHTTPServer(("", PORT), NoCacheHandler).serve_forever()
