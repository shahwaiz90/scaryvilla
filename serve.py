"""Local dev server for Scary Villa with caching disabled (so edits show up on reload).

Usage: python3 serve.py [port]   (default 8770; if it's busy, the next free port is used)
"""
import errno, http.server, sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
for p in range(port, port + 20):
    try:
        server = http.server.ThreadingHTTPServer(('', p), NoCache)
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise
        print(f'Port {p} is busy, trying {p + 1}…')
        continue
    print(f'Scary Villa running at http://localhost:{p}  (Ctrl+C to stop)')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    break
else:
    sys.exit(f'No free port found between {port} and {port + 19}.')
