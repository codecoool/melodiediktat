"""Einfacher Testserver für den lokalen Build: python3 tools/e2e/serve.py [ordner=/home/claude/site] [port=8123]

.ts-Dateien werden als JavaScript ausgeliefert (Worker aus build_local.mjs).
"""
import http.server
import os
import socketserver
import sys

root = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/site'
port = int(sys.argv[2]) if len(sys.argv) > 2 else 8123
os.chdir(root)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.ts': 'text/javascript', '.js': 'text/javascript',
                      '.m4a': 'audio/mp4', '.mp4': 'audio/mp4', '.aac': 'audio/aac', '.webmanifest': 'application/manifest+json'}

    def log_message(self, *args):
        pass


socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('127.0.0.1', port), Handler) as server:
    print(f'http://127.0.0.1:{port}/melodiediktat/', flush=True)
    server.serve_forever()
