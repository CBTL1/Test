# Sales demo: UR5e + OnRobot 3FG15 pick and place in the browser

A static web page (no build step, no server code) for sales: a UR5e robot with an OnRobot 3FG15 three-finger
gripper moves a red, yellow or green cylinder from a rack onto a stand and back, driven from a touch HMI. The 3D
scene can be orbited, zoomed and panned (mouse or touch). It runs on a tablet in any current browser with WebGL.

Not part of the Twin app and not spike code for it. Motion is simulated for demonstration; it is not a robot program.

## Run it

Serve the folder over http (ES modules and model files do not load from `file://`):

```
python -m http.server 5191 --directory .
```

then open <http://localhost:5191>. Any static host works the same way (GitHub Pages, Azure Static Web Apps, a
claude.ai artifact). The page loads about 10.5 MB of models once; nothing else comes from the internet except the
Source Sans 3 font from Google Fonts (it falls back to system fonts offline).

## What the operator can do

| Control | Effect |
|---|---|
| Cylinder tile (or tap the cylinder in 3D) | Rack → stand. If another cylinder is on the stand, it is returned to its slot first. On the stand → back to its slot |
| Return to rack | Returns whatever is on the stand |
| Auto cycle | Red, yellow, green, red … until switched off (finishes the running job) |
| Hold / Resume | Freezes the robot mid-motion (PackML-style HELD) |
| Speed | 10–100 %, like the UR speed slider; applies immediately |
| Overview / Front / Top / Follow gripper | Camera presets; Follow keeps the gripper centred while you orbit |

The panel shows the job's steps with the active one highlighted, joint angles against their limits, TCP position in
the robot base frame, gripper width and the last job's duration at 100 % (about 8 s for one transfer, 14 s for a swap).

## How it works

| File | Content |
|---|---|
| `index.html` | Layout and styles (Technicon colours; landscape: 3D left, panel right; portrait: 3D on top) |
| `app.js` | Scene, robot chain, gripper fingers, motion engine (movej / movel with trapezoid profiles), HMI |
| `kin.js` | UR5e DH forward kinematics and closed-form inverse kinematics (8 solutions, nearest to the current joints) |
| `test/kin.test.mjs` | Checks DH FK against the ur_description URDF chain and IK round trips (`node test/kin.test.mjs`) |
| `models/ur5e/*.xml` | UR5e visual meshes (COLLADA `.dae`, renamed `.xml` because static hosts such as claude.ai serve only web types) from Universal Robots' `ur_description` (see Sources) |
| `models/3fg15/3fg15.gltf.json` | OnRobot 3FG15 as glTF with an embedded buffer, converted from OnRobot's STEP with `web-ur-fmu`'s `webur.step_reader` (CAD colours kept) |
| `vendor/three/` | three.js r169 (MIT) and the addons used, so the page needs no CDN |

- **Robot.** The link frames and mesh offsets are those of `ur_description` (`ur5e` config). The robot's root is UR's
  controller base frame, so the IK works directly in scene coordinates (minus the 12 mm mounting plate).
- **Gripper.** Each 3FG15 finger is one STEP sub-assembly (`104108`) plus its fingertip (`104222`). The page rotates
  each about a pin parallel to the tool axis, 30 mm from the centre, as an iris. The contact diameter then follows
  from the arm geometry: 135 mm open, 15 mm closed. *Assumption:* the pivot is taken from the pin positions in the
  STEP. OnRobot's own kinematics are not published, so the finger path is approximate.
- **TCP** is the fingertip centre, 152 mm from the flange. Grips are 35 mm below the cylinder top.
- **Cylinders** are Ø50 × 110 mm, rack pitch 130 mm, stand seat 172 mm high. These and the speeds are constants at
  the top of `app.js`.
- `window.demo` exposes the state and `step(dt)` for inspection from the browser console.

## Sources and licences

- UR5e meshes and kinematics: [UniversalRobots/Universal_Robots_ROS2_Description](https://github.com/UniversalRobots/Universal_Robots_ROS2_Description)
  (branch `rolling`, `meshes/ur5e/visual`, `config/ur5e`), BSD-3-Clause, see `models/ur5e/LICENSE.txt`. That repository
  puts some other models' meshes under UR's graphical-documentation terms; the ur5e meshes appear to be under
  BSD-3-Clause. *Have this confirmed before public use.*
- 3FG15 geometry: OnRobot's STEP file from the [3FG15 product page](https://onrobot.com/en/products/3fg15-finger-gripper)
  (`306_3fg15_tool.step`, downloaded 2026-12-11). OnRobot publishes it for mechanical integration. *Check that this
  covers use in sales material before publishing the page outside Technicon.*
- three.js r169, MIT, see `vendor/three/LICENSE.txt`.
- No customer CAD is used. The UR and 3FG15 parts in the local Pack and Go imports were deliberately not used.
