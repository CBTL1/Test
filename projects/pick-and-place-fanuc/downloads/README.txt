FANUC M-10iD/12 pick-and-place cell, robot and PLC program, version 0.1.0 (development)

robot/            FANUC TP programs (.ls, ASCII). Load into ROBOGUIDE or a controller with ASCII program loading.
plc/              Siemens S7-1500 SCL sources (TIA Portal: External source files > Generate blocks from source).
plcview/          ROBOGUIDE link: io_gateway.py (serves the PLC HMI from plcview/web) and the KAREL program PLCBRIDG.
                  Start: python plcview/io_gateway.py, then open http://127.0.0.1:8091/hmi.html
stl/              Cell CAD in millimetres for ROBOGUIDE.
ROBOGUIDE-SETUP.md   Step-by-step ROBOGUIDE setup and backup.

Documentation (system, PROFINET map, frames, robot cases, PLC blocks, BOM): https://tolstrupby.dk/projects/pick-and-place-fanuc/docs.html

Not compiled and not run on hardware yet. Simulated demonstration content; verify everything marked TODO.
