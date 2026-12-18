# PC-to-PC Ethernet link

Work on communication between two PCs connected over Ethernet: the ROBOGUIDE PC (Stream Motion responder) and the
Omniverse / Isaac Sim PC.

## Link test (`link_test.py`)

Checks the cable before any robot software is connected:

1. **Ping** the other PC.
2. **UDP echo test** at 125 Hz (the 8 ms Stream Motion cycle) for 10 minutes: round-trip time, jitter, lost /
   duplicate / out-of-order packets, echoes slower than one cycle, and how evenly this PC sends at 125 Hz.

Needs Python 3.9 or later on both PCs, standard library only. Copy `link_test.py` to both.

### Set up the link (both PCs, once)

Example addresses: these are placeholders; use any private subnet that clashes with nothing on your network.

| PC | Role | Link IP / mask | Gateway |
|---|---|---|---|
| A | runs `test` | `192.168.50.1 / 255.255.255.0` | none |
| B | runs `echo` | `192.168.50.2 / 255.255.255.0` | none |

Set the IP on the link adapter (Settings → Network → Ethernet → IP assignment → Manual).

Firewall: only the PC that runs `echo` needs rules. The `test` PC needs none, because Windows lets the echoes and
ping replies back in as answers to its own traffic. If you swap roles, the other PC needs them too. On a
company-managed PC, check with IT first: group policy may block or remove local rules.

On the `echo` PC, allow ping and the test port from the link subnet only (administrator PowerShell):

```powershell
New-NetFirewallRule -DisplayName "Twin link: ping" -Direction Inbound -Protocol ICMPv4 -IcmpType 8 -RemoteAddress 192.168.50.0/24 -Profile Any -Action Allow
```

```powershell
New-NetFirewallRule -DisplayName "Twin link: UDP test" -Direction Inbound -Protocol UDP -LocalPort 50000 -RemoteAddress 192.168.50.0/24 -Profile Any -Action Allow
```

`-Profile Any` is there because Windows usually classes a direct cable as an "Unidentified network". Remove the
rules when you are done testing:

```powershell
Remove-NetFirewallRule -DisplayName "Twin link: *"
```

### Run it

On PC B (leave it running):

```powershell
python link_test.py echo --bind 192.168.50.2
```

On PC A:

```powershell
python link_test.py test --host 192.168.50.2 --bind 192.168.50.1
```

Then swap roles and run it the other way. Useful options: `--duration 60` for a quick check, `--rate 250` for a
4 ms cycle, `--skip-ping` if ICMP is deliberately blocked, `--rtt-limit-ms` to change the pass limit.

### Reading the result

The test ends with four checks and exits 0 only if all pass:

| Check | Meaning if it fails |
|---|---|
| No packets lost | Cable, adapter, firewall, or the echo side stalled |
| p99 round trip under 1 ms | Slow path: wrong adapter (traffic going over the office network), power saving, or a busy PC |
| No round trip over one cycle (8 ms) | At least one reply would have missed a Stream Motion deadline |
| No send more than one cycle late | This PC could not keep a steady 8 ms rhythm (Windows scheduling, CPU load) |

Per-packet rows (`seq, send_late_ms, rtt_ms`) go to `results/link-test-<time>.csv`, the summary to a `.json` beside
it.

The round-trip time is measured with PC A's own clock, so the two PCs' clocks need not be synchronised.

Loopback self-test on one PC (2026-12-18, 15 s): 0 lost, median 0.14 ms, p99 0.39 ms, max 2.8 ms. This only checks
that the script works; it says nothing about the cable.
