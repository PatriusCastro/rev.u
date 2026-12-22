// The town's shapes, built from flat-colored triangles. Pure: no canvas or browser needed.
// Each vertex is 7 numbers: x, y, z, r, g, b, glow. `d` is damage, from 0 (sound) to 1 (cracked, lights out).
import type { StructureId } from './town';

type Vec = number[];
type Color = number | Vec;
type Mesh = ReturnType<typeof mesh>;

export const VERTEX = 7;
const rgb = (h: number): Vec => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => v / 255);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const blend = (a: number, b: number, t: number): Vec => { const q = rgb(b); return rgb(a).map((v, i) => mix(v, q[i], t)); };

function mesh() {
  const v: number[] = [];
  let m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; // 3 rows of a 4x4 matrix
  const g = {
    v,
    tri(a: Vec, b: Vec, c: Vec, k: Color, e = 0) {
      // Written out in full: this runs for every triangle on every frame.
      const num = typeof k === 'number', r = num ? (k >> 16 & 255) / 255 : k[0], gr = num ? (k >> 8 & 255) / 255 : k[1], bl = num ? (k & 255) / 255 : k[2];
      for (let i = 0; i < 3; i++) {
        const p = i === 0 ? a : i === 1 ? b : c, x = p[0], y = p[1], z = p[2];
        v.push(m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11], r, gr, bl, e);
      }
    },
    quad(a: Vec, b: Vec, c: Vec, d: Vec, k: Color, e?: number) { g.tri(a, b, c, k, e); g.tri(a, c, d, k, e); },
    /** Draws `fn` moved to x, y, z and turned. */
    in(x: number, y: number, z: number, ry: number, fn: () => void, rx = 0, rz = 0) {
      const o = m, c = Math.cos(ry), s = Math.sin(ry), a = Math.cos(rx), b = Math.sin(rx), p = Math.cos(rz), q = Math.sin(rz);
      const r = [c * p + s * b * q, -c * q + s * b * p, s * a, x, a * q, a * p, -b, y, -s * p + c * b * q, s * q + c * b * p, c * a, z];
      m = [0, 1, 2].flatMap((i) => [0, 1, 2, 3].map((j) => o[i * 4] * r[j] + o[i * 4 + 1] * r[4 + j] + o[i * 4 + 2] * r[8 + j] + (j === 3 ? o[i * 4 + 3] : 0)));
      fn();
      m = o;
    },
    box(x: number, y: number, z: number, w: number, h: number, d: number, k: Color, e?: number) {
      const X = x - w / 2, Y = y, Z = z - d / 2, U = x + w / 2, V = y + h, W = z + d / 2;
      g.quad([X, V, Z], [U, V, Z], [U, V, W], [X, V, W], k, e); g.quad([X, Y, Z], [U, Y, Z], [U, Y, W], [X, Y, W], k, e);
      g.quad([X, Y, W], [U, Y, W], [U, V, W], [X, V, W], k, e); g.quad([X, Y, Z], [U, Y, Z], [U, V, Z], [X, V, Z], k, e);
      g.quad([X, Y, Z], [X, Y, W], [X, V, W], [X, V, Z], k, e); g.quad([U, Y, Z], [U, Y, W], [U, V, W], [U, V, Z], k, e);
    },
    gable(x: number, y: number, z: number, w: number, h: number, d: number, k: Color, wall: Color = 0xf6e7cf) {
      const X = x - w / 2, U = x + w / 2, Z = z - d / 2, W = z + d / 2, V = y + h;
      g.quad([X, y, W], [U, y, W], [U, V, z], [X, V, z], k); g.quad([X, y, Z], [U, y, Z], [U, V, z], [X, V, z], k);
      g.tri([X + .12, y, Z], [X + .12, y, W], [X + .12, V, z], wall); g.tri([U - .12, y, Z], [U - .12, y, W], [U - .12, V, z], wall);
    },
    cyl(x: number, y: number, z: number, r: number, R: number, h: number, k: Color, n = 8) {
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.2832, b = (i + 1) / n * 6.2832;
        const s = [x + Math.cos(b) * R, y + h, z + Math.sin(b) * R], t = [x + Math.cos(a) * R, y + h, z + Math.sin(a) * R];
        g.quad([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], s, t, k);
        if (R) g.tri(t, s, [x, y + h, z], k);
      }
    },
    beam(p: Vec, q: Vec, t: number, k: Color, e?: number) {
      const d = q.map((c, i) => c - p[i]), L = Math.hypot(...d) || 1, n = d.map((c) => c / L);
      let u = Math.abs(n[1]) > .9 ? [1, 0, 0] : [n[2], 0, -n[0]];
      const l = Math.hypot(...u); u = u.map((c) => c / l * t / 2);
      const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const o = (b: Vec, [i, j]: Vec) => b.map((c, a) => c + u[a] * i + w[a] * j), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      C.forEach((c, i) => { const f = C[(i + 1) % 4]; g.quad(o(p, c), o(p, f), o(q, f), o(q, c), k, e); });
      const end = (b: Vec) => g.quad(o(b, C[0]), o(b, C[1]), o(b, C[2]), o(b, C[3]), k, e);
      end(p); end(q);
    },
    poly(P: Vec[], y: number, h: number, k: Color, side = k) {
      const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
      P.forEach((p, i) => {
        const q = P[(i + 1) % P.length];
        g.tri([p[0], y + h, p[1]], [q[0], y + h, q[1]], [cx, y + h, cz], k);
        if (h) g.quad([p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + h, q[1]], [p[0], y + h, p[1]], side);
      });
    },
    path(P: Vec[], t: number, k: Color) { P.slice(1).forEach((p, i) => g.beam(P[i], p, t, k)); },
  };
  return g;
}

const smooth = (P: Vec[]) => P.flatMap((p, i) => {
  const n = P.length, a = P[(i + n - 1) % n], b = P[(i + 1) % n], c = P[(i + 2) % n];
  return [0, .25, .5, .75].map((t) => [0, 1].map((j) => .5 * (2 * p[j] + (b[j] - a[j]) * t + (2 * a[j] - 5 * p[j] + 4 * b[j] - c[j]) * t * t + (3 * p[j] - a[j] - 3 * b[j] + c[j]) * t * t * t)));
});
const grow = (P: Vec[], s: number, cx: number, cz: number) => P.map((p) => [cx + (p[0] - cx) * s, cz + (p[1] - cz) * s]);

const GLASS = 0xb9dfe0, CONC = 0xd9d5c8, CONC2 = 0xbdb8a8, ROAD = 0x5d6468, CRACK = 0x3a2f2a, STRIPE = 0xf5efdc, POST = 0x44504f;
const ROOF = [0xd2583c, 0xe07a3f, 0xb8452f, 0x2f7f86], WALLS = [0xfbf0db, 0xf4d9b0, 0xe9efe2, 0xf7e3cf];

/** Where each structure's marker points: x, y, z. */
export const AT: Record<StructureId, Vec> = {
  bridge: [0, 3.4, 3], dam: [0, 6.6, -9.4], gate: [3.6, 3.1, 7.2], wall: [8, 4.4, -6], site: [-14, 3.6, 8.6],
  school: [-14, 4.7, -2.6], inn: [13, 5.6, 8.4], road: [13.4, 1.9, .8], cross: [-9, 2.7, 3],
};
// Each home and street lamp gets its power through one structure. x, z, turn, structure.
const HOMES: [number, number, number, StructureId][] = [
  [-6, -.6, 0, 'bridge'], [-3.9, -2.6, .3, 'dam'], [-6.3, -3.6, -.2, 'dam'], [-6, 6, .2, 'bridge'], [-3.9, 7.6, -1.4, 'bridge'], [-6.4, 8.6, 1.2, 'inn'],
  [-4.6, 10.4, -.4, 'site'], [-6.6, 11.6, .5, 'site'], [-11.6, -6, .2, 'school'], [-15.6, 5.5, .2, 'cross'], [-15.6, 1, 0, 'cross'], [5.6, .6, 0, 'dam'],
  [7.8, -.2, .2, 'wall'], [4.6, -2.2, -.3, 'dam'], [10, 1, -.3, 'wall'], [10.2, 10.6, .3, 'gate'], [9.4, -3, 0, 'wall'], [16.6, 3.6, -.6, 'road'], [-11.3, 11.6, .3, 'site'],
];
/** How many homes each structure powers. */
export const homes = () => Object.fromEntries(Object.keys(AT).map((id) => [id, HOMES.filter((h) => h[3] === id).length])) as Record<StructureId, number>;
const LAMPS: [number, number, StructureId][] = [
  [-16, 1.8, 'cross'], [-12, 4.2, 'cross'], [-6.6, 4.2, 'bridge'], [5, 1.8, 'bridge'], [7.4, 4.2, 'wall'], [-10.2, 8, 'site'], [-7.8, -2, 'school'], [-10.2, 12, 'site'],
  [3.6, -4.6, 'dam'], [8.4, 5.4, 'gate'], [12.2, 5.2, 'road'], [16.6, -1.6, 'road'], [10.8, 7.4, 'inn'],
];

function house(g: Mesh, x: number, z: number, turn: number, wall: number, roof: number, s: number, glow: number) {
  g.in(x, 1, z, turn, () => {
    g.box(0, 0, 0, 1.7 * s, 1.1 * s, 1.4 * s, wall); g.gable(0, 1.1 * s, 0, 2 * s, .8 * s, 1.8 * s, roof, wall);
    g.box(0, 0, .7 * s, .36 * s, .7 * s, .06, 0x7a4a2d);
    for (const a of [-1, 1]) { g.box(a * .52 * s, .45 * s, .7 * s, .36 * s, .36 * s, .07, GLASS, glow); g.box(a * .85 * s, .45 * s, 0, .07, .36 * s, .45 * s, GLASS, glow); }
  });
}
function lamp(g: Mesh, x: number, z: number, glow: number) { g.beam([x, 1, z], [x, 2.3, z], .07, POST); g.box(x, 2.25, z, .24, .2, .24, 0xfff0c0, glow); }
function palm(g: Mesh, x: number, z: number, s: number) {
  const y = 1, t = [x + .3 * s, y + 2.1 * s, z];
  g.path([[x, y, z], [x + .08 * s, y + 1.1 * s, z], t], .16 * s, 0x9b7048);
  for (let i = 0; i < 7; i++) {
    const a = i * .9, c = Math.cos(a), q = Math.sin(a), w = .2 * s;
    const m = [t[0] + c * .7 * s, t[1] + .16 * s, t[2] + q * .7 * s], e = [t[0] + c * 1.2 * s, t[1] - .4 * s, t[2] + q * 1.2 * s];
    const l = [m[0] - q * w, m[1], m[2] + c * w], r = [m[0] + q * w, m[1], m[2] - c * w];
    g.tri(t, l, r, 0x3f9b56); g.tri(l, r, e, 0x4fae62);
  }
}
function tree(g: Mesh, x: number, z: number, y: number, s: number) {
  g.cyl(x, y, z, .1 * s, .08 * s, .5 * s, 0x8a6242, 5); g.cyl(x, y + .4 * s, z, .62 * s, .42 * s, .6 * s, 0x3c8f52, 7); g.cyl(x, y + s, z, .42 * s, 0, .6 * s, 0x4ba561, 7);
}

/** Everything that never changes: land, water, hills, roads, trees and the chapel. */
export function world(): number[] {
  const g = mesh();
  const L = smooth([[-2.2, -19], [-2.2, -8], [-2.5, -1], [-2.1, 6], [-2.8, 13], [-7, 15.5], [-13.5, 14], [-18.5, 8.5], [-19.5, 0], [-18, -8.5], [-14, -15.5], [-8, -19.5]]);
  const R = smooth([[2.2, -19], [2.2, -8], [2.4, -1], [2.2, 6], [3, 13.5], [8, 15], [14, 13.8], [18.4, 8], [19, 0], [18.4, -8], [14.5, -15], [8, -19.5]]);
  for (const [P, c] of [[L, -10], [R, 10]] as [Vec[], number][]) {
    g.poly(grow(P, 1.34, c * .8, -1), -.12, 0, 0x1b8b8d); g.poly(grow(P, 1.18, c * .9, -1), -.06, 0, 0x35a5a0);
    g.poly(grow(P, 1.05, c, -1), -.3, .75, 0xf1dba4, 0xd9bd83); g.poly(P, .3, .7, 0x86bf6a, 0xb98d5f);
  }
  g.quad([-2.6, .02, -8], [2.6, .02, -8], [2.9, .02, 15], [-2.9, .02, 15], 0x3fb0ae);
  // Hills and the reservoir behind the dam
  [0x7ab562, 0x6eab5a, 0x63a053, 0x59964d, 0x4f8b47, 0x477f42].forEach((green, k) => {
    const arc = Array.from({ length: 19 }, (_, i) => { const a = i / 18 * Math.PI - Math.PI / 2; return [3 + Math.cos(a) * (12.4 - 1.75 * k), -13 + Math.sin(a) * (6.2 - .4 * k)]; });
    g.poly(arc, 1 + k * .9, .9, green, 0xa87f56); g.poly(arc.map((p) => [-p[0], p[1]]), 1 + k * .9, .9, green, 0xa87f56);
    g.poly(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * 6.2832; return [Math.cos(a) * (7 - .3 * k), -17.8 + Math.sin(a) * (2.6 - .18 * k)]; }), .1 + k * 1.05, 1.05, green, 0xa87f56);
  });
  g.quad([-3.1, 5.5, -17], [3.1, 5.5, -17], [3.1, 5.5, -10], [-3.1, 5.5, -10], 0x2e9aa6);
  // Roads
  const flat = (x: number, z: number, u: number, w: number, y: number, k: number) => g.quad([x, y, z], [u, y, z], [u, y, w], [x, y, w], k);
  flat(-18, 2.1, -4, 3.9, 1.04, ROAD); flat(4, 2.1, 8, 3.9, 1.04, ROAD); flat(-9.9, -5, -8.1, 13, 1.04, ROAD);
  for (let x = -17; x < 8; x += 1.5) if (Math.abs(x) > 4.4 && Math.abs(x + 9) > 1.4) flat(x, 2.94, x + .7, 3.06, 1.06, STRIPE);
  for (let z = -4.6; z < 13; z += 1.5) if (Math.abs(z - 3) > 1.7) flat(-9.06, z, -8.94, z + .7, 1.06, STRIPE);
  // Chapel
  g.in(-4.6, 1, 13, .2, () => {
    g.box(0, 0, 0, 1.4, 1.3, 2, 0xfffaf0); g.in(0, 0, 0, 1.5708, () => g.gable(0, 1.3, 0, 2.2, .9, 1.7, 0xb8452f, 0xfffaf0));
    g.box(0, 0, 1.2, .8, 2.4, .7, 0xfffaf0); g.cyl(0, 2.4, 1.2, .62, 0, 1, 0x2f7f86, 4); g.box(0, 1.5, 1.56, .3, .5, .05, GLASS, 1);
  });
  [[-17.6, -3], [-17, -6], [-16.6, 11], [-10.8, 8], [-3.4, 4.9], [-3.3, -5], [-7.6, -6], [-13, 4.9], [4, -4.4], [11.6, -1.6], [17, -3], [16.8, -6], [9.4, 5], [14.6, 4.6], [6.6, 1.6], [-7.4, 1.4], [3.5, 13], [9.6, 13]].forEach(([x, z], i) => tree(g, x, z, 1, .8 + (i % 3) * .18));
  [[-18, 4.6], [-15, 13], [-8, 14.4], [17.4, 6.4], [16, 11.4], [12, 13.4], [6.6, 13.8], [-18.4, -1], [18, 1], [-3.6, 14.4]].forEach(([x, z], i) => palm(g, x, z, .9 + (i % 3) * .14));
  [[-9, -9.5, 3.7], [-12, -11, 1.9], [-7, -15, 4.6], [-6, -11, 5.5], [7, -14.5, 5.5], [10, -13, 2.8], [12, -11.6, 1.9], [5, -17, 5.5], [-3, -18, 6.4], [2, -18.4, 6.4]].forEach(([x, z, y], i) => tree(g, x, z, y, .9 + (i % 3) * .15));
  return g.v;
}

/** `t` is seconds, for the dam's leaks; `seen` is the share of problems seen, which raises the building. */
type Draw = (g: Mesh, d: number, t: number, seen: number) => void;
const DRAW: Record<StructureId, Draw> = {
  bridge(g, d) {
    const c = blend(0xe2683a, 0x8b5a48, d), sag = (x: number) => 1.05 - d * 1.15 * Math.max(0, 1 - (x / 4) ** 2) - (d > .05 && x > 0 ? d * .12 : 0);
    const top = (x: number) => sag(x) + (Math.abs(x) >= 4 ? 0 : 1.55);
    for (const s of [-1, 1]) g.box(s * 3.1, -.3, 3, .8, 1.35, 2.6, CONC2);
    for (let i = 0; i < 8; i++) {
      const a = i - 4, b = a + 1;
      g.quad([a, sag(a), 2.05], [b, sag(b), 2.05], [b, sag(b), 3.95], [a, sag(a), 3.95], ROAD);
      for (const z of [1.95, 4.05]) {
        g.beam([a, sag(a), z], [b, sag(b), z], .17, c);
        if (!(d > .5 && i === 4)) g.beam([a, top(a), z], [b, top(b), z], .17, c);
        if (i) g.beam([a, sag(a), z], [a, top(a), z], .12, c);
        if (!(d > .5 && i === 3)) { if (i % 2) g.beam([a, top(a), z], [b, sag(b), z], .12, c); else g.beam([a, sag(a), z], [b, top(b), z], .12, c); }
      }
      if (i && i % 2 === 0) g.beam([a, sag(a) + 1.55, 1.95], [a, sag(a) + 1.55, 4.05], .12, c);
    }
    if (d > .5) for (const s of [-1, 1]) { g.box(s * 4.9, 1.05, 3, .16, .7, 1.8, 0xffb81f); g.box(s * 4.9, 1.25, 3, .18, .16, 1.8, 0x2b2b2b); }
  },
  dam(g, d, t) {
    const k = blend(0xe3dfd3, 0xa79f90, d), face = (x: number, y: number) => [x, y, -6.6 - 2.6 * y / 6.2 + .05];
    for (let i = 0; i < 8; i++) {
      const a = -3.4 + i * .85, b = a + .85, mid = i === 3 || i === 4, h = mid ? 5.55 : 6.2, z = mid ? -8.93 : -9.2;
      g.quad([a, 0, -6.6], [b, 0, -6.6], [b, h, z], [a, h, z], k); g.quad([a, h, z], [b, h, z], [b, h, -10.2], [a, h, -10.2], k); g.quad([a, 0, -10.2], [b, 0, -10.2], [b, h, -10.2], [a, h, -10.2], k);
      if (!mid) for (const w of [-9.3, -10.1]) g.box((a + b) / 2, 6.2, w, .85, .22, .1, CONC2);
    }
    g.box(-.9, 5.5, -9.6, .16, 1, 1.2, CONC2); g.box(.85, 5.5, -9.6, .16, 1, 1.2, CONC2);
    g.quad([-.8, 5.6, -8.9], [.75, 5.6, -8.9], [.9, .1, -6.4], [-.95, .1, -6.4], 0xdff4f2);
    if (d <= .04) return;
    g.path([[1, 5.9], [1.5, 4.9], [1.2, 4.1], [1.9, 3.2], [1.6, 2.2], [2.3, 1.2]].slice(0, 2 + Math.ceil(d * 4)).map(([x, y]) => face(x, y)), .16 * d + .03, CRACK);
    g.path([face(1.9, 3.2), face(2.6, 2.8), face(3, 3.2)], .12 * d, CRACK); g.path([face(-2.6, 5.2), face(-2.1, 4.2), face(-2.5, 3.3), face(-1.8, 2.4)], .12 * d, CRACK);
    for (const [x, y] of [[1.9, 3.2], [-2.1, 4.1]]) {
      const w = 1 + .12 * Math.sin(t * 9 + x), jet = (u: number) => [x, y - u * u * (y - .2), -6.5 - 2.6 * y / 6.2 + u * 2.3 * w];
      for (let i = 0; i < 6; i++) g.beam(jet(i / 6), jet((i + 1) / 6), (.16 + .2 * i / 6) * d, 0xe6fbfb);
    }
  },
  gate(g, d) {
    g.quad([2.1, 1.05, 6.65], [9.4, 1.05, 6.65], [9.4, 1.05, 7.75], [2.1, 1.05, 7.75], blend(0x4db3ae, 0x8a7a58, d));
    g.box(5.7, 1, 6.55, 7.4, .16, .16, CONC2); g.box(5.7, 1, 7.85, 7.4, .16, .16, CONC2);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const x = 4.2 + i * 1.5, z = 8.9 + j * 1.7, h = .1 + .26 * (1 - d);
      g.box(x, 1, z, 1.36, .07, 1.5, 0x9c7a4a); g.quad([x - .6, 1.09, z - .66], [x + .6, 1.09, z - .66], [x + .6, 1.09, z + .66], [x - .6, 1.09, z + .66], blend(0x6fc3a8, 0xb08a55, d));
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) g.box(x - .45 + a * .3, 1.08, z - .48 + b * .32, .09, h, .09, blend(0x8fce4a, 0xa98a4c, d));
    }
    g.box(3.6, 1, 6.5, .4, 1.7, .3, CONC); g.box(3.6, 1, 7.9, .4, 1.7, .3, CONC); g.box(3.6, 2.7, 7.2, .6, .2, 1.9, CONC);
    g.in(3.6, 1.05 + (1 - d) * .55, 7.2, 0, () => { g.box(0, 0, 0, .14, 1.1, 1.05, blend(0x0b8a6a, 0x7a6a5a, d)); g.box(.08, .3, 0, .08, .1, 1.05, 0x084f3e); g.box(.08, .7, 0, .08, .1, 1.05, 0x084f3e); }, d * .32);
    g.cyl(3.6, 2.9, 7.2, .05, .05, .4, POST, 5); g.cyl(3.6, 3.25, 7.2, .3, .3, .07, 0xe2683a, 10);
    if (d > .04) g.path([[3.72, 2.6, 7.95], [3.82, 2.1, 8.06], [3.7, 1.6, 7.95]], .03 + .06 * d, CRACK);
  },
  wall(g, d) {
    g.box(8, 1, -7.6, 6.4, 2.2, 2.6, 0xb98d5f); g.box(8, 3.2, -7.6, 6.4, .08, 2.6, 0x72787a);
    for (let i = 0; i < 5; i++) g.box(5.8 + i * 1.1, 3.29, -7.7, .07, .01, 1.6, STRIPE);
    [[6.35, 0xd2583c], [8.55, 0x2f7f86], [9.65, 0xf2c14b]].forEach(([x, c], i) => {
      const slip = i === 1 ? d : 0;
      g.in(x, 3.3 - slip * .15, -7.4 + slip * .7, 0, () => {
        g.box(0, .12, 0, .62, .28, 1.15, c); g.box(0, .4, -.05, .54, .24, .6, GLASS);
        for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * .28, 0, b * .36, .1, .22, .22, 0x2b2b2b);
      }, slip * .16);
    });
    for (let i = 0; i < 8; i++) {
      const m = Math.max(0, 1 - Math.abs(i - 3.7) / 2.6) * d;
      g.in(5.2 + i * .8, 1, -6.18, 0, () => {
        g.box(0, 0, 0, .77, 2.42, .3, blend(i % 2 ? 0xe3dfd3 : 0xd4cfc0, 0xa39a8a, d * .7)); g.box(0, 0, .28, .16, 1.7, .36, CONC2);
        if (d > .04 && (i === 3 || i === 4)) g.path([[-.2, 2.3, .2], [.12, 1.7, .2], [-.1, 1.1, .2], [.2, .5, .2]], .03 + .07 * d, CRACK);
      }, m * .36);
    }
    if (d > .04) for (let i = 0; i < 9; i++) { const s = (.25 + (i % 3) * .16) * d; g.in(6.6 + i * .42, 1, -5.1 + (i * 7 % 4) * .22, i, () => g.box(0, 0, 0, s, s * .8, s, i % 2 ? 0xa87f56 : CONC2)); }
  },
  site(g, d, _, seen) {
    // One finished floor for each quarter of the problems seen, with bare columns above until the roof goes on.
    const floors = Math.min(4, Math.floor(seen * 4 + 1e-9)), W = 2.6, D = 2.2, X = -14.4, H = .95;
    g.box(-14, 1, 8.8, 5, .06, 4.2, 0xc9a671);
    for (let f = 0; f < floors; f++) {
      const y = 1.06 + f * H;
      g.box(X, y, 9, W, H - .1, D, blend(f % 2 ? 0xf4c98d : 0xf8dcae, 0xa39a8a, d * .5)); g.box(X, y + H - .12, 9, W + .4, .12, D + .4, 0xe3dfd3);
      for (const a of [-.65, .65]) for (const s of [-1, 1]) g.box(X + a, y + .25, 9 + s * D / 2, .62, .42, .08, GLASS, 1 - d);
      g.box(X + W / 2, y + .25, 9, .08, .42, .8, GLASS, 1 - d);
    }
    const y = 1.06 + floors * H;
    if (floors === 4) g.box(X, y, 9, 1.2, .5, 1, 0x2f7f86);
    else {
      for (const a of [-1, 0, 1]) for (const s of [-1, 1]) g.box(X + a * (W / 2 - .1), y, 9 + s * (D / 2 - .1), .2, .3 + .6 * (seen * 4 - floors), .2, CONC);
      g.beam([-11.9, 1, 8], [-11.9, 7, 8], .3, 0xffb81f);
      for (let i = 0; i < 7; i++) g.box(-11.9, 1.4 + i * .8, 8, .38, .08, .38, 0xb77d00);
      g.in(-11.9, 7, 8, 2.7 + d * .4, () => {
        g.beam([-1.6, 0, 0], [4.6, 0, 0], .2, 0xffb81f); g.beam([0, .9, 0], [4.2, .1, 0], .06, POST); g.beam([0, .9, 0], [-1.5, .1, 0], .06, POST);
        g.box(-1.5, -.5, 0, .5, .6, .5, CONC2); g.box(.3, -.5, 0, .45, .5, .45, 0xffffff); g.beam([3.4, 0, 0], [3.4, -1.4, 0], .04, 0x333333); g.box(3.4, -1.7, 0, .9, .2, .3, 0xe2683a);
      }, 0, -d * .12);
      for (let i = 0; i < 3; i++) g.box(-16 + i * .3, 1.06, 10.4 - i * .25, .9, .3, .5, 0xa87f56);
    }
    for (const x of [-16.4, -15.2, -12.8]) g.box(x, 1, 10.95, 1, .5, .07, x < -15 ? 0xe2683a : 0xffffff);
    if (d > .04) {
      if (floors) g.path([[X + .1, 1.06 + H * Math.min(floors, 2), 10.16], [X - .15, 1.7, 10.16], [X + .15, 1.4, 10.16], [X, 1.1, 10.16]], .03 + .09 * d, CRACK);
      g.path([[-16.2, 1.1, 7.2], [-15.2, 1.1, 7.6], [-14.4, 1.1, 7.2], [-13.2, 1.1, 7.7]], .03 + .12 * d, CRACK);
    }
  },
  school(g, d) {
    g.in(-14, 1, -2.8, 0, () => {
      for (let f = 0; f < 2; f++) {
        const y = f * 1.25;
        g.box(0, y, -.2, 5.4, 1.15, 1.7, blend(0xfdf3dc, 0xb9ad98, d * .6)); g.box(0, y + 1.1, 0, 5.8, .15, 2.4, 0xe3dfd3);
        for (let i = 0; i < 6; i++) g.box(-2.6 + i * 1.04, y, 1, .18, 1.15, .18, CONC);
        for (let i = 0; i < 5; i++) g.box(-2.08 + i * 1.04, y + .4, .66, .62, .46, .06, GLASS, 1 - d);
        if (f) g.box(0, y + .15, 1.06, 5.3, .4, .07, 0x0b8a6a);
      }
      g.gable(0, 2.5, 0, 6.2, 1, 2.8, blend(0xb8452f, 0x7d5145, d), 0xfdf3dc);
      g.beam([3.7, 0, 1.8], [3.7, 3.4, 1.8], .08, 0xf5f5f5); g.box(4.1, 2.75, 1.8, .75, .25, .04, 0x2457b8); g.box(4.1, 2.5, 1.8, .75, .25, .04, 0xce2b37);
      if (d > .04) {
        const roof = (x: number, u: number) => [x, 2.55 + u, 1.42 - 1.4 * u];
        g.path([roof(-.3, .95), roof(.2, .7), roof(-.2, .45), roof(.35, .05)], .04 + .12 * d, CRACK); g.path([roof(1.9, .6), roof(1.6, .35), roof(2, .05)], .03 + .09 * d, CRACK);
        g.path([[-1.5, 1.7, 1.12], [-1.7, 1.5, 1.12], [-1.4, 1.42, 1.12]], .03 + .06 * d, CRACK);
      }
    });
  },
  inn(g, d) {
    g.in(13, 1, 8.2, -.35, () => {
      for (let f = 0; f < 3; f++) {
        const y = f * 1.1;
        g.box(0, y, 0, 3.4, 1.1, 2.2, blend(f % 2 ? 0xf6d2b4 : 0xfbe5cd, 0xb3a390, d * .6));
        for (let i = 0; i < 3; i++) { const x = -1.1 + i * 1.1; g.box(x, y + .2, 1.1, .55, .7, .07, GLASS, 1 - d); if (f) { g.box(x, y + .02, 1.45, .88, .1, .75, 0xffffff); g.box(x, y + .12, 1.79, .88, .34, .05, 0x2f7f86); } }
        for (const s of [-1, 1]) g.box(s * 1.7, y + .35, 0, .07, .45, .6, GLASS, 1 - d);
      }
      g.box(0, 3.3, 0, 3.8, .16, 2.6, 0xffffff); g.gable(0, 3.46, 0, 2.4, .8, 1.8, 0x2f7f86); g.box(0, .86, 1.5, 3.6, .1, .9, 0xe2683a);
      if (d > .04) {
        g.path([[.62, 3.2, 1.14], [.45, 2.6, 1.14], [.65, 2.1, 1.14], [.5, 1.5, 1.14], [.62, 1.05, 1.14]], .04 + .1 * d, CRACK);
        g.path([[-1.75, 3.1, .7], [-1.75, 2.4, .5], [-1.75, 1.8, .8], [-1.75, 1.1, .5]], .03 + .09 * d, CRACK); g.path([[1.3, 3.48, 1.2], [1.5, 3.48, .5], [1.25, 3.48, -.1]], .03 + .09 * d, CRACK);
      }
    });
  },
  road(g, d) {
    const n = 14, up = (a: number, s: number) => 1.06 + Math.sin(a * 2) * .42 * (s > 0 ? 1 : 0);
    const p = (a: number, q: number, o = 0) => [8 + Math.sin(a) * (7 + q), up(a, q) + o, -4 + Math.cos(a) * (7 + q)], foot = (a: number) => { const q = p(a, 1.05); return [q[0], 1, q[2]]; };
    for (let i = 0; i < n; i++) {
      const a = i / n * 1.5708, b = (i + 1) / n * 1.5708;
      g.quad(p(a, -.9), p(b, -.9), p(b, .9), p(a, .9), ROAD); g.quad(p(a, .9), p(b, .9), foot(b), foot(a), CONC2);
      if (i % 2) g.quad(p(a, -.06, .24), p(b, -.06, .24), p(b, .06, .24), p(a, .06, .24), STRIPE);
      if (!(d > .5 && i === 7)) g.beam(p(a, 1, .34), p(b, 1, .34), .09, 0xffffff);
      if (i % 2 === 0) g.beam(p(a, 1), p(a, 1, .36), .08, 0xffffff);
    }
    g.quad([14.1, 1.06, -4], [15.9, 1.06, -4], [15.9, 1.06, -9.6], [14.1, 1.06, -9.6], ROAD);
    for (let z = -9; z < -4; z += 1.4) g.box(15, 1.06, z + .3, .12, .02, .7, STRIPE);
    g.beam([10.6, 1, 4.2], [10.6, 2.2, 4.2], .07, 0x666666); g.in(10.6, 2.2, 4.2, .6, () => g.box(-.3, -.3, 0, .6, .6, .05, 0xffb81f), 0, .785);
    // The road surface rises from the inner edge to the outer one, so a crack follows that slope.
    if (d > .04) for (const a of [.55, .85, 1.15]) g.path([-.9, -.45, 0, .45, .9].map((q, i) => { const c = p(a + (i % 2) * .07, q); return [c[0], mix(1.06, up(a, 1), (q + .9) / 1.8) + .05, c[2]]; }), .04 + .13 * d, CRACK);
  },
  cross(g, d) {
    [[-10.3, 4.3, 0], [-7.7, 1.7, 3.14], [-10.3, 1.7, -1.57], [-7.7, 4.3, 1.57]].forEach(([x, z, turn], i) => g.in(x, 1, z, turn, () => {
      g.beam([0, 0, 0], [0, 1.7, 0], .08, 0x3a4446); g.box(0, 1.25, .06, .26, .66, .2, 0x22292a);
      g.box(0, 1.68, .17, .14, .14, .05, 0xe5402f, .8 * (1 - d)); g.box(0, 1.49, .17, .14, .14, .05, 0xffb81f, .3 * (1 - d)); g.box(0, 1.3, .17, .14, .14, .05, 0x35c46a, 1 - d);
    }, 0, i % 2 ? d * .22 : 0));
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { g.box(-9 + s * 1.35, 1.045, 2.3 + i * .36, .55, .02, .18, 0xffffff); g.box(-9.72 + i * .36, 1.045, 3 + s * 1.35, .18, .02, .55, 0xffffff); }
    if (d > .04) {
      g.path([[-10.6, 1.08, 2.4], [-9.9, 1.08, 2.9], [-9.3, 1.08, 2.6], [-8.7, 1.08, 3.3], [-7.6, 1.08, 3.1]], .04 + .13 * d, CRACK);
      g.path([[-9.3, 1.08, 2.6], [-9.5, 1.08, 1.8], [-9.1, 1.08, 1.1]], .03 + .1 * d, CRACK); g.path([[-8.7, 1.08, 3.3], [-8.9, 1.08, 4.2], [-8.5, 1.08, 5]], .03 + .1 * d, CRACK);
    }
  },
};

/** A structure with the homes and street lamps it powers. */
export function structure(id: StructureId, d: number, t: number, seen: number): number[] {
  const g = mesh();
  DRAW[id](g, d, t, seen);
  HOMES.forEach(([x, z, turn, by], i) => { if (by === id) house(g, x, z, turn, WALLS[i % 4], ROOF[(i * 3) % 4], .9 + (i % 3) * .1, 1 - d); });
  LAMPS.forEach(([x, z, by]) => { if (by === id) lamp(g, x, z, 1 - d); });
  return g.v;
}

// Residents: a small group by each structure. In the dark they fan themselves, hold up a drawing of a light bulb or
// yawn. They dance when it is fixed. Larger than life, so they can be seen on a phone.
const GROUPS: Record<StructureId, [number, number][]> = {
  bridge: [[-5.4, 1.2], [-4.5, .9], [-4, -.5]], dam: [[3, -3.6], [3.2, -2.5], [2.9, -1.5]], gate: [[5, 5.9], [6, 5.6], [6.9, 6]],
  wall: [[6.1, -3.7], [7, -3.4], [6.4, -2.6]], site: [[-10.7, 10.3], [-10.6, 9.3], [-11.3, 9.8]], school: [[-10.6, -.2], [-10.7, .9], [-14, -.7]],
  inn: [[12.4, 11.2], [13.4, 11], [12.8, 12.1]], road: [[12, -.3], [11.5, .5], [12.4, -1.2]], cross: [[-11, 4.8], [-11.8, 5.3], [-10.7, 5.8]],
};
const SKIN = [0xc68a5e, 0xa86f48, 0xd8a077], SHIRTS = [0xe2683a, 0x2f7f86, 0xf2c14b, 0xf7f3e6, 0x3e63c4], HAIR = 0x2a211d;
type Act = 'fan' | 'bulb' | 'yawn' | 'dance' | 'idle' | 'sit';
function person(g: Mesh, x: number, y: number, z: number, turn: number, i: number, act: Act, t: number, size = 1.6) {
  const beat = t * 7 + i * 1.7, k = .5 + .5 * Math.sin(t * .9 + i), skin = SKIN[i % 3], shirt = SHIRTS[i % 5];
  const hop = act === 'dance' ? Math.abs(Math.sin(beat)) * .2 : 0, sway = act === 'dance' ? Math.sin(beat / 2) * .5 : 0, s = size, low = act === 'sit' ? -.16 : 0;
  g.in(x, y + hop, z, turn + sway, () => {
    const box = (a: number, b: number, c: number, w: number, h: number, d: number, col: number, e = 0) => g.box(a * s, b * s, c * s, w * s, h * s, d * s, col, e);
    const arm = (side: number, hand: Vec) => g.beam([side * .17 * s, (.5 + low) * s, 0], hand.map((v) => v * s), .08 * s, skin);
    if (act === 'sit') box(0, 0, .12, .26, .12, .36, 0x37506b); else for (const a of [-.07, .07]) box(a, 0, 0, .1, .26, .12, 0x37506b);
    box(0, .26 + low, 0, .28, .3, .17, shirt); box(0, .58 + low, 0, .2, .2, .19, skin); box(0, .73 + low, -.03, .23, .09, .2, HAIR);
    if (act === 'fan') { arm(1, [.18, .48, .26]); arm(-1, [-.2, .26, .04]); g.in(.17 * s, .5 * s, .28 * s, Math.sin(t * 6 + i) * .6, () => box(0, 0, 0, .22, .22, .02, 0xf2c14b)); }
    else if (act === 'bulb') {
      arm(1, [.16, .84, .08]); arm(-1, [-.16, .84, .08]);
      g.in(0, .84 * s, .08 * s, 0, () => { box(0, 0, 0, .46, .46, .03, 0xffffff, .45); box(0, .17, .02, .2, .2, .02, 0xd98200); box(0, .08, .02, .1, .09, .02, 0x7a7f80); }, 0, Math.sin(t * 1.3 + i) * .1);
    } else if (act === 'yawn') { arm(1, [.05, .62, .15]); arm(-1, [-.3, .55 + .35 * k, 0]); }
    else if (act === 'dance') { const a = Math.sin(beat) * .25; arm(1, [.32, .72 + a, 0]); arm(-1, [-.32, .72 - a, 0]); }
    else if (act === 'sit') { arm(1, [.1, .3, .26]); arm(-1, [-.1, .3, .26]); }
    else { arm(1, [.2, .24, .02]); arm(-1, [-.2, .24, .02]); }
  });
}
function chicken(g: Mesh, x: number, z: number, dancing: boolean, t: number) {
  const a = t * .5, peck = Math.max(0, Math.sin(t * 2.2)) * .5, hop = dancing ? Math.abs(Math.sin(t * 9)) * .3 : 0;
  g.in(x + Math.cos(a) * .5, 1 + hop, z + Math.sin(a) * .35, dancing ? t * 6 : -a, () => {
    for (const s of [-.06, .06]) g.box(s, 0, 0, .04, .16, .04, 0xe08a1e);
    g.box(0, .14, 0, .24, .24, .38, 0xfffaf0); g.box(0, .28, -.24, .16, .2, .12, 0xe9dcc4);
    g.in(0, .32, .16, 0, () => { g.box(0, 0, 0, .15, .24, .15, 0xfffaf0); g.box(0, .22, 0, .05, .09, .13, 0xd2362a); g.box(0, .1, .11, .06, .05, .1, 0xe08a1e); }, dancing ? 0 : peck);
  });
}
/** The study hut by the school: a student with a candle and two bright eyes, or a lamp and a sleeping cat. */
function hut(g: Mesh, d: number, dancing: boolean, t: number) {
  const dark = d > .04;
  g.in(-12.4, 1, .7, .25, () => {
    g.box(0, 0, 0, 2.3, .1, 1.7, 0xb98d5f); g.box(0, .1, -.8, 2.3, 1.5, .08, blend(0xf4d9b0, 0xb3a390, d)); g.box(-1.1, .1, -.3, .08, 1.5, 1, blend(0xfbf0db, 0xb9ad98, d));
    g.beam([1.08, .1, .1], [1.08, 1.6, .1], .09, 0x7a4a2d); g.box(0, 1.6, -.45, 2.6, .1, 1, 0x2f7f86);
    g.box(.1, .1, .1, 1.2, .42, .5, 0x9b7048); g.box(-.1, .52, .12, .42, .02, .3, 0xffffff); // a table and the notes
    person(g, .1, .1, -.42, 0, 1, dancing ? 'dance' : 'sit', t, 1.35);
    if (dark) {
      g.box(.5, .52, .12, .1, .2, .1, 0xfffaf0); g.box(.5, .72 + .01 * Math.sin(t * 11), .12, .06, .1, .06, 0xffc83d, 1);
      g.box(-.75, .1, .2, .26, .3, .3, 0x241f22); g.box(-.75, .4, .3, .24, .2, .2, 0x241f22);
      if (t % 4.2 > .18 || !t) for (const e of [-.06, .06]) g.box(-.75 + e, .48, .41, .06, .06, .02, 0xffe36b, 1);
    } else {
      g.beam([.52, .52, .02], [.52, .95, .02], .05, POST); g.box(.42, .92, .06, .26, .12, .2, 0xfff0c0, 1);
      g.cyl(-.1, .54, .12, .2, .17, .13, 0x4a4146, 9); g.box(.06, .54, .22, .14, .13, .13, 0x4a4146); // the cat, asleep on the notes
    }
  });
}
/** Everyone in the street. `dancing` holds the seconds each group has left to dance. `near` is the structure in close-up. */
export function people(d: Record<StructureId, number>, dancing: Partial<Record<StructureId, number>>, t: number, near?: StructureId): number[] {
  const g = mesh(), ACTS: Act[] = ['fan', 'bulb', 'yawn'];
  (Object.keys(GROUPS) as StructureId[]).forEach((id, n) => GROUPS[id].forEach(([x, z], i) => person(g, x, 1, z, .5 + (i - 1) * .35, n * 2 + i, dancing[id] ? 'dance' : d[id] > .04 ? ACTS[(i + n) % 3] : 'idle', t)));
  const by = near ?? 'cross', [x, z] = GROUPS[by][2];
  chicken(g, x + .2, z + 1, !!dancing[by], t);
  hut(g, d.school, !!dancing.school, t);
  return g.v;
}

// Jeepneys, boats and the dust of a repair: the parts that move.
export type Dust = { age: number; from: Vec; push: Vec; color: number };
export const burst = (id: StructureId): Dust[] => Array.from({ length: 26 }, (_, i) => {
  const a = i * 2.4, [x, y, z] = AT[id];
  return { age: -i * .012, from: [x + Math.cos(a) * 1.2, y - 1.4, z + Math.sin(a) * 1.2], push: [Math.cos(a) * 2.4, 2 + i % 4 * .7, Math.sin(a) * 2.4], color: [0xffb81f, 0xffffff, 0xe3dfd3, 0x37b48f][i % 4] };
});
export type Car = { x: number; dir: 1 | -1; color: number };
export const cars = (): Car[] => [{ x: -15, dir: 1, color: 0xe5402f }, { x: -11, dir: 1, color: 0x2f7f86 }, { x: 6.6, dir: -1, color: 0xf2c14b }, { x: 7.9, dir: -1, color: 0x3e63c4 }];

/** Moves the cars and dust on by `dt` seconds. Cars wait at a broken bridge. */
export function drive(list: Car[], dust: Dust[], dt: number, bridge: number) {
  for (const c of list) {
    const n = c.x + c.dir * dt * 1.7;
    const blocked = list.some((o) => o !== c && o.dir === c.dir && (o.x - n) * c.dir > 0 && (o.x - n) * c.dir < 1.9);
    const waiting = bridge > .1 && n * c.dir > -5.9 && n * c.dir < -4;
    if (!blocked && !waiting) c.x = n;
    if (c.x > 8.4 && c.dir > 0) c.x = -17.4; else if (c.x < -17.4) c.x = 8.4;
  }
  for (let i = dust.length; i--;) { dust[i].age += dt; if (dust[i].age > 1.1) dust.splice(i, 1); }
}
export function moving(list: Car[], dust: Dust[], t: number): number[] {
  const g = mesh();
  for (const c of list) g.in(c.x, 1.07, 3 + c.dir * .45, c.dir > 0 ? 0 : Math.PI, () => {
    g.box(-.1, .18, 0, 1.25, .5, .62, c.color); g.box(-.15, .68, 0, 1.1, .1, .66, 0xf7f3e6); g.box(-.15, .46, 0, 1, .2, .65, GLASS, .8); g.box(.62, .18, 0, .36, .32, .56, 0xe8e8e8);
    for (const a of [-.45, .5]) for (const b of [-.3, .3]) g.box(a, 0, b, .26, .26, .1, 0x232829);
    for (const b of [-.18, .18]) g.box(.81, .3, b, .04, .1, .1, 0xfff2b0, 1);
  });
  [[-9, 20, .4, 0xe5402f], [15, 18.4, -.5, 0xf2c14b], [21.5, -3, 1.3, 0xffffff]].forEach(([x, z, turn, c], i) => g.in(x + Math.sin(t * .3 + i) * .8, .02 + Math.sin(t * 1.4 + i) * .06, z, turn, () => {
    g.box(0, 0, 0, 2.2, .3, .42, c); g.box(1.2, .12, 0, .4, .2, .24, c);
    for (const s of [-1, 1]) { g.beam([-.8, .14, s * .95], [.9, .14, s * .95], .08, 0xf1dba4); g.beam([-.5, .3, 0], [-.5, .14, s * .95], .05, 0xf1dba4); g.beam([.6, .3, 0], [.6, .14, s * .95], .05, 0xf1dba4); }
    g.beam([0, .3, 0], [0, 1.9, 0], .06, 0x7a4a2d); g.tri([.08, .5, 0], [.08, 1.85, 0], [1.1, .5, 0], 0xfffaf0);
  }));
  for (const p of dust) {
    const a = Math.max(0, p.age), s = .42 * (1 - a / 1.1);
    g.in(p.from[0] + p.push[0] * a, p.from[1] + p.push[1] * a - 2.4 * a * a, p.from[2] + p.push[2] * a, a * 4, () => g.box(0, 0, 0, s, s, s, p.color), a * 3);
  }
  return g.v;
}
