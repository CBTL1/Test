"""PC-to-PC Ethernet link test: ping, then a fixed-rate UDP echo test.

Standard library only (Python 3.9+). Run the echo side on one PC and the test side on the other.

  PC B (echo):  python link_test.py echo --bind 192.168.50.2
  PC A (test):  python link_test.py test --host 192.168.50.2

The test side
  1. pings the other PC (fails fast if it cannot be reached), then
  2. sends one UDP packet per cycle (default 125 Hz = 8 ms, the Stream Motion period) for a set time
     (default 10 minutes), and times each echo with its own clock, so no clock sync is needed.

It reports round-trip time, jitter, lost / duplicate / out-of-order packets, echoes slower than one cycle,
and how evenly this PC managed to send at the requested rate. Per-packet rows go to a CSV and the summary
to a JSON file under results/.

The addresses above are placeholders: use the static IPs you gave the link adapters.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import platform
import re
import select
import socket
import statistics
import struct
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

MAGIC = b"TWLK"
VERSION = 1
HEADER = struct.Struct("!4sHIQ")  # magic, version, sequence number, send time (ns, sender's clock)
DEFAULT_PORT = 50000
SPIN_NS = 2_000_000  # busy-wait the last 2 ms before each send for accurate pacing


# --------------------------------------------------------------------------------------------- helpers

def high_res_timer(enable: bool) -> None:
    """Ask Windows for 1 ms timer resolution so select()/sleep wake on time. No-op elsewhere."""
    if os.name != "nt":
        return
    try:
        import ctypes

        winmm = ctypes.WinDLL("winmm")
        (winmm.timeBeginPeriod if enable else winmm.timeEndPeriod)(1)
    except OSError:
        pass


def percentile(sorted_values: list[float], p: float) -> float:
    if not sorted_values:
        return math.nan
    k = (len(sorted_values) - 1) * p / 100.0
    lo, hi = math.floor(k), math.ceil(k)
    if lo == hi:
        return sorted_values[lo]
    return sorted_values[lo] + (sorted_values[hi] - sorted_values[lo]) * (k - lo)


def describe(values_ms: list[float]) -> dict:
    if not values_ms:
        return {}
    s = sorted(values_ms)
    return {
        "min": s[0],
        "mean": statistics.fmean(s),
        "median": percentile(s, 50),
        "p99": percentile(s, 99),
        "p99_9": percentile(s, 99.9),
        "max": s[-1],
        "stdev": statistics.pstdev(s),
    }


# --------------------------------------------------------------------------------------------- step 1: ping

def run_ping(host: str, count: int) -> bool:
    print(f"\n== Step 1: ping {host} ({count} packets) ==")
    if platform.system() == "Windows":
        cmd = ["ping", "-n", str(count), "-w", "1000", host]
    else:
        cmd = ["ping", "-c", str(count), "-W", "1", host]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=count * 2 + 10)
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(f"ping could not run: {exc}")
        return False
    print(out.stdout.strip())
    # Windows ping exits 0 even for "Destination host unreachable", so look for real replies (they carry TTL).
    replies = len(re.findall(r"ttl[=\s]", out.stdout, flags=re.IGNORECASE))
    ok = replies > 0
    print(f"-> {'OK' if ok else 'FAIL'}: {replies}/{count} replies")
    if not ok:
        print("   Check the cable, both static IPs/subnet masks, and that the other PC's firewall allows ICMP echo "
              "(see README).")
    return ok


# --------------------------------------------------------------------------------------------- step 2: echo test

def run_echo(bind: str, port: int) -> None:
    """Echo every valid test packet straight back to its sender."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 1 << 20)
    sock.bind((bind, port))
    print(f"Echo server on {bind}:{port} (UDP). Ctrl+C to stop.")
    high_res_timer(True)
    count, peers = 0, set()
    try:
        while True:
            data, addr = sock.recvfrom(65535)
            if len(data) < HEADER.size or data[:4] != MAGIC:
                continue  # ignore anything that is not ours
            sock.sendto(data, addr)
            count += 1
            if addr not in peers:
                peers.add(addr)
                print(f"  echoing for {addr[0]}:{addr[1]}")
            if count % 7500 == 0:
                print(f"  {count} packets echoed")
    except KeyboardInterrupt:
        print(f"\nStopped after {count} packets.")
    finally:
        high_res_timer(False)
        sock.close()


def run_test(args: argparse.Namespace) -> int:
    period_ns = round(1e9 / args.rate)
    total = round(args.duration * args.rate)
    size = max(args.size, HEADER.size)
    pad = bytes(size - HEADER.size)

    print(f"\n== Step 2: UDP echo test to {args.host}:{args.port} ==")
    print(f"{args.rate:g} Hz ({period_ns / 1e6:.3f} ms), {args.duration:g} s = {total} packets of {size} bytes. "
          "Ctrl+C stops early and still reports.")

    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 1 << 20)
    if args.bind:
        sock.bind((args.bind, 0))
    sock.connect((args.host, args.port))
    sock.setblocking(False)

    sched_ns = [0] * total  # when each packet was due
    sent_ns = [0] * total   # when it actually left
    recv_ns = [0] * total   # when its first echo arrived (0 = never)
    dup = out_of_order = foreign = errors = 0
    last_seq = -1

    def drain() -> None:
        nonlocal dup, out_of_order, foreign, errors, last_seq
        while True:
            try:
                data = sock.recv(65535)
            except BlockingIOError:
                return
            except ConnectionResetError:
                # Windows reports an ICMP "port unreachable" this way: nothing is listening on the echo side yet.
                errors += 1
                continue
            now = time.perf_counter_ns()
            if len(data) < HEADER.size:
                foreign += 1
                continue
            magic, ver, seq, _t = HEADER.unpack_from(data)
            if magic != MAGIC or ver != VERSION or seq >= total:
                foreign += 1
                continue
            if recv_ns[seq]:
                dup += 1
                continue
            recv_ns[seq] = now
            if seq < last_seq:
                out_of_order += 1
            last_seq = max(last_seq, seq)

    high_res_timer(True)
    start = time.perf_counter_ns() + 50_000_000  # first packet 50 ms from now
    next_report = start + 10_000_000_000
    sent = 0
    try:
        for seq in range(total):
            due = start + seq * period_ns
            # Wait for the slot, timestamping echoes as soon as they arrive.
            while True:
                now = time.perf_counter_ns()
                remaining = due - now
                if remaining <= 0:
                    break
                if remaining > SPIN_NS:
                    select.select([sock], [], [], (remaining - SPIN_NS) / 1e9)
                drain()
            t = time.perf_counter_ns()
            try:
                sock.send(HEADER.pack(MAGIC, VERSION, seq, t) + pad)
            except OSError:
                errors += 1
            sched_ns[seq], sent_ns[seq] = due, t
            sent = seq + 1
            drain()
            if t >= next_report:
                got = sum(1 for r in recv_ns[:sent] if r)
                print(f"  {(t - start) / 1e9:6.0f} s  sent {sent:7d}  echoed {got:7d}  missing {sent - got}")
                next_report += 10_000_000_000
        # Give the last echoes time to come back.
        end = time.perf_counter_ns() + 1_000_000_000
        while time.perf_counter_ns() < end:
            select.select([sock], [], [], 0.05)
            drain()
    except KeyboardInterrupt:
        print("\nStopped early.")
    finally:
        high_res_timer(False)
        sock.close()

    return report(args, period_ns, sent, size, sched_ns, sent_ns, recv_ns, dup, out_of_order, foreign, errors)


def report(args, period_ns, sent, size, sched_ns, sent_ns, recv_ns, dup, out_of_order, foreign, errors) -> int:
    if sent == 0:
        print("Nothing was sent.")
        return 2
    rtt_ms = [(recv_ns[i] - sent_ns[i]) / 1e6 for i in range(sent) if recv_ns[i]]
    received = len(rtt_ms)
    lost = sent - received
    late_send_ms = [(sent_ns[i] - sched_ns[i]) / 1e6 for i in range(sent)]
    rtt_diffs = [abs(b - a) for a, b in zip(rtt_ms, rtt_ms[1:])]
    cycle_ms = period_ns / 1e6
    over_cycle = sum(1 for r in rtt_ms if r > cycle_ms)
    late_sends = sum(1 for d in late_send_ms if d > cycle_ms)

    rtt = describe(rtt_ms)
    pacing = describe(late_send_ms)
    checks = {
        "no packets lost": lost == 0,
        f"p99 round trip under {args.rtt_limit_ms:g} ms": received > 0 and rtt["p99"] < args.rtt_limit_ms,
        f"no round trip over one cycle ({cycle_ms:g} ms)": received > 0 and over_cycle == 0,
        f"no send more than one cycle late": late_sends == 0,
    }

    print(f"\n== Result ({sent} sent, {received} echoed) ==")
    print(f"Lost: {lost} ({100 * lost / sent:.3f} %)   duplicates: {dup}   out of order: {out_of_order}   "
          f"foreign packets: {foreign}   socket errors: {errors}")
    if rtt:
        print("Round trip (ms):  min {min:.3f}  mean {mean:.3f}  median {median:.3f}  p99 {p99:.3f}  "
              "p99.9 {p99_9:.3f}  max {max:.3f}".format(**rtt))
        print(f"Jitter (ms):      stdev {rtt['stdev']:.3f}  mean change between packets "
              f"{statistics.fmean(rtt_diffs) if rtt_diffs else 0:.3f}")
        print(f"Round trips over one cycle ({cycle_ms:g} ms): {over_cycle}")
    print("Send pacing on this PC, lateness vs schedule (ms):  median {median:.3f}  p99 {p99:.3f}  "
          "max {max:.3f}".format(**pacing))
    print(f"Sends more than one cycle late: {late_sends}")
    if errors:
        print("Socket errors usually mean the echo side was not running or a firewall rejected the packets.")
    print()
    for name, ok in checks.items():
        print(f"  [{'OK  ' if ok else 'FAIL'}] {name}")

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    csv_path = out_dir / f"link-test-{stamp}.csv"
    json_path = out_dir / f"link-test-{stamp}.json"
    with csv_path.open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["seq", "send_late_ms", "rtt_ms"])
        for i in range(sent):
            w.writerow([i, f"{(sent_ns[i] - sched_ns[i]) / 1e6:.4f}",
                        f"{(recv_ns[i] - sent_ns[i]) / 1e6:.4f}" if recv_ns[i] else ""])
    summary = {
        "time_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "this_pc": platform.node(),
        "host": args.host,
        "port": args.port,
        "rate_hz": args.rate,
        "duration_s_requested": args.duration,
        "packet_bytes": size,
        "sent": sent,
        "received": received,
        "lost": lost,
        "duplicates": dup,
        "out_of_order": out_of_order,
        "foreign_packets": foreign,
        "socket_errors": errors,
        "rtt_ms": rtt,
        "rtt_mean_change_ms": statistics.fmean(rtt_diffs) if rtt_diffs else None,
        "rtt_over_one_cycle": over_cycle,
        "send_late_ms": pacing,
        "sends_over_one_cycle_late": late_sends,
        "checks": checks,
    }
    json_path.write_text(json.dumps(summary, indent=2))
    print(f"\nSaved {csv_path} and {json_path}")
    return 0 if all(checks.values()) else 1


# --------------------------------------------------------------------------------------------- CLI

def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="mode", required=True)

    e = sub.add_parser("echo", help="run on the far PC: echo test packets back")
    e.add_argument("--bind", required=True,
                   help="this PC's IP on the link adapter (so the echo is not exposed on other networks)")
    e.add_argument("--port", type=int, default=DEFAULT_PORT)

    t = sub.add_parser("test", help="run on the near PC: ping, then the timed echo test")
    t.add_argument("--host", required=True, help="the echo PC's IP on the link")
    t.add_argument("--port", type=int, default=DEFAULT_PORT)
    t.add_argument("--bind", help="this PC's IP on the link adapter (optional; forces the link adapter)")
    t.add_argument("--rate", type=float, default=125.0, help="packets per second (default 125 = 8 ms cycle)")
    t.add_argument("--duration", type=float, default=600.0, help="seconds (default 600 = 10 minutes)")
    t.add_argument("--size", type=int, default=200, help="packet size in bytes (default 200)")
    t.add_argument("--rtt-limit-ms", type=float, default=1.0, help="pass limit for p99 round trip (default 1 ms)")
    t.add_argument("--ping-count", type=int, default=10)
    t.add_argument("--skip-ping", action="store_true", help="skip step 1")
    t.add_argument("--out", default=str(Path(__file__).with_name("results")), help="folder for CSV and JSON")

    args = p.parse_args()
    if args.mode == "echo":
        run_echo(args.bind, args.port)
        return 0
    if not args.skip_ping and not run_ping(args.host, args.ping_count):
        print("\nStopping: fix step 1 first (or use --skip-ping if ICMP is deliberately blocked).")
        return 2
    return run_test(args)


if __name__ == "__main__":
    sys.exit(main())
