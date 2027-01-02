import * as THREE from 'three';
import { TUNING } from '../../sim/content';
import { seeded } from '../../view/art';
import { G, Kit, besideLamp, paint, xform, type Xform } from '../geom';
import { PAL } from '../materials';
import { bamboo, lashing } from './camp';
import { buildFlames } from './flames';
import { lightPool } from './ground';
import { buildMotes } from './motes';

/**
 * The campfire the guests sit round and Rabbit keeps fed. How much of it is left has to read from
 * across the clearing, so it shows in the flames themselves: tall while there's plenty, low once
 * it needs a log, and only embers when it's out. Its light on the ground follows them.
 */
export interface CampfireModel {
  object: THREE.Group;
  /** Show this much of the fire left, from 1 (just fed) to 0 (out). The flames follow in a moment. */
  burn(fuel: number): void;
  /** A log lands in it: the flames leap up and settle. */
  flare(): void;
  /** The small ring of stones it starts with. */
  ring: THREE.Group;
  /** The hearth in its place, once it's built. */
  hearth?: THREE.Group;
  /** How far its warmth carries: 0 as far as the small ring sends it, 1 as far as the hearth does. */
  spread(k: number): void;
  /** The tip of the flames, in world metres. */
  tip(out: THREE.Vector3): THREE.Vector3;
  /** How bright it is right now: 1 when there's plenty left, give or take its flicker. */
  glow(): number;
  /** Whether it burns at all. */
  alight(): boolean;
  update(dt: number, now: number): void;
}

/** The flames' height in metres: when full, just before they count as low, just after, and right before they go out. */
const TALL = { full: 0.92, plenty: 0.66, low: 0.4, last: 0.2 };
/**
 * How far the fire's light reaches, in metres. In its small ring that's over the four warm tables and
 * short of the two cold ones, and with the hearth it's over all six.
 */
const GLOW = { ring: 3.05, hearth: 5.3 };
/** The hearth's light also stands higher: it reaches over the tables, and doesn't bleach the stones right under it. */
const LIGHT = { color: '#ffcb9c', ring: { intensity: 5.6, range: 5.4, h: 0.62 }, hearth: { intensity: 8.2, range: 7.6, h: 1 } };
const POOL = { color: '#ffcda2', ring: 0.24, hearth: 0.31 };
/** What the embers alone give off once the flames are gone. */
const EMBER_GLOW = 0.07;
/** How much taller and wider the flames stand on a Campfire Night, and how much more light they give. */
const GRAND = { tall: 1.24, wide: 1.2, light: 1.3 };

function tallAt(fuel: number): number {
  const { lerp } = THREE.MathUtils;
  if (fuel <= 0) return 0;
  const low = TUNING.lowFire;
  return fuel < low ? lerp(TALL.last, TALL.low, fuel / low) : lerp(TALL.plenty, TALL.full, (fuel - low) / (1 - low));
}

// ---------------------------------------------------------------------------
// Firewood
// ---------------------------------------------------------------------------

const BARK = [PAL.woodDark, PAL.woodDeep, '#8a6a5c'];

/**
 * One log along X, its pale cut ends showing. `burnt` blackens its middle, from 0 to 1. A thick one
 * takes more sides `around` to look round, and `ends` brightens its cuts where only the moon lights them.
 */
export function log(k: Kit, len: number, r: number, t: Xform, { tone = 0, burnt = 0, around = 11, ends = 1 } = {}) {
  const bark = new THREE.CylinderGeometry(r, r * 0.94, len, around, 6, true);
  const pos = bark.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const a = new THREE.Color(BARK[tone % BARK.length]);
  const b = new THREE.Color(PAL.soot);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const mid = 1 - Math.abs(pos.getY(i)) / (len / 2);
    c.copy(a).lerp(b, burnt * THREE.MathUtils.smoothstep(mid, 0.1, 0.5));
    col.set([c.r, c.g, c.b], i * 3);
  }
  bark.setAttribute('color', new THREE.BufferAttribute(col, 3));
  k.addPainted('toy', xform(xform(bark, { rz: Math.PI / 2 }), t));
  for (const s of [-1, 1]) {
    const end = (rr: number, out: number) => xform(xform(G.cyl(rr, rr, 0.01, Math.max(14, around)), { rz: Math.PI / 2, x: s * (len / 2 + out) }), t);
    k.add('toy', end(r * 0.97, -0.004), PAL.woodLight, undefined, ends);
    k.add('toy', end(r * 0.45, 0), '#e3c39f', undefined, ends);
  }
}

/** A log for Rabbit to carry, lying across the hands. */
export function buildLog(): THREE.Group {
  const k = new Kit();
  log(k, 0.42, 0.055, { y: 0.045 });
  return k.build();
}

/** Split firewood stacked between two stakes, its cut ends facing +Z. */
export function buildWoodpile(): THREE.Group {
  const k = new Kit();
  const rand = seeded(41);
  const r = 0.056;
  for (let row = 0; row < 3; row++) {
    const n = 5 - row;
    for (let i = 0; i < n; i++) {
      log(k, 0.46 + rand() * 0.06, r, { ry: Math.PI / 2 + (rand() - 0.5) * 0.08, x: (i - (n - 1) / 2) * r * 2.04, y: r + row * r * 1.76, z: (rand() - 0.5) * 0.05 }, { tone: Math.floor(rand() * 3) });
    }
  }
  for (const s of [-1, 1]) k.add('toy', G.cyl(0.018, 0.022, 0.4, 8), PAL.woodDeep, { x: s * 0.315, y: 0.2, z: 0.12, rz: s * -0.05 });
  return k.build();
}

/** One piece of firewood along Z: a log about `r` thick, or one split down its length with its bark on the round side. */
function billet(k: Kit, rand: () => number, r: number, lie: Xform, whole = rand() < 0.45) {
  const len = 0.39 + rand() * 0.05;
  const bark = ['#b8927c', '#a67f6c', '#987160'][Math.floor(rand() * 3)];
  const [pale, heart] = [['#fbe9cf', '#f4dcb9', '#fff0da'][Math.floor(rand() * 3)], '#d8a87c'];
  const [from, arc] = whole ? [0, Math.PI * 2] : [rand() * Math.PI * 2, 1.5 + rand() * 0.7];
  const size = whole ? r : r * 1.5;
  // A split piece is drawn from its point out, then moved so it turns and sits about its own middle.
  const off = whole ? 0 : (size * 4 * Math.sin(arc / 2)) / (3 * arc);
  const mid: Xform = { x: -Math.cos(from + arc / 2) * off, y: -Math.sin(from + arc / 2) * off };
  // Both are drawn round Z: a cylinder's own angle runs from +Z toward +X, a circle's from +X toward +Y.
  const round = new THREE.CylinderGeometry(size, size, len, whole ? 11 : 6, 1, true, Math.PI / 2 - from - arc, arc).rotateX(Math.PI / 2).scale(1, -1, 1);
  round.index!.array.reverse();
  round.computeVertexNormals();
  k.add('toy', xform(round, mid), bark, lie);
  // Brighter than they are: the fire is behind them, and only the moon lights this side.
  const face = (rr: number, z: number, tone: string) => k.add('toy', xform(new THREE.CircleGeometry(rr, whole ? 12 : 6, from, arc), { ...mid, z }), tone, lie, 1.18);
  face(size * 0.97, len / 2, pale);
  face(size * (whole ? 0.5 : 0.56), len / 2 + 0.002, '#ecc9a2');
  face(size * 0.2, len / 2 + 0.004, heart);
  if (whole) return;
  for (const [a, s] of [[from, -1], [from + arc, 1]] as const) {
    const side = new THREE.PlaneGeometry(size, len).rotateX(-Math.PI / 2).translate(size / 2, 0, 0).rotateZ(a);
    if (s < 0) {
      side.index!.array.reverse();
      side.computeVertexNormals();
    }
    k.add('toy', xform(side, mid), '#eccba4', lie);
  }
}

/** Half a bamboo culm along Z, its round side up. */
function halfCulm(r: number, len: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, Math.PI, false);
  s.absarc(0, 0, r * 0.74, Math.PI, 0, true);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -len / 2);
}

/**
 * Firewood drying on a rack under a roof of split bamboo, the cut ends facing +Z. The roof falls
 * away to the back, so from the camera the wood shows under it, and it's all low enough to leave the
 * fire behind it in view.
 */
export function buildLogRack(): THREE.Group {
  const k = new Kit();
  const rand = seeded(43);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const [half, deep] = [0.37, 0.2];
  const [front, back] = [0.7, 0.56];
  for (const s of [-1, 1]) {
    for (const [z, h] of [[deep, front], [-deep, back]]) {
      const lean = (rand() - 0.5) * 0.02;
      k.add('toy', G.limb([v(s * half, -0.02, z), v(s * half + lean, h / 2, z), v(s * half, h + 0.03, z)], 0.028, 0.023, 9, 6), PAL.woodMid);
    }
    // What keeps the stack from rolling out at the sides.
    for (const y of [0.2, 0.43]) k.add('toy', G.between(v(s * (half - 0.03), y, -deep - 0.04), v(s * (half - 0.03), y, deep + 0.04), 0.014, 8), PAL.woodMid);
  }
  for (const z of [-0.13, 0.14]) k.add('toy', G.between(v(-half - 0.05, 0.062, z), v(half + 0.05, 0.062, z), 0.024, 9), PAL.woodMid);
  for (const [z, h] of [[deep, front], [-deep, back]]) {
    bamboo(k, v(-half - 0.07, h, z), v(half + 0.07, h, z), 0.021);
    for (const s of [-1, 1]) lashing(k, s * half, h, z, 0.036);
  }
  // Five rows, each lying in the dips of the one below it. The top one isn't full.
  const r = 0.0455;
  for (let row = 0; row < 5; row++) {
    const n = row % 2 ? 6 : 7;
    for (let i = 0; i < n; i++) {
      if (row === 4 && i > 3) continue;
      const x = (i - (n - 1) / 2) * r * 2.08 + (rand() - 0.5) * 0.008;
      billet(k, rand, r * (0.94 + rand() * 0.1), { x, y: 0.086 + r + row * r * 1.82, z: (rand() - 0.5) * 0.03 + 0.01 });
    }
  }
  // The roof, from a hand's width in front of the posts to as far behind them.
  const fall = Math.atan2(front - back, deep * 2);
  const len = (deep * 2 + 0.17) / Math.cos(fall);
  const mid = (front + back) / 2 + 0.032;
  const wide = half + 0.1;
  const n = 12;
  k.add('toy', G.box(wide * 2 - 0.02, 0.008, len * 0.97), '#cdb47a', { y: mid - 0.006, rx: -fall });
  for (let i = 0; i < n; i++) {
    const w = (wide * 2) / n;
    const x = -wide + w * (i + 0.5);
    const tone = i % 3 === 1 ? '#f0e0b0' : i % 3 ? PAL.bamboo : '#e4d097';
    const lie = { x, y: mid, rx: -fall, z: (rand() - 0.5) * 0.03 };
    k.add('toy', halfCulm(w * 0.53, len), tone, lie);
    for (const at of [-0.24, 0.09]) k.add('toy', xform(halfCulm(w * 0.58, 0.014), { z: at + (rand() - 0.5) * 0.1 }), PAL.bambooDark, lie);
  }
  // A splint tied across it holds it down.
  k.add('toy', xform(G.box(wide * 2 + 0.05, 0.012, 0.026, 0.005), { y: 0.05, z: len * -0.3 }), PAL.bambooDark, { y: mid, rx: -fall });
  return k.build();
}

/** A stump to split logs on, its hatchet left standing in it, with the last pieces and their chips round its foot. */
export function buildChoppingBlock(): THREE.Group {
  const k = new Kit();
  const rand = seeded(47);
  const [r, h] = [0.158, 0.25];
  const bark = new THREE.CylinderGeometry(r, r * 1.16, h, 26, 5, true);
  const pos = bark.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const [low, high, c] = [new THREE.Color('#8f6c5e'), new THREE.Color('#cba48a'), new THREE.Color()];
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getX(i), pos.getZ(i));
    const ridge = Math.sin(a * 9) * 0.5 + Math.sin(a * 5 + 1) * 0.5;
    const out = 1 + 0.035 * ridge;
    pos.setXYZ(i, pos.getX(i) * out, pos.getY(i), pos.getZ(i) * out);
    c.copy(low).lerp(high, 0.42 + 0.34 * ridge + 0.16 * (pos.getY(i) / h));
    col.set([c.r, c.g, c.b], i * 3);
  }
  bark.computeVertexNormals();
  bark.setAttribute('color', new THREE.BufferAttribute(col, 3));
  k.addPainted('toy', bark, { y: h / 2 });
  // The cut top, its rings a little off the middle as they always are.
  for (const [rr, tone, lift] of [[r * 1.01, '#f6dfbf', -0.002], [r * 0.74, '#ebcaa3', 0], [r * 0.66, '#f6dfbf', 0.0015], [r * 0.4, '#ebcaa3', 0.003], [r * 0.31, '#f6dfbf', 0.0045], [r * 0.08, '#d9b189', 0.006]] as const) {
    k.add('toy', G.cyl(rr, rr, 0.006, 26), tone, { x: -0.014 * (1 - rr / r), z: 0.01 * (1 - rr / r), y: h + lift });
  }
  // The hatchet: handle along +X with the blade under it, then tipped up by its handle.
  const tool: Xform = { x: -0.03, y: h + 0.062, z: 0.01, ry: -0.3, rz: 0.82 };
  const blade = new THREE.BufferGeometry();
  const [top, edge] = [[0.03, 0.017], [0.058, 0.0025]];
  const ring = (w: number, d: number, y: number) => [[-w, y, d], [w, y, d], [w, y, -d], [-w, y, -d]];
  const pts = [...ring(top[0], top[1], 0.03), ...ring(top[0] * 0.92, top[1] * 0.9, -0.022), ...ring(edge[0], edge[1], -0.1)];
  const quads = [[0, 1, 2, 3], ...[0, 4].flatMap((b) => [0, 1, 2, 3].map((i) => [b + 4 + i, b + 4 + ((i + 1) % 4), b + ((i + 1) % 4), b + i]))];
  blade.setAttribute('position', new THREE.Float32BufferAttribute(quads.flatMap(([a, b, cc, d]) => [a, b, cc, a, cc, d].flatMap((i) => pts[i])), 3));
  blade.computeVertexNormals();
  k.add('satin', blade, '#aeb4c9', tool);
  const grip = G.limb([new THREE.Vector3(-0.05, 0, 0), new THREE.Vector3(0.12, 0.008, 0), new THREE.Vector3(0.25, -0.004, 0), new THREE.Vector3(0.345, 0.012, 0)], 0.0155, 0.018, 9, 10);
  k.add('satin', grip, '#d98f62', tool);
  k.add('satin', xform(G.ball(0.021, 10, 8), { x: 0.35, y: 0.012 }), '#d98f62', tool);
  billet(k, rand, 0.05, { x: -0.25, z: 0.1, y: 0.045, ry: -0.5, s: 0.8 }, false);
  billet(k, rand, 0.05, { x: 0.07, z: 0.25, y: 0.042, ry: 1.2, s: 0.8 }, false);
  billet(k, rand, 0.048, { x: -0.17, z: 0.24, y: 0.04, ry: 0.2, s: 0.8 }, true);
  for (let i = 0; i < 15; i++) {
    const a = rand() * Math.PI * 2;
    const d = 0.2 + rand() * 0.16;
    k.add('toy', G.box(0.03 + rand() * 0.03, 0.007, 0.014 + rand() * 0.014, 0.003), rand() < 0.5 ? '#f6dfbf' : '#e4c096', { x: Math.sin(a) * d, z: Math.cos(a) * d, y: 0.006, ry: rand() * 3, rz: (rand() - 0.5) * 0.3 });
  }
  return k.build();
}

// ---------------------------------------------------------------------------
// The hearth
// ---------------------------------------------------------------------------

/**
 * Two courses of river stones round the fire, warm on the side that faces it, and the embers'
 * light in the gaps between them. `ember` is the embers' own material, so the gaps cool with them.
 */
function buildHearth(ember: THREE.Material): THREE.Group {
  const k = new Kit();
  const rand = seeded(29);
  const tones = ['#9690a8', '#7f7893', '#a8a1b4', '#8a8092', '#9b8f98', '#757089'].map((c) => new THREE.Color(c));
  const [hot, c, p] = [new THREE.Color('#e39a74'), new THREE.Color(), new THREE.Vector3()];
  const course = (n: number, out: number, y: number, h: number, deep: number, from: number) => {
    // Stones of different lengths, scaled so that together they close the ring.
    const lens = Array.from({ length: n }, () => 0.84 + rand() * 0.34);
    const round = lens.reduce((a, b) => a + b);
    let a = from;
    for (const [i, len] of lens.entries()) {
      const step = (len / round) * Math.PI * 2;
      a += step / 2;
      const g = G.ball(1, 20, 14);
      // Worn smooth by the river, but flatter on some sides than on others.
      const flats = Array.from({ length: 6 }, () => ({ n: new THREE.Vector3(rand() - 0.5, rand() - 0.4, rand() - 0.5).normalize(), at: 0.7 + rand() * 0.18 }));
      const pos = g.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        p.fromBufferAttribute(pos, j);
        for (const { n: side, at } of flats) p.addScaledVector(side, -0.85 * Math.max(0, p.dot(side) - at));
        pos.setXYZ(j, p.x, p.y, p.z);
      }
      xform(g, { sx: (step * out) / 1.82, sy: (h / 2) * (0.92 + rand() * 0.22), sz: (deep / 2) * (0.94 + rand() * 0.16), rz: (rand() - 0.5) * 0.16 });
      g.computeVertexNormals();
      const nor = g.attributes.normal;
      const col = new Float32Array(nor.count * 3);
      const tone = tones[(i * 2 + (rand() < 0.4 ? 1 : 0)) % tones.length];
      // Its own -Z faces the fire.
      for (let j = 0; j < nor.count; j++) {
        c.copy(tone).lerp(hot, 0.75 * THREE.MathUtils.smoothstep(nor.getY(j) * 0.3 - nor.getZ(j), 0.25, 1));
        col.set([c.r, c.g, c.b], j * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      k.addPainted('toy', g, { x: Math.sin(a) * out, z: Math.cos(a) * out, y, ry: a + (rand() - 0.5) * 0.14 });
      a += step / 2;
    }
  };
  course(11, 0.42, 0.07, 0.2, 0.21, 0.1);
  course(10, 0.4, 0.2, 0.15, 0.18, 0.36);
  const glow = new THREE.Mesh(paint(G.torus(0.395, 0.042, Math.PI * 2, 8, 44).rotateX(Math.PI / 2), '#ff8f55', 1.5), ember);
  glow.position.y = 0.13;
  const object = k.build();
  object.add(glow);
  return object;
}

// ---------------------------------------------------------------------------
// The big fire
// ---------------------------------------------------------------------------

/** Logs stood up in a cone (api unggun), open toward a camera at yaw 45 so the flames show inside it. */
function buildCone(): THREE.Group {
  const k = new Kit();
  const rand = seeded(53);
  for (const [i, off] of [-155, -93, -36, 34, 97, 158].entries()) {
    const a = THREE.MathUtils.degToRad(45 + off);
    const lean = THREE.MathUtils.degToRad(61 + rand() * 4);
    // Long enough to cross at the top, each past the middle by its own bit.
    const len = 0.74 + rand() * 0.14;
    const out = 0.285 - (Math.cos(lean) * len) / 2;
    log(k, len, 0.038 + rand() * 0.008, { x: Math.sin(a) * out, y: 0.05 + (Math.sin(lean) * len) / 2, z: Math.cos(a) * out, ry: Math.atan2(Math.cos(a), -Math.sin(a)), rz: lean }, { tone: i, burnt: 0.85, ends: 0.62 });
  }
  return k.build();
}

/** Embers off the big fire, climbing well over everyone's heads. */
function buildEmbers() {
  const rand = seeded(59);
  const tones = ['#ffb765', '#ff9550', '#ffd894'];
  return buildMotes(
    Array.from({ length: 54 }, (_, i) => {
      const [a, d] = [rand() * Math.PI * 2, Math.sqrt(rand()) * 0.17];
      return { at: new THREE.Vector3(Math.sin(a) * d, 0.35 + rand() * 0.4, Math.cos(a) * d), size: 0.1 + rand() * 0.09, color: tones[i % 3], bright: 1.05, phase: rand() * 6.28, pace: 1.5 + rand() * 1.4, roam: 0.3 + rand() * 0.25, rise: 1.3 + rand() * 1.5 };
    }),
    'rise',
  );
}

// ---------------------------------------------------------------------------
// The whole fire
// ---------------------------------------------------------------------------

/**
 * Crossed logs in a small ring of stones `r` metres out to its edge, or in the hearth, the flames
 * turned to a camera at yaw 45. With `grand` it's the big fire of a Campfire Night, its logs stood up
 * in a cone unless a `kettle` hangs there.
 */
export function buildCampfire(r: number, { hearth: withHearth = false, grand = false, kettle = false } = {}): CampfireModel {
  const rand = seeded(7);
  const k = new Kit();
  const stones = new Kit();
  // A bed of ash, and a ring of stones off the hillside, each its own size and grey.
  k.add('matte', G.cyl(r * 0.82, r * 0.86, 0.02, 28), '#6a6178', { y: 0.01 });
  const greys = ['#a49eb6', '#8f89a3', '#b1abc1', '#837d97'];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.14;
    const s = 0.074 + rand() * 0.02;
    stones.add('matte', G.ball(s, 12, 9), greys[i % greys.length], { x: Math.sin(a) * (r - s), z: Math.cos(a) * (r - s), y: s * 0.55, sx: 1.12, sy: 0.82 + rand() * 0.16, sz: 0.92, ry: a + rand() });
  }
  // Two logs on the ash and two across them, burnt through where they cross.
  for (const s of [-1, 1]) log(k, 0.52, 0.05, { x: s * 0.03, y: 0.065, z: s * 0.115, ry: 0.32 }, { tone: 1, burnt: 1 });

  // The logs on top burn down with the fire.
  const upper = new Kit();
  for (const s of [-1, 1]) log(upper, 0.48, 0.046, { x: s * 0.1, y: 0.155, z: s * -0.02, ry: 0.32 + Math.PI / 2 + s * 0.18, rz: s * 0.06 }, { tone: s + 1, burnt: 1 });
  const kindling = grand && !kettle ? buildCone() : upper.build();
  const sparks = grand ? buildEmbers() : undefined;

  const glowing = new Kit();
  for (let i = 0; i < 34; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r * 0.62;
    const lit = i % 4 !== 3;
    const at = { x: Math.sin(a) * d, z: Math.cos(a) * d, y: 0.03 + rand() * 0.02, sy: 0.7, ry: a };
    if (lit) glowing.add('glow', G.ball(0.02 + rand() * 0.016, 8, 6), i % 2 ? PAL.ember : '#ff7f4e', at, 1.45);
    else k.add('matte', G.ball(0.03, 8, 6), PAL.soot, at);
  }
  const embers = glowing.build();
  const emberMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  embers.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = emberMat;
  });

  const { mesh: flames, uniforms } = buildFlames([{ at: new THREE.Vector3(0, 0.03, 0), size: 1, ahead: 0 }]);
  const light = new THREE.PointLight(LIGHT.color, LIGHT.ring.intensity, LIGHT.ring.range, 2);
  // A little to the camera's side of the flames, so what faces the camera catches their light.
  light.position.set(0.14, LIGHT.ring.h, 0.14);
  const pool = lightPool(POOL.color, GLOW.ring, POOL.ring);
  const poolMat = pool.material as THREE.MeshBasicMaterial;
  const poolColor = new THREE.Color(POOL.color);

  const ring = stones.build();
  const hearth = withHearth ? buildHearth(emberMat) : undefined;
  const object = new THREE.Group();
  object.add(k.build(), ring, kindling, embers, flames, light, pool);
  if (hearth) object.add(hearth);
  if (sparks) object.add(sparks.object);

  let fuel = 1;
  let tall = tallAt(1);
  let leap = 0;
  let glow = 1;
  let [bright, onGround] = [LIGHT.ring.intensity, POOL.ring];
  const spread = (far: number) => {
    const { lerp } = THREE.MathUtils;
    bright = lerp(LIGHT.ring.intensity, LIGHT.hearth.intensity, far);
    onGround = lerp(POOL.ring, POOL.hearth, far);
    light.distance = lerp(LIGHT.ring.range, LIGHT.hearth.range, far);
    light.position.y = lerp(LIGHT.ring.h, LIGHT.hearth.h, far);
    pool.scale.setScalar(lerp(1, GLOW.hearth / GLOW.ring, far));
  };
  if (hearth) spread(1);
  if (grand) besideLamp(object);
  const big = grand ? GRAND : { tall: 1, wide: 1, light: 1 };
  return {
    object,
    ring,
    hearth,
    spread,
    burn(left) {
      fuel = left;
    },
    flare() {
      leap = 1;
    },
    tip: (out) => object.localToWorld(out.set(0, 0.03 + uniforms.tall.value, 0)),
    glow: () => glow,
    alight: () => fuel > 0,
    update(dt, now) {
      const t = now / 1000;
      tall += (tallAt(fuel) - tall) * (1 - Math.exp(-dt * 7));
      leap = Math.max(0, leap - dt * 1.7);
      const heat = tall / TALL.full;
      const jump = leap * leap;
      uniforms.time.value = t % 1000;
      uniforms.tall.value = tall * big.tall * (1 + 0.42 * jump);
      uniforms.wide.value = (0.13 + 0.09 * heat + 0.05 * jump) * big.wide;
      flames.visible = tall > 0.03;
      const flicker = 1 + 0.05 * Math.sin(t * 7.3) + 0.035 * Math.sin(t * 12.7 + 1.3) + 0.03 * Math.sin(t * 19.1 + 0.4);
      glow = (EMBER_GLOW + (1 - EMBER_GLOW) * heat) * flicker * (1 + 0.45 * jump);
      light.intensity = bright * big.light * glow;
      poolMat.color.copy(poolColor).multiplyScalar(onGround * big.light * glow);
      emberMat.color.setScalar((0.42 + 0.58 * Math.min(1, heat * 1.6)) * (0.88 + 0.12 * Math.sin(t * 1.9)));
      sparks?.update(t % 1000);
      if (sparks) sparks.lit.value = Math.min(1, heat * 1.2);
      kindling.scale.setScalar(0.62 + 0.38 * THREE.MathUtils.clamp(fuel, 0, 1));
    },
  };
}
