import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, Kit, paintGradient, paintRows, xform, type Xform } from '../geom';
import { PAL } from '../materials';

/**
 * The hikers' old 4x4, parked by the tents with its rack loaded. Nobody's make: round lamps in a
 * cream panel, flat glass and a canvas top. Built round its own origin on the ground, in metres,
 * its front to +Z.
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const WHEEL = { r: 0.235, x: 0.415, front: 0.56, back: -0.55 };
const ARCH = 0.288;
const WIDE = 0.94;
/** Everything on it that isn't paint or canvas: tyres, trim, rack and snorkel. */
const TRIM = '#6f6685';
const RUBBER = '#5b5070';
const CANVAS = '#fdeed6';
const MUD = '#b08d78';

/** A section of the bodywork: its outline seen from the side with the front to the right, `w` wide, its edges rounded off. */
function section(outline: THREE.Shape, w: number, round: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(outline, { depth: w - round * 2, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 3, curveSegments: 12 });
  return toCreasedNormals(g.translate(0, 0, round - w / 2).rotateY(-Math.PI / 2), 0.7);
}

/** The tub and the bonnet in one piece, cut away over the wheels. */
function tub(): THREE.Shape {
  const s = new THREE.Shape();
  const sill = 0.3;
  s.moveTo(-0.85, sill);
  s.lineTo(-0.865, 0.73);
  s.quadraticCurveTo(-0.865, 0.775, -0.82, 0.775);
  s.lineTo(0.27, 0.775);
  s.lineTo(0.79, 0.738);
  s.quadraticCurveTo(0.868, 0.73, 0.87, 0.66);
  s.lineTo(0.87, sill + 0.05);
  const from = Math.asin((sill - WHEEL.r) / ARCH);
  for (const z of [WHEEL.front, WHEEL.back]) {
    s.lineTo(z + Math.cos(from) * ARCH, sill);
    s.absarc(z, WHEEL.r, ARCH, from, Math.PI - from, false);
  }
  s.closePath();
  return s;
}

/** The canvas top, from the foot of the windscreen over the roof to the tail. */
function hood(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0.25, 0.75);
  s.lineTo(0.125, 1.1);
  s.quadraticCurveTo(0.108, 1.146, 0.06, 1.148);
  s.lineTo(-0.3, 1.152);
  s.lineTo(-0.755, 1.138);
  s.quadraticCurveTo(-0.822, 1.134, -0.828, 1.07);
  s.lineTo(-0.85, 0.75);
  s.closePath();
  return s;
}

/** A wheel facing +X: a chunky tyre round a cream dish with its bolts. */
function wheel(k: Kit, x: number, z: number) {
  const side = Math.sign(x);
  const put = (g: THREE.BufferGeometry) => g.rotateZ((-side * Math.PI) / 2).translate(x, WHEEL.r, z);
  const { r } = WHEEL;
  const tyre = G.lathe([[0.12, -0.075], [0.19, -0.088], [r - 0.02, -0.078], [r - 0.004, -0.05], [r - 0.004, 0.05], [r - 0.02, 0.078], [0.19, 0.088], [0.13, 0.075], [0.126, 0.05]], 36);
  k.addPainted('toy', put(paintRows(tyre, [RUBBER, RUBBER, '#6d6285', '#7b7092', '#7b7092', '#6d6285', RUBBER, RUBBER, RUBBER])));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    for (const s of [-1, 1]) {
      const lug = xform(G.box(0.045, 0.082, 0.02, 0.006, 1), { y: s * 0.046, z: r - 0.002, ry: 0.16 * s });
      k.add('toy', put(lug.rotateY(a + (s > 0 ? Math.PI / 20 : 0))), i % 4 === 1 ? MUD : RUBBER);
    }
  }
  const dish: [r: number, y: number, tone: string][] = [[0.13, 0.05, '#e9d8c0'], [0.13, 0.07, CANVAS], [0.117, 0.076, CANVAS], [0.1, 0.048, '#e2cfb6'], [0.05, 0.052, CANVAS], [0.044, 0.078, PAL.alu], [0.03, 0.086, PAL.alu], [0.001, 0.088, PAL.alu]];
  k.addPainted('satin', put(paintRows(G.lathe(dish.map(([rr, y]) => [rr, y]), 30), dish.map(([, , tone]) => tone))));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    k.add('toy', put(G.cyl(0.011, 0.011, 0.012, 10).translate(Math.cos(a) * 0.076, 0.052, Math.sin(a) * 0.076)), TRIM);
  }
  // The flare over it.
  const from = 0.16;
  k.add('satin', G.torus(ARCH + 0.004, 0.026, Math.PI - from * 2, 8, 22).rotateZ(from).rotateY(-Math.PI / 2).scale(1.7, 1, 1), TRIM, { x: side * (WIDE / 2 - 0.004), y: WHEEL.r, z });
}

/** What's tied down on the roof rack: two mats, a bundle in lurik, a crate and a jerrycan. */
function load(k: Kit, y: number) {
  const roll = (r: number, len: number, z: number, tone: string, end: string) => {
    k.add('fabric', G.cyl(r, r, len, 20), tone, { y: y + r, z, rz: Math.PI / 2 });
    for (const s of [-1, 1]) for (const [q, c] of [[0.86, end], [0.6, tone], [0.34, end]] as const) k.add('fabric', G.cyl(r * q, r * q, 0.004, 18), c, { x: s * (len / 2 + 0.002 + (1 - q) * 0.004), y: y + r, z, rz: Math.PI / 2 });
    for (const x of [-len * 0.28, len * 0.28]) k.add('satin', G.torus(r + 0.002, 0.007, Math.PI * 2, 6, 22), PAL.honeyDeep, { x, y: y + r, z, ry: Math.PI / 2, sx: 1.6 });
  };
  roll(0.062, 0.6, -0.075, '#b9a7e6', '#efe6ff');
  roll(0.056, 0.56, -0.2, '#f6bfcb', '#fff0ee');
  k.addMotif(G.capsule(0.1, 0.36, 18), '#fff3df', '#8ea6d8', 'lurik', 0.05, { y: y + 0.088, z: -0.375, rz: Math.PI / 2 });
  for (const x of [-0.12, 0.12]) k.add('satin', G.torus(0.102, 0.008, Math.PI * 2, 6, 24), PAL.woodDark, { x, y: y + 0.088, z: -0.375, ry: Math.PI / 2, sx: 1.6 });
  const [cx, cz] = [-0.13, -0.61];
  k.add('toy', G.box(0.36, 0.17, 0.25, 0.01), PAL.wood, { x: cx, y: y + 0.085, z: cz });
  for (const h of [0.03, 0.085, 0.14]) k.add('toy', G.box(0.375, 0.04, 0.265, 0.006), PAL.woodLight, { x: cx, y: y + h, z: cz });
  for (const s of [-1, 1]) k.add('toy', G.box(0.036, 0.172, 0.276, 0.006), PAL.wood, { x: cx + s * 0.15, y: y + 0.087, z: cz });
  const [jx, jz] = [0.22, -0.61];
  k.add('satin', G.box(0.12, 0.2, 0.19, 0.025), '#a5cbb5', { x: jx, y: y + 0.1, z: jz });
  for (const a of [-0.72, 0.72]) k.add('satin', G.box(0.124, 0.014, 0.19, 0.005), '#8db8a1', { x: jx, y: y + 0.1, z: jz, rx: a });
  for (const o of [-0.035, 0, 0.035]) k.add('satin', G.box(0.012, 0.03, 0.09, 0.005), '#8db8a1', { x: jx + o, y: y + 0.212, z: jz - 0.02 });
  k.add('satin', G.cyl(0.02, 0.022, 0.03, 12), PAL.honeyDeep, { x: jx, y: y + 0.208, z: jz + 0.07, rx: 0.4 });
}

/** The 4x4, its bodywork in `paint` and the shade of it for the seams. */
export function buildJeep(paint = '#ffdf9a', seam = '#d9b06a'): THREE.Group {
  const k = new Kit();
  const half = WIDE / 2;
  k.add('satin', section(tub(), WIDE, 0.035), paint);
  // Dark inside the wheel arches and under the sills.
  k.add('toy', G.box(0.64, 0.34, 1.6, 0.03), RUBBER, { y: 0.35 });
  for (const s of [-1, 1]) for (const z of [WHEEL.front, WHEEL.back]) wheel(k, s * WHEEL.x, z);
  k.add('fabric', section(hood(), 0.85, 0.045), CANVAS);

  // The bonnet: a raised panel with two rows of louvres, and a catch at each side.
  const slope = 0.071;
  const onBonnet = (x: number, z: number, lift: number): Xform => ({ x, y: 0.775 - (z - 0.27) * slope + lift, z, rx: slope });
  k.add('satin', G.box(0.6, 0.03, 0.44, 0.014), paint, onBonnet(0, 0.55, 0.006));
  for (const x of [-0.14, 0.14]) for (let i = 0; i < 5; i++) k.add('satin', G.box(0.14, 0.012, 0.018, 0.005), seam, onBonnet(x, 0.43 + i * 0.045, 0.024));
  for (const s of [-1, 1]) {
    k.add('satin', G.box(0.03, 0.016, 0.075, 0.006), TRIM, onBonnet(s * 0.33, 0.66, 0.012));
    k.add('gloss', G.ball(0.03, 14, 10), '#f9b873', { ...onBonnet(s * 0.4, 0.73, 0.012), sy: 0.8, sz: 1.3 });
  }

  // The windscreen in its frame, leaning back a little, the sky in the glass.
  const rake = -0.343;
  const screen = (g: THREE.BufferGeometry, out: number): THREE.BufferGeometry => xform(g, { rx: rake, y: 0.935 + out * 0.336, z: 0.194 + out * 0.942 });
  k.add('satin', screen(G.box(0.86, 0.38, 0.03, 0.014), 0.006), paint);
  const glass = (g: THREE.BufferGeometry) => paintGradient(g, '#7f8fd0', '#d3dffb', -0.13, 0.14);
  k.addPainted('gloss', screen(glass(G.box(0.72, 0.255, 0.012, 0.005)).translate(0, 0.012, 0), 0.022));
  for (const [x, w] of [[-0.2, 0.05], [-0.12, 0.018]]) k.add('gloss', screen(new THREE.PlaneGeometry(w, 0.25).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.55, 0, 0, 0)).translate(x, 0.012, 0), 0.0295), '#eef4ff');
  for (const x of [-0.17, 0.15]) {
    k.add('satin', screen(G.between(v3(x, -0.135, 0), v3(x + 0.15, 0.02, 0), 0.006, 6), 0.034), TRIM);
    k.add('satin', screen(G.ball(0.014, 8, 6).translate(x, -0.137, 0), 0.03), TRIM);
  }

  // The face: a cream panel with a lamp at each end and bars between them.
  const nose = 0.872;
  k.add('satin', G.box(0.76, 0.235, 0.03, 0.05, 3), CANVAS, { y: 0.56, z: nose });
  k.add('toy', G.box(0.33, 0.165, 0.03, 0.02), RUBBER, { y: 0.56, z: nose + 0.004 });
  for (let i = 0; i < 4; i++) k.add('satin', G.box(0.33, 0.017, 0.016, 0.006), CANVAS, { y: 0.497 + i * 0.042, z: nose + 0.017 });
  for (const s of [-1, 1]) {
    const x = s * 0.27;
    k.add('metal', G.torus(0.077, 0.014, Math.PI * 2, 10, 30), '#e6e8f2', { x, y: 0.56, z: nose + 0.018 });
    k.addPainted('gloss', paintGradient(G.ball(0.074, 22, 16).scale(1, 1, 0.42), '#f6dda6', '#fffaf0', -0.06, 0.05), { x, y: 0.56, z: nose + 0.014 });
  }

  // The bumper with its winch, hooks and a plate with nothing on it anyone could read.
  k.add('satin', G.box(1.0, 0.1, 0.1, 0.035, 3), TRIM, { y: 0.375, z: 0.925 });
  k.add('metal', G.cyl(0.034, 0.034, 0.2, 16), PAL.alu, { y: 0.45, z: 0.93, rz: Math.PI / 2 });
  for (let i = 0; i < 6; i++) k.add('cloth', G.torus(0.036, 0.011, Math.PI * 2, 6, 16), '#f4e2bd', { x: -0.05 + i * 0.02, y: 0.45, z: 0.93, ry: Math.PI / 2 });
  for (const s of [-1, 1]) {
    k.add('satin', G.box(0.02, 0.1, 0.1, 0.008), TRIM, { x: s * 0.108, y: 0.45, z: 0.93 });
    k.add('satin', G.torus(0.03, 0.011, Math.PI * 1.45, 8, 16), PAL.honeyDeep, { x: s * 0.36, y: 0.37, z: 0.99, rz: Math.PI * 0.8 });
  }
  k.add('satin', G.box(0.24, 0.078, 0.012, 0.005), CANVAS, { y: 0.366, z: 0.978 });
  k.add('satin', G.box(0.224, 0.062, 0.012, 0.004), '#5a4c70', { y: 0.366, z: 0.98 });
  for (const [x, w] of [[-0.082, 0.024], [0, 0.082], [0.076, 0.036]]) k.add('satin', G.box(w, 0.014, 0.006), CANVAS, { x, y: 0.366, z: 0.985 });

  for (const s of [-1, 1]) {
    const x = s * (half + 0.001);
    // Doors, sills and side windows.
    for (const z of [0.205, -0.235]) k.add('satin', G.box(0.006, 0.38, 0.009), seam, { x, y: 0.555, z });
    k.add('satin', G.box(0.006, 0.009, 0.44), seam, { x, y: 0.365, z: -0.015 });
    k.add('satin', G.box(0.02, 0.024, 0.07, 0.008), TRIM, { x, y: 0.7, z: -0.16 });
    k.add('satin', G.cyl(0.02, 0.02, 0.5, 12), TRIM, { x: s * (half + 0.03), y: 0.285, z: 0.005, rx: Math.PI / 2 });
    const pane = (pts: [number, number][]) => {
      const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
      const g = section(shape, 0.008, 0.003);
      k.addPainted('gloss', paintGradient(g, '#7f8fd0', '#cfdcfa', 0.82, 1.08), { x: s * 0.4265 });
    };
    pane([[0.165, 0.815], [0.075, 1.065], [-0.245, 1.065], [-0.245, 0.815]]);
    pane([[-0.33, 0.835], [-0.33, 1.05], [-0.72, 1.045], [-0.735, 0.835]]);
    for (const z of [-0.285]) k.add('satin', G.box(0.008, 0.3, 0.012), seam, { x: s * 0.427, y: 0.94, z });
    for (let i = 0; i < 9; i++) k.add('satin', G.ball(0.008, 8, 6), PAL.honeyDeep, { x: s * 0.428, y: 0.792, z: -0.33 - i * 0.055 });
    // A mirror on its arm.
    k.add('satin', G.between(v3(s * 0.44, 0.83, 0.235), v3(s * 0.505, 0.875, 0.26), 0.009, 8), TRIM);
    k.add('satin', G.box(0.085, 0.1, 0.032, 0.015), paint, { x: s * 0.525, y: 0.905, z: 0.262 });
    // Mud thrown up behind the wheels and along the sill.
    for (const [z, y, r] of [[0.24, 0.35, 0.03], [0.17, 0.42, 0.017], [0.2, 0.47, 0.011], [0.1, 0.33, 0.016], [-0.84, 0.4, 0.024], [-0.83, 0.49, 0.013], [0.845, 0.44, 0.016], [-0.02, 0.325, 0.014], [0.14, 0.52, 0.008]]) k.add('toy', G.ball(r, 10, 8), MUD, { x, y, z, sx: 0.22, sz: 1.2 });
  }
  // A mountain on the door, the sticker of some climbing club.
  const peak = new THREE.Shape([[-0.085, 0], [-0.022, 0.092], [0.006, 0.05], [0.03, 0.078], [0.085, 0]].map(([z, y]) => new THREE.Vector2(z, y)));
  for (const s of [-1, 1]) k.add('satin', section(peak, 0.006, 0.002), CANVAS, { x: s * (half + 0.001), y: 0.5, z: -0.02 });

  // The snorkel up the pillar on the side the camera sees.
  k.add('satin', G.limb([v3(0.468, 0.69, 0.5), v3(0.5, 0.735, 0.42), v3(0.49, 0.8, 0.31), v3(0.462, 0.98, 0.215), v3(0.45, 1.16, 0.16)], 0.026, 0.024, 10, 20), TRIM);
  k.add('satin', G.box(0.072, 0.085, 0.085, 0.022), TRIM, { x: 0.45, y: 1.2, z: 0.165 });
  k.add('toy', G.box(0.05, 0.055, 0.01, 0.004), RUBBER, { x: 0.45, y: 1.202, z: 0.207 });

  // The roof rack, its lamps capped in yellow, and its load.
  const rack = 1.195;
  const [rx, r0, r1] = [0.35, -0.77, 0.03];
  for (const s of [-1, 1]) {
    for (const y of [rack, rack + 0.062]) k.add('satin', G.between(v3(s * rx, y, r0), v3(s * rx, y, r1), 0.013, 10), TRIM);
    for (const z of [r0, r0 / 2, r1]) k.add('satin', G.between(v3(s * rx, 1.13, z), v3(s * rx, rack + 0.062, z), 0.012, 8), TRIM);
  }
  for (const z of [r0, r1]) for (const y of [rack, rack + 0.062]) k.add('satin', G.between(v3(-rx - 0.01, y, z), v3(rx + 0.01, y, z), 0.013, 10), TRIM);
  for (let i = 1; i < 6; i++) k.add('satin', G.box(0.7, 0.012, 0.045, 0.004), TRIM, { y: rack, z: r0 + ((r1 - r0) * i) / 6 });
  for (const x of [-0.24, 0, 0.24]) {
    k.add('satin', G.cyl(0.054, 0.045, 0.05, 20), TRIM, { x, y: rack + 0.055, z: r1 + 0.04, rx: Math.PI / 2 });
    k.add('satin', G.cyl(0.056, 0.056, 0.014, 22), '#ffd67e', { x, y: rack + 0.055, z: r1 + 0.07, rx: Math.PI / 2 });
    k.add('satin', G.cyl(0.04, 0.04, 0.004, 20), '#ffe7ad', { x, y: rack + 0.055, z: r1 + 0.079, rx: Math.PI / 2 });
  }
  load(k, rack + 0.006);

  // A whip aerial with a pennant that catches the wind.
  const foot = v3(-0.42, 0.76, 0.3);
  const tip = v3(-0.47, 1.56, 0.12);
  k.add('satin', G.limb([foot, foot.clone().lerp(tip, 0.5).add(v3(0, 0.02, 0.03)), tip], 0.007, 0.004, 6, 12), TRIM);
  k.add('satin', G.cyl(0.014, 0.018, 0.03, 10), TRIM, { x: foot.x, y: foot.y + 0.012, z: foot.z });
  const pennant = new THREE.BufferGeometry();
  const flag: [along: number, up: number][] = [[0, 0.055], [0, -0.055], [0.11, 0.034], [0.11, -0.03], [0.23, 0]];
  pennant.setAttribute('position', new THREE.Float32BufferAttribute(flag.flatMap(([a, u]) => [tip.x + a * 0.8, tip.y - 0.065 + u, tip.z + a * 0.5]), 3));
  pennant.setAttribute('normal', new THREE.Float32BufferAttribute(flag.flatMap(() => [-0.4, 0.5, 0.75]), 3));
  pennant.setAttribute('uv', new THREE.Float32BufferAttribute(flag.flatMap(([a]) => [0, a * 0.16]), 2));
  pennant.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 4]);
  k.add('leaf', pennant, '#f9a8bf');
  return k.build();
}
