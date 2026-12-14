# ROBOGUIDE setup guide: FANUC M-10iD/12 pick-and-place cell (v0.1.0)

Step by step from an empty ROBOGUIDE to a virtual cell that runs the real robot program, and to the
**All of above** backup taken from it. Menu names follow ROBOGUIDE V9 and the R-30iB Plus pendant; they can
differ slightly between versions. Values come from `robot/SETUPCEL.ls` and the documentation page (https://tolstrupby.dk/projects/pick-and-place-fanuc/docs.html).

**Why there is no ready-made backup in this package:** an All-of-above backup (`SYSVARS.SV`, `SYSFRAME.SV`,
`NUMREG.VR`, `POSREG.VR`, `DIOCFGSV.IO`, compiled `.TP` programs …) is a binary dump that only a FANUC controller
writes, real or virtual, in the format of its software version. The backup you keep is the one this guide ends with.

## What you need

| Item | Where |
|---|---|
| ROBOGUIDE with HandlingPRO, licensed | FANUC |
| The real controller's software version | Robot pendant: MENU > STATUS > Version ID (**TODO**) |
| `robot/*.ls` | 13 TP programs |
| `stl/*.stl` | Cell CAD in millimetres (below) |

## 1. Create the workcell

1. **File > New Cell** > **HandlingPRO**, name it `PickPlace_M10iD12`.
2. Robot creation method: **Create a new robot with the default HandlingPRO config**.
3. Robot software version: the real controller's (a backup restores only onto the same or a compatible
   version). Application: **HandlingTool**.
4. Robot model: **M-10iD/12**.
5. Software options: tick the ones the real robot has or will have (list at the end), so the virtual controller
   and its backup match the real one.
6. Finish; the virtual controller boots.

## 2. The cell CAD

All files are binary STL in millimetres. Each file's origin is the frame the robot program uses, so its location
is simply that frame. Locations are in the **robot world frame** (FANUC world: on the J1 axis at J2 height,
450 mm above the bottom of the base). The robot base stands on the 20 mm plate, so the table top is at Z −470.

| File | Add as | Location X, Y, Z (mm) | W, P, R (°) | Colour |
|---|---|---|---|---|
| `table.stl` | Fixture | 550, 0, −470 | 0, 0, 0 | light grey |
| `robot_plate.stl` | Fixture | 0, 0, −450 | 0, 0, 0 | dark grey |
| `rack.stl` | Fixture | 920, −450, −450 | 0, 0, 90 | aluminium (origin = UFRAME1) |
| `stand.stl` | Fixture | 620, 560, −298 | 0, 0, 0 | aluminium (origin = UFRAME2) |
| `cylinder_red.stl` | Part (or fixture) | 920, −450, −450 | 0, 0, 0 | red, rack slot 1 |
| `cylinder_yellow.stl` | Part (or fixture) | 920, −320, −450 | 0, 0, 0 | yellow, rack slot 2 |
| `cylinder_green.stl` | Part (or fixture) | 920, −190, −450 | 0, 0, 0 | green, rack slot 3 |
| `3fg15_open.stl` | Tooling UT:1, CAD | 0, 0, 0 (on the faceplate) | 0, 0, 0 | white |
| `3fg15_closed.stl` | Tooling UT:1, closed CAD | 0, 0, 0 | 0, 0, 0 | white |

Steps:
1. **Cell Browser > Fixtures > Add Fixture > Single CAD File**, pick the file, then on its property page set
   **Location** and **Colour** from the table. Tick **Show Features**/collision as you prefer.
2. **Check the origin first:** after adding `robot_plate.stl`, the robot base must stand exactly on the plate.
   If it floats or sinks 450 mm, this ROBOGUIDE puts the workcell origin elsewhere than the robot world frame:
   either move the robot (robot properties > Location) so its base sits on the plate, or add the difference to
   every Z in the table.
3. **Tooling:** Cell Browser > the robot > **Tooling > UT: 1** > properties. CAD file `3fg15_open.stl`,
   location 0, 0, 0, 0, 0, 0 (the faceplate). On the **Simulation** tab, give `3fg15_closed.stl` as the
   actuated (closed) CAD. On the **UTOOL** tab, tick **Edit UTOOL** and enter 0, 0, 152.2, 0, 0, 0
   (`SETUPCEL` writes the same values, so either order works). The fingertips' contact diameter is 80 mm open
   and 50 mm closed, as in the program.
4. **Parts (optional, for a visual pick simulation):** **Cell Browser > Parts > Add Part > Single CAD File**
   for each cylinder. On the rack fixture's **Parts** tab, tick the three cylinders and give their offsets in the
   rack frame: red 0, 0, 0; yellow 130, 0, 0; green 260, 0, 0. On the stand's Parts tab allow all three at
   0, 0, 0. On the tooling's Parts tab allow all three at offset **0, 0, 227.2, 180, 0, 0**: the cylinder's bottom
   is 75 mm beyond the TCP along the tool Z (which points down), and W 180 turns the cylinder's own Z back up. Showing a pick needs ROBOGUIDE's
   simulation pickup/drop instructions in a copy of `TESTCYC`; the robot program itself does not contain them.
   Without parts, add the cylinders as fixtures: enough for reach and collision checks.

The layout is identical to the web demo (https://tolstrupby.dk/projects/pick-and-place-fanuc/).

## 3. Load the programs

1. **Cell Browser > the robot > Programs > right-click > Load Program**, select all 13 files in `robot/`.
   ROBOGUIDE translates `.ls` files when it loads them. If it refuses, tick the ASCII program loading option for
   the virtual robot (options list) and load again.
2. Check the list: `PNS0001`, `CASEWAIT`, `CASEEND`, `C001INIT`, `C010PKRK`, `C020PLST`, `C030PKST`,
   `C040PLRK`, `C090HOME`, `GRIPCLS`, `GRIPOPN`, `SETUPCEL`, `TESTCYC`.
3. If a line is reported as a syntax error, fix it in `make_ls.py` and regenerate (`python make_ls.py robot`),
   so the source stays the single place to edit. Please report such lines: the programs were not compiled before.

## 4. Configure the virtual controller

1. **Registers and I/O comments** (optional, the programs already carry them in brackets): see the documentation page "Robot
   setup" item 4.
2. **Payloads:** MENU > SETUP > Payload: schedule 1 = 3FG15 + adapter, schedule 2 = with a cylinder
   (**TODO** masses; use the 3FG15 datasheet mass for 1 until known).
3. **Remote start** (for running `PNS0001` like the PLC would): SYSTEM > Config: Remote/Local = Remote, program
   select mode = PNS, production start = UOP. In ROBOGUIDE you can leave it Local and run programs from the pendant.
4. **Reference position 1** = PR1 Home, output DO[4] (the documentation page "Robot setup").

## 5. Set up and test

1. In T1, jog to a safe pose with the tool pointing down (W 180), select **`SETUPCEL`**, run it once.
2. Check DATA > Position Reg (PR1–3, PR11–13) and SETUP > Frames (UTOOL1, UFRAME1, UFRAME2) against the documentation page.
3. Run **`TESTCYC`**: case 1, then red, yellow and green each to the stand and back, then home. It sets
   R[30] = 1 so the gripper programs do not wait for the Compute Box, and sets 0 again at the end. "Test cycle
   done" = success; "Test failed: see R1 R3" names the case (R1) and result (R3).
4. Watch for collisions (ROBOGUIDE collision detection between tooling, parts and fixtures) and joint limits;
   use the program's speeds (J 100 %, L 500 mm/s, last 30 mm at 100 mm/s) to read the cycle time.
5. Optional, the PLC handshake: run `PNS0001` and simulate the PLC on the I/O screens: set GI1 = case,
   GI2 = slot, DI1 on; when GO1 echoes the case, DI1 off; when DO3 Case done comes, read GO2, set DI2, then clear
   it (the documentation page "Handshake").

## 6. Take the All-of-above backup

On the virtual pendant: **MENU > FILE > File**, **[UTIL] > Set Device** = MC:, then **[BACKUP] > All of above**,
confirm. Copy the folder out of the workcell's virtual MC: (Cell Browser > right-click the robot > *Explore*
or the workcell's `Robot_1\MC` folder) and keep it as `PickPlace_M10iD12_0.1.0_AOA`.

Before restoring it on the real robot (All of above overwrites system variables, frames and I/O):
- same software version and options as the virtual robot;
- PROFINET I/O, UOP/DI/DO/GI/GO assignment, remote/PNS settings and the reference position set on the real
  robot (ROBOGUIDE has no PROFINET hardware);
- R[30] = 0; reteach UFRAME1/2 and measure UTOOL1 on the real cell (add the adapter plate); set the payloads.
A safer first step on a real robot is to load only the programs (from the backup's `.TP` files) and run
`SETUPCEL`, rather than restoring the whole backup.

## Software options

Listed by function. FANUC order numbers are **not** given on purpose: confirm them with FANUC, in ROBOGUIDE's
option list, or on a controller (MENU > STATUS > Version ID > ORDER FI) before ordering.

| Function | Used for | Needed |
|---|---|---|
| HandlingTool application | Base software: TP programs, UOP, PNS | Required |
| PROFINET I/O, controller as I-device (slave), with the PROFINET hardware FANUC specifies | PLC link (16 + 16 bytes) | Required on the real robot; not in ROBOGUIDE |
| ASCII program loading | Loading `.ls` directly on the real controller | Only when `.ls` files are loaded on the real robot |
| Remote start by UOP with PNS | PLC starts `PNS0001` | Standard in HandlingTool (verify) |
| Reference position | DO[4] At home, UO7 ATPERCH | Standard (verify) |
| Payload setting | PAYLOAD[1] / PAYLOAD[2] | Standard; payload identification optional |
| Collision detection / Collision Guard | Stop on unexpected contact | Recommended (check if included) |
| DCS position and speed check | Safety zones near operators | Per the risk assessment |
| KAREL | Only if a KAREL setup/check program is added | Not needed for v0.1.0 |
