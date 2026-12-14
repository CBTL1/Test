// FANUC M-10iD/12: meshes and frames from FANUC's fanuc_description (m10_12_14d); the robot root is base_link.
import { M10ID12 as K } from '../kin-fanuc.js';

export default {
  mesh: {
    loader: 'dae', dir: 'models/m10id12/', ext: '.xml',
    files: [['base', 780949], ['j1', 1547864], ['j2', 1287471], ['j3', 1197049], ['j4', 585599], ['j5', 200032], ['j6', 102675]],
  },
  visual: Array.from({ length: 7 }, () => [[0, 0, 0], [0, 0, 0]]),
  joints: K.CHAIN.map((j) => ({ xyz: j.xyz, rpy: [0, 0, 0], axis: j.axis })),
  tool0: K.TOOL0,
  ik: K.ik,
  limits: K.LIMITS,
  names: ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'],
  homeSeed: [0.11, -0.06, -0.67, 0, -0.96, 0],
  tcp: { label: 'TCP (world)', dz: -0.45 }, // FANUC world frame: on the J1 axis at J2 height
  speed: { jv: 1.8, ja: 4.5, lv: 0.5, la: 2.0, gv: 0.12 },
  cell: {
    k: 1.6, robotZ: 0.02, plate: 0.36, table: { x: 0.55, w: 2.1, d: 1.7 },
    rack: { x: 0.92, y: -0.32, top: 0.02, pitch: 0.13 }, stand: { x: 0.62, y: 0.56, top: 0.172 },
    travelZ: 0.45, home: [0.72, 0.08, 0.62],
  },
  views: {
    overview: { pos: [2.55, 1.95, 1.7], tgt: [0.5, 0.05, 0.45] },
    front: { pos: [3.0, 0.1, 0.8], tgt: [0.5, 0.05, 0.45] },
    top: { pos: [0.6, 0.05, 3.6], tgt: [0.6, 0.05, 0] },
  },
};
