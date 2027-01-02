import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PERK_ROOM, PHOTO } from '../../sim/places/forestLayout';
import { seeded } from '../../view/art';
import { G, Kit, paintGradient, type Xform } from '../geom';
import { PAL } from '../materials';
import { bamboo, lashing } from './camp';
import { buildRoosterBank } from './upgrades';
import { lining, mesh, outline, rim, weave, type WickerShape } from './wicker';

/**
 * Where happy guests stop on their way out of the forest: a photo spot over the town's lights, and
 * a stand with something to take home. Each builder returns its thing standing on its own origin, in
 * metres.
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { lerp } = THREE.MathUtils;
const CM = 0.01;

// ---------------------------------------------------------------------------
// Photo spot
// ---------------------------------------------------------------------------

/** The heart: half its width, and the heights of its tip and its top. */
const HEART = { half: PHOTO.frame.half * CM - 0.07, tip: 0.47, top: PHOTO.frame.h * CM - 0.08 };
/** Two greens that stay green under the moon, for the leaves wound round it. */
const LEAVES = ['#b9d79a', '#9cc58c'];
const BLOSSOMS = ['#ffc3d0', '#ffdce3', '#f79fb8', '#fff0e6'];

/** One side of the heart, `t` of the way from the cleft at its top to its tip. */
function heartAt(t: number, side: number): THREE.Vector3 {
  const a = t * Math.PI;
  const y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 17) / 28.92;
  return v3(side * HEART.half * Math.sin(a) ** 3, lerp(HEART.tip, HEART.top, y), 0);
}

/** A flower with five petals and its face to +Z, `r` across from the middle. */
function blossom(r: number, tone: string): THREE.BufferGeometry {
  const c = new THREE.Color(tone);
  const shades = [c.clone().multiplyScalar(0.72), c.clone().multiplyScalar(0.94), c];
  const n = 30;
  const petals = mesh(
    n + 1,
    3,
    (i, j) => {
      const a = -(i / n) * Math.PI * 2;
      const petal = 0.66 + 0.34 * Math.abs(Math.cos(a * 2.5)) ** 0.7;
      const d = r * [0.12, 0.62 * (0.4 + 0.6 * petal), petal][j];
      return v3(Math.cos(a) * d, Math.sin(a) * d, r * [0, 0.3, 0.16][j]);
    },
    (_, j) => shades[j],
  );
  const eye = paintGradient(G.ball(r * 0.2, 7, 5), '#e5ae5c', '#ffe08f', -r * 0.2, r * 0.2).translate(0, 0, r * 0.12);
  return merged([petals, eye]);
}

/** A leaf from the origin along +Y, folded along its rib and facing +Z. */
function leaf(len: number, tone: string): THREE.BufferGeometry {
  const c = new THREE.Color(tone);
  const dim = c.clone().multiplyScalar(0.78);
  const g = mesh(3, 4, (i, j) => v3((i - 1) * len * [0.02, 0.24, 0.2, 0.01][j], (len * j) / 3, i === 1 ? 0 : len * [0, 0.07, 0.06, 0][j]), (i) => (i === 1 ? dim : c));
  // How far the wind moves each row, in metres (see the `leaf` finish).
  const uv = new Float32Array(12 * 2);
  for (let i = 0; i < 12; i++) uv[i * 2 + 1] = Math.floor(i / 3) * 0.0025;
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  for (const g of parts) if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

/** Two long culms bent into a heart. They cross at its tip and go on down to the deck, and a post holds each side. */
function heartFrame(k: Kit, rand: () => number) {
  const z = PHOTO.frame.down * CM;
  const deck = PHOTO.h * CM;
  const at = (p: THREE.Vector3, out = 0) => p.setZ(p.z + z + out);
  for (const s of [-1, 1]) {
    const sides = Array.from({ length: 30 }, (_, i) => {
      const t = 0.9 - (i / 29) * 0.89;
      return at(heartAt(t, s).add(v3(s * 0.02 * (1 - t), 0, s * 0.026 * t)));
    });
    const culm = [at(v3(-s * 0.3, deck - 0.02, s * 0.03)), at(v3(-s * 0.14, 0.25, s * 0.032)), at(v3(-s * 0.03, HEART.tip - 0.05, s * 0.03)), ...sides];
    k.add('toy', G.limb(culm, 0.032, 0.022, 10, 84), PAL.bamboo);
    const curve = new THREE.CatmullRomCurve3(culm);
    for (let u = 0.1; u < 0.97; u += 0.075) {
      const ring = G.cyl(0.032 - u * 0.006, 0.032 - u * 0.006, 0.014, 12);
      ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), curve.getTangentAt(u)));
      const p = curve.getPointAt(u);
      k.add('toy', ring, PAL.bambooDark, { x: p.x, y: p.y, z: p.z });
    }
    // The post behind this side of it, tied on where they meet.
    const meet = at(heartAt(0.63, s));
    bamboo(k, v3(s * 0.5, deck - 0.02, z - 0.03), v3(meet.x + s * 0.012, meet.y + 0.13, z - 0.052), 0.024, '#dcc68f');
    lashing(k, meet.x, meet.y, z - 0.02, 0.05);

    // Flowers and leaves wound round it, thickest over the lobes, and small warm bulbs along the inside.
    const wound = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => heartAt(0.02 + (i / 39) * 0.9, s)));
    const outward = (u: number) => {
      const d = wound.getTangentAt(u);
      return v3(-d.y * s, d.x * s, 0);
    };
    const n = 27;
    for (let i = 0; i < n; i++) {
      const u = Math.min(1, ((i + rand() * 0.6) / n) ** 1.12);
      const p = wound.getPointAt(u);
      const out = outward(u);
      const turn = Math.atan2(out.x, out.y);
      for (let j = 0; j < 2; j++) {
        const lean = (j ? 1 : -1) * (0.7 + rand() * 0.6);
        const q = at(p.clone().addScaledVector(out, 0.012), 0.022);
        k.addPainted('leaf', leaf(0.085 + rand() * 0.03, LEAVES[(i + j) % 2]), { x: q.x, y: q.y, z: q.z, rz: -turn - lean, rx: 0.25 - rand() * 0.3 });
      }
      if (i % 3 === 2 && u > 0.5) continue;
      const q = at(p.clone().addScaledVector(out, 0.004 + rand() * 0.034), 0.036 + rand() * 0.014);
      const r = (0.043 + rand() * 0.013) * (u > 0.6 ? 0.86 : 1);
      k.addPainted('toy', blossom(r, BLOSSOMS[Math.floor(rand() * BLOSSOMS.length)]), { x: q.x, y: q.y, z: q.z, rx: -0.3 + rand() * 0.2, ry: (rand() - 0.5) * 0.7, rz: rand() * 6 });
    }
    for (let i = 0; i < 7; i++) {
      const u = 0.07 + (i / 6) * 0.88;
      const p = at(wound.getPointAt(u).addScaledVector(outward(u), -0.052), 0.02);
      k.add('satin', G.cyl(0.011, 0.013, 0.02, 8), PAL.ink, { x: p.x, y: p.y + 0.02, z: p.z });
      k.add('glow', G.ball(0.022, 12, 9), '#ffe29c', { x: p.x, y: p.y, z: p.z, sy: 1.15 }, 1.8);
    }
  }
  // Tied at the cleft.
  const top = at(heartAt(0.01, 1), 0.006);
  for (const d of [-0.016, 0, 0.016]) k.add('cloth', G.torus(0.046, 0.0085, Math.PI * 2, 6, 18), '#f6e5c6', { x: 0, y: top.y + d, z: top.z, rx: Math.PI / 2, sz: 0.8 });
}

/** A log split lengthwise along X, flat side up at `top`, on two short ones. */
function splitLogBench(k: Kit, z: number, top: number, floor: number) {
  const len = PHOTO.bench.half * 2 * CM;
  const r = PHOTO.bench.deep * CM + 0.01;
  const half = new THREE.CylinderGeometry(r, r, len, 18, 1, true, Math.PI, Math.PI).rotateZ(Math.PI / 2);
  k.add('toy', half, '#a67f6c', { y: top - 0.02, z, sy: 0.92 });
  k.add('toy', G.box(len, 0.024, r * 2, 0.008), '#ecca9f', { y: top - 0.012, z });
  // The grain on the cut face.
  const rand = seeded(83);
  for (let i = 0; i < 7; i++) {
    const w = len * (0.3 + rand() * 0.5);
    k.add('matte', G.box(w, 0.002, 0.005, 0.0009), '#d3ab80', { x: (rand() - 0.5) * (len - w) * 0.9, y: top + 0.0004, z: z - r * 0.8 + (i / 6) * r * 1.6 });
  }
  for (const s of [-1, 1]) {
    const end = new THREE.CircleGeometry(r * 0.99, 18, Math.PI, Math.PI).rotateY((s * Math.PI) / 2);
    k.add('toy', end, '#e6c094', { x: s * (len / 2 - 0.002), y: top - 0.02, z, sy: 0.92 });
    k.add('toy', G.cyl(0.07, 0.074, r * 1.7, 14).rotateX(Math.PI / 2), '#93705f', { x: s * len * 0.32, y: floor + 0.07, z });
    k.add('toy', G.cyl(0.066, 0.066, 0.006, 14).rotateX(Math.PI / 2), PAL.woodLight, { x: s * len * 0.32, y: floor + 0.07, z: z + r * 0.85 });
  }
}

/**
 * A photo spot like the ones on every lookout in Java (spot foto): a round deck of bamboo with a
 * bench on it, and a heart of bent bamboo and flowers for the view behind. Faces +Z.
 */
export function buildPhotoSpot(): THREE.Group {
  const k = new Kit();
  const rand = seeded(81);
  const r = 0.045;
  const top = PHOTO.h * CM;
  const reach = PHOTO.r * CM;
  // Bamboo side by side across it, cut to a round and tied down on two bearers.
  const n = Math.floor(reach / r);
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * r * 2;
    const half = reach * (1 - Math.abs(z / reach) ** 2.5) ** 0.4 - rand() * 0.022;
    const y = top - r;
    const tone = ['#ecd9a3', '#e2cd95', '#f2e2b2'][Math.floor(rand() * 3)];
    k.add('toy', G.between(v3(-half, y, z), v3(half, y, z), r, 12), tone);
    for (let x = -half + 0.08 + rand() * 0.2; x < half - 0.03; x += 0.3) k.add('toy', G.cyl(r * 1.06, r * 1.06, 0.014, 12).rotateZ(Math.PI / 2), PAL.bambooDark, { x, y, z });
    for (const s of [-1, 1]) {
      k.add('matte', G.cyl(r * 0.68, r * 0.68, 0.004, 12).rotateZ(Math.PI / 2), PAL.woodDark, { x: s * half, y, z });
      if (half > 0.46) for (const d of [-0.011, 0.011]) k.add('cloth', G.torus(r * 1.03, 0.0065, Math.PI, 5, 9), '#7d6a76', { x: s * 0.42 + d, y, z, ry: Math.PI / 2 });
    }
  }
  for (const s of [-1, 1]) k.add('toy', G.cyl(0.05, 0.05, reach * 1.78, 12).rotateX(Math.PI / 2), PAL.woodDark, { x: s * 0.42, y: -0.01 });
  splitLogBench(k, PHOTO.bench.down * CM, top + PHOTO.bench.h * CM, top);
  heartFrame(k, rand);
  return k.build();
}

// ---------------------------------------------------------------------------
// Take-home snacks
// ---------------------------------------------------------------------------

const WEAVE = { strand: '#f2d8a2', stake: '#dcb880' };
const CORD = '#ec8fa8';
const BESEK: WickerShape = { y: [0, 0.088], x: [0.096, 0.1], z: [0.076, 0.08], corners: 7 };
const LID: WickerShape = { y: [0.066, 0.104], x: [0.106, 0.105], z: [0.086, 0.085], corners: 7 };

/** A woven bamboo box tied up to go (besek), its handle standing. */
function besek(k: Kit, t: Xform) {
  k.addPainted('toy', weave(BESEK, { stakes: 18, rows: 4, ...WEAVE }), t);
  k.addPainted('toy', weave(LID, { stakes: 18, rows: 2, strand: '#ffe9b8', stake: '#e6c68d' }), t);
  // The lid's top, strips going over and under each other.
  const [cols, rows] = [7, 6];
  const [w, d] = [(LID.x[1] * 2 - 0.006) / cols, (LID.z[1] * 2 - 0.006) / rows];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const over = (i + j) % 2;
      const [sx, sz] = [(w / 2) * (over ? 1.16 : 0.9), (d / 2) * (over ? 0.9 : 1.16)];
      const c = new THREE.Color(over ? '#ffe9b8' : '#eccf96');
      const dim = c.clone().multiplyScalar(0.74);
      const [x, z] = [(i - (cols - 1) / 2) * w, (j - (rows - 1) / 2) * d];
      // Each strip arches over the one it crosses.
      parts.push(mesh(3, 3, (a, b) => v3(x + (a - 1) * sx, LID.y[1] + ((over ? a : b) === 1 ? 0.0045 : 0), z - (b - 1) * sz), (a, b) => ((over ? a : b) === 1 ? c : dim)));
    }
  }
  k.addPainted('toy', merged(parts), t);
  const on = (g: THREE.BufferGeometry, tone: string, o: Xform) => k.add('satin', new Kit().add('satin', g, tone, o).drain().get('satin')![0], tone, t);
  const top = LID.y[1] + 0.006;
  for (const s of [-1, 1]) {
    on(G.box(0.011, 0.005, LID.z[1] * 2 + 0.006, 0.002), CORD, { x: s * 0.05, y: top });
    for (const e of [-1, 1]) on(G.box(0.011, top, 0.005, 0.002), CORD, { x: s * 0.05, y: top / 2, z: e * (LID.z[0] + 0.003) });
    on(G.ball(0.011, 10, 8), '#f7b3c4', { x: s * 0.05, y: top + 0.004 });
  }
  on(G.limb([v3(-0.05, top, 0), v3(-0.052, top + 0.05, 0), v3(0, top + 0.088, 0), v3(0.052, top + 0.05, 0), v3(0.05, top, 0)], 0.0055, 0.0055, 7, 14), CORD, {});
}

/** One besek, for a guest to carry home. */
export function buildBesek(): THREE.Group {
  const k = new Kit();
  besek(k, {});
  return k.build();
}

/** How far out a snake fruit's skin is, from its broad end to its tip. */
const SALAK = [0.012, 0.03, 0.037, 0.036, 0.028, 0.017, 0.003];
const SALAK_LEN = 0.094;

/** A snake fruit (salak) on its broad end, its tip along +Y: a teardrop covered in rows of scales. */
function salak(): THREE.BufferGeometry {
  const [dark, light, tip] = ['#8a5340', '#dda074', '#f0cfa0'].map((c) => new THREE.Color(c));
  const rows = SALAK.length - 1;
  const around = 7;
  const parts: THREE.BufferGeometry[] = [];
  for (let row = 0; row < rows; row++) {
    const end = Math.max(0, row - rows + 2) * 0.45;
    // Each row tucks in under the one before and stands out at its own tips, half a scale further round.
    parts.push(
      mesh(
        around * 2 + 1,
        2,
        (i, j) => {
          const a = ((i + row) / (around * 2)) * Math.PI * 2;
          const middle = i % 2;
          const r = SALAK[row + j] * (j ? 1.05 + middle * 0.07 : 0.9);
          return v3(Math.sin(a) * r, ((row + j * (middle ? 1.3 : 0.92)) / rows) * SALAK_LEN, Math.cos(a) * r);
        },
        (i, j) => dark.clone().lerp(light, j * (i % 2 ? 1 : 0.45) + (1 - j) * 0.1).lerp(tip, end),
      ),
    );
  }
  return merged(parts);
}

/** Snake fruit still in a bunch, hung by its stalk from (x, y, z). */
function bunch(k: Kit, rand: () => number, x: number, y: number, z: number) {
  k.add('toy', G.between(v3(x, y, z), v3(x, y - 0.16, z), 0.006, 6), PAL.woodDeep);
  for (const [row, n] of [3, 4, 2].entries()) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + row * 0.8 + rand() * 0.4;
      const out = [0.038, 0.046, 0.018][row];
      k.addPainted('satin', salak(), { x: x + Math.sin(a) * out, y: y - 0.085 - row * 0.05, z: z + Math.cos(a) * out, rx: Math.PI - Math.cos(a) * 0.55, rz: Math.sin(a) * 0.55, s: 0.98 });
    }
  }
}

const TRAY: WickerShape = { y: [0, 0.05], x: [0.15, 0.175], z: [0.095, 0.115], corners: 3.4 };

/** A shallow woven tray with something heaped in it. */
function tray(fill: (k: Kit) => void): THREE.Group {
  const k = new Kit();
  k.addPainted('toy', weave(TRAY, { stakes: 26, rows: 2, strand: '#eac48a', stake: '#c99a60' }));
  k.addPainted('toy', lining(TRAY, '#d9b27a', 0.7));
  k.addPainted('toy', rim(TRAY, 0.011, '#f8dca6', '#b9824c'));
  fill(k);
  return k.build();
}

const salakTray = (seed: number) =>
  tray((k) => {
    const rand = seeded(seed);
    for (const [row, [nx, nz]] of [[5, 3], [4, 2], [2, 1]].entries()) {
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < nz; j++) {
          // Lying down, tips every way.
          const [x, z] = [(i - (nx - 1) / 2) * 0.062 + (rand() - 0.5) * 0.014, (j - (nz - 1) / 2) * 0.064 + (rand() - 0.5) * 0.012];
          const g = salak().rotateX(1.15 + rand() * 0.5).translate(0, 0, -0.042).rotateY(rand() * 6.3);
          k.addPainted('satin', g, { x, y: 0.046 + row * 0.046, z });
        }
      }
    }
  });

/** Grilled slabs of sticky rice and sweet tempe (jadah tempe) in pairs on banana leaf, like the ones on the menu. */
const jadahTray = () =>
  tray((k) => {
    // The leaf lines the tray and comes up over its rim, creased where it bends.
    const on = outline(TRAY);
    const [light, deep] = [new THREE.Color(PAL.banana), new THREE.Color(PAL.bananaDark)];
    const around = 48;
    k.addPainted(
      'leaf',
      mesh(
        around + 1,
        4,
        (i, j) => {
          const u = i / around;
          const crease = Math.sin(u * Math.PI * 22) * 0.004;
          return j ? on(-u, [0, 0.66, 1, 1][j], [0, -0.016, 0.002 + crease, 0.026 + crease * 2][j], [0, 0.014, 0.0245, 0.01 - Math.abs(crease) * 2][j]) : v3(0, 0.045, 0);
        },
        (i, j) => light.clone().lerp(deep, j === 1 ? 0.5 : (i % 4) * 0.18),
      ),
    );
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const [x, z] = [(i - 1) * 0.1, (j - 0.5) * 0.098];
        const turn = ((i * 7 + j * 5) % 4) * 0.08 - 0.12;
        k.add('satin', G.box(0.086, 0.024, 0.078, 0.008), '#b06f45', { x, y: 0.064, z, ry: turn });
        k.add('toy', G.box(0.082, 0.03, 0.074, 0.011), '#fffaf0', { x: x + 0.004, y: 0.089, z: z + 0.004, ry: turn + 0.16 });
        for (const d of [-0.02, 0.004, 0.027]) k.add('matte', G.box(0.009, 0.004, 0.062, 0.002), '#c99f72', { x: x + 0.004 + Math.cos(turn + 0.16) * d, y: 0.1035, z: z + 0.004 - Math.sin(turn + 0.16) * d, ry: turn + 0.16 });
      }
    }
  });

export interface SnackStand {
  /** What's there from the first level on. */
  object: THREE.Group;
  /** A second tray of fruit, until jadah tempe takes its place. */
  spare: THREE.Group;
  /** Jadah tempe, and the boxes it goes home in. */
  more: THREE.Group;
  /** The money box, a clay rooster that rocks when a coin goes in. */
  bank: THREE.Group;
  /** The coin slot, and the top of the pile guests take a box from, in the stand's own space. */
  slot: THREE.Vector3;
  pile: THREE.Vector3;
}

/** The stand's shelves, front to back: how high, and how far out from its middle. */
const SHELF = { front: { y: 0.45, z: 0.125, lean: 0.2 }, back: { y: 0.6, z: -0.125 } };

/** A bamboo stand for snacks to take home, its front to +Z and its money box at the -X end. */
export function buildSnackStand(): SnackStand {
  const k = new Kit();
  const rand = seeded(87);
  const { x0, x1, y0, y1, h1 } = PERK_ROOM.snacks;
  const [w, d, tall] = [((x1 - x0) / 2) * CM - 0.03, ((y1 - y0) / 2) * CM - 0.02, h1 * CM - 0.04];
  const { front, back } = SHELF;
  for (const s of [-1, 1]) {
    bamboo(k, v3(s * w, -0.02, -d), v3(s * w, tall + 0.03, -d), 0.024);
    bamboo(k, v3(s * w, -0.02, d), v3(s * w, front.y + 0.04, d), 0.024);
    for (const y of [0.16, front.y - 0.07]) bamboo(k, v3(s * w, y, -d - 0.03), v3(s * w, y, d + 0.03), 0.018, '#dcc68f');
    bamboo(k, v3(s * w, back.y - 0.02, -d - 0.02), v3(s * w, back.y - 0.02, 0.02), 0.018, '#dcc68f');
    bamboo(k, v3(s * w * 0.99, 0.1, 0), v3(s * w * 0.99, back.y, 0), 0.02, '#dcc68f');
    lashing(k, s * w, tall - 0.02, -d, 0.04);
  }
  bamboo(k, v3(-w - 0.05, tall - 0.02, -d + 0.03), v3(w + 0.05, tall - 0.02, -d + 0.03), 0.021);
  bamboo(k, v3(-w - 0.02, 0.16, d), v3(w + 0.02, 0.16, d), 0.018, '#dcc68f');
  // Shelves of split bamboo: a level one at the back and one in front leaning toward whoever's looking.
  const slats = (y: number, z: number, lean: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 0.041;
      k.add('toy', G.cyl(0.021, 0.021, w * 2 + 0.05, 10).rotateZ(Math.PI / 2), ['#ecd9a3', '#e0cb93', '#f2e2b2'][(i * 2 + n) % 3], { y: y - 0.012 - Math.sin(lean) * o, z: z + Math.cos(lean) * o, sy: 0.6 });
    }
  };
  slats(front.y, front.z, front.lean, 6);
  slats(back.y, back.z, 0, 6);
  k.add('toy', G.cyl(0.015, 0.015, w * 2 + 0.06, 10).rotateZ(Math.PI / 2), PAL.bambooDark, { y: front.y - 0.005, z: front.z + 0.128 });
  // A strip of batik along the front, in the stall's own colour.
  k.addMotif(G.box(w * 2 - 0.02, 0.14, 0.008, 0.003), PAL.coral, '#ffeeda', 'kawung', 0.07, { y: front.y - 0.1, z: d + 0.022 });
  for (const x of [-0.25, 0.01, 0.26]) bunch(k, rand, x + (rand() - 0.5) * 0.03, tall - 0.035, -d + 0.03);
  for (const i of [0, 1]) besek(k, { x: -0.055 + i * 0.006, y: back.y + i * 0.104, z: back.z, ry: i ? 0.14 : -0.06 });
  const object = new THREE.Group();
  const inFront = (o: THREE.Group, x: number) => {
    o.position.set(x, front.y - 0.004, front.z);
    o.rotation.x = front.lean;
    return o;
  };
  object.add(k.build(), inFront(salakTray(88), -0.19));
  const spare = new THREE.Group();
  spare.add(inFront(salakTray(89), 0.19));

  const m = new Kit();
  for (const [x, y, ry] of [[0.19, 0, 0.1], [0.185, 0.104, -0.12]]) besek(m, { x, y: back.y + y, z: back.z, ry });
  const more = new THREE.Group();
  more.add(inFront(jadahTray(), 0.19), m.build());

  const bank = buildRoosterBank();
  bank.position.set(-0.32, back.y, back.z + 0.03);
  // Side on to the camera, its beak to whoever pays.
  bank.rotation.y = -Math.PI / 4;
  object.add(bank);
  return { object, spare, more, bank, slot: v3(-0.32, back.y + 0.15, back.z + 0.02), pile: v3(-0.05, back.y + 0.208, back.z) };
}

// ---------------------------------------------------------------------------
// The selfie
// ---------------------------------------------------------------------------

/** How the arm that holds the phone is raised: its turn about X, then about Z. */
export const SELFIE_ARM: [x: number, z: number] = [-2.55, -0.5];

/** A phone on a stick (tongsis) for the right hand, upright while the arm is at `SELFIE_ARM`. */
export function buildSelfieStick(): THREE.Group {
  const k = new Kit();
  const len = 0.4;
  k.add('metal', G.cyl(0.0075, 0.0095, len, 8), PAL.alu, { y: -len / 2 });
  k.add('toy', G.cyl(0.0155, 0.0155, 0.09, 10), PAL.ink, { y: -0.03 });
  const p = new Kit();
  p.add('toy', G.box(0.122, 0.22, 0.018, 0.009, 3), PAL.ink, { z: -0.003 });
  p.add('toy', G.box(0.128, 0.226, 0.014, 0.007, 3), '#ffdc9c', { z: 0.005 });
  p.add('gloss', G.box(0.05, 0.056, 0.009, 0.0045), '#e9b779', { x: -0.028, y: 0.07, z: 0.014 });
  p.add('eye', G.cyl(0.015, 0.015, 0.006, 16).rotateX(Math.PI / 2), PAL.inkDeep, { x: -0.028, y: 0.076, z: 0.0195 });
  p.add('glow', G.cyl(0.008, 0.008, 0.006, 12).rotateX(Math.PI / 2), '#fff6da', { x: 0.012, y: 0.084, z: 0.0165 }, 1.4);
  const phone = p.build();
  phone.position.y = -len - 0.06;
  // It looks back at whoever holds it, a little down on them.
  phone.quaternion.setFromEuler(new THREE.Euler(SELFIE_ARM[0], 0, SELFIE_ARM[1])).invert().multiply(new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), 0.16));
  const object = k.build();
  object.add(phone);
  return object;
}
