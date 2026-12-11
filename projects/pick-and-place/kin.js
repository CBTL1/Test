// UR5e kinematics: DH forward kinematics and closed-form inverse kinematics (Hawkins 2013).
// Pure functions, no three.js, so they run in the browser and in `node test/kin.test.mjs`.
// Frames: the DH base frame is UR's controller "base" frame; the DH flange is ROS "tool0".
// Matrices are row-major arrays of 16 numbers; metres and radians.

export const DH = { d1: 0.1625, a2: -0.425, a3: -0.3922, d4: 0.1333, d5: 0.0997, d6: 0.0996 };
const A = [0, DH.a2, DH.a3, 0, 0, 0];
const D = [DH.d1, 0, 0, DH.d4, DH.d5, DH.d6];
const ALPHA = [Math.PI / 2, 0, 0, Math.PI / 2, -Math.PI / 2, 0];
// Joint limits of the UR5e (the elbow is mechanically limited to +-pi, the others to +-2pi).
export const LIMITS = [2 * Math.PI, 2 * Math.PI, Math.PI, 2 * Math.PI, 2 * Math.PI, 2 * Math.PI];
const TAU = 2 * Math.PI;

export function mul(a, b) {
  const r = new Array(16);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++)
      r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + a[i * 4 + 3] * b[12 + j];
  return r;
}

export function inv(t) {
  // Rigid transform inverse: [R p] -> [R^T  -R^T p]
  const r = [t[0], t[4], t[8], 0, t[1], t[5], t[9], 0, t[2], t[6], t[10], 0, 0, 0, 0, 1];
  r[3] = -(r[0] * t[3] + r[1] * t[7] + r[2] * t[11]);
  r[7] = -(r[4] * t[3] + r[5] * t[7] + r[6] * t[11]);
  r[11] = -(r[8] * t[3] + r[9] * t[7] + r[10] * t[11]);
  return r;
}

function dh(i, th) {
  const ct = Math.cos(th), st = Math.sin(th), ca = Math.cos(ALPHA[i]), sa = Math.sin(ALPHA[i]);
  return [ct, -st * ca, st * sa, A[i] * ct, st, ct * ca, -ct * sa, A[i] * st, 0, sa, ca, D[i], 0, 0, 0, 1];
}

export function fk(q) {
  let t = dh(0, q[0]);
  for (let i = 1; i < 6; i++) t = mul(t, dh(i, q[i]));
  return t;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** All closed-form solutions (up to 8) for a flange pose T in the base frame. `q6Seed` is used at the wrist singularity. */
export function ikAll(T, q6Seed = 0) {
  const sols = [];
  const { d4, d6, a2, a3 } = DH;
  const p05x = T[3] - d6 * T[2], p05y = T[7] - d6 * T[6];
  const R = Math.hypot(p05x, p05y);
  if (R < Math.abs(d4)) return sols;
  const phi1 = Math.atan2(p05y, p05x), phi2 = Math.acos(d4 / R);
  const Ti = inv(T);
  for (const s1 of [1, -1]) {
    const t1 = wrap(phi1 + s1 * phi2 + Math.PI / 2);
    const c1 = Math.cos(t1), sn1 = Math.sin(t1);
    let c5 = (T[3] * sn1 - T[7] * c1 - d4) / d6;
    if (Math.abs(c5) > 1 + 1e-9) continue;
    c5 = Math.max(-1, Math.min(1, c5));
    for (const s5 of [1, -1]) {
      const t5 = s5 * Math.acos(c5);
      const sn5 = Math.sin(t5);
      let t6;
      if (Math.abs(sn5) < 1e-7) t6 = q6Seed;
      else t6 = Math.atan2((-Ti[4] * sn1 + Ti[5] * c1) / sn5, (Ti[0] * sn1 - Ti[1] * c1) / sn5);
      const T46 = mul(dh(4, t5), dh(5, t6));
      const T14 = mul(mul(inv(dh(0, t1)), T), inv(T46));
      const px = T14[3] - d4 * T14[1], py = T14[7] - d4 * T14[5];
      const r13 = Math.hypot(px, py);
      let c3 = (r13 * r13 - a2 * a2 - a3 * a3) / (2 * a2 * a3);
      if (Math.abs(c3) > 1 + 1e-9) continue;
      c3 = Math.max(-1, Math.min(1, c3));
      for (const s3 of [1, -1]) {
        const t3 = s3 * Math.acos(c3);
        const t2 = -Math.atan2(py, -px) + Math.asin((a3 * Math.sin(t3)) / r13);
        const T13 = mul(dh(1, t2), dh(2, t3));
        const T34 = mul(inv(T13), T14);
        const t4 = Math.atan2(T34[4], T34[0]);
        sols.push([t1, wrap(t2), t3, wrap(t4), t5, wrap(t6)]);
      }
    }
  }
  return sols;
}

const W = [1.6, 1.4, 1.2, 1, 1, 0.6];

/** The solution nearest to `seed` (each joint unwrapped by 2pi toward the seed, within limits), or null. */
export function ik(T, seed) {
  let best = null, bestCost = Infinity;
  for (const s of ikAll(T, seed[5])) {
    const q = s.map((v, j) => {
      let x = v + TAU * Math.round((seed[j] - v) / TAU);
      if (x > LIMITS[j]) x -= TAU;
      if (x < -LIMITS[j]) x += TAU;
      return x;
    });
    if (q.some((v, j) => Math.abs(v) > LIMITS[j] + 1e-9)) continue;
    const cost = q.reduce((c, v, j) => c + W[j] * (v - seed[j]) ** 2, 0);
    if (cost < bestCost) { bestCost = cost; best = q; }
  }
  return best;
}

/** Pose of a tool pointing straight down (tool z = -world z), turned by `yaw` about the vertical. */
export function downPose(x, y, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  // columns: tool x = (c, s, 0), tool y = z × x = (s, -c, 0), tool z = (0, 0, -1)
  return [c, s, 0, x, s, -c, 0, y, 0, 0, -1, z, 0, 0, 0, 1];
}

/** Flange pose for a TCP pose, with the TCP `tcpZ` metres along the flange z axis. */
export function flangeFor(tcp, tcpZ) {
  return mul(tcp, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -tcpZ, 0, 0, 0, 1]);
}

// URDF chain of ur_description (ur5e), for checking that the DH model matches the meshes' frames.
export const URDF = [
  { xyz: [0, 0, DH.d1], rpy: [0, 0, 0] },
  { xyz: [0, 0, 0], rpy: [Math.PI / 2, 0, 0] },
  { xyz: [DH.a2, 0, 0], rpy: [0, 0, 0] },
  { xyz: [DH.a3, 0, DH.d4], rpy: [0, 0, 0] },
  { xyz: [0, -DH.d5, 0], rpy: [Math.PI / 2, 0, 0] },
  { xyz: [0, DH.d6, 0], rpy: [Math.PI / 2, Math.PI, Math.PI] },
];
// wrist_3_link -> flange -> tool0
export const URDF_TOOL0 = [{ rpy: [0, -Math.PI / 2, -Math.PI / 2] }, { rpy: [Math.PI / 2, 0, Math.PI / 2] }];

export function rpyXyz(rpy, xyz = [0, 0, 0]) {
  const [r, p, y] = rpy;
  const cr = Math.cos(r), sr = Math.sin(r), cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y);
  // R = Rz(y) Ry(p) Rx(r)
  return [
    cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr, xyz[0],
    sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr, xyz[1],
    -sp, cp * sr, cp * cr, xyz[2],
    0, 0, 0, 1,
  ];
}

const rz = (a) => rpyXyz([0, 0, a]);

/** tool0 in base_link_inertia (= DH base) through the URDF chain. */
export function urdfFk(q) {
  let t = rpyXyz([0, 0, 0]);
  URDF.forEach((j, i) => { t = mul(mul(t, rpyXyz(j.rpy, j.xyz)), rz(q[i])); });
  for (const f of URDF_TOOL0) t = mul(t, rpyXyz(f.rpy));
  return t;
}
