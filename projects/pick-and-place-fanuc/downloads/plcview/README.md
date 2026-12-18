# PLC HMI and ROBOGUIDE link (v0.1.0)

The dummy PLC runs in the browser on the FANUC page's **PLC HMI** (`hmi.html`, live at
<https://tolstrupby.dk/projects/pick-and-place-fanuc/hmi.html>). It behaves like the S7-1500 code in `../plc`
and exchanges the cell's **16 + 16 byte PROFINET image**: the same bytes, bits and low-byte-first group values as
on the real cell. The robot behind that image is either:

| Robot | How | Needs |
|---|---|---|
| **3D twin** (default) | A virtual robot controller in the page (`vrc.js`) answers the image like the R-30iB Plus: remote-operation signals, PNS program start, `PNS0001` with its case handshake. The 3D robot executes each case with the TP program's moves | Nothing: open the page |
| **ROBOGUIDE** | `io_gateway.py` on your PC serves the HMI page at <http://127.0.0.1:8091/hmi.html>; the page posts the image to it; the gateway passes it to the KAREL program `PLCBRIDG` on the virtual robot, which applies it to UI1–18, DI1–8, GI1–2 and returns UO1–20, DO1–8, GO1–3 | ROBOGUIDE with the cell (`../ROBOGUIDE-SETUP.md`), KAREL and socket messaging options, Python 3.10+, Chrome or Edge |

```
Browser: http://127.0.0.1:8091/hmi.html (dummy PLC + HMI, served by the gateway)
   │  HTTP, 16-byte image each 20 ms         same origin; 127.0.0.1 only
   ▼
io_gateway.py  (127.0.0.1:8091)
   │  TCP, 'P'+32 hex  →  'R'+32 hex+status
   ▼
ROBOGUIDE robot: KAREL PLCBRIDG  →  UI / DI / GI (simulated)  →  PNS0001 and the cases
```

## Files

| File | Content |
|---|---|
| `../../hmi.html`, `../../hmi.js` | The HMI page and its scan loop (links: 3D twin, gateway) |
| `../../plc.js` | Dummy PLC: robot module (fixed UOP inputs, fault reset with cycle stop, PNS start, case handshake, timeouts, events) and the cell (state machine, Resetting, Execute, part tracking, auto cycle, audit) |
| `../../vrc.js` | Virtual robot controller on the byte image (remote operation, PNS, `PNS0001`) |
| `io_gateway.py` | The gateway (Python standard library only); `--serve <folder>` serves the HMI page (default `./web`, which the download contains) |
| `karel/plcbridg.kl` | KAREL socket server for the ROBOGUIDE robot (**not compiled yet**) |
| `fake_karel.mjs`, `timed_runner.mjs` | Stand-in for PLCBRIDG (no ROBOGUIDE): `node fake_karel.mjs` |
| `test_plc_vrc.mjs` | `node test_plc_vrc.mjs`: the PLC against the virtual controller, 11 checks |

## Connect the HMI to ROBOGUIDE

Do this in the workcell from `../ROBOGUIDE-SETUP.md` after `TESTCYC` has run.

1. **Robot I/O as on the real cell:** remote operation (UOP) enabled, Remote, program select **PNS**, production
   start by UOP (ROBOGUIDE-SETUP step 4). The PROFINET assignment itself is not needed: PLCBRIDG sets the signals.
2. **Options** on the virtual robot: KAREL and socket messaging. The robot restarts.
3. **Server tag:** SETUP > Host Comm > [SHOW] Servers > **S3**: protocol **SM**, port **59002**, startup state
   **START**, then STARTED (or cold start).
4. **Compile and load `karel/plcbridg.kl`** with ROBOGUIDE's KAREL translator (Cell Browser: add the file to the
   robot and build), which loads `PLCBRIDG.PC`. It is **not compiled yet**: fix what the translator reports.
   Likely spots: the port-type names from `kliotyps` (`io_uopin`, `io_uopout`, `io_din`, `io_dout`, `io_gpin`,
   `io_gpout`), the fixed-length `READ sock (req::33)`, and `2 ** n` in `getbit`/`putbit`.
5. **Run PLCBRIDG** as its own task (SELECT, then run it; or a TP program with `RUN PLCBRIDG`). Leave `PNS0001`
   stopped: the PLC starts it.
6. **Start the gateway** on the same PC: `python plcview/io_gateway.py` (from the unzipped download, which has the
   page in `plcview/web`). If ROBOGUIDE gives the server another local port, find it with
   `netstat -ano | findstr LISTENING` and pass `--robot-port`.
7. **Open <http://127.0.0.1:8091/hmi.html>**. The page finds its gateway and selects Robot = **ROBOGUIDE via
   gateway** by itself; the link line shows "up · ROBOGUIDE, KAREL PLCBRIDG".
8. **Start** (the PLC starts `PNS0001` over PNS and runs case 1), **Confirm parts in rack**, **Start**, then the
   cylinder buttons or **Auto cycle**. In ROBOGUIDE set R[30] = 1 first if the gripper should be simulated.

If the link line says "UI not simulated", this controller does not let KAREL simulate the remote-operation inputs:
start `PNS0001` on the pendant; cases, hold through the program and results still work.

**Why the gateway serves the page:** a public https page calling a service on your own PC is blocked by some
browsers and allowed by others (Chrome's private-network rules). Served by the gateway, page and gateway share one
origin and nothing is blocked. The gateway still answers the live site and the local previews (`--allow-origin`,
with the private-network permission Chrome asks for), but the built-in browser used for testing here blocked that
path, so treat it as a convenience, not the way to rely on.

## What was tested here

Without ROBOGUIDE (none on this laptop), 2026-12-16:
- `test_plc_vrc.mjs`: PNS start, reset with part confirmation, single job, swap, missed grip (alarm, Clear refused
  until acknowledged, restart), hold through UI2, auto cycle, robot fault: 11 of 11.
- The HMI page with the 3D twin: PNS start and jobs with the 3D robot, byte image checked (CMDENBL, PROGRUN,
  SNO1, Case busy, Part held, echo, step).
- The whole gateway chain: HMI page → `io_gateway.py` → TCP frames → `fake_karel.mjs`: PNS start over the link, a
  job (8.3 s) and a swap (15.5 s); bad input refused; an unknown origin gets no CORS permission.
- 2026-12-18: the page served by the gateway (same origin, link selected automatically, a job in 8.3 s), also from
  the unzipped public download with the gateway's defaults; path traversal refused. The live https page calling
  the gateway was blocked by the test browser (`ERR_BLOCKED_BY_CLIENT`); not tried in Chrome or Edge.

**Not tested:** `plcbridg.kl` on a controller (not compiled), and ROBOGUIDE's behaviour for simulated UI.
