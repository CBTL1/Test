"""I/O gateway between the PLC HMI page (hmi.html) and a ROBOGUIDE robot running the KAREL program PLCBRIDG.

    python io_gateway.py                                   # robot 127.0.0.1:59002, gateway http://127.0.0.1:8091
    python io_gateway.py --robot-port 59002 --allow-origin https://tolstrupby.dk
    python io_gateway.py --serve ../web                    # also serve the HMI page: http://127.0.0.1:8091/hmi.html

The page posts the PLC's 16-byte output image (PLC -> robot, the PROFINET map) every 20 ms; the gateway hands it
to PLCBRIDG over TCP and returns the robot's 16-byte image. Nothing is interpreted here: the bytes are the
PROFINET process image, so the PLC logic and the robot programs see exactly what they will see over PROFINET.
Python standard library only. Version 0.1.0.

Frames on the robot socket (ASCII):
  gateway -> robot  'P' + 32 hex digits (16 bytes)                                  33 characters
  robot -> gateway  'R' + 32 hex digits (16 bytes) + 2 hex digits status            35 characters
                    status bit 0: the remote-operation inputs (UI) could not be simulated on this robot

With --serve (default: a "web" folder next to this script, if there is one) the gateway also serves the HMI
page itself. The page and the gateway then share one origin, so no browser rule on public pages reaching this PC
gets in the way: this is the recommended way to work with ROBOGUIDE.

Only pages from --allow-origin (and the gateway's own pages) may call the gateway (the browser enforces it with CORS): any other website open
in the same browser could otherwise drive the robot's I/O. It listens on 127.0.0.1 only.
"""
from __future__ import annotations

import argparse
import json
import re
import socket
import threading
import time
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json",
        ".xml": "application/xml", ".png": "image/png", ".css": "text/css", ".txt": "text/plain; charset=utf-8"}
HEX32 = re.compile(r"^[0-9a-fA-F]{32}$")
DEFAULT_ORIGINS = ["https://tolstrupby.dk", "http://localhost:5191", "http://127.0.0.1:5191",
                   "http://localhost:8765", "http://127.0.0.1:8765"]


class RobotLink:
    def __init__(self, host: str, port: int):
        self.addr = (host, port)
        self.sock: socket.socket | None = None
        self.lock = threading.Lock()
        self.next_try = 0.0
        self.last_error = "not connected yet"
        self.exchanges = 0

    def exchange(self, out_hex: str) -> tuple[str, int]:
        with self.lock:
            if self.sock is None:
                if time.monotonic() < self.next_try:
                    raise OSError(self.last_error)
                try:
                    self.sock = socket.create_connection(self.addr, timeout=1.0)
                    self.sock.settimeout(0.5)
                except OSError as e:
                    self.next_try, self.last_error = time.monotonic() + 1.0, f"robot {self.addr[0]}:{self.addr[1]}: {e.strerror or e}"
                    raise OSError(self.last_error) from None
            try:
                self.sock.sendall(("P" + out_hex.lower()).encode("ascii"))
                buf = b""
                while len(buf) < 35:
                    part = self.sock.recv(35 - len(buf))
                    if not part:
                        raise OSError("robot closed the connection")
                    buf += part
                s = buf.decode("ascii")
                if s[0] != "R" or not HEX32.match(s[1:33]):
                    raise OSError("bad frame from the robot")
                self.exchanges += 1
                return s[1:33].lower(), int(s[33:35], 16)
            except (OSError, ValueError) as e:
                try:
                    self.sock.close()
                except OSError:
                    pass
                self.sock, self.next_try, self.last_error = None, time.monotonic() + 1.0, str(e)
                raise OSError(self.last_error) from None


def main() -> None:
    ap = argparse.ArgumentParser(description="I/O gateway: PLC HMI page <-> ROBOGUIDE robot (KAREL PLCBRIDG)")
    ap.add_argument("--robot-host", default="127.0.0.1")
    ap.add_argument("--robot-port", type=int, default=59002)
    ap.add_argument("--http", type=int, default=8091)
    ap.add_argument("--allow-origin", action="append", help="page origin allowed to call (repeatable)")
    ap.add_argument("--serve", help="folder with the HMI page files to serve (default: ./web next to this script)")
    a = ap.parse_args()
    origins = set(a.allow_origin or DEFAULT_ORIGINS) | {f"http://127.0.0.1:{a.http}", f"http://localhost:{a.http}"}
    default_web = Path(__file__).resolve().parent / "web"
    web = Path(a.serve).resolve() if a.serve else (default_web if default_web.is_dir() else None)
    if web is not None and not (web / "hmi.html").is_file():
        raise SystemExit(f"--serve {web}: no hmi.html there")
    robot = RobotLink(a.robot_host, a.robot_port)

    class H(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def _cors(self) -> bool:
            origin = self.headers.get("Origin")
            if origin is None:              # not from a browser page (curl, scripts on this PC)
                return True
            if origin not in origins:
                return False
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            return True

        def _json(self, code: int, obj: dict) -> None:
            body = json.dumps(obj).encode()
            self.send_response(code)
            if not self._cors():
                self.end_headers()
                return
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):                # CORS preflight, incl. Chrome's private-network access check
            self.send_response(204)
            if self._cors():
                self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.send_header("Access-Control-Allow-Private-Network", "true")
                self.send_header("Access-Control-Max-Age", "600")
            self.end_headers()

        def do_GET(self):
            path = self.path.split("?", 1)[0]
            if path == "/status" or (path == "/" and web is None):
                return self._json(200, {"gateway": "0.1.0", "robot": f"{robot.addr[0]}:{robot.addr[1]}", "exchanges": robot.exchanges,
                                        "connected": robot.sock is not None, "lastError": robot.last_error,
                                        "serving": str(web) if web else None})
            if web is None:
                return self._json(404, {"ok": False, "error": "not found"})
            if path == "/":
                self.send_response(302)
                self.send_header("Location", "/hmi.html")
                self.end_headers()
                return
            f = (web / path.lstrip("/")).resolve()
            if not f.is_relative_to(web) or not f.is_file():   # stays inside the served folder
                return self._json(404, {"ok": False, "error": "not found"})
            body = f.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", MIME.get(f.suffix.lower(), "application/octet-stream"))
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):
            if self.path != "/io":
                return self._json(404, {"ok": False, "error": "not found"})
            if self.headers.get("Origin") not in (None, *origins):
                return self._json(403, {"ok": False, "error": "origin not allowed"})
            try:
                n = int(self.headers.get("Content-Length", "0"))
                if n > 512:
                    raise ValueError("too long")
                req = json.loads(self.rfile.read(n) or b"{}")
                out = req.get("out") if isinstance(req, dict) else None
                if not isinstance(out, str) or not HEX32.match(out):
                    raise ValueError("out must be 32 hex digits")
            except (ValueError, json.JSONDecodeError) as e:
                return self._json(400, {"ok": False, "error": str(e)})
            try:
                inp, status = robot.exchange(out)
                self._json(200, {"ok": True, "in": inp, "uiSim": not (status & 1)})
            except OSError as e:
                self._json(200, {"ok": False, "error": str(e)})

    srv = ThreadingHTTPServer(("127.0.0.1", a.http), H)
    print(f"I/O gateway 0.1.0 on http://127.0.0.1:{a.http} -> robot {a.robot_host}:{a.robot_port}")
    print(f"HMI page: http://127.0.0.1:{a.http}/hmi.html (from {web})" if web else "HMI page: not served (no --serve folder)")
    print(f"Pages allowed to call: {', '.join(sorted(origins))}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
