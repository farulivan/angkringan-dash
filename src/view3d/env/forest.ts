import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, Kit, paint, xform } from '../geom';
import { barkTexture } from '../materials';

/**
 * What grows on a pine ridge, and the stones it grows between. Every plant goes into a kit the
 * caller passes in, standing on (x, z) in metres, so a whole undergrowth is one mesh per finish.
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;

type Rand = () => number;

/** Greens kept pale: moonlight from behind darkens them, and dark ones would sink into the trees. */
const FERN = { dark: '#6a9c7c', light: '#b4d192', stem: '#a8946e' };
const YOUNG = { dark: '#93bd84', light: '#d2e4a4', stem: '#bcab76' };
const MOSS = '#a4bf86';

/** A geometry from plain arrays. Without normals of its own it gets smooth ones. */
function shape(at: { pos: number[]; uv: number[]; idx: number[]; nor?: number[]; col?: number[] }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(at.uv, 2));
  if (at.nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(at.nor, 3));
  if (at.col) g.setAttribute('color', new THREE.Float32BufferAttribute(at.col, 3));
  g.setIndex(at.idx);
  if (!at.nor) g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Ferns
// ---------------------------------------------------------------------------

interface Frond {
  len: number;
  /** The longest leaflets, about a third of the way up. */
  wide: number;
  /** How steeply it leaves the crown, and how far it bends over by its tip, in radians. */
  rise: number;
  bend: number;
  pairs: number;
}

/** One arching frond from `foot`, heading `az`: a stem and pairs of leaflets that shorten toward the tip. */
function frond(k: Kit, foot: THREE.Vector3, az: number, { len, wide, rise, bend, pairs }: Frond, tone: typeof FERN) {
  const out = v3(Math.sin(az), 0, Math.cos(az));
  const across = v3(Math.cos(az), 0, -Math.sin(az));
  const steps = pairs + 2;
  const p = foot.clone();
  const stem = [p.clone()];
  const [dark, light] = [new THREE.Color(tone.dark), new THREE.Color(tone.light)];
  const [a, b] = [new THREE.Color(), new THREE.Color()];
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const dir = v3(0, 0, 0);
  const up = v3(0, 0, 0);
  const d = v3(0, 0, 0);
  const q = v3(0, 0, 0);
  const n = v3(0, 0, 0);
  /** How far the wind pushes a point this far along, in metres. */
  const flex = (t: number) => len * 0.05 * t * t;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const el = rise - bend * Math.pow(t, 1.25);
    dir.copy(out).multiplyScalar(Math.cos(el)).setY(Math.sin(el));
    up.crossVectors(dir, across);
    p.addScaledVector(dir, len / steps);
    stem.push(p.clone());
    if (i < 2) continue;
    const l = wide * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow((i - 1) / steps, 0.72))), 0.8) + wide * 0.1;
    const w = (len / steps) * 1.18;
    const sweep = 0.38 + 0.5 * t;
    for (const s of [-1, 1]) {
      d.copy(across).multiplyScalar(s * Math.cos(sweep)).addScaledVector(dir, Math.sin(sweep)).addScaledVector(up, -0.2);
      const base = pos.length / 3;
      n.copy(up).addScaledVector(d, 0.25).normalize();
      n.y += 0.35;
      n.normalize();
      a.copy(dark).lerp(light, 0.45 * t);
      b.copy(dark).lerp(light, 0.55 + 0.45 * t);
      const point = (along: number, side: number, lift: number, c: THREE.Color) => {
        q.copy(p).addScaledVector(d, l * along).addScaledVector(dir, side * w * 0.5).addScaledVector(up, lift);
        pos.push(q.x, q.y, q.z);
        nor.push(n.x, n.y, n.z);
        col.push(c.r, c.g, c.b);
        uv.push(0, flex(t));
      };
      point(0, 0, 0, a);
      point(0.42, -1, 0, a);
      point(1, 0.35, -l * 0.08, b);
      point(0.42, 1, 0, b);
      if (s > 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  k.addPainted('leaf', shape({ pos, nor, col, uv, idx }));
  // The midrib: a strip along the top, narrowing to the tip.
  const rib: number[] = [];
  const ribUv: number[] = [];
  const rows: number[] = [];
  stem.forEach((s, i) => {
    const t = i / steps;
    const half = len * lerp(0.017, 0.004, t);
    for (const e of [-1, 1]) {
      rib.push(s.x + across.x * half * e, s.y + 0.004, s.z + across.z * half * e);
      ribUv.push(0, flex(t));
    }
    if (i) rows.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  k.addPainted('leaf', paint(shape({ pos: rib, nor: rib.map((_, i) => (i % 3 === 1 ? 1 : 0)), uv: ribUv, idx: rows }), tone.stem));
}

/** A fern on the ground: a ring of fronds, with a few young ones standing up in the middle. `far` ones are plainer. */
export function fern(k: Kit, rand: Rand, x: number, z: number, size: number, far = false, y = 0) {
  const n = far ? 5 : 7 + Math.floor(rand() * 2);
  const from = rand() * TAU;
  const foot = v3(x, y, z);
  for (let i = 0; i < n; i++) {
    const len = size * (0.86 + rand() * 0.28);
    frond(k, foot, from + (i / n) * TAU + (rand() - 0.5) * 0.3, { len, wide: size * 0.27, rise: 1.02 + rand() * 0.2, bend: 1.5 + rand() * 0.25, pairs: far ? 5 : 10 }, FERN);
  }
  if (!far) for (let i = 0; i < 3; i++) frond(k, foot, from + 0.6 + i * 2.1, { len: size * 0.62, wide: size * 0.16, rise: 1.35, bend: 1.1, pairs: 8 }, YOUNG);
}

/**
 * A tree fern (paku tiang), the highland forest's own palm: a fibrous trunk `h` tall ringed with
 * the scars of old fronds, a wide crown, and new fronds still curled up in its middle.
 */
export function treeFern(k: Kit, rand: Rand, x: number, z: number, h: number, size: number, y = 0) {
  const lean = v3((rand() - 0.5) * 0.16 * h, 0, (rand() - 0.5) * 0.16 * h);
  const top = v3(x + lean.x, y + h, z + lean.z);
  const mid = v3(x + lean.x * 0.3, y + h * 0.5, z + lean.z * 0.3);
  k.add('matte', G.limb([v3(x, y - 0.03, z), mid, top], 0.082, 0.058, 11, 10), '#8d7673');
  const at = v3(0, 0, 0);
  const curve = new THREE.CatmullRomCurve3([v3(x, y - 0.03, z), mid, top]);
  for (let row = 0; row * 0.105 < h - 0.06; row++) {
    const t = (row * 0.105 + 0.05) / h;
    curve.getPointAt(Math.min(1, t), at);
    const r = lerp(0.082, 0.058, t);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + row * 0.55;
      k.add('matte', G.ball(0.021, 6, 5), row % 2 ? '#b0948a' : '#75625f', { x: at.x + Math.cos(a) * r, y: at.y, z: at.z + Math.sin(a) * r, sy: 1.5 });
    }
  }
  const n = 11;
  const from = rand() * TAU;
  for (let i = 0; i < n; i++) {
    const len = size * (0.88 + rand() * 0.24);
    frond(k, top, from + (i / n) * TAU + (rand() - 0.5) * 0.22, { len, wide: size * 0.25, rise: 0.72 + (i % 2) * 0.26, bend: 1.35 + rand() * 0.2, pairs: 15 }, FERN);
  }
  for (let i = 0; i < 4; i++) {
    const a = from + 0.4 + (i / 4) * TAU;
    // A fiddlehead: up out of the crown, then round on itself.
    const [c, s] = [Math.sin(a), Math.cos(a)];
    const r = size * 0.05;
    const tall = size * (0.2 + (i % 2) * 0.08);
    const pts = [v3(0, 0, 0), v3(c * 0.02, tall * 0.6, s * 0.02)];
    for (let j = 0; j <= 8; j++) {
      const b = Math.PI - (j / 8) * 4.6;
      const rr = r * (1 - j * 0.085);
      pts.push(v3(c * (0.02 + r + Math.cos(b) * rr), tall + Math.sin(b) * rr, s * (0.02 + r + Math.cos(b) * rr)));
    }
    k.add('toy', G.limb(pts, size * 0.017, size * 0.011, 6, 26), YOUNG.dark, { x: top.x, y: top.y, z: top.z });
  }
}

/** A tuft of grass, its blades leaning out. */
export function grass(k: Kit, rand: Rand, x: number, z: number, size: number, y = 0) {
  const n = 7 + Math.floor(rand() * 4);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const [dark, light, c] = [new THREE.Color('#7ba57a'), new THREE.Color('#cbdc9c'), new THREE.Color()];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand() * 0.8;
    const [ox, oz] = [Math.cos(a), Math.sin(a)];
    const h = size * (0.6 + rand() * 0.5);
    const lean = size * (0.2 + rand() * 0.45);
    const w = 0.011 + size * 0.022;
    const base = pos.length / 3;
    for (let j = 0; j <= 3; j++) {
      const t = j / 3;
      const out = 0.02 + lean * t * t;
      const half = w * (1 - t) + 0.001;
      c.copy(dark).lerp(light, t);
      for (const s of [-1, 1]) {
        pos.push(x + ox * out - oz * half * s, y + h * (t - 0.18 * t * t), z + oz * out + ox * half * s);
        nor.push(ox * 0.35, 0.94, oz * 0.35);
        col.push(c.r, c.g, c.b);
        uv.push(0, size * 0.1 * t * t);
      }
      if (j) idx.push(base + j * 2 - 2, base + j * 2 - 1, base + j * 2, base + j * 2, base + j * 2 - 1, base + j * 2 + 1);
    }
  }
  k.addPainted('leaf', shape({ pos, nor, col, uv, idx }));
}

const BOUGH = [
  { dark: '#5b8c80', light: '#9fc79a', stem: '#8d7a6c' },
  { dark: '#649587', light: '#b0d19c', stem: '#94806f' },
];

/**
 * The top of a pine that grows below the ridge, its tip at height `y`: rounds of boughs, short and
 * upright at the tip, long and drooping further down. `h` is how much of the crown there is and
 * `r` its reach at the bottom.
 */
export function crown(k: Kit, rand: Rand, x: number, y: number, z: number, r: number, h: number) {
  const rounds = 8;
  k.add('matte', G.cyl(0.02, 0.05, h, 7), BARK[3], { x, y: y - h / 2 - 0.04, z });
  for (let i = 0; i < rounds; i++) {
    const t = i / (rounds - 1);
    const n = 5 + i;
    const from = rand() * TAU;
    for (let j = 0; j < n; j++) {
      const len = r * lerp(0.24, 1, Math.pow(t, 0.85)) * (0.86 + rand() * 0.28);
      const foot = v3(x, y - h * (0.04 + 0.86 * Math.pow(t, 1.15)) + (rand() - 0.5) * 0.06, z);
      frond(k, foot, from + (j / n) * TAU + (rand() - 0.5) * 0.3, { len, wide: 0.07 + len * 0.2, rise: lerp(1.1, 0.42, t), bend: lerp(0.5, 1.05, t), pairs: 5 + Math.round(t * 4) }, BOUGH[(i + j) % 2]);
    }
  }
}

const PETAL = ['#fbf3e4', '#f3cfdc', '#d9cdf3'];

/** A few small wild flowers on thin stems, their faces up. Each is flat: it's a few pixels across. */
export function flowers(k: Kit, rand: Rand, x: number, z: number, y = 0) {
  const n = 3 + Math.floor(rand() * 4);
  const petal = PETAL[Math.floor(rand() * PETAL.length)];
  for (let i = 0; i < n; i++) {
    const [fx, fz] = [x + (rand() - 0.5) * 0.24, z + (rand() - 0.5) * 0.24];
    const top = y + 0.07 + rand() * 0.07;
    const turn = rand() * TAU;
    /** A cone round the stem, `lift` high in the middle, its rim at the radii in `rim`. */
    const disc = (rim: number[], h: number, lift: number, tone: string) => {
      const pos = [fx, h + lift, fz];
      const idx: number[] = [];
      rim.forEach((r, j) => {
        const a = turn + (j / rim.length) * TAU;
        pos.push(fx + Math.cos(a) * r, h, fz + Math.sin(a) * r);
        idx.push(0, 1 + ((j + 1) % rim.length), 1 + j);
      });
      k.addPainted('leaf', paint(shape({ pos, uv: Array.from({ length: (pos.length / 3) * 2 }, (_, j) => (j % 2) * 0.012), idx }), tone));
    };
    disc(Array.from({ length: 20 }, (_, j) => [0.013, 0.031, 0.034, 0.031][j % 4]), top, -0.003, petal);
    disc(Array.from({ length: 6 }, () => 0.011), top + 0.001, 0.007, '#f2cf7c');
    // The stem is a strip with its width across the picture.
    const w = 0.004;
    k.addPainted('leaf', paint(shape({ pos: [fx - w, y, fz + w, fx + w, y, fz - w, fx - w, top, fz + w, fx + w, top, fz - w], uv: [0, 0, 0, 0, 0, 0.012, 0, 0.012], idx: [0, 1, 2, 2, 1, 3] }), FERN.dark));
  }
}

// ---------------------------------------------------------------------------
// Stones and litter
// ---------------------------------------------------------------------------

const GREYS = ['#c6bdc6', '#d2c8cc', '#b9b0bf', '#cabdbf'];

/** The balls stones are cut from, by how finely they're divided. Welding one takes longer than cutting it. */
const BALLS = [2, 3, 4].map((detail) => {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return mergeVertices(g);
});

/**
 * A weathered stone `w` wide and `h` high, sunk nearly to its widest: a ball cut down to a dozen
 * flats, the edges between them worn soft. `moss` from 0 to 1 is how much of its top is grown over.
 */
export function stone(k: Kit, rand: Rand, x: number, z: number, w: number, h: number, moss = 0, y = 0) {
  const g = BALLS[w > 0.3 ? 2 : w > 0.14 ? 1 : 0].clone();
  const pos = g.attributes.position;
  const p = v3(0, 0, 0);
  // Spread round the ball, so no side is left round.
  const cuts = Array.from({ length: 13 }, (_, i) => {
    const up = 1 - (2 * (i + 0.5)) / 13;
    const a = i * 2.4 + rand() * 0.9;
    return { n: v3(Math.cos(a) * Math.sqrt(1 - up * up), up + (rand() - 0.5) * 0.35, Math.sin(a) * Math.sqrt(1 - up * up)).normalize(), at: 0.68 + rand() * 0.17 };
  });
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    for (const { n, at } of cuts) {
      const over = p.dot(n) - at;
      if (over > 0) p.addScaledVector(n, -over * 0.96);
    }
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  xform(g, { sx: w * 0.56, sy: h * 0.94, sz: w * (0.42 + rand() * 0.12), ry: rand() * TAU });
  g.computeVertexNormals();
  const nor = g.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  const base = new THREE.Color(GREYS[Math.floor(rand() * GREYS.length)]);
  const [low, green, c] = [new THREE.Color('#a297a6'), new THREE.Color(MOSS), new THREE.Color()];
  const phase = rand() * 10;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    c.copy(low).lerp(base, smoothstep(p.y / h, -0.2, 0.6));
    // Moss grows in patches on what faces up, a little thicker than the stone under it.
    const patch = Math.sin(p.x * 23 + phase) * Math.sin(p.z * 21 + phase * 1.7);
    const grown = smoothstep(nor.getY(i) * 0.8 + patch * 0.22 + moss * 0.6, 0.92, 1.06);
    c.lerp(green, grown * 0.9);
    col.set([c.r, c.g, c.b], i * 3);
    p.y += grown * 0.014;
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  k.addPainted('fabric', g, { x, y: y + h * 0.12, z });
}

/** A pine cone lying on its side, its scales open. */
export function pineCone(k: Kit, rand: Rand, x: number, z: number, y = 0) {
  const g = G.ball(1, 12, 10);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const [shut, tip, c] = [new THREE.Color('#8d6c62'), new THREE.Color('#dcb898'), new THREE.Color()];
  const p = v3(0, 0, 0);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const row = Math.round((p.y + 1) * 4.5);
    const open = Math.max(0, Math.cos(Math.atan2(p.z, p.x) * 6 + (row % 2) * Math.PI)) * (1 - Math.abs(p.y));
    c.copy(shut).lerp(tip, open);
    col.set([c.r, c.g, c.b], i * 3);
    const r = 0.036 * (1 - 0.25 * p.y) * (1 + open * 0.26);
    pos.setXYZ(i, p.x * r, p.y * 0.052, p.z * r);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  k.addPainted('matte', g, { x, y: y + 0.03, z, rx: Math.PI / 2 - 0.15, ry: 0, rz: rand() * TAU });
}

// ---------------------------------------------------------------------------
// Pines
// ---------------------------------------------------------------------------

export interface Pine {
  x: number;
  z: number;
  /** The trunk's radius a metre up, and how much of its height is built. The crown is above every frame. */
  r: number;
  h: number;
  /** One the camera sees up close: roots over the ground and dead stubs of its lower branches. */
  near?: boolean;
  /** Tapped for its resin: the bark cut away in a strip that faces the camera, a coconut shell hung under it. */
  tapped?: boolean;
}

const BARK = ['#c9ada2', '#bfa39b', '#d2b7a6', '#b89e99'];
/** What the bark texture covers, in metres round the trunk and up it. */
const BARK_TILE = { round: 0.5, up: 1 };
const TRUNK_RINGS = [-0.04, 0.02, 0.07, 0.14, 0.24, 0.38, 0.6, 1.1, 2, 3.4];
/** The side of a trunk away from the camera, where its texture's seam goes. */
const BEHIND = Math.PI * 1.25;

function trunk(rand: Rand, { x, z, r, h, near, tapped }: Pine): { geometry: THREE.BufferGeometry; lobes: number[]; tint: THREE.Color } {
  const n = near ? 22 : 14;
  const count = 4 + Math.floor(rand() * 2);
  const lobes = Array.from({ length: count }, (_, i) => ((i + (rand() - 0.5) * 0.5) / count) * TAU);
  const tint = new THREE.Color(BARK[Math.floor(rand() * BARK.length)]);
  const green = new THREE.Color(MOSS);
  const c = new THREE.Color();
  // One with something hung on it stands straight, so what's hung stays on it.
  const tilt = tapped ? 0 : 0.045;
  const lean = { x: (rand() - 0.5) * tilt, z: (rand() - 0.5) * tilt };
  const round = Math.max(1, Math.round((TAU * r) / BARK_TILE.round));
  const [u0, v0] = [rand(), rand()];
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const rings = [...TRUNK_RINGS.filter((y) => y < h - 0.5), h];
  rings.forEach((y, i) => {
    const foot = Math.exp(-Math.max(0, y) / (0.3 + r * 0.35));
    for (let j = 0; j <= n; j++) {
      const a = BEHIND + (j / n) * TAU;
      // Round higher up, and spread into its roots at the foot.
      const root = Math.max(...lobes.map((l) => Math.pow(Math.max(0, Math.cos((a - l) * 0.5)), 26)));
      const rr = r * (1.04 - 0.16 * (y / h)) * (1 + foot * (0.22 + 0.95 * root) + 0.025 * Math.sin(a * 3 + y * 1.7));
      pos.push(x + Math.cos(a) * rr + lean.x * y, y, z + Math.sin(a) * rr + lean.z * y);
      uv.push((j / n) * round + u0, y / BARK_TILE.up + v0);
      const moss = clamp(foot * 1.15 - 0.3 + 0.3 * Math.sin(a * 4 + u0 * 9) * foot, 0, 0.7);
      c.copy(tint).lerp(green, moss);
      col.push(c.r, c.g, c.b);
      if (i && j) {
        const [p, q] = [(i - 1) * (n + 1) + j, i * (n + 1) + j];
        idx.push(p - 1, q - 1, p, p, q - 1, q);
      }
    }
  });
  return { geometry: shape({ pos, uv, col, idx }), lobes, tint };
}

/** The tapped strip of a trunk of radius `r` and the shell the resin runs into, facing the camera. */
function tapping(k: Kit, x: number, z: number, r: number) {
  const facing = Math.PI / 4;
  const strip = (inset: number, y0: number, y1: number, wide: number, color: string) =>
    k.add('matte', new THREE.CylinderGeometry(r * 1.03 + inset, r * 1.06 + inset, y1 - y0, 8, 1, true, facing - wide / 2, wide), color, { x, y: (y0 + y1) / 2, z });
  strip(0.006, 0.5, 1.02, 0.72, '#8d6f66');
  strip(0.01, 0.53, 1.0, 0.56, '#ecc79b');
  for (let i = 0; i < 4; i++) strip(0.012, 0.58 + i * 0.105, 0.593 + i * 0.105, 0.5, '#cf9f78');
  const o = r * 1.06 + 0.055;
  const [cx, cz] = [x + Math.sin(facing) * o, z + Math.cos(facing) * o];
  k.add('toy', G.vessel([[0, 0], [0.032, 0.004], [0.056, 0.03], [0.062, 0.062]], 0.007, 18), '#87675f', { x: cx, y: 0.415, z: cz });
  k.add('gloss', G.cyl(0.05, 0.05, 0.004, 16), '#fbeed2', { x: cx, y: 0.458, z: cz });
}

/**
 * Pines, only as much of each as the camera can see: straight trunks in plated bark that spread
 * into their roots. All the trunks are one mesh; what grows out of them goes into `k`.
 */
export function buildPines(k: Kit, rand: Rand, pines: readonly Pine[]): THREE.Mesh {
  const trunks = pines.map((pine) => {
    const { x, z, r } = pine;
    const { geometry, lobes, tint } = trunk(rand, pine);
    if (pine.near) {
      const wood = tint.clone().multiply(new THREE.Color('#d9bdb0'));
      for (const l of lobes) {
        // Out of the trunk's own flare, along the ground and down into it.
        const [c, s] = [Math.cos(l), Math.sin(l)];
        const reach = r * 1.6 + 0.24 + rand() * 0.26;
        const [bend, sway] = [(rand() - 0.5) * 0.34, rand() * TAU];
        const thick = 0.034 + r * 0.09;
        const pts = Array.from({ length: 7 }, (_, i) => {
          const t = i / 6;
          const d = r * 1.05 + reach * t;
          const side = bend * t * t + 0.035 * Math.sin(t * 7 + sway) * t;
          return v3(x + c * d - s * side, lerp(0.075, -thick * 0.5, smoothstep(t, 0, 0.42)) - thick * 0.9 * t * t, z + s * d + c * side);
        });
        k.add('matte', G.limb(pts, thick, thick * 0.4, 9, 20), wood);
      }
      for (let i = 0; i < 3; i++) {
        const a = rand() * TAU;
        const y = 1.25 + i * 0.55 + rand() * 0.3;
        const l = 0.08 + rand() * 0.12;
        k.add('matte', G.limb([v3(x + Math.cos(a) * r * 0.9, y, z + Math.sin(a) * r * 0.9), v3(x + Math.cos(a) * (r + l * 0.6), y + 0.02, z + Math.sin(a) * (r + l * 0.6)), v3(x + Math.cos(a) * (r + l), y + 0.06, z + Math.sin(a) * (r + l))], 0.022, 0.011, 7, 4), BARK[1]);
      }
    }
    if (pine.tapped) tapping(k, x, z, r);
    return geometry;
  });
  const bark = barkTexture();
  const mesh = new THREE.Mesh(mergeGeometries(trunks, false)!, new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 1.6, vertexColors: true, roughness: 0.95 }));
  for (const g of trunks) g.dispose();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

