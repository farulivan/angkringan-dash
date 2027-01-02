import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../../view/art';
import { G, Kit, paintGradient, paintRows, xform } from '../geom';
import { PAL, SIGN_SHAPE, TRAIL_SIGNS, trailSignTexture } from '../materials';
import { grass, stone } from './forest';
import { buildMotes, type Mote, type Motes } from './motes';
import { mesh } from './wicker';

/**
 * Decor the run's stars bring to the Pine Forest (`Place.decor`). Each builder returns a group
 * standing on its own origin, in metres, its front to +Z. What moves between frames comes apart
 * from it, so the rest can be batched with the scenery.
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { lerp, clamp } = THREE.MathUtils;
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
