// Kinematics of FANUC six-axis arms with a shoulder offset and a spherical wrist (M-10iD, M-10iA, M-20 ...),
// in the frames of FANUC's ROS description (fanuc_description): metres, radians, robot root = base_link.
// FANUC's world frame sits d1 above base_link. tool0 has z along the flange normal, as UR's tool0 does,
// so the same TCP and gripper code drives every robot.
import { mul, inv, rpyXyz } from './kin.js';

const PI = Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function axisAngle([x, y, z], a) {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0, t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0, 0, 0, 0, 1];
}

/**
 * p: { d1: J2 height, a1: J2 offset, a2: upper arm, a3: elbow offset (up), d4: forearm to the wrist centre,
 *      d6: J6 origin past the wrist centre, df: flange past J6, limits: [[lo, hi] x 6] (radians) }
 */
export function makeFanuc(p) {
  const CHAIN = [
    { xyz: [0, 0, p.d1], axis: [0, 0, 1] },
    { xyz: [p.a1, 0, 0], axis: [0, 1, 0] },
    { xyz: [0, 0, p.a2], axis: [0, -1, 0] },
    { xyz: [0, 0, p.a3], axis: [-1, 0, 0] },
    { xyz: [p.d4, 0, 0], axis: [0, -1, 0] },
    { xyz: [p.d6, 0, 0], axis: [-1, 0, 0] },
  ];
  // J6 link -> flange -> tool0 (FANUC's own flange frame: x along the normal; tool0 turns z onto it)
  const TOOL0 = [{ xyz: [p.df, 0, 0], rpy: [0, 0, 0] }, { rpy: [PI, -PI / 2, 0] }];
  const T_TOOL = mul(rpyXyz([0, 0, 0], [p.df, 0, 0]), rpyXyz([PI, -PI / 2, 0]));
  const T_TOOL_INV = inv(T_TOOL);
  const LIMITS = p.limits;
  const D6 = p.d6; // F below is the J6 frame: only J6's own offset lies between it and the wrist centre
  const L2 = p.a2, L3 = Math.hypot(p.d4, p.a3), PHI = Math.atan2(p.d4, p.a3);

  function fk(q) {
    let t = rpyXyz([0, 0, 0]);
    CHAIN.forEach((j, i) => { t = mul(mul(t, rpyXyz([0, 0, 0], j.xyz)), axisAngle(j.axis, q[i])); });
    return mul(t, T_TOOL);
  }

  /** Closed-form solutions (front reach; elbow up/down; wrist flip) for a tool0 pose in base_link. */
  function ikAll(T, q6Seed = 0) {
    const F = mul(T, T_TOOL_INV); // J6 link frame; its x axis is the flange normal
    const wx = F[3] - D6 * F[0], wy = F[7] - D6 * F[4], wz = F[11] - D6 * F[8];
    const q1 = Math.atan2(wy, wx);
    const px = Math.hypot(wx, wy) - p.a1, pz = wz - p.d1;
    const D = Math.hypot(px, pz);
    const c = (D * D - L2 * L2 - L3 * L3) / (2 * L2 * L3);
    if (Math.abs(c) > 1) return [];
    const sols = [];
    for (const sd of [1, -1]) {
      const d = sd * Math.acos(c);                // forearm angle relative to the upper arm
      const q2 = Math.atan2(px, pz) - Math.atan2(L3 * Math.sin(d), L2 + L3 * Math.cos(d));
      const q3 = PHI - d;
      // R36 = (Rz(q1) Ry(q2 - q3))^T R06 = Rx(-q4) Ry(-q5) Rx(-q6)
      const R03 = mul(axisAngle([0, 0, 1], q1), axisAngle([0, 1, 0], q2 - q3));
      const R = mul(inv(R03), [F[0], F[1], F[2], 0, F[4], F[5], F[6], 0, F[8], F[9], F[10], 0, 0, 0, 0, 1]);
      const sb = Math.hypot(R[1], R[2]);
      if (sb < 1e-7) { sols.push([q1, q2, q3, -(Math.atan2(R[9], R[5]) + q6Seed), 0, q6Seed]); continue; }
      for (const s of [1, -1]) {
        const b = Math.atan2(s * sb, R[0]);
        const a = Math.atan2(s * R[4], -s * R[8]);
        const g = Math.atan2(s * R[1], s * R[2]);
        sols.push([q1, q2, q3, wrap(-a), -b, wrap(-g)]);
      }
    }
    return sols;
  }

  const W = [1.6, 1.4, 1.2, 1, 1, 0.6];
  /** The solution within the joint limits nearest to `seed`, or null. */
  function ik(T, seed) {
    let best = null, bestCost = Infinity;
    for (const s of ikAll(T, seed[5])) {
      const q = s.map((v, j) => {
        const [lo, hi] = LIMITS[j];
        let x = v + 2 * PI * Math.round((seed[j] - v) / (2 * PI));
        while (x > hi) x -= 2 * PI;
        while (x < lo) x += 2 * PI;
        return x;
      });
      if (q.some((v, j) => v < LIMITS[j][0] - 1e-9 || v > LIMITS[j][1] + 1e-9)) continue;
      const cost = q.reduce((c, v, j) => c + W[j] * (v - seed[j]) ** 2, 0);
      if (cost < bestCost) { bestCost = cost; best = q; }
    }
    return best;
  }
  return { CHAIN, TOOL0, LIMITS, fk, ikAll, ik };
}

const r = (d) => (d * PI) / 180;
/** M-10iD/12 (M-10/12-14D), from fanuc_description's m10_12_14d_urdf_macro.xacro. */
export const M10ID12 = makeFanuc({
  d1: 0.45, a1: 0.075, a2: 0.64, a3: 0.195, d4: 0.7, d6: 0, df: 0.075,
  limits: [[r(-185), r(185)], [r(-90), r(145)], [r(-90), r(222)], [r(-190), r(190)], [r(-180), r(180)], [r(-450), r(450)]],
});
