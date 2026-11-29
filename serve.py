"""Local dev server for Scary Villa with caching disabled (so edits show up on reload)."""
import http.server, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
print(f'Scary Villa running at http://localhost:{port}')
http.server.ThreadingHTTPServer(('', port), NoCache).serve_forever()
