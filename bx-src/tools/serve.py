"""Static dev server for BX with correct MIME types for .mjs and .wasm.

Usage, from the repo root: python3 bx-src/tools/serve.py [port] [folder]
Serves the whole site the way GitHub Pages does, so the built game is at /bx/.
"""

import functools
import http.server
import sys

Handler = http.server.SimpleHTTPRequestHandler
Handler.extensions_map.update(
    {
        ".mjs": "text/javascript",
        ".js": "text/javascript",
        ".wasm": "application/wasm",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".whl": "application/zip",
    }
)

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
folder = sys.argv[2] if len(sys.argv) > 2 else "."
handler = functools.partial(Handler, directory=folder)
# The game asks for a dozen files at once, and Python queues only five: the rest would be refused.
http.server.ThreadingHTTPServer.request_queue_size = 128
http.server.ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
