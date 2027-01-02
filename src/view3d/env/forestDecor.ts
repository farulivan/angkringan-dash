import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../../view/art';
import { propEyes } from '../actors/head';
import { G, Kit, finishMaterial, paintGradient, paintRows, xform } from '../geom';
import { PAL, SIGN_SHAPE, TRAIL_SIGNS, poolTexture, trailSignTexture } from '../materials';
import type { LightString } from '../reveal';
import { IJUK } from './camp';
import type { LiveDecor } from './decor';
import { grass, stone } from './forest';
import { buildMotes, type Mote, type Motes } from './motes';
import { mesh } from './wicker';

/**
 * Decor the run's stars bring to the Pine Forest (`Place.decor`). Each builder returns a group
 * standing on its own origin, in metres, its front to +Z. What moves between frames comes apart
 * from it, so the rest can be batched with the scenery.
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { lerp, clamp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------
// Glow mushrooms
// ---------------------------------------------------------------------------

/** A glowing cap from its gills up to the crown. The rim is the brightest, where the light comes through it. */
const CAP: [r: number, y: number, tone: string, bright: number][] = [
  [0.001, -0.06, '#a5ead6', 0.9],
  [0.5, -0.14, '#d0fff0', 1.15],
  [0.92, -0.2, '#effff9', 1.35],
  [1, -0.12, '#e0fff4', 1.35],
  [0.985, 0.02, '#bdf6e4', 1.12],
  [0.87, 0.26, '#98e8d6', 1],
  [0.64, 0.46, '#7fd9ce', 0.97],
  [0.34, 0.58, '#72cdc9', 0.95],
  [0.001, 0.62, '#6ec9c8', 0.95],
];
const SPOT = '#e6fff7';

/** One mushroom: its stalk bends from `foot` to `top`, and the cap, `r` to its rim, sits square on the end of it. */
function mushroom(k: Kit, foot: THREE.Vector3, top: THREE.Vector3, r: number) {
  const mid = v3(lerp(foot.x, top.x, 0.25), lerp(foot.y, top.y, 0.55), lerp(foot.z, top.z, 0.25));
  const stalk = G.limb([foot, mid, top], r * 0.22, r * 0.15, 9, 8);
  k.addPainted('glow', paintGradient(stalk, '#74c2b6', '#e0fff3', foot.y, top.y));
  const cap = paintRows(new THREE.LatheGeometry(CAP.map(([x, y]) => new THREE.Vector2(x * r, y * r)), 26), CAP.map(([, , tone, bright]) => new THREE.Color(tone).multiplyScalar(bright)));
  const up = top.clone().sub(mid).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), up);
  const set = (g: THREE.BufferGeometry) => g.applyQuaternion(turn).translate(top.x, top.y, top.z);
  k.addPainted('glow', set(cap));
  if (r < 0.045) return;
  // Pale warts on the cap, the largest near the crown.
  for (const [a, out, size] of [[0.4, 0.3, 0.13], [2.4, 0.42, 0.1], [4.4, 0.36, 0.11], [1.4, 0.72, 0.08], [3.5, 0.76, 0.075], [5.5, 0.74, 0.085]]) {
    const y = out < 0.5 ? 0.56 - out * 0.12 : 0.34;
    k.add('glow', set(G.ball(size * r, 8, 6).scale(1, 0.5, 1).translate(Math.cos(a) * out * r, y * r, Math.sin(a) * out * r)), SPOT, undefined, 1.25);
  }
}

/** An old stump, broken off rather than cut: its rim runs up and down in splinters round a hollow, and its foot spreads into roots. */
function snag(k: Kit, r: number, h: number) {
  const [cols, rows] = [37, 10];
  const at = (i: number, j: number) => {
    const a = (i / (cols - 1)) * TAU;
    const ridge = Math.sin(a * 9) * 0.6 + Math.sin(a * 4 + 1) * 0.4;
    const rim = h * (0.78 + 0.16 * Math.sin(a * 2 + 0.6) + 0.12 * Math.sin(a * 7 + 2));
    // Six rows up the outside, then over the rim and down into the hollow.
    const t = Math.min(1, j / 6);
    const inside = Math.max(0, j - 6) / 3;
    const out = r * (1 + 0.55 * Math.pow(1 - t, 2.8)) * (1 + 0.06 * ridge) * (1 - 0.34 * Math.min(1, inside * 2));
    return v3(Math.sin(a) * out, lerp(rim * t, h * 0.3, inside), Math.cos(a) * out);
  };
  const [low, high, raw, dark, c] = [new THREE.Color('#77605c'), new THREE.Color('#ab8f82'), new THREE.Color('#d9b795'), new THREE.Color('#5f4d55'), new THREE.Color()];
  const tone = (i: number, j: number) => {
    const a = (i / (cols - 1)) * TAU;
    if (j > 6) return c.copy(raw).lerp(dark, (j - 6) / 2.2);
    const ridge = Math.sin(a * 9) * 0.5 + 0.5;
    return j === 6 ? c.copy(raw) : c.copy(low).lerp(high, clamp(ridge * 0.7 + (j / 6) * 0.3, 0, 1));
  };
  k.addPainted('toy', mesh(cols, rows, at, tone));
  k.add('toy', G.cyl(r * 0.7, r * 0.7, 0.01, 20), '#54444e', { y: h * 0.42 });
  for (const [a, far] of [[0.5, 2.3], [2.1, 2], [3.6, 2.2], [5.3, 2.5]]) {
    const p = (out: number, y: number) => v3(Math.sin(a + out * 0.14) * r * out, y, Math.cos(a + out * 0.14) * r * out);
    k.add('toy', G.limb([p(1.05, h * 0.24), p(1.5, h * 0.09), p(far, -0.015)], 0.036, 0.013, 8, 7), '#87706a');
  }
}

/** Each mushroom's foot and the top of its stalk, in metres, and how far its cap reaches. */
const MUSHROOMS: [foot: [number, number, number], top: [number, number, number], r: number][] = [
  // Up out of the stump and off its side.
  [[0.03, 0.15, -0.06], [0.05, 0.4, -0.055], 0.112],
  [[-0.07, 0.16, -0.035], [-0.135, 0.325, -0.025], 0.07],
  [[0.14, 0.09, 0.02], [0.215, 0.19, 0.055], 0.058],
  // On the ground round it, tallest at the left.
  [[-0.15, 0, 0.115], [-0.2, 0.275, 0.135], 0.104],
  [[-0.255, 0, 0.035], [-0.305, 0.145, 0.035], 0.064],
  [[-0.055, 0, 0.2], [-0.03, 0.145, 0.222], 0.068],
  [[0.14, 0, 0.185], [0.18, 0.195, 0.21], 0.082],
  [[0.25, 0, 0.115], [0.29, 0.1, 0.13], 0.05],
  [[0.055, 0, 0.25], [0.06, 0.07, 0.262], 0.037],
  [[-0.17, 0, 0.235], [-0.18, 0.072, 0.247], 0.04],
  [[0.25, 0, 0.22], [0.265, 0.06, 0.232], 0.031],
];

/**
 * Mushrooms that glow in the dark, the way some do in Java's forests, round a stump that fell long
 * ago. Each of the larger caps has a halo that swells and fades slowly, and a few spores drift
 * over them.
 */
export function buildGlowMushrooms(): { object: THREE.Group; halos: Motes } {
  const rand = seeded(7);
  const k = new Kit();
  snag(k, 0.135, 0.2);
  for (const [x, z, w, h] of [[-0.29, 0.15, 0.14, 0.08], [0.32, 0, 0.16, 0.1], [0.02, -0.23, 0.18, 0.1]]) stone(k, rand, x, z, w, h, 0.7);
  for (const [x, z, size] of [[-0.36, 0.06, 0.13], [0.36, 0.15, 0.12], [-0.08, -0.25, 0.15], [0.16, 0.3, 0.09]]) grass(k, rand, x, z, size);
  const lights: Mote[] = [];
  MUSHROOMS.forEach(([foot, top, r], i) => {
    mushroom(k, v3(...foot), v3(...top), r);
    if (r > 0.05) lights.push({ at: v3(top[0], top[1], top[2] - r * 1.2), size: r * 7, color: '#7ff0da', bright: 0.2, phase: i * 1.7, pace: 1.1 + (i % 3) * 0.16 });
  });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const out = 0.12 + rand() * 0.22;
    lights.push({ at: v3(Math.cos(a) * out, 0.36 + rand() * 0.34, Math.sin(a) * out), size: 0.03 + rand() * 0.02, color: '#c9ffee', bright: 1.1, phase: rand() * TAU, pace: 0.7 + rand() * 0.5, roam: 0.05 + rand() * 0.05 });
  }
  return { object: k.build(), halos: buildMotes(lights) };
}

// ---------------------------------------------------------------------------
// Trail signpost
// ---------------------------------------------------------------------------

const BOARD = { h: 0.155, thick: 0.024, point: 0.1 };
/** How high each board of `TRAIL_SIGNS` hangs, how far it's turned on the post and how far it has slipped. */
const HUNG: [y: number, turn: number, tilt: number][] = [
  [1.25, -0.16, 0.055],
  [1.045, 0.2, -0.03],
  [0.845, 0.06, -0.06],
];

/** A board sawn to a point at the end it shows the way to, its long edges not quite straight. */
function arrowBoard(rand: () => number, to: number): THREE.Shape {
  const [l, h] = [(BOARD.h * SIGN_SHAPE) / 2, BOARD.h / 2];
  const edge = (y: number) => [-0.62, -0.2, 0.24].map((x): [number, number] => [x * l, y + (rand() - 0.5) * 0.007]);
  const pts: [number, number][] = [
    [-l, -h + 0.004],
    ...edge(-h),
    [l - BOARD.point, -h],
    [l, (rand() - 0.5) * 0.01],
    [l - BOARD.point, h],
    ...edge(h).reverse(),
    [-l + 0.008, h],
    [-l + 0.03, 0.012],
  ];
  return new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * to, y)));
}

/**
 * A signpost at the top of the trail: three painted boards nailed to a crooked post, for the peak,
 * the town and the tents, and the ribbons hikers tie along a trail so the next ones find it.
 */
export function buildSignpost(): THREE.Group {
  const rand = seeded(13);
  const k = new Kit();
  const post = [v3(0.01, -0.05, 0), v3(-0.018, 0.4, 0.004), v3(0.02, 0.85, -0.006), v3(-0.008, 1.2, 0), v3(0.016, 1.45, 0.004)];
  k.addPainted('toy', paintGradient(G.limb(post, 0.05, 0.038, 12, 18), '#77605c', '#ab8b76', 0, 0.9));
  k.add('toy', G.cyl(0.036, 0.038, 0.012, 14), PAL.woodLight, { x: 0.016, y: 1.452, z: 0.004, rz: -0.12 });
  // A branch sawn off short.
  k.add('toy', G.limb([v3(-0.004, 0.52, 0), v3(0.05, 0.57, 0.012), v3(0.085, 0.63, 0.016)], 0.024, 0.017, 9, 6), '#8f7468');
  k.add('toy', G.cyl(0.0165, 0.0165, 0.006, 10), PAL.woodLight, { x: 0.086, y: 0.632, z: 0.016, rz: -0.52 });
  const fronts: THREE.BufferGeometry[] = [];
  TRAIL_SIGNS.forEach(({ to }, i) => {
    const [y, turn, tilt] = HUNG[i];
    const shape = arrowBoard(rand, to);
    const hang = { y, z: 0.05, ry: turn, rz: tilt };
    const wood = new THREE.ExtrudeGeometry(shape, { depth: BOARD.thick, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 1 });
    k.add('toy', wood, PAL.wood, hang);
    const front = new THREE.ShapeGeometry(shape);
    const { position, uv } = front.attributes;
    for (let j = 0; j < position.count; j++) {
      uv.setXY(j, position.getX(j) / (BOARD.h * SIGN_SHAPE) + 0.5, 1 - (i + 0.5 - position.getY(j) / BOARD.h) / TRAIL_SIGNS.length);
    }
    fronts.push(xform(front.scale(0.985, 0.95, 1).translate(0, 0, BOARD.thick + 0.0052), hang));
    for (const nail of [-0.05, 0.05]) k.add('metal', xform(G.ball(0.0085, 8, 6), { x: nail * 0.3, y: nail, z: BOARD.thick + 0.006, sz: 0.5 }), PAL.steel, hang);
  });
  // Upright in the moonlight the paint would go dull, so it's a little brighter than it's mixed.
  const paint = new THREE.Mesh(mergeGeometries(fronts), new THREE.MeshStandardMaterial({ map: trailSignTexture(), color: new THREE.Color().setScalar(1.3), roughness: 0.86 }));
  paint.receiveShadow = true;
  // Ribbons tied under the lowest board, each with a long end and a short one cut to a swallowtail.
  for (const [y, tone, ends] of [[0.7, '#fff1cf', [0.21, 0.15]], [0.668, '#f9b4c6', [0.15, 0.24]]] as const) {
    k.add('cloth', G.torus(0.049, 0.01, TAU, 6, 20), tone, { x: 0.012, y, rx: Math.PI / 2, sz: 1.5 });
    ends.forEach((len, e) => {
      const strip = new THREE.PlaneGeometry(0.03, len, 2, 6).translate(0, -len / 2, 0);
      const { position, uv } = strip.attributes;
      for (let j = 0; j < position.count; j++) {
        const t = -position.getY(j) / len;
        if (t > 0.99 && position.getX(j) === 0) position.setY(j, -len + 0.022);
        position.setZ(j, Math.sin(t * 5 + e * 2) * 0.012 * t);
        uv.setXY(j, 0, t * 0.024);
      }
      strip.computeVertexNormals();
      k.add('leaf', strip, tone, { x: 0.012 + (e ? 0.022 : -0.018), y, z: 0.06, rx: -0.12, rz: e ? 0.34 : -0.26 });
    });
  }
  for (const [x, z, w, h] of [[-0.1, 0.07, 0.17, 0.1], [0.11, 0.05, 0.14, 0.09], [0.01, 0.13, 0.1, 0.055], [0.03, -0.1, 0.2, 0.12]]) stone(k, rand, x, z, w, h, 0.6);
  for (const [x, z, size] of [[-0.19, 0.02, 0.15], [0.2, -0.02, 0.17], [0.09, 0.17, 0.1], [-0.06, 0.2, 0.09]]) grass(k, rand, x, z, size);
  const object = k.build();
  object.add(paint);
  return object;
}

// ---------------------------------------------------------------------------
// Hydrangeas
// ---------------------------------------------------------------------------

/** A flower head's colours, in the shade of its own petals and out in the light. */
const BLUE: Tones = ['#8fa2ea', '#e3eaff'];
const LILAC: Tones = ['#b898e6', '#f3e8ff'];
const PINK: Tones = ['#ee98b8', '#ffe6ee'];
type Tones = [deep: string, light: string];

/** Where each head's middle is, and how far it reaches, in metres. */
const HEADS: [x: number, y: number, z: number, r: number, tones: Tones][] = [
  [0.01, 0.52, -0.05, 0.115, BLUE],
  [-0.17, 0.43, 0, 0.1, PINK],
  [0.19, 0.43, -0.01, 0.106, LILAC],
  [-0.1, 0.43, -0.19, 0.09, LILAC],
  [-0.065, 0.35, 0.16, 0.102, LILAC],
  [0.11, 0.33, 0.17, 0.1, BLUE],
  [-0.215, 0.24, 0.15, 0.084, BLUE],
  [0.25, 0.24, 0.12, 0.084, PINK],
  [0.01, 0.17, 0.25, 0.074, PINK],
];

/** Half a petal's outline from its foot to its tip: along it, and out to the side, in petal lengths. */
const PETAL = [[0.6, 0.5], [0.98, 0.3]];

/** A head of hydrangea: four-petalled florets packed over a ball, each with a pale eye. */
function mophead(k: Kit, rand: () => number, at: THREE.Vector3, r: number, tones: Tones) {
  const [deep, light] = tones.map((c) => new THREE.Color(c));
  const eye = new THREE.Color('#fffbe2');
  k.add('toy', G.ball(r * 0.94, 14, 10), deep.clone().multiplyScalar(0.72), { x: at.x, y: at.y, z: at.z });
  const [pos, nor, col]: number[][] = [[], [], []];
  const n = Math.round(r * 600);
  const [c, p] = [new THREE.Color(), v3(0, 0, 0)];
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 1.72;
    const a = i * 2.39996 + rand() * 0.25;
    const out = v3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    const side = v3(out.z, 0.001, -out.x).normalize();
    const up = out.clone().cross(side);
    const size = r * (0.31 + rand() * 0.07);
    const lift = r * (0.98 + rand() * 0.08);
    const turn = rand() * TAU;
    const tone = deep.clone().lerp(light, clamp(0.2 + y * 0.45 + rand() * 0.5, 0, 1));
    for (let q = 0; q < 4; q++) {
      const b = turn + (q * TAU) / 4;
      const along = side.clone().multiplyScalar(Math.cos(b)).addScaledVector(up, Math.sin(b));
      const across = out.clone().cross(along);
      // The petals' tips lift off the ball, so each floret is a shallow cup that catches its own light.
      const face = out.clone().addScaledVector(along, -0.45).normalize();
      const corner = (s: number, w: number) => {
        p.copy(at).addScaledVector(out, lift + s * s * size * 0.24).addScaledVector(along, s * size).addScaledVector(across, w * size);
        pos.push(p.x, p.y, p.z);
        nor.push(face.x, face.y, face.z);
        c.copy(eye).lerp(tone, smoothstep(s, 0, 0.5));
        col.push(c.r, c.g, c.b);
      };
      const rim = [...PETAL.map(([s, w]) => [s, -w]), ...[...PETAL].reverse()];
      for (let j = 1; j < rim.length; j++) {
        corner(0, 0);
        corner(rim[j - 1][0], rim[j - 1][1]);
        corner(rim[j][0], rim[j][1]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  k.addPainted('leaf', g);
}

/** A broad leaf from `foot`, `az` round from the front and `rise` up from level where it starts, folded along its middle and bending over. */
function broadLeaf(k: Kit, foot: THREE.Vector3, az: number, rise: number, len: number, [dark, light]: Tones) {
  const steps = 7;
  const [edge, mid] = [new THREE.Color(dark), new THREE.Color(light)];
  const dir = v3(Math.sin(az), 0, Math.cos(az));
  const across = v3(dir.z, 0, -dir.x);
  const [pos, uv, col, index]: number[][] = [[], [], [], []];
  const at = foot.clone();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = len * 0.34 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.78)), 0.85);
    for (const s of [-1, 0, 1]) {
      const p = at.clone().addScaledVector(across, s * w).add(v3(0, s ? w * 0.32 : 0, 0));
      pos.push(p.x, p.y, p.z);
      uv.push(0, t * 0.008);
      (s ? edge : mid).toArray(col, col.length);
    }
    const b = i * 3;
    if (i) index.push(b - 3, b, b - 2, b, b + 1, b - 2, b - 2, b + 1, b - 1, b + 1, b + 2, b - 1);
    const a = rise - t * 1.25;
    at.addScaledVector(dir, (Math.cos(a) * len) / steps).add(v3(0, (Math.sin(a) * len) / steps, 0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  k.addPainted('leaf', g);
}

/** A hydrangea in flower in a ring of stones, as gardens up in Java's hill towns have them. */
export function buildHydrangeas(): THREE.Group {
  const rand = seeded(23);
  const k = new Kit();
  k.add('toy', G.ball(1, 16, 12), '#8ba070', { y: 0.19, sx: 0.2, sy: 0.2, sz: 0.19 });
  const greens: Tones[] = [['#93b866', '#d6e8a0'], ['#83a962', '#c2da8e']];
  for (const [x, y, z, r, tones] of HEADS) {
    mophead(k, rand, v3(x, y, z), r, tones);
    // A collar of leaves that shows round each head.
    const from = Math.atan2(x, z);
    for (let i = 0; i < 6; i++) {
      const az = from + (i - 2.5) * 0.85 + (rand() - 0.5) * 0.3;
      broadLeaf(k, v3(x * 0.85, y - r * 0.95, z * 0.85), az, 0.35 + rand() * 0.25, 0.18 + rand() * 0.05, greens[i % 2]);
    }
  }
  // Young ones in the gaps between the heads, and the largest in a skirt round its foot.
  for (const [x, y, z, az] of [[0.02, 0.3, 0.06, 0.2], [-0.02, 0.32, 0.05, -1], [0.05, 0.32, 0.04, 1.3], [-0.03, 0.42, -0.1, 2.6]]) broadLeaf(k, v3(x, y, z), az, 1.15, 0.17, greens[0]);
  for (let i = 0; i < 13; i++) broadLeaf(k, v3(0, 0.1, 0), (i / 13) * TAU + rand() * 0.3, 0.75 + rand() * 0.25, 0.32 + rand() * 0.05, greens[i % 2]);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rand() * 0.22;
    stone(k, rand, Math.sin(a) * 0.31, Math.cos(a) * 0.29, 0.13 + rand() * 0.06, 0.07 + rand() * 0.03, 0.45);
  }
  return k.build();
}

// ---------------------------------------------------------------------------
// Bamboo wind chimes
// ---------------------------------------------------------------------------

/** How hard the wind blows at a moment in seconds, from 0.1 to 1. The chimes swing by it, and `CampSound` has them ring by it. */
export const gust = (now: number) => 0.55 + 0.45 * Math.sin(now * 0.43) * Math.sin(now * 0.27 + 1);

/** How long each tube is, going round, and how thick, and how far out from the middle they hang. */
const TUBES = [0.36, 0.43, 0.51, 0.61, 0.54, 0.44];
const TUBE = { r: 0.0255, out: 0.078 };
/** Bamboo paler than it looks by day: the night takes the warmth out of it. */
const CULM = '#ffe3a8';

/** One tube a metre long, hanging from the origin: a joint and a dyed band near the top, its foot cut on a slant. */
function chimeTube(): THREE.BufferGeometry {
  const { r } = TUBE;
  const [pink, white] = ['#f7b3c4', '#fff8ea'];
  const rows: [y: number, out: number, tone: string][] = [
    [-1, 1, '#f0cd8e'], [-0.88, 1, CULM],
    [-0.34, 1, CULM], [-0.34, 1.03, white], [-0.3, 1.03, white], [-0.3, 1.03, pink], [-0.2, 1.03, pink], [-0.2, 1, CULM],
    [-0.04, 1, CULM], [-0.02, 1.12, '#dcb877'], [0, 1, CULM],
  ];
  const tube = paintRows(G.lathe(rows.map(([y, out]) => [r * out, y]), 14), rows.map(([, , tone]) => tone));
  const { position } = tube.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) < -0.99) position.setY(i, -0.95 - (position.getX(i) / r) * 0.06);
  const k = new Kit();
  k.addPainted('toy', tube);
  k.add('toy', G.cyl(r, r, 0.004, 14), '#e9c384', { y: -0.001 });
  return (k.build().children[0] as THREE.Mesh).geometry;
}

/**
 * Bamboo tubes of different lengths under half a coconut shell, hanging from the origin. The wind
 * comes and goes: it sets the tubes knocking against the disc between them, and turns the sail
 * under it.
 */
export function buildWindChimes(): LiveDecor {
  const object = new THREE.Group();
  const top = new Kit();
  // Tied round the branch it hangs from, which is 5 cm thick.
  top.add('cloth', G.torus(0.03, 0.006, TAU, 6, 16), IJUK, { y: 0.026, ry: 0.9 });
  const shell = -0.1;
  top.add('toy', G.between(v3(0, 0, 0), v3(0, shell, 0), 0.0055, 5), IJUK);
  top.add('toy', G.ball(0.02, 12, 9), '#f2c07e', { y: shell + 0.015 });
  const coconut: [r: number, y: number, tone: string][] = [
    [0.001, -0.065, '#7b5a50'], [0.097, -0.065, '#7b5a50'], [0.107, -0.055, '#d9ab7c'], [0.104, -0.038, '#a87a62'], [0.085, -0.012, '#956b58'], [0.05, 0.004, '#8a6253'], [0.001, 0.009, '#8a6253'],
  ];
  top.addPainted('toy', paintRows(G.lathe(coconut.map(([r, y]) => [r, y]), 26), coconut.map(([, , tone]) => tone)), { y: shell });

  const tubes = new THREE.InstancedMesh(chimeTube(), finishMaterial('toy'), TUBES.length);
  tubes.castShadow = tubes.receiveShadow = true;
  tubes.frustumCulled = false;
  tubes.position.y = shell - 0.056;

  const clapper = new THREE.Group();
  clapper.position.y = shell - 0.06;
  const mid = new Kit();
  mid.add('toy', G.between(v3(0, 0, 0), v3(0, -0.76, 0), 0.004, 5), IJUK);
  mid.addPainted('toy', paintRows(G.lathe([[0.001, -0.015], [0.042, -0.015], [0.045, 0], [0.042, 0.015], [0.001, 0.015]], 20), ['#9a7663', '#9a7663', '#c99f80', '#c99f80', '#c99f80']), { y: -0.25 });
  // The sail is two leaves of thin wood, the smaller one on both faces of the larger.
  const leaf = new THREE.Shape();
  leaf.moveTo(0, 0.1);
  leaf.bezierCurveTo(0.015, 0.05, 0.07, 0.03, 0.07, -0.03);
  leaf.bezierCurveTo(0.07, -0.07, 0.035, -0.09, 0, -0.09);
  leaf.bezierCurveTo(-0.035, -0.09, -0.07, -0.07, -0.07, -0.03);
  leaf.bezierCurveTo(-0.07, 0.03, -0.015, 0.05, 0, 0.1);
  for (const [size, thick, tone] of [[1, 0.01, '#f4c684'], [0.68, 0.016, '#f9bccb']] as const) {
    mid.add('toy', new THREE.ExtrudeGeometry(leaf, { depth: thick, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -thick / 2), tone, { y: -0.85, sx: size, sy: size });
  }
  clapper.add(mid.build());
  object.add(top.build(), tubes, clapper);

  const [m, q, at, size, lean] = [new THREE.Matrix4(), new THREE.Quaternion(), v3(0, 0, 0), v3(0, 0, 0), new THREE.Euler()];
  const swing = (now: number) => {
    const blow = gust(now);
    object.rotation.set(Math.sin(now * 1.15) * 0.03 * blow, Math.PI / 4 + Math.sin(now * 0.37) * 0.3, Math.sin(now * 1.4 + 0.6) * 0.045 * blow);
    TUBES.forEach((len, i) => {
      const a = (i / TUBES.length) * TAU + 0.4;
      lean.set(Math.sin(now * 2.2 + i * 1.9) * 0.085 * blow, 0, Math.sin(now * 1.8 + i * 2.7) * 0.085 * blow);
      tubes.setMatrixAt(i, m.compose(at.set(Math.sin(a) * TUBE.out, 0, Math.cos(a) * TUBE.out), q.setFromEuler(lean), size.set(1, len, 1)));
    });
    tubes.instanceMatrix.needsUpdate = true;
    clapper.rotation.set(Math.sin(now * 1.6 + 2) * 0.07 * blow, Math.sin(now * 0.9) * 0.9 * blow, Math.sin(now * 1.3) * 0.08 * blow);
  };
  swing(0);
  return { object, update: (_, now) => swing(now) };
}

// ---------------------------------------------------------------------------
// Fireflies
// ---------------------------------------------------------------------------

const SPARK = '#e6f472';
/** How many of them light up at once as they first come out. */
const FLOCK = 4;

/** Fireflies, each keeping near one of `spots`, in world metres. They come out a few at a time, in the order they're given. */
export function buildFireflies(spots: readonly THREE.Vector3[]): LightString & Pick<Motes, 'update'> {
  const rand = seeded(67);
  const { object, update } = buildMotes(
    spots.map((at) => ({ at, size: 0.3 + rand() * 0.16, color: SPARK, bright: 0.85 + rand() * 0.5, phase: rand() * TAU, pace: 0.85 + rand() * 0.7, roam: 0.22 + rand() * 0.34 })),
    'blink',
  );
  return {
    group: object,
    length: Math.ceil(spots.length / FLOCK),
    light: (n) => object.geometry.setDrawRange(0, Math.max(0, Math.floor(n)) * FLOCK),
    bulbAt: (i) => spots[i * FLOCK].clone(),
    update,
  };
}

/**
 * One firefly on the wing, its tail alight. In the clearing they're only points of light, so this is
 * what the night report shows: about ten times life size, upright and facing +Z.
 */
export function buildFirefly(): THREE.Group {
  const k = new Kit();
  const shell = '#8272a4';
  const tail: [r: number, y: number, tone: string, bright: number][] = [
    [0.001, -0.262, '#f8fdb0', 1.15], [0.05, -0.252, '#f6fca4', 1.15], [0.09, -0.214, '#f1fa92', 1.12], [0.11, -0.16, '#ebf680', 1.08], [0.11, -0.1, '#e2ee72', 1], [0.092, -0.04, '#d2e066', 0.95],
  ];
  k.addPainted('glow', paintRows(G.lathe(tail.map(([r, y]) => [r, y]), 30), tail.map(([, , tone, bright]) => new THREE.Color(tone).multiplyScalar(bright))));
  for (const [y, r] of [[-0.19, 0.1], [-0.125, 0.112], [-0.06, 0.1]]) k.add('satin', G.torus(r, 0.004, TAU, 6, 34), '#c5d259', { y, rx: Math.PI / 2 });
  k.add('satin', G.ball(0.093, 24, 16), shell, { y: -0.012, sy: 0.7, sz: 0.92 });
  // The shield behind its head, and the head with its eyes, its smile and its feelers.
  k.add('satin', G.ball(0.092, 24, 16), '#fbbd90', { y: 0.038, sy: 0.62 });
  const head = v3(0, 0.13, 0.012);
  k.add('satin', G.ball(0.108, 28, 20), '#9a8abb', { y: head.y, z: head.z, sy: 0.94 });
  propEyes(k, head, 0.108, 0.64, 0.46, 0.02);
  k.add('satin', G.torus(0.015, 0.0042, Math.PI * 0.9, 6, 12), '#4f4268', { y: 0.097, z: 0.113, rz: Math.PI * 1.05, rx: 0.3 });
  for (const s of [-1, 1]) {
    k.add('satin', G.ball(0.017, 12, 8), '#f4a9bd', { x: s * 0.074, y: 0.099, z: 0.087, sz: 0.4, ry: s * 0.7 });
    k.add('satin', G.limb([v3(s * 0.035, 0.218, 0.02), v3(s * 0.055, 0.262, 0.035), v3(s * 0.098, 0.283, 0.05)], 0.0068, 0.005, 7, 10), shell);
    k.add('satin', G.ball(0.0155, 12, 8), '#fbbd90', { x: s * 0.1, y: 0.284, z: 0.051 });
    // Wing cases held open behind it, and the wings that do the flying above them.
    k.add('satin', G.ball(0.1, 22, 14).scale(0.5, 1, 0.24).translate(0, -0.085, 0), shell, { x: s * 0.062, y: 0.03, z: -0.055, rz: s * 0.72, rx: 0.16 });
    k.add('satin', G.ball(0.1, 22, 12).scale(0.56, 1.18, 0.07).translate(0, 0.1, 0), '#d3e0ff', { x: s * 0.06, y: 0.03, z: -0.07, rz: -s * 1.12 });
    for (const [y, out] of [[0.006, 0.066], [-0.03, 0.058]]) k.add('satin', G.limb([v3(s * 0.07, y, 0.05), v3(s * out, y - 0.022, 0.1), v3(s * (out - 0.022), y - 0.012, 0.122)], 0.0095, 0.007, 7, 8), shell);
  }
  const object = k.build();
  // The glow round its tail is painted: on the report's pale paper, added light wouldn't show.
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial({ map: poolTexture(), color: '#e4f072', transparent: true, depthWrite: false }));
  halo.position.set(0, -0.14, -0.12);
  object.add(halo);
  return object;
}
