// Robot + OnRobot 3FG15 pick-and-place demo. World frame: z up, metres; the table top is z = 0.
// The robot comes from robots/<id>.js, named by <html data-robot="...">: its meshes, joint chain, IK and cell layout.
// Its root group sits at ROBOT_Z on the table, unrotated, so a world pose minus ROBOT_Z is a pose for its IK.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { downPose, flangeFor } from './kin.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
// Pages without the demo's operator panel (the PLC HMI page) get detached stand-ins for its elements.
const DUMMY = new Map();
const $ = (id) => document.getElementById(id) ?? (DUMMY.get(id) || DUMMY.set(id, document.createElement('div')).get(id));
const PANEL = !!document.getElementById('parts');
const PI = Math.PI;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const R = (await import(`./robots/${document.documentElement.dataset.robot || 'ur5e'}.js`)).default;
const { ik } = R;
const K = R.cell.k;                    // cell scale for lights, fog and camera limits

// ---------- cell layout ----------
const ROBOT_Z = R.cell.robotZ;         // mounting plate under the robot
const MOUNT = 0.0582;                  // 3FG15 mounting face, source +Y (metres)
const TIP_Y = -0.094;                  // fingertip centre, source y
const TCP_Z = MOUNT - TIP_Y;           // TCP 152 mm from the flange
const RTIP = 0.0069;                   // fingertip radius
const PIVOT_R = 0.030;                 // finger pivot radius (pin centre in the STEP)
const CYL = { d: 0.05, h: 0.11, grip: 0.035 };
const OPEN_W = CYL.d + 0.03;
const RACK = R.cell.rack;
const STAND = R.cell.stand;
const TRAVEL_Z = R.cell.travelZ;
const HOME = V(...R.cell.home);
const SPEED = R.speed;
const PARTS = [
  { id: 'red', name: 'Red', color: '#d32f2f', slot: 0 },
  { id: 'yellow', name: 'Yellow', color: '#f2b705', slot: 1 },
  { id: 'green', name: 'Green', color: '#2e9e4f', slot: 2 },
];
const slotAt = (i) => ({ x: RACK.x, y: RACK.y + (i - 1) * RACK.pitch, z: RACK.top, where: `rack slot ${i + 1}`, loc: 'rack' });
const standAt = () => ({ x: STAND.x, y: STAND.y, z: STAND.top, where: 'the stand', loc: 'stand' });
const FILES = R.mesh.files;
const GLB = ['models/3fg15/3fg15.gltf.json', 1483490];

// ---------- renderer, scene, camera ----------
const stage = $('stage');
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('loadTxt').textContent = 'This browser cannot show 3D (WebGL is off).'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentRotation.x = PI / 2;
scene.environmentIntensity = 0.8;
scene.fog = new THREE.Fog(0xe6ebee, 5 * K, 12 * K);

const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 40);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.09;
controls.minDistance = 0.25;
controls.maxDistance = 4.5 * K;
controls.maxPolarAngle = PI * 0.49;
controls.zoomToCursor = true;
const VIEWS = Object.fromEntries(Object.entries(R.views).map(([k, v]) => [k, { pos: V(...v.pos), tgt: V(...v.tgt) }]));
camera.position.copy(VIEWS.overview.pos);
controls.target.copy(VIEWS.overview.tgt);

new ResizeObserver(() => {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.9 ? 50 : 38;
  camera.updateProjectionMatrix();
}).observe(stage);

function applyTheme() {
  const c = new THREE.Color(getComputedStyle(stage).backgroundColor);
  scene.background = c;
  scene.fog.color.copy(c);
}
applyTheme();
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// lights
scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa3a8, 0.55));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(1.3 * K, 0.9 * K, 2.4 * K);
sun.target.position.set(R.cell.table.x, 0, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -1.1 * K, right: 1.1 * K, top: 1.1 * K, bottom: -1.1 * K, near: 0.5, far: 5 * K });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.01;
scene.add(sun, sun.target);

// ---------- static cell ----------
const mat = (color, roughness = 0.5, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = { steel: mat(0xc9ced2, 0.32, 0.65), cab: mat(0x5d686e, 0.6, 0.15), dark: mat(0x2b3034, 0.55, 0.3), alu: mat(0xd7dbde, 0.3, 0.55), floor: mat(0xd5dadd, 0.9, 0), red: mat(0xae2721, 0.4, 0.1) };
function box(w, d, h, m, x, y, z, parent = scene) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
function lathe(points, m, x, y, z, seg = 48) {
  const g = new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), seg);
  g.rotateX(PI / 2);
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  scene.add(o);
  return o;
}
const ring = (ri, ro, h) => [[ri, 0], [ro, 0], [ro, h - 0.002], [ro - 0.002, h], [ri, h], [ri, 0]];
const disc = (r, h, c = 0.002) => [[0, 0], [r, 0], [r, h - c], [r - c, h], [0, h]];

const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 64), M.floor);
floor.position.z = -0.86;
floor.receiveShadow = true;
scene.add(floor);
const TB = R.cell.table;
box(TB.w, TB.d, 0.04, M.steel, TB.x, 0, -0.02);
box(TB.w - 0.08, TB.d - 0.08, 0.8, M.cab, TB.x, 0, -0.44);
box(TB.w - 0.14, TB.d - 0.14, 0.02, M.dark, TB.x, 0, -0.85);
box(0.004, TB.d - 0.08, 0.03, M.red, TB.x + (TB.w - 0.08) / 2 + 0.002, 0, -0.08);
box(R.cell.plate, R.cell.plate, ROBOT_Z, M.dark, 0, 0, ROBOT_Z / 2);
// rack: plate, three holders and colour marks
box(0.15, 0.40, RACK.top, M.alu, RACK.x, RACK.y, RACK.top / 2);
PARTS.forEach((p, i) => {
  const s = slotAt(i);
  lathe(ring(0.0262, 0.034, 0.025), M.dark, s.x, s.y, RACK.top);
  lathe(disc(0.009, 0.0015, 0.0005), mat(p.color, 0.45), s.x + 0.056, s.y, RACK.top);
});
// stand: foot, column, plate, red cup
lathe(disc(0.075, 0.012), M.dark, STAND.x, STAND.y, 0);
lathe(disc(0.032, STAND.top - 0.022 - 0.012, 0), M.alu, STAND.x, STAND.y, 0.012);
lathe(disc(0.06, 0.022), M.alu, STAND.x, STAND.y, STAND.top - 0.022);
lathe(ring(0.0262, 0.034, 0.02), M.red, STAND.x, STAND.y, STAND.top);

// cylinders
const cylGeo = new THREE.LatheGeometry([[0, 0], [CYL.d / 2 - 0.003, 0], [CYL.d / 2, 0.003], [CYL.d / 2, CYL.h - 0.003], [CYL.d / 2 - 0.003, CYL.h], [0, CYL.h]].map(([r, h]) => new THREE.Vector2(r, h)), 64);
cylGeo.rotateX(PI / 2);
const parts = PARTS.map((p) => {
  const mesh = new THREE.Mesh(cylGeo, new THREE.MeshPhysicalMaterial({ color: p.color, roughness: 0.3, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.18 }));
  mesh.castShadow = mesh.receiveShadow = true;
  const s = slotAt(p.slot);
  mesh.position.set(s.x, s.y, s.z);
  mesh.userData.part = p.id;
  scene.add(mesh);
  return { ...p, mesh, loc: 'rack', rackSlot: p.slot + 1 };
});

// ---------- robot (URDF-style chain from the robot config) ----------
function frame(xyz = [0, 0, 0], rpy = [0, 0, 0]) {
  const g = new THREE.Group();
  g.position.fromArray(xyz);
  g.rotation.set(rpy[0], rpy[1], rpy[2], 'ZYX');
  return g;
}
const robot = new THREE.Group();
robot.position.z = ROBOT_Z;
scene.add(robot);
const vis = [frame(...R.visual[0])];
robot.add(vis[0]);
const joints = [];
let parent = robot;
R.joints.forEach((j, i) => {
  const o = frame(j.xyz, j.rpy);
  parent.add(o);
  const jg = new THREE.Group();
  jg.userData.axis = V(...j.axis);
  o.add(jg);
  joints.push(jg);
  const v = frame(...R.visual[i + 1]);
  jg.add(v);
  vis.push(v);
  parent = jg;
});
R.tool0.forEach((f) => { const g = frame(f.xyz, f.rpy); parent.add(g); parent = g; });
const tool0 = parent;
const tcp = new THREE.Object3D();
tcp.position.z = TCP_Z;
tool0.add(tcp);

const flangeAt = (p, yaw) => flangeFor(downPose(p.x, p.y, p.z - ROBOT_Z, yaw), TCP_Z);
const yawAt = (p) => Math.atan2(p.y, p.x);
const ikAt = (p, seed) => ik(flangeAt(p, yawAt(p)), seed);
const state = { q: ikAt(HOME, R.homeSeed), w: 0.10 };
const setJoints = (q) => q.forEach((v, i) => { joints[i].quaternion.setFromAxisAngle(joints[i].userData.axis, v); });
setJoints(state.q);

// ---------- loading ----------
const got = new Map();
const total = FILES.reduce((s, f) => s + f[1], GLB[1]);
let pending = FILES.length + 1;
const progress = (url) => (e) => { got.set(url, e.loaded); $('loadBar').style.width = `${Math.min(100, (100 * [...got.values()].reduce((a, b) => a + b, 0)) / total)}%`; };
let twinReady = null;
function loaded() {
  if (--pending) return;
  setTimeout(() => twinReady?.(), 0);
  $('load').style.opacity = 0;
  setTimeout(() => $('load').remove(), 600);
  setPill();
}
function failed(url) { $('loadTxt').textContent = `Could not load ${url}. Serve this folder over http(s), not as a file.`; }
function shade(root, convert) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (convert) {
      const one = (m) => new THREE.MeshStandardMaterial({ color: m.color ? m.color.clone() : 0xcccccc, roughness: /black/i.test(m.name) ? 0.6 : 0.38, metalness: /grey/i.test(m.name) ? 0.35 : 0.1 });
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    }
  });
}
const meshLoader = R.mesh.loader === 'stl' ? new STLLoader() : new ColladaLoader();
FILES.forEach(([f], i) => {
  const url = `${R.mesh.dir}${f}${R.mesh.ext}`;
  meshLoader.load(url, (res) => {
    let obj;
    if (R.mesh.loader === 'stl') { // plain geometry: smooth it where faces meet at under 35 degrees, paint it
      obj = new THREE.Mesh(toCreasedNormals(res, (35 * PI) / 180), new THREE.MeshStandardMaterial({ color: R.mesh.colors[i], roughness: 0.42, metalness: 0.12 }));
    } else { obj = res.scene; obj.rotation.set(0, 0, 0); } // undo ColladaLoader's Z-up turn: this scene is Z-up
    shade(obj, R.mesh.loader !== 'stl');
    vis[i].add(obj);
    loaded();
  }, progress(url), () => failed(url));
});

// ---------- gripper (OnRobot 3FG15 from STEP) ----------
const pivots = [];
let fingerL = 0.0445;
new GLTFLoader().load(GLB[0], (g) => {
  const root = g.scene;
  shade(root, false);
  root.updateMatrixWorld(true);
  const centre = (o) => new THREE.Box3().setFromObject(o).getCenter(V());
  const tips = [1, 2, 3].map((i) => root.getObjectByName(`104222#${i}`)).filter(Boolean);
  [1, 2, 3].map((i) => root.getObjectByName(`104108#${i}`)).filter(Boolean).forEach((arm) => {
    const a = centre(arm);
    const ang = Math.atan2(a.z, a.x);
    const tip = tips.reduce((best, t) => { const c = centre(t); const d = Math.abs(Math.atan2(Math.sin(Math.atan2(c.z, c.x) - ang), Math.cos(Math.atan2(c.z, c.x) - ang))); return d < best.d ? { t, d, c } : best; }, { d: 9 });
    const c = tip.c || a;
    const r = Math.hypot(c.x, c.z);
    fingerL = r - PIVOT_R;
    const pivot = new THREE.Group();
    pivot.position.set((c.x / r) * PIVOT_R, 0, (c.z / r) * PIVOT_R);
    root.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.attach(arm);
    if (tip.t) pivot.attach(tip.t);
    pivots.push(pivot);
  });
  const grip = new THREE.Group();
  grip.rotation.x = -PI / 2;
  grip.position.z = MOUNT;
  grip.add(root);
  tool0.add(grip);
  setWidth(state.w);
  loaded();
}, progress(GLB[0]), () => failed(GLB[0]));

const W_MAX = () => 2 * (PIVOT_R + fingerL - RTIP);
function setWidth(w) {
  const d = w / 2 + RTIP;
  const c = (d * d - PIVOT_R ** 2 - fingerL ** 2) / (2 * PIVOT_R * fingerL);
  const th = Math.acos(Math.max(-1, Math.min(1, c)));
  pivots.forEach((p) => { p.rotation.y = th; });
}

// ---------- motion engine ----------
function trap(D, v, a) {
  if (D < 1e-9) return { T: 0, s: () => 1 };
  let ta = v / a;
  const da = 0.5 * a * ta * ta;
  if (2 * da >= D) {
    ta = Math.sqrt(D / a);
    const T = 2 * ta;
    return { T, s: (t) => (t < ta ? 0.5 * a * t * t : D - 0.5 * a * (T - t) ** 2) / D };
  }
  const tc = (D - 2 * da) / v, T = 2 * ta + tc;
  return { T, s: (t) => (t < ta ? 0.5 * a * t * t : t < ta + tc ? da + v * (t - ta) : D - 0.5 * a * (T - t) ** 2) / D };
}

const run = { queue: [], cur: null, held: false, fault: null, job: null, auto: false, speed: 1 };
let plan;
function begin(title) { plan = { q: state.q.slice(), w: state.w, p: tcpWorld(), segs: [], steps: [], title }; }
function seg(s, label) { if (label) { plan.steps.push(label); s.step = plan.steps.length - 1; } plan.segs.push(s); }
function moveJ(p, label) {
  const q1 = ikAt(p, plan.q);
  if (!q1) throw new Error(`Out of reach: ${label}`);
  const pr = trap(Math.max(...q1.map((v, i) => Math.abs(v - plan.q[i]))), SPEED.jv, SPEED.ja);
  seg({ k: 'j', q0: plan.q, q1, ...pr }, label);
  plan.q = q1;
  plan.p = p.clone();
}
function moveL(p, label) {
  const yaw = yawAt(plan.p);
  const q1 = ik(flangeAt(p, yaw), plan.q);
  if (!q1) throw new Error(`Out of reach: ${label}`);
  const pr = trap(p.distanceTo(plan.p), SPEED.lv, SPEED.la);
  seg({ k: 'l', p0: plan.p.clone(), p1: p.clone(), yaw, ...pr }, label);
  plan.q = q1;
  plan.p = p.clone();
}
function grip(w, label, hold = 0) {
  const pr = trap(Math.abs(w - plan.w), SPEED.gv, 1.2);
  seg({ k: 'g', w0: plan.w, w1: w, T: pr.T + hold, s: (t) => pr.s(Math.min(t, pr.T)) }, label);
  plan.w = w;
}
const act = (fn) => seg({ k: 'do', T: 0, fn });
const wait = (T, label) => seg({ k: 'wait', T }, label);

function transfer(part, from, to) {
  const above = (s, z) => V(s.x, s.y, z);
  const name = part.name.toLowerCase();
  moveJ(above(from, TRAVEL_Z), `Move above ${name} at ${from.where}`);
  if (Math.abs(plan.w - OPEN_W) > 1e-4) grip(OPEN_W, 'Open fingers to Ø80 mm');
  moveL(above(from, from.z + CYL.h - CYL.grip), 'Descend to grip height');
  grip(CYL.d, `Grip Ø${CYL.d * 1000} mm, 40 N`, 0.15);
  act(() => { tcp.attach(part.mesh); part.loc = 'gripper'; });
  moveL(above(from, TRAVEL_Z), 'Lift clear');
  moveJ(above(to, TRAVEL_Z), `Carry ${name} to ${to.where}`);
  moveL(above(to, to.z + CYL.h - CYL.grip), 'Lower onto seat');
  grip(OPEN_W, 'Release');
  act(() => { scene.attach(part.mesh); part.mesh.position.set(to.x, to.y, to.z); part.mesh.rotation.set(0, 0, 0); part.loc = to.loc; });
  moveL(above(to, TRAVEL_Z), 'Retract');
}
function start(build) {
  if (run.job || run.fault) return;
  try { build(); } catch (e) { fault(e.message); return; }
  moveJ(HOME, 'Return to ready position');
  run.job = { title: plan.title, steps: plan.steps, T: plan.segs.reduce((s, x) => s + x.T, 0), t: 0 };
  run.queue = plan.segs;
  $('progBar').style.width = '0%';
  renderSteps();
  refresh();
}
function placeOnStand(part) {
  start(() => {
    begin(`${part.name} to stand`);
    const on = parts.find((p) => p.loc === 'stand');
    if (on === part) return;
    if (on) transfer(on, standAt(), slotAt(on.slot));
    transfer(part, slotAt(part.slot), standAt());
  });
}
function returnToRack() {
  const on = parts.find((p) => p.loc === 'stand');
  if (on) start(() => { begin(`${on.name} to rack`); transfer(on, standAt(), slotAt(on.slot)); });
}
function command(part) { if (part.loc === 'stand') returnToRack(); else placeOnStand(part); }
function nextAuto() {
  const i = parts.findIndex((p) => p.loc === 'stand');
  placeOnStand(parts[(i + 1) % parts.length]);
}
// ---------- robot cases: the TP programs' moves, for the PLC HMI's virtual robot controller (vrc.js) ----------
// Step numbers (GO3) follow the labels: pick 1 above, 2 open, 3 down, 4 grip, 5 lift; place 1 above, 2 down,
// 3 release, 4 lift; init 1 check, 2 rise, 3 home; home 1. Results as the TP programs: 1 ok, 2 failed,
// 3 alternative (holding / not holding), 4 unknown case, 5 bad parameter. The twin knows where every cylinder
// really is, so a pick from an empty place fails like on the robot.
const twin = { failNextGrip: false, step: 0 };
const above = (s, z) => V(s.x, s.y, z);
const holdingPart = () => parts.find((x) => x.loc === 'gripper');
function buildCase(c, p) {
  const held = holdingPart();
  if (![1, 10, 20, 30, 40, 90].includes(c)) return 4;
  if ((c === 10 || c === 40) && !(p >= 1 && p <= 3)) return 5;
  if (c === 90) { moveJ(HOME, 'Home'); return 1; }
  if (c === 1) {
    if (held) return 3;
    grip(OPEN_W, 'Check gripper, open');
    if (plan.p.z < HOME.z - 1e-3) moveL(V(plan.p.x, plan.p.y, HOME.z), 'Rise to home height');
    else wait(0, 'Rise to home height');
    moveJ(HOME, 'Home');
    return 1;
  }
  if (c === 10 || c === 30) {
    if (held) return 3;
    const at = c === 10 ? slotAt(p - 1) : standAt();
    const part = c === 10 ? parts.find((x) => x.loc === 'rack' && x.rackSlot === p) : parts.find((x) => x.loc === 'stand');
    moveJ(above(at, TRAVEL_Z), `Above ${at.where}`);
    grip(OPEN_W, 'Open fingers to Ø80 mm');
    moveL(above(at, at.z + CYL.h - CYL.grip), 'Descend to grip height');
    if (part && !twin.failNextGrip) {
      grip(CYL.d, `Grip Ø${CYL.d * 1000} mm, 40 N`, 0.15);
      act(() => { tcp.attach(part.mesh); part.loc = 'gripper'; });
      moveL(above(at, TRAVEL_Z), 'Lift clear');
      return 1;
    }
    twin.failNextGrip = false;
    grip(0.02, 'Grip: no part detected', 0.3);
    grip(OPEN_W);                       // GRIPOPN, then retract: the step number stays at 4
    moveL(above(at, TRAVEL_Z));
    return 2;
  }
  if (!held) return 2;                  // cases 20 and 40
  const at = c === 20 ? standAt() : slotAt(p - 1);
  moveJ(above(at, TRAVEL_Z), `Carry to ${at.where}`);
  moveL(above(at, at.z + CYL.h - CYL.grip), 'Lower onto seat');
  grip(OPEN_W, 'Release');
  act(() => {
    scene.attach(held.mesh); held.mesh.position.set(at.x, at.y, at.z); held.mesh.rotation.set(0, 0, 0);
    held.loc = at.loc; if (at.loc === 'rack') held.rackSlot = p;
  });
  moveL(above(at, TRAVEL_Z), 'Lift clear');
  return 1;
}
function startCase(c, p, done) {
  if (run.job) return false;
  let result;
  begin(`Case ${c}`);
  twin.step = 0;
  try { result = buildCase(c, p); } catch (e) { plan.segs = []; result = 2; }
  run.fault = null;
  run.job = { title: plan.title, steps: plan.steps, T: plan.segs.reduce((s, x) => s + x.T, 0), t: 0, onDone: () => done(result) };
  run.queue = plan.segs;
  renderSteps();
  return true;
}
function abortCase() { run.queue = []; run.cur = null; run.job = null; twin.step = 0; }

function fault(msg) { run.fault = msg; run.queue = []; run.cur = null; run.job = null; $('now').textContent = `Fault: ${msg}`; setPill(); }

function step(dt) {
  if (run.held || run.fault || !run.job) return;
  let budget = dt * run.speed;
  for (;;) {
    if (!run.cur) {
      if (!run.queue.length) break;
      run.cur = run.queue.shift();
      run.cur.t = 0;
      if (run.cur.step !== undefined) showStep(run.cur.step);
    }
    const c = run.cur;
    const use = Math.min(budget, c.T - c.t);
    c.t += use;
    budget -= use;
    run.job.t += use;
    const s = c.T ? c.s ? c.s(c.t) : c.t / c.T : 1;
    if (c.k === 'j') state.q = c.q0.map((v, i) => v + (c.q1[i] - v) * s);
    else if (c.k === 'l') {
      const p = c.p0.clone().lerp(c.p1, s);
      const q = ik(flangeAt(p, c.yaw), state.q);
      if (!q) { fault('Linear move left the reachable workspace'); return; }
      state.q = q;
    } else if (c.k === 'g') state.w = c.w0 + (c.w1 - c.w0) * s;
    if (c.t < c.T - 1e-12) break; // time used up inside this segment
    if (c.k === 'do') c.fn();
    run.cur = null;
  }
  setJoints(state.q);
  setWidth(state.w);
  $('progBar').style.width = `${(100 * run.job.t) / run.job.T}%`;
  if (!run.cur && !run.queue.length) finish();
}
function finish() {
  $('progBar').style.width = '100%';
  $('cycleOut').textContent = `${run.job.title}, ${run.job.T.toFixed(1)} s at 100 %`;
  const onDone = run.job.onDone;
  run.job = null;
  if (onDone) { onDone(); return; }
  $('now').textContent = run.auto ? 'Next cylinder in a moment' : 'Done. Choose a cylinder.';
  $('stepNo').textContent = 'Idle';
  [...$('steps').children].forEach((li) => { li.className = 'done'; });
  refresh();
  if (run.auto) autoTimer = 0.9;
}
let autoTimer = -1;

// ---------- HMI ----------
const tcpWorld = () => tcp.getWorldPosition(V());
if (PANEL) {
$('parts').innerHTML = parts.map((p) => `<button type="button" class="part" id="part-${p.id}" style="--c:${p.color}"><span class="can"></span><b>${p.name}</b><small></small><em></em></button>`).join('');
parts.forEach((p) => $(`part-${p.id}`).addEventListener('click', () => { run.auto = false; command(p); refresh(); }));
$('ret').addEventListener('click', () => { run.auto = false; returnToRack(); refresh(); });
$('auto').addEventListener('click', () => { run.auto = !run.auto; if (run.auto && !run.job) nextAuto(); refresh(); });
$('hold').addEventListener('click', () => {
  if (run.fault) { run.fault = null; $('now').textContent = 'Fault cleared.'; refresh(); return; }
  run.held = !run.held;
  refresh();
});
$('speed').addEventListener('input', (e) => { run.speed = e.target.value / 100; $('speedOut').textContent = `${e.target.value} %`; });

$('tcpOut').previousElementSibling.textContent = R.tcp.label;
$('joints').innerHTML = R.names.map((n, i) => `<span>${n}</span><div class="jbar"><i id="jb${i}"></i></div><output id="jv${i}"></output>`).join('');
}

function setPill() {
  const s = run.fault ? 'fault' : run.held ? 'held' : run.job ? 'execute' : 'idle';
  const el = $('state');
  el.dataset.s = s;
  el.textContent = { fault: 'Fault', held: 'Held', execute: run.auto ? 'Execute, auto' : 'Execute', idle: run.auto ? 'Idle, auto' : 'Idle' }[s];
}
function refresh() {
  if (!PANEL) return;
  const busy = !!run.job || !!run.fault;
  parts.forEach((p) => {
    const b = $(`part-${p.id}`);
    b.dataset.loc = p.loc;
    b.disabled = busy;
    b.querySelector('small').textContent = p.loc === 'rack' ? `In rack, slot ${p.slot + 1}` : p.loc === 'stand' ? 'On the stand' : 'In the gripper';
    b.querySelector('em').textContent = busy ? '' : p.loc === 'stand' ? 'Return to rack' : 'Place on stand';
  });
  $('ret').disabled = busy || !parts.some((p) => p.loc === 'stand');
  $('auto').setAttribute('aria-pressed', run.auto);
  $('hold').setAttribute('aria-pressed', run.held);
  $('hold').textContent = run.fault ? 'Reset' : run.held ? 'Resume' : 'Hold';
  $('hold').disabled = !run.job && !run.fault && !run.held;
  setPill();
}
function renderSteps() {
  const ol = $('steps');
  ol.innerHTML = '';
  run.job.steps.forEach((s) => { const li = document.createElement('li'); li.textContent = s; ol.append(li); });
}
function showStep(i) {
  twin.step = i + 1;
  const lis = [...$('steps').children];
  lis.forEach((li, k) => { li.className = k < i ? 'done' : k === i ? 'on' : ''; });
  lis[i]?.scrollIntoView({ block: 'nearest' });
  $('now').textContent = run.job.steps[i];
  $('stepNo').textContent = `Step ${i + 1} of ${run.job.steps.length}`;
}
const deg = (r) => `${((r * 180) / PI).toFixed(1)}°`;
function readouts() {
  if (!PANEL) return;
  state.q.forEach((v, i) => { // bar from zero to the value, on the joint's own range
    const [lo, hi] = R.limits[i];
    const at = (x) => (100 * (Math.max(lo, Math.min(hi, x)) - lo)) / (hi - lo);
    const b = $(`jb${i}`);
    b.style.left = `${Math.min(at(0), at(v))}%`;
    b.style.width = `${Math.abs(at(v) - at(0))}%`;
    b.parentElement.style.setProperty('--zero', `${at(0)}%`);
    $(`jv${i}`).textContent = deg(v);
  });
  const p = tcpWorld();
  $('tcpOut').textContent = `${(p.x * 1000).toFixed(0)}, ${(p.y * 1000).toFixed(0)}, ${((p.z - ROBOT_Z + R.tcp.dz) * 1000).toFixed(0)} mm`;
  const held = parts.some((x) => x.loc === 'gripper');
  $('gripOut').textContent = `${(state.w * 1000).toFixed(1)} mm${held ? ', part held' : ''}`;
}

// ---------- camera views, follow, tap-to-command ----------
let tween = null, follow = false;
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  const v = VIEWS[b.dataset.view];
  tween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: v.pos, t1: v.tgt };
  setFollow(false);
  document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', x === b));
}));
function setFollow(on) { follow = on; $('follow').setAttribute('aria-pressed', on); }
$('follow').addEventListener('click', () => {
  setFollow(!follow);
  if (follow) {
    const t = tcpWorld();
    tween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: t.clone().add(V(0.55, 0.45, 0.25).multiplyScalar(K)), t1: t };
    document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', false));
  }
});
controls.addEventListener('start', () => {
  tween = null;
  $('hint').style.opacity = 0;
  document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', false));
});
const ray = new THREE.Raycaster();
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.t > 450) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = ray.intersectObjects(parts.map((p) => p.mesh), false)[0];
  const part = hit && parts.find((p) => p.mesh === hit.object);
  if (PANEL && part && part.loc !== 'gripper' && !run.job && !run.fault) { run.auto = false; command(part); refresh(); }
});

// ---------- loop ----------
const clock = new THREE.Clock();
let uiT = 0;
const lastTcp = tcpWorld();
let frameNo = 0;
renderer.setAnimationLoop(() => {
  frameNo += 1;
  const dt = Math.min(clock.getDelta(), 0.05);
  step(dt);
  if (autoTimer > 0 && !run.held) { autoTimer -= dt; if (autoTimer <= 0) { autoTimer = -1; if (run.auto) nextAuto(); } }
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / 0.9);
    const e = tween.t < 0.5 ? 2 * tween.t ** 2 : 1 - (-2 * tween.t + 2) ** 2 / 2;
    camera.position.lerpVectors(tween.p0, tween.p1, e);
    controls.target.lerpVectors(tween.t0, tween.t1, e);
    if (tween.t >= 1) tween = null;
  }
  const t = tcpWorld();
  if (follow && !tween) { const d = t.clone().sub(lastTcp); camera.position.add(d); controls.target.add(d); }
  lastTcp.copy(t);
  controls.update();
  renderer.render(scene, camera);
  if ((uiT += dt) > 0.1) { uiT = 0; readouts(); }
});
refresh();
readouts();
window.demo = { run, state, parts, plan: () => plan, step, camera, controls, tcpWorld }; // for inspection from the browser console
// The robot-case interface the PLC HMI page's virtual robot controller uses (vrc.js).
window.twin = {
  startCase, abort: abortCase,
  setHeld: (b) => { run.held = b; },
  get step() { return twin.step; },
  get busy() { return !!run.job; },
  get frame() { return frameNo; },   // advances only while the 3D view is drawn
  holding: () => !!holdingPart(),
  atHome: () => !run.job && tcpWorld().distanceTo(HOME) < 0.002,
  failNextGrip: () => { twin.failNextGrip = true; },
  parts: () => parts.map((x) => ({ name: x.name, loc: x.loc, rackSlot: x.rackSlot })),
  ready: new Promise((res) => { twinReady = res; }),
};
console.info('3FG15 stroke model: max contact diameter', (W_MAX() * 1000).toFixed(0), 'mm');
