import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, Kit, finishMaterial, paint, paintGradient, paintSplit, xform, type Finish, type Motif } from '../geom';
import { PAL, blobShadow } from '../materials';

/**
 * Chibi characters: a shared body, a parametric animal head and an outfit. Parts are rounded
 * primitives merged per finish, grouped under pivots so they can be animated without a skeleton.
 * Sizes in metres; the root stands on the floor and faces +Z.
 */

export const BODY = {
  hipY: 0.22,
  torsoBase: 0.2,
  torsoTop: 0.67,
  shoulderY: 0.58,
  neckY: 0.66,
  headR: 0.34,
  headY: 0.27,
};

// ---------------------------------------------------------------------------
// Placing parts on the head surface
// ---------------------------------------------------------------------------

const Z = new THREE.Vector3(0, 0, 1);

/** An ellipsoid surface that parts can be stuck onto by azimuth and elevation. */
class Surface {
  constructor(
    readonly r: number,
    readonly sx: number,
    readonly sy: number,
    readonly sz: number,
    readonly center = new THREE.Vector3(),
  ) {}

  point(az: number, el: number): THREE.Vector3 {
    return new THREE.Vector3(
      Math.sin(az) * Math.cos(el) * this.r * this.sx,
      Math.sin(el) * this.r * this.sy,
      Math.cos(az) * Math.cos(el) * this.r * this.sz,
    ).add(this.center);
  }

  normal(az: number, el: number): THREE.Vector3 {
    const p = this.point(az, el).sub(this.center);
    return new THREE.Vector3(p.x / (this.sx * this.sx), p.y / (this.sy * this.sy), p.z / (this.sz * this.sz)).normalize();
  }

  /** Move `g` onto the surface with its +Z axis along the normal, `lift` metres out, turned by `spin`. */
  on(g: THREE.BufferGeometry, az: number, el: number, lift = 0, spin = 0): THREE.BufferGeometry {
    const n = this.normal(az, el);
    const q = new THREE.Quaternion().setFromUnitVectors(Z, n);
    if (spin) q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, spin));
    g.applyQuaternion(q);
    const p = this.point(az, el).addScaledVector(n, lift);
    g.translate(p.x, p.y, p.z);
    return g;
  }
}

// ---------------------------------------------------------------------------
// Head kit
// ---------------------------------------------------------------------------

export interface EarSpec {
  type: 'round' | 'long' | 'pointy' | 'floppy';
  color?: string;
  inner?: string;
  size?: number;
  az?: number;
  el?: number;
}

export interface HeadSpec {
  fur: string;
  shape?: [number, number, number];
  ears?: EarSpec;
  muzzle?: { color: string; size?: [number, number, number]; el?: number };
  nose?: string;
  beak?: string;
  /** Wide flat bill (ducks). */
  bill?: string;
  /** Fine whiskers fanning out from the sides of the muzzle (cats). */
  whiskers?: string;
  /** A cap of woolly curls over the top of the head (sheep). */
  wool?: string;
  /** A little tuft of feathers or hair on top. */
  tuft?: string;
  /** One soft lock of hair swept down over the brow (goats). */
  forelock?: string;
  /** Two small horns curving up, out and back from the brow (goats). */
  horns?: string;
  /** A little pointed beard under the chin (goats). */
  beard?: string;
  /** A coloured face mask over the front of the head (penguins). */
  mask?: string;
  /** Dark patches around the eyes (pandas). */
  eyePatch?: string;
  eyeColor?: string;
  cheeks?: string | null;
}

export const SPECIES: Record<string, HeadSpec> = {
  rabbit: {
    fur: '#fdfaf5',
    shape: [1, 0.93, 0.95],
    ears: { type: 'long', inner: '#f6c3cf' },
    muzzle: { color: '#ffffff', size: [0.12, 0.085, 0.09], el: -0.32 },
    nose: '#ef9aae',
  },
  bear: {
    fur: '#cfa07a',
    ears: { type: 'round', inner: '#ecccab' },
    muzzle: { color: '#f4e2cb', el: -0.3 },
    nose: '#6b4f4f',
  },
  penguin: {
    fur: '#6f81a8',
    shape: [1, 0.95, 0.95],
    mask: '#fdf9f2',
    beak: '#f7b26f',
  },
  duck: {
    fur: '#fbe39a',
    shape: [1, 0.94, 0.95],
    bill: '#f6ad6a',
    tuft: '#fbe39a',
  },
  panda: {
    fur: '#fdfaf5',
    ears: { type: 'round', color: '#5f566e', inner: '#5f566e' },
    muzzle: { color: '#ffffff', size: [0.13, 0.09, 0.1], el: -0.32 },
    nose: '#5f566e',
    eyePatch: '#5f566e',
  },
  // A grey kampung cat, a kancil (the mouse-deer of Javanese folk tales) and a sheep.
  cat: {
    fur: '#cdc8da',
    shape: [1.03, 0.92, 0.95],
    ears: { type: 'pointy', color: '#bdb8cd', size: 0.85 },
    muzzle: { color: '#fdfbf7', size: [0.12, 0.075, 0.09], el: -0.3 },
    nose: '#ef9aae',
    whiskers: '#8a8299',
  },
  kancil: {
    fur: '#dcab80',
    shape: [0.98, 0.94, 0.98],
    ears: { type: 'pointy', color: '#cc966c', size: 1.15 },
    muzzle: { color: '#f6e3cc', size: [0.11, 0.08, 0.13], el: -0.3 },
    nose: '#5f4a55',
  },
  sheep: {
    fur: '#f7f0e6',
    shape: [1.04, 0.92, 0.96],
    ears: { type: 'floppy', color: '#e6d6c6', size: 0.7 },
    muzzle: { color: '#ecd6cf', size: [0.12, 0.085, 0.1], el: -0.3 },
    nose: '#b88f96',
    wool: '#fffaf3',
  },
  // The rest of the guests, from the same kit. Horns, trunks, tusks and coat patterns come later;
  // until then each one is told apart by its colour, ears and snout.
  buffalo: {
    fur: '#a3949c',
    ears: { type: 'floppy', color: '#8f8088', size: 0.8 },
    muzzle: { color: '#d2c3c8', size: [0.16, 0.1, 0.11], el: -0.3 },
    nose: '#5f4a55',
  },
  chick: { fur: '#fbe7a1', shape: [1, 0.95, 0.96], beak: '#f6ad6a', tuft: '#fbe7a1' },
  chicken: { fur: '#fdf9f2', beak: '#f6ad6a', tuft: '#ef9a9a', cheeks: '#f597ad' },
  cow: {
    fur: '#fbf6ee',
    ears: { type: 'floppy', color: '#e9d9cf', size: 0.8 },
    muzzle: { color: '#f6c3cf', size: [0.15, 0.1, 0.11], el: -0.3 },
    nose: '#c98f9a',
  },
  crocodile: {
    fur: '#a3d1a6',
    shape: [1.02, 0.9, 0.96],
    muzzle: { color: '#c0e2bd', size: [0.16, 0.08, 0.15], el: -0.24 },
    nose: '#6ca47f',
    cheeks: null,
  },
  elephant: {
    fur: '#bcb6d2',
    ears: { type: 'round', color: '#aaa3c6', inner: '#e8ccd8', size: 1.6 },
    muzzle: { color: '#c8c3dc', size: [0.09, 0.12, 0.14], el: -0.24 },
  },
  frog: { fur: '#abd99f', shape: [1.08, 0.86, 0.95], cheeks: '#f597ad' },
  giraffe: {
    fur: '#f6d79a',
    ears: { type: 'pointy', color: '#ecc883', size: 0.8 },
    muzzle: { color: '#fbe9c4', el: -0.3 },
    nose: '#9a7663',
    tuft: '#c9a06a',
  },
  goat: {
    fur: '#f3ebe0',
    ears: { type: 'floppy', color: '#e4d6c6', size: 0.75 },
    muzzle: { color: '#fffaf3', size: [0.12, 0.09, 0.1], el: -0.32 },
    nose: '#c9a184',
    forelock: '#e4d6c6',
    horns: '#cbb092',
    beard: '#e4d6c6',
  },
  gorilla: {
    fur: '#7a7090',
    ears: { type: 'round', color: '#6a6080', inner: '#a59ab8', size: 0.7 },
    muzzle: { color: '#aea4c0', size: [0.15, 0.1, 0.1], el: -0.3 },
    nose: '#4a3b5c',
  },
  hippo: {
    fur: '#c9bbe9',
    shape: [1.06, 0.9, 0.95],
    ears: { type: 'round', color: '#b8a9dc', inner: '#f3b4c1', size: 0.55 },
    muzzle: { color: '#dcd2f2', size: [0.17, 0.1, 0.12], el: -0.3 },
    nose: '#9d8bc0',
  },
  horse: {
    fur: '#dcb893',
    ears: { type: 'pointy', color: '#c9a07a', size: 0.85 },
    muzzle: { color: '#eed4b8', size: [0.13, 0.1, 0.14], el: -0.3 },
    nose: '#7a6058',
    tuft: '#9a7663',
  },
  monkey: {
    fur: '#c9a181',
    ears: { type: 'round', color: '#c9a181', inner: '#f2d4bc', size: 0.85 },
    muzzle: { color: '#f2d4bc', size: [0.15, 0.1, 0.1], el: -0.2 },
    nose: '#9a7663',
  },
  moose: {
    fur: '#ad8b78',
    ears: { type: 'floppy', color: '#997765', size: 0.8 },
    muzzle: { color: '#cfab8f', size: [0.14, 0.1, 0.14], el: -0.3 },
    nose: '#6b4f4f',
  },
  narwhal: { fur: '#a9b9e4', shape: [1.02, 0.9, 1], cheeks: '#f6b6ab' },
  owl: {
    fur: '#cfa98b',
    ears: { type: 'pointy', color: '#b08d76', size: 0.7 },
    eyePatch: '#f6ead6',
    beak: '#f2c46d',
  },
  parrot: { fur: '#a3d394', beak: '#f2c46d', tuft: '#ec8c80', cheeks: '#f6b6ab' },
  rhino: {
    fur: '#b8b4c8',
    ears: { type: 'pointy', color: '#a6a2b8', size: 0.6 },
    muzzle: { color: '#cac6d8', size: [0.14, 0.1, 0.14], el: -0.3 },
    nose: '#8d88a3',
  },
  sloth: {
    fur: '#d6c3aa',
    eyePatch: '#a3826b',
    muzzle: { color: '#f3e6d2', size: [0.12, 0.08, 0.08], el: -0.25 },
    nose: '#6b4f4f',
  },
  snake: { fur: '#bce0a8', shape: [0.96, 0.92, 1], cheeks: '#f597ad' },
  walrus: {
    fur: '#cda48e',
    muzzle: { color: '#ebd1bd', size: [0.17, 0.1, 0.1], el: -0.28 },
    nose: '#7a6058',
  },
  whale: { fur: '#9aacdc', shape: [1.08, 0.9, 1], mask: '#e8eefb', cheeks: '#f6b6ab' },
  zebra: {
    fur: '#fbf8f2',
    ears: { type: 'pointy', color: '#6a6080', inner: '#fbf8f2', size: 0.85 },
    muzzle: { color: '#6a6080', size: [0.13, 0.1, 0.14], el: -0.3 },
    tuft: '#6a6080',
  },
};

/** Eye dome half-width, half-height and bulge, in metres. */
const EYE = { w: 0.066, h: 0.08, d: 0.022 };
const IRIS_TOP = '#2c2339';
const IRIS_BOTTOM = '#5a4874';

function eyeDome(): THREE.BufferGeometry {
  const g = G.ball(1, 28, 20);
  g.scale(EYE.w, EYE.h, EYE.d);
  // A little lighter toward the bottom, as if light passes through the iris.
  return paintGradient(g, IRIS_BOTTOM, IRIS_TOP, -EYE.h * 0.95, EYE.h * 0.15);
}

/**
 * A flat catch-light lying on the eye dome at (u, v), as fractions of the dome's half-size.
 * Built in the eye's own space (+Z out of the face) and placed with the same transform as the dome.
 */
function catchLight(u: number, v: number, r: number): THREE.BufferGeometry {
  const x = u * EYE.w;
  const y = v * EYE.h;
  const z = EYE.d * Math.sqrt(Math.max(0, 1 - u * u - v * v));
  const n = new THREE.Vector3(x / EYE.w ** 2, y / EYE.h ** 2, z / EYE.d ** 2).normalize();
  const g = G.ball(1, 28, 12);
  g.scale(r, r * 1.12, 0.0012);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, n));
  g.translate(x + n.x * 0.0015, y + n.y * 0.0015, z + n.z * 0.0015);
  return g;
}

/**
 * Eyes in the cast's style for a prop with a face, such as the tip box's clay rooster: on each side
 * of a round head of radius `r` centred at `c`, a dome `s` times a character's with its two
 * catch-lights.
 */
export function propEyes(kit: Kit, c: THREE.Vector3, r: number, s: number, az = 0.42, el = 0.1) {
  const head = new Surface(r, 1, 1, 1, c);
  for (const side of [-1, 1]) {
    const on = (g: THREE.BufferGeometry) => head.on(xform(g, { s }), side * az, el, -EYE.d * s * 0.3);
    kit.addPainted('eye', on(eyeDome()));
    kit.add('glow', on(catchLight(-0.36, 0.4, 0.023)), '#ffffff', undefined, 0.92);
    kit.add('glow', on(catchLight(0.38, -0.44, 0.0095)), '#ffffff', undefined, 0.92);
  }
}

/** A point on a muzzle-shaped ellipsoid in its own space, with a geometry turned to sit flat on it. */
function onEllipsoid(g: THREE.BufferGeometry, a: number, b: number, c: number, u: number, v: number, lift = 0.0015) {
  const x = u * a;
  const y = v * b;
  const z = c * Math.sqrt(Math.max(0, 1 - u * u - v * v));
  const n = new THREE.Vector3(x / a ** 2, y / b ** 2, z / c ** 2).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, n));
  g.translate(x + n.x * lift, y + n.y * lift, z + n.z * lift);
  return g;
}

/** A small "w" mouth: two smiling arcs meeting under the nose, in local space facing +Z. */
function mouthGeometry(width: number): THREE.BufferGeometry[] {
  const r = width / 4;
  return [-1, 1].map((s) => xform(G.torus(r, 0.0055, Math.PI, 6, 16), { rz: Math.PI, x: s * r, y: r * 0.35 }));
}

/**
 * Give the head a face mask in a second colour, drawn per pixel by the `furMask` finish, and swell
 * the masked area out a little so the face reads as its own plane. The mask is an ellipse in
 * azimuth and elevation around the front of the face.
 */
function maskHead(g: THREE.BufferGeometry, fur: string, mask: string, bulge: number) {
  paint(g, fur);
  const m = new THREE.Color(mask);
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const dist = new Float32Array(pos.count);
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const az = Math.atan2(x, z);
    const el = Math.atan2(y, Math.hypot(x, z));
    const d = Math.hypot(az / 0.98, (el + 0.18) / 0.66);
    dist[i] = d - 0.94;
    col.set([m.r, m.g, m.b], i * 3);
    const w = 1 - THREE.MathUtils.smoothstep(d, 0.8, 1.05);
    const lift = bulge * w * w;
    pos.setXYZ(i, x + nrm.getX(i) * lift, y + nrm.getY(i) * lift, z + nrm.getZ(i) * lift);
  }
  g.setAttribute('aMaskD', new THREE.BufferAttribute(dist, 1));
  g.setAttribute('aMaskColor', new THREE.BufferAttribute(col, 3));
  // The swell is gentle, so the sphere's own normals still shade it correctly and leave no seam.
  return g;
}

/** How far a painted mask swells the face, in metres. */
const MASK_BULGE = 0.014;

const MOUTH = '#7a5566';

/** A tube along `pts` that narrows from radius `r0` at the start to `r1` at the end, open at both. */
export function taperedTube(pts: THREE.Vector3[], r0: number, r1: number, seg = 14, radial = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const c = curve.getPointAt(i / seg);
    const r = r0 + (r1 - r0) * (i / seg);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}

/**
 * Kits for a figure's eyes, kept apart from its head so the figure can close them: open, asleep
 * (lids curved down) and happy (curved up).
 */
export interface PetEyes {
  open: Kit;
  asleep: Kit;
  happy: Kit;
}

function buildHead(kit: Kit, spec: HeadSpec, R: number, eyes?: PetEyes) {
  const [sx, sy, sz] = spec.shape ?? [1, 0.9, 0.94];
  const head = new Surface(R, sx, sy, sz);
  const skull = xform(G.ball(R, 56, 40), { sx, sy, sz });
  if (spec.mask) kit.addPainted('furMask', maskHead(skull, spec.fur, spec.mask, MASK_BULGE));
  else kit.add('fur', skull, spec.fur);
  // Features sit on the head; a painted mask swells the face, so they sit that much further out.
  const face = head;
  const faceLift = spec.mask ? MASK_BULGE : 0;

  // Ears.
  const ears = spec.ears;
  if (ears) {
    const col = ears.color ?? spec.fur;
    for (const s of [-1, 1]) {
      if (ears.type === 'round') {
        const e = (ears.size ?? 1) * R * 0.34;
        const az = s * (ears.az ?? 0.68);
        const el = ears.el ?? 0.66;
        // Round ears face forward like a toy's, sunk a little into the head.
        const p = head.point(az, el).addScaledVector(head.normal(az, el), -e * 0.25);
        kit.add('fur', G.ball(e, 20, 14), col, { x: p.x, y: p.y, z: p.z, sz: 0.6 });
        if (ears.inner) kit.add('fur', G.ball(e * 0.6, 16, 12), ears.inner, { x: p.x, y: p.y - e * 0.05, z: p.z + e * 0.3, sz: 0.35 });
      } else if (ears.type === 'long') {
        const len = R * 1.0;
        const r = R * 0.2;
        const base = head.point(s * 0.3, 0.78);
        const tilt = s * 0.2;
        const ear = xform(G.capsule(r, len, 14), { y: len / 2 + r * 0.4, sz: 0.6 });
        xform(ear, { rz: -tilt, rx: -0.12 });
        ear.translate(base.x, base.y - r * 0.3, base.z);
        kit.add('fur', ear, col);
        if (ears.inner) {
          const inner = xform(G.capsule(r * 0.55, len * 0.8, 12), { y: len / 2 + r * 0.5, sz: 0.35, z: r * 0.38 });
          xform(inner, { rz: -tilt, rx: -0.12 });
          inner.translate(base.x, base.y - r * 0.3, base.z);
          kit.add('fur', inner, ears.inner);
        }
      } else if (ears.type === 'floppy') {
        // Hangs from the top of the head down its side, flat against it, tips flaring out.
        const len = R * 0.8;
        const r = R * 0.21;
        const base = head.point(s * 0.95, 0.66);
        const ear = xform(G.capsule(r, len, 14), { y: -len / 2 + r * 0.2, sx: 0.42 });
        xform(ear, { rz: s * 0.28, rx: 0.12 });
        xform(ear, { ry: -s * 0.55 });
        ear.translate(base.x + s * 0.015, base.y, base.z);
        kit.add('fur', ear, col);
      } else {
        const e = (ears.size ?? 1) * R * 0.3;
        const cone = xform(G.cone(e, e * 2.1, 16), { y: e * 0.8, sz: 0.6 });
        kit.add('fur', head.on(xform(cone, { rx: Math.PI / 2 }), s * 0.6, 0.72, -e * 0.3), col);
      }
    }
  }

  // Eyes, set a little apart and low for a younger look. Each is a low dark dome with two painted
  // catch-lights, a big one up and to the viewer's left and a small one down and right, on the same
  // side of both eyes as a single light would put them.
  const eyeAz = 0.37;
  const eyeEl = spec.mask ? 0.12 : 0.06;
  for (const s of [-1, 1]) {
    const az = s * eyeAz;
    let lift = -EYE.d * 0.3 + faceLift;
    if (spec.eyePatch) {
      kit.add('fur', face.on(xform(G.ball(0.1, 20, 14), { sx: 0.82, sz: 0.26 }), az * 1.08, eyeEl - 0.03, -0.004, s * 0.55), spec.eyePatch);
      lift = 0.008;
    }
    const open = eyes?.open ?? kit;
    open.addPainted('eye', face.on(eyeDome(), az, eyeEl, lift));
    open.add('glow', face.on(catchLight(-0.36, 0.4, 0.023), az, eyeEl, lift), '#ffffff', undefined, 0.92);
    open.add('glow', face.on(catchLight(0.38, -0.44, 0.0095), az, eyeEl, lift), '#ffffff', undefined, 0.92);
    if (eyes) {
      // Shut, each eye is a thick arc across where it was, its middle on the eye's.
      const r = EYE.w * 0.85;
      eyes.asleep.add('satin', face.on(xform(G.torus(r, 0.014, Math.PI, 6, 18), { rz: Math.PI, y: r * 0.5 }), az, eyeEl, 0.004), IRIS_TOP);
      eyes.happy.add('satin', face.on(xform(G.torus(r, 0.014, Math.PI, 6, 18), { y: -r * 0.5 }), az, eyeEl, 0.004), IRIS_TOP);
    }
    if (spec.cheeks !== null) {
      kit.add('fur', face.on(xform(G.ball(0.06, 16, 10), { sy: 0.62, sz: 0.2 }), s * 0.66, -0.2, -0.002 + faceLift), spec.cheeks ?? '#f7a9ba');
    }
  }

  // Muzzle and nose.
  if (spec.muzzle) {
    const [mx, my, mz] = spec.muzzle.size ?? [0.16, 0.115, 0.12];
    const el = spec.muzzle.el ?? -0.3;
    const lift = -mz * 0.45;
    kit.add('fur', face.on(xform(G.ball(1, 24, 16), { sx: mx, sy: my, sz: mz }), 0, el, lift), spec.muzzle.color);
    if (spec.nose) {
      kit.add('satin', face.on(onEllipsoid(xform(G.ball(1, 16, 12), { sx: 0.05, sy: 0.034, sz: 0.03 }), mx, my, mz, 0, 0.42, 0.012), 0, el, lift), spec.nose);
    }
    // Nose, a short line down from it, and a "w" mouth underneath.
    const mw = Math.min(0.075, mx * 0.5);
    for (const arc of mouthGeometry(mw)) {
      kit.add('satin', face.on(onEllipsoid(arc, mx, my, mz, 0, -0.3), 0, el, lift), MOUTH);
    }
    const top = 0.42 - (0.034 / my) * 0.9;
    const bottom = -0.3 + ((mw / 4) * 0.35) / my;
    const len = Math.max(0.004, (top - bottom) * my);
    kit.add('satin', face.on(onEllipsoid(G.capsule(0.005, len, 6), mx, my, mz, 0, (top + bottom) / 2), 0, el, lift), MOUTH);
  } else if (spec.nose) {
    kit.add('satin', face.on(xform(G.ball(1, 16, 12), { sx: 0.05, sy: 0.035, sz: 0.03 }), 0, -0.12, 0), spec.nose);
  }
  if (spec.whiskers) {
    // Three to a side, fanned a little, starting at the edge of the muzzle.
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const w = xform(G.capsule(0.0032, 0.1, 4), { rz: Math.PI / 2 + s * (k - 1) * 0.22 });
        kit.add('satin', face.on(w, s * 0.5, -0.27 + (k - 1) * 0.045, 0.012), spec.whiskers);
      }
    }
  }
  if (spec.wool) {
    // Curls round the crown and down the back, leaving the face and ears clear.
    const curls: [number, number, number][] = [
      [0, 1.18, 0.085], [-0.55, 0.92, 0.075], [0.55, 0.92, 0.075], [-1.1, 0.72, 0.07], [1.1, 0.72, 0.07],
      [-0.25, 0.68, 0.068], [0.25, 0.68, 0.068], [Math.PI, 0.9, 0.085], [Math.PI - 0.8, 0.7, 0.075], [Math.PI + 0.8, 0.7, 0.075],
      [-1.75, 0.45, 0.07], [1.75, 0.45, 0.07],
    ];
    for (const [az, el, r] of curls) kit.add('fur', head.on(G.ball(r, 14, 10), az, el, -r * 0.35), spec.wool);
  }
  if (spec.bill) {
    kit.add('satin', face.on(xform(G.ball(1, 24, 16), { sx: 0.15, sy: 0.05, sz: 0.11 }), 0, -0.2, 0.035), spec.bill);
    kit.add('satin', face.on(xform(G.ball(1, 20, 12), { sx: 0.12, sy: 0.035, sz: 0.08 }), 0, -0.28, 0.02), '#ec9a5e');
  }
  if (spec.tuft) {
    for (const [x, rz] of [[-0.04, 0.4], [0, 0], [0.04, -0.4]] as const) {
      kit.add('fur', xform(G.capsule(0.025, 0.08, 8), { rz }), spec.tuft, { x, y: R * (spec.shape?.[1] ?? 0.9) + 0.03, z: 0.02 });
    }
  }
  if (spec.forelock) {
    // Two soft lumps lying flat on the brow, the lock falling toward one eye.
    for (const [az, el, r] of [[0.03, 0.76, 0.055], [-0.1, 0.64, 0.04]] as const) {
      kit.add('fur', head.on(xform(G.ball(r, 16, 12), { sx: 1.3, sz: 0.45 }), az, el, -r * 0.15, -0.6), spec.forelock);
    }
  }
  if (spec.horns) {
    // Short and blunt, from the top of the brow up, out and back, clear of the ears.
    for (const s of [-1, 1]) {
      const base = head.point(s * 0.42, 0.72).addScaledVector(head.normal(s * 0.42, 0.72), -0.012);
      const path = [base, base.clone().add(new THREE.Vector3(s * 0.014, 0.05, -0.008)), base.clone().add(new THREE.Vector3(s * 0.045, 0.085, -0.05)), base.clone().add(new THREE.Vector3(s * 0.08, 0.088, -0.1))];
      kit.add('satin', taperedTube(path, 0.03, 0.013), spec.horns);
      kit.add('satin', G.ball(0.013, 10, 8), spec.horns, { x: path[3].x, y: path[3].y, z: path[3].z });
    }
  }
  if (spec.beard) {
    // Below the muzzle, pointing down and a little forward, so it shows under the chin from above.
    kit.add('fur', xform(G.ball(1, 14, 10), { sx: 0.036, sy: 0.06, sz: 0.028, rx: -0.35 }), spec.beard, { y: -R * 0.6, z: R * 0.78 });
  }
  if (spec.beak) {
    const beak = xform(G.ball(1, 20, 14), { sx: 0.075, sy: 0.05, sz: 0.11 });
    kit.add('satin', face.on(beak, 0, -0.1, 0.02 + faceLift), spec.beak);
  }
  return head;
}

/** The surface of a head built by `petHead`, to stick more parts on. */
export type HeadSurface = Pick<Surface, 'on' | 'point' | 'normal'>;

/**
 * A head in the cast's style for a figure that isn't a character, such as the stall cat: built
 * into `kit` at a character's size, centred on the origin and facing +Z, with its eyes in `eyes`.
 */
export function petHead(kit: Kit, spec: HeadSpec, eyes: PetEyes): HeadSurface {
  return buildHead(kit, spec, BODY.headR, eyes);
}

// ---------------------------------------------------------------------------
// Outfits and accessories
// ---------------------------------------------------------------------------

export interface OutfitSpec {
  top: string;
  /** Colour below `split` on the torso (overalls, apron skirt, dress). */
  bottom?: string;
  split?: number;
  legs?: string;
  shoes?: string;
  extra?: 'overalls' | 'hoodie' | 'apron' | 'chef' | 'scarf' | 'cardigan' | 'towel' | 'collar';
  trim?: string;
  /** Horizontal stripes in this colour across the top. */
  stripes?: string;
  /** A Javanese textile on the shirt and sleeves: lurik stripes or a batik motif. */
  motif?: { kind: Motif; color: string; period: number };
}

/**
 * Outfits in the pastel palette. Rabbit keeps the one strong coral so the player is the first
 * thing the eye finds; guests wear soft, varied colours that never match the furniture. The
 * vendor wears a lurik shirt with a towel over the shoulder, and some guests wear batik, the way
 * an evening crowd at a Yogyakarta angkringan dresses.
 */
export const OUTFITS: Record<string, OutfitSpec> = {
  hero: { top: PAL.coral, legs: '#6a6280', shoes: PAL.charcoal, extra: 'apron', trim: PAL.cream },
  cook: { top: '#8d9bcd', motif: { kind: 'lurik', color: '#f1e6d2', period: 0.065 }, legs: '#6a6280', shoes: PAL.charcoal, extra: 'towel', trim: PAL.coral },
  batik: { top: '#a7b5e0', motif: { kind: 'kawung', color: '#f6efe2', period: 0.09 }, legs: '#6f6888', shoes: '#a88a78', extra: 'collar', trim: '#f6efe2' },
  batikSogan: { top: '#c9a385', motif: { kind: 'ceplok', color: '#f6ead6', period: 0.07 }, legs: '#6f6888', shoes: PAL.charcoal, extra: 'collar', trim: '#f6ead6' },
  overalls: { top: PAL.butter, bottom: PAL.periwinkle, split: 0.42, legs: PAL.periwinkle, shoes: '#a88a78', extra: 'overalls', trim: PAL.honeyDeep },
  hoodie: { top: PAL.sage, legs: '#7a7392', shoes: PAL.charcoal, extra: 'hoodie', trim: PAL.cream },
  stripes: { top: '#f8f2e8', stripes: '#9daee0', legs: '#7a7392', shoes: '#a88a78' },
  scarf: { top: PAL.peach, legs: '#7d6f92', shoes: PAL.charcoal, extra: 'scarf', trim: PAL.butter },
  cardigan: { top: PAL.lilac, legs: '#6f6888', shoes: '#a88a78', extra: 'cardigan', trim: PAL.cream },
};

/** Paint a torso with horizontal stripes. */
function striped(g: THREE.BufferGeometry, base: string, stripe: string) {
  const a = new THREE.Color(base);
  const b = new THREE.Color(stripe);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = Math.floor(pos.getY(i) / 0.055) % 2 ? b : a;
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const TORSO: [number, number][] = [
  [0.0, 0.0], [0.17, 0.0], [0.2, 0.04], [0.215, 0.12], [0.21, 0.24], [0.19, 0.34], [0.15, 0.42], [0.1, 0.46], [0.0, 0.48],
];

// ---------------------------------------------------------------------------
// The rig
// ---------------------------------------------------------------------------

export type Pose = 'stand' | 'walk' | 'sit';

/** The arm's length from the shoulder pivot to the centre of the hand. */
const ARM = 0.21;
/** Radius of the ball hands: a carried plate rests this far above a hand's centre. */
const HAND_R = 0.068;
/** A carried plate sits this far ahead of the hands, so the short arms hold it clear of the belly. */
const HOLD_AHEAD = 0.07;
const tmpHand = new THREE.Vector3();

export interface CharacterSpec {
  species: string;
  outfit: OutfitSpec;
  hat?: 'chef' | 'headband' | 'blangkon';
  /**
   * Bare feet in sandals instead of shoes: flip-flops with a sage sole, or the bouncy pair with a
   * thick butter sole.
   */
  feet?: 'sandals' | 'bouncy';
}

export class Character {
  readonly root = new THREE.Group();
  // The pivots are the bones of one skinned mesh per finish, so a character costs a handful of
  // draw calls however many parts it's made of, and still animates part by part.
  readonly body = new THREE.Bone();
  readonly head = new THREE.Bone();
  readonly armL = new THREE.Bone();
  readonly armR = new THREE.Bone();
  readonly legL = new THREE.Bone();
  readonly legR = new THREE.Bone();
  readonly shadow: THREE.Mesh;
  pose: Pose = 'stand';
  /**
   * How far the arms are raised toward something in front, 0 to 1: taking a plate off the counter
   * or setting one down on a table.
   */
  reach = 0;
  /** A seated guest nodding over their food. */
  eating = false;
  /** Waving the tool in the right hand (see `grip`), the way a satay seller fans the charcoal. */
  fanning = false;
  /** How hard the fan goes: 1 over a busy grill, less to keep the coals alive between dishes. */
  fanRate = 1;
  /** Playing a guitar hung across the body, its neck out to the character's left (+X). */
  strumming = false;
  /** How fast the legs go round: 1 for a stroll, more for someone hurrying between tables. */
  cadence = 1;
  /** How high each step lifts the body: the bouncy sandals put a spring in it. */
  private readonly hop: number;
  /** Seconds offset so a crowd doesn't breathe in sync. */
  private readonly phase = Math.random() * 10;
  private walkT = 0;
  private fanT = 0;
  private held: THREE.Object3D[] = [];
  private tool?: THREE.Object3D;

  constructor(spec: CharacterSpec) {
    /** Each part's kit, the bone it hangs from, and where it sits on that bone. */
    const parts: [Kit, THREE.Bone, THREE.Matrix4 | null][] = [];
    const head = SPECIES[spec.species] ?? SPECIES.bear;
    const o = spec.outfit;
    const furHand = head.fur;
    this.hop = spec.feet === 'bouncy' ? 0.075 : 0.045;

    // Legs and shoes, pivoting at the hip.
    for (const [leg, s] of [[this.legL, -1], [this.legR, 1]] as const) {
      const k = new Kit();
      k.add('fabric', G.capsule(0.072, 0.1, 12), o.legs ?? PAL.charcoal, { y: -0.11 });
      if (spec.feet) {
        // A foot in the fur's colour on a flat sole, a Y strap between the toes.
        const thick = spec.feet === 'bouncy' ? 0.04 : 0.022;
        const sole = spec.feet === 'bouncy' ? PAL.butter : PAL.sage;
        const strap = spec.feet === 'bouncy' ? PAL.coral : PAL.periwinkle;
        k.add('satin', G.box(0.15, thick, 0.22, thick / 2), sole, { y: -0.245 + thick / 2, z: 0.035 });
        k.add('fur', G.ball(1, 16, 12), furHand, { sx: 0.07, sy: 0.045, sz: 0.1, y: -0.215 + thick, z: 0.035 });
        for (const sx of [-1, 1]) k.add('satin', G.between(new THREE.Vector3(0, -0.2 + thick, 0.1), new THREE.Vector3(sx * 0.065, -0.235 + thick, 0.0), 0.009, 6), strap);
      } else {
        k.add('satin', G.ball(1, 16, 12), o.shoes ?? PAL.ink, { sx: 0.085, sy: 0.06, sz: 0.12, y: -0.2, z: 0.03 });
      }
      parts.push([k, leg, null]);
      leg.position.set(s * 0.1, BODY.hipY, 0);
    }

    // Torso and outfit details.
    const t = new Kit();
    // Enough rings that stripes and two-tone splits land on vertex rows.
    const torso = G.lathe(TORSO.flatMap(([r, y], i) => {
      if (i === TORSO.length - 1) return [[r, y]] as [number, number][];
      const [r2, y2] = TORSO[i + 1];
      return [0, 0.25, 0.5, 0.75].map((f) => [r + (r2 - r) * f, y + (y2 - y) * f] as [number, number]);
    }), 32);
    if (o.motif) {
      t.addMotif(torso, o.top, o.motif.color, o.motif.kind, o.motif.period, { y: BODY.torsoBase });
    } else if (o.stripes) {
      striped(torso, o.top, o.stripes);
      t.addPainted('fabric', torso, { y: BODY.torsoBase });
    } else if (o.bottom) {
      paintSplit(torso, o.top, o.bottom, o.split ?? 0.3);
      t.addPainted('fabric', torso, { y: BODY.torsoBase });
    } else {
      t.add('fabric', torso, o.top, { y: BODY.torsoBase });
    }
    const front = (y: number) => 0.205 - Math.abs(y - 0.2) * 0.25;
    switch (o.extra) {
      case 'overalls':
        t.add('fabric', G.box(0.22, 0.16, 0.04, 0.02), o.bottom ?? PAL.periwinkle, { y: BODY.torsoBase + 0.42, z: 0.16, rx: -0.25 });
        for (const s of [-1, 1]) {
          t.add('fabric', G.box(0.05, 0.24, 0.03, 0.012), o.bottom ?? PAL.periwinkle, { x: s * 0.1, y: BODY.torsoBase + 0.5, z: 0.08, rx: -0.5 });
          t.add('satin', G.ball(0.022, 10, 8), o.trim ?? PAL.honey, { x: s * 0.085, y: BODY.torsoBase + 0.47, z: 0.18 });
        }
        t.add('fabric', G.box(0.1, 0.07, 0.02, 0.01), o.bottom ?? PAL.periwinkle, { y: BODY.torsoBase + 0.24, z: front(0.24) + 0.01 });
        break;
      case 'hoodie':
        t.add('fabric', G.torus(0.13, 0.055, Math.PI * 2, 10, 28), o.top, { y: BODY.torsoBase + 0.45, z: -0.05, rx: Math.PI / 2 + 0.3 });
        for (const s of [-1, 1]) t.add('fabric', G.capsule(0.009, 0.12, 6), o.trim ?? PAL.cream, { x: s * 0.04, y: BODY.torsoBase + 0.36, z: 0.175 });
        t.add('fabric', G.box(0.2, 0.08, 0.03, 0.015), PAL.sageDark, { y: BODY.torsoBase + 0.16, z: front(0.16) + 0.005 });
        break;
      case 'cardigan':
        // Open front over a cream top, with a row of buttons.
        t.add('fabric', G.box(0.07, 0.36, 0.03, 0.012), o.trim ?? PAL.cream, { y: BODY.torsoBase + 0.25, z: front(0.25) - 0.004 });
        for (let i = 0; i < 3; i++) t.add('satin', G.ball(0.016, 10, 8), PAL.honeyDeep, { x: 0.05, y: BODY.torsoBase + 0.14 + i * 0.09, z: front(0.14 + i * 0.09) + 0.006 });
        break;
      case 'apron':
        t.add('fabric', xform(G.ball(1, 24, 16), { sx: 0.17, sy: 0.22, sz: 0.06 }), o.trim ?? PAL.cream, { y: BODY.torsoBase + 0.2, z: 0.165 });
        t.add('fabric', G.torus(0.212, 0.018, Math.PI * 2, 8, 36), o.trim ?? PAL.cream, { y: BODY.torsoBase + 0.3, rx: Math.PI / 2 });
        break;
      case 'chef':
        for (let i = 0; i < 3; i++) {
          for (const s of [-1, 1]) t.add('satin', G.ball(0.02, 10, 8), '#ddd5ca', { x: s * 0.06, y: BODY.torsoBase + 0.16 + i * 0.09, z: front(0.16 + i * 0.09) + 0.005 });
        }
        t.add('fabric', G.torus(0.12, 0.045, Math.PI * 2, 10, 28), o.trim ?? PAL.coral, { y: BODY.torsoBase + 0.44, rx: Math.PI / 2 });
        t.add('fabric', G.cone(0.06, 0.1, 12), o.trim ?? PAL.coral, { y: BODY.torsoBase + 0.37, z: 0.13, rx: Math.PI });
        break;
      case 'scarf':
        t.add('fabric', G.torus(0.13, 0.05, Math.PI * 2, 10, 28), o.trim ?? PAL.coral, { y: BODY.torsoBase + 0.44, rx: Math.PI / 2 });
        break;
      case 'towel': {
        // A small towel over the left shoulder, cream with a coral band near each end.
        const x = -0.115;
        t.add('fabric', G.box(0.1, 0.24, 0.018, 0.008), PAL.cream, { x, y: BODY.torsoBase + 0.34, z: 0.165, rx: -0.3 });
        t.add('fabric', G.box(0.1, 0.24, 0.018, 0.008), PAL.cream, { x, y: BODY.torsoBase + 0.34, z: -0.165, rx: 0.3 });
        t.add('fabric', G.capsule(0.03, 0.26, 8), PAL.cream, { x, y: BODY.torsoBase + 0.46, rx: Math.PI / 2, sx: 1.5 });
        for (const z of [0.2, -0.2]) t.add('fabric', G.box(0.104, 0.025, 0.02, 0.006), o.trim ?? PAL.coral, { x, y: BODY.torsoBase + 0.26, z: z * 0.97, rx: z > 0 ? -0.3 : 0.3 });
        break;
      }
      case 'collar':
        // A shirt collar and a placket of buttons, which is what makes batik read as a shirt.
        for (const sx of [-1, 1]) t.add('fabric', G.box(0.09, 0.05, 0.014, 0.008), o.trim ?? PAL.cream, { x: sx * 0.05, y: BODY.torsoBase + 0.44, z: 0.1, rx: -0.9, rz: sx * 0.55 });
        for (let i = 0; i < 3; i++) t.add('satin', G.ball(0.013, 8, 6), o.trim ?? PAL.cream, { y: BODY.torsoBase + 0.16 + i * 0.09, z: front(0.16 + i * 0.09) + 0.004 });
        break;
    }
    parts.push([t, this.body, null]);

    // Arms, pivoting at the shoulder; the hand is the animal's fur colour.
    for (const [arm, s] of [[this.armL, -1], [this.armR, 1]] as const) {
      const k = new Kit();
      if (o.motif) k.addMotif(G.capsule(0.06, 0.16, 12), o.top, o.motif.color, o.motif.kind, o.motif.period, { y: -0.1 });
      else k.add('fabric', G.capsule(0.06, 0.16, 12), o.top, { y: -0.1 });
      k.add('fur', G.ball(0.068, 16, 12), furHand, { y: -0.21 });
      parts.push([k, arm, null]);
      arm.position.set(s * 0.2, BODY.shoulderY, 0);
      arm.rotation.z = s * 0.28;
    }
    this.body.add(this.armL, this.armR);

    // Head, pivoting at the neck.
    const h = new Kit();
    const R = BODY.headR;
    const surface = buildHead(h, head, R);
    if (spec.hat === 'chef') {
      h.add('fabric', G.cyl(0.22, 0.2, 0.16, 28), '#fdfbf7', { y: R * 0.82 + 0.06 });
      for (const [x, z, r] of [[0, 0, 0.17], [0.13, 0.04, 0.12], [-0.13, 0.04, 0.12], [0.06, -0.12, 0.12], [-0.06, -0.12, 0.12], [0, 0.13, 0.11]] as const) {
        h.add('fabric', G.ball(r, 18, 14), '#fdfbf7', { x, y: R * 0.82 + 0.22, z });
      }
    } else if (spec.hat === 'blangkon') {
      // Yogyakarta blangkon: a fitted batik cap in dark sogan, set back on the head, with pleats
      // (wiru) on the sides and the knotted bun (mondolan) at the nape. The ears come out
      // through it, the way a toy's would.
      const [sx, sy, sz] = head.shape ?? [1, 0.9, 0.94];
      const edge = 0.2;
      const tilt = -0.22;
      const base = '#6e5649';
      const motif = '#c9ae8c';
      const cap = new THREE.SphereGeometry(R * 1.02, 48, 22, 0, Math.PI * 2, 0, Math.PI / 2 - edge);
      xform(cap, { sx, sy, sz });
      h.addMotif(xform(cap, { rx: tilt }), base, motif, 'kawung', 0.06);
      const ring = xform(G.torus(R * 1.02 * Math.cos(edge), 0.014, Math.PI * 2, 6, 56), { rx: Math.PI / 2 });
      xform(ring, { sx, sz, y: R * 1.02 * Math.sin(edge) * sy });
      h.add('fabric', xform(ring, { rx: tilt }), '#54423a');
      for (const s of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const pleat = G.capsule(0.009, 0.075, 6);
          h.add('fabric', surface.on(pleat, s * (1.2 + k * 0.16), 0.3 + k * 0.04, R * 0.02 + 0.006, s * 0.7), '#54423a');
        }
      }
      h.addMotif(xform(G.ball(1, 20, 14), { sx: 0.12, sy: 0.1, sz: 0.085 }), base, motif, 'kawung', 0.06, { y: -0.03 * sy, z: -R * sz - 0.03 });
    } else if (spec.hat === 'headband') {
      const y = surface.point(0, 0.5).y;
      const rr = Math.hypot(surface.point(Math.PI / 2, 0.5).x, 0) * 1.02;
      h.add('fabric', G.torus(rr, 0.03, Math.PI * 2, 8, 40), PAL.coral, { y, rx: Math.PI / 2 - 0.22, z: -0.02 });
      h.add('fabric', G.ball(0.05, 12, 10), PAL.coral, { x: rr * 0.92, y: y + 0.02, z: -0.08 });
      h.add('fabric', xform(G.ball(1, 12, 10), { sx: 0.03, sy: 0.07, sz: 0.04 }), PAL.coral, { x: rr * 0.96, y: y - 0.06, z: -0.12, rz: 0.4 });
    }
    parts.push([h, this.head, new THREE.Matrix4().makeTranslation(0, BODY.headY, 0)]);
    this.head.position.y = BODY.neckY;
    this.body.add(this.head);

    this.shadow = blobShadow(0.7, 0.6, 0.9);
    this.root.add(this.shadow, this.legL, this.legR, this.body);
    this.skin(parts);
  }

  /**
   * Bake every part into the rest pose and merge them by finish into skinned meshes, each vertex
   * tied to the bone of the part it came from.
   */
  private skin(parts: [Kit, THREE.Bone, THREE.Matrix4 | null][]) {
    this.root.updateMatrixWorld(true);
    const bones = [this.legL, this.legR, this.body, this.armL, this.armR, this.head];
    const skeleton = new THREE.Skeleton(bones);
    const byFinish = new Map<Finish, THREE.BufferGeometry[]>();
    const m = new THREE.Matrix4();
    for (const [kit, bone, offset] of parts) {
      m.copy(bone.matrixWorld);
      if (offset) m.multiply(offset);
      const index = bones.indexOf(bone);
      for (const [finish, list] of kit.drain()) {
        for (const g of list) {
          g.applyMatrix4(m);
          const n = g.attributes.position.count;
          const idx = new Uint16Array(n * 4);
          const w = new Float32Array(n * 4);
          for (let i = 0; i < n; i++) {
            idx[i * 4] = index;
            w[i * 4] = 1;
          }
          g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
          g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
          const out = byFinish.get(finish) ?? [];
          out.push(g);
          byFinish.set(finish, out);
        }
      }
    }
    for (const [finish, list] of byFinish) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) continue;
      for (const g of list) if (g !== merged) g.dispose();
      const mesh = new THREE.SkinnedMesh(merged, finishMaterial(finish));
      mesh.name = finish;
      mesh.castShadow = finish !== 'glow';
      mesh.receiveShadow = finish !== 'glow';
      this.root.add(mesh);
      mesh.bind(skeleton, new THREE.Matrix4());
    }
  }

  /**
   * Carry these in the hands: one item is held centred in both hands, two are held one per hand.
   * Held items become children of the body, so they bob and sway with it. An item let go of is
   * detached, and the caller places it.
   */
  hold(items: THREE.Object3D[]) {
    for (const o of this.held) if (!items.includes(o)) o.removeFromParent();
    this.held = items.slice(0, 2);
    for (const o of this.held) {
      this.body.add(o);
      o.rotation.set(0, 0, 0);
    }
    this.placeHeld();
  }

  get holding() {
    return this.held.length > 0;
  }

  /**
   * Where something held in both hands would sit right now, in world space, for handing a plate
   * over. It follows the arms, so call it after `update`.
   */
  handsPoint(out = new THREE.Vector3()) {
    this.restOn(this.armL, this.armR, out);
    this.root.updateWorldMatrix(true, true);
    return this.body.localToWorld(out);
  }

  /** On top of two hands (or one, given the same arm twice) and a little ahead, in body space. */
  private restOn(a: THREE.Object3D, b: THREE.Object3D, out: THREE.Vector3) {
    out.set(0, -ARM, 0).applyEuler(a.rotation).add(a.position);
    tmpHand.set(0, -ARM, 0).applyEuler(b.rotation).add(b.position);
    out.add(tmpHand).multiplyScalar(0.5);
    out.y += HAND_R;
    out.z += HOLD_AHEAD;
    return out;
  }

  /** Keep held items on the hands as the arms move: one item on both, two items one per hand. */
  private placeHeld() {
    if (this.held.length === 1) this.restOn(this.armL, this.armR, this.held[0].position);
    else this.held.forEach((o, i) => this.restOn(i ? this.armR : this.armL, i ? this.armR : this.armL, o.position));
  }

  /** Put a tool in the right hand, pointing out along the arm. */
  grip(tool: THREE.Object3D) {
    tool.position.set(0, -ARM, 0);
    this.armR.add(tool);
    this.tool = tool;
  }

  /** Procedural animation: breathing, waddling walk, seated pose, carrying in the hands. */
  update(dt: number, now: number) {
    const t = now / 1000 + this.phase;
    const sitting = this.pose === 'sit';
    const walking = this.pose === 'walk';
    const carrying = this.held.length > 0;
    if (walking) this.walkT += dt * 9.5 * this.cadence;
    const w = this.walkT;

    this.body.position.y = sitting ? 0.06 : walking ? Math.abs(Math.sin(w)) * this.hop : 0;
    this.body.rotation.z = walking ? Math.sin(w) * 0.07 : 0;
    this.body.scale.y = 1 + Math.sin(t * 2.4) * (walking ? 0 : 0.018);
    this.head.rotation.z = walking ? -Math.sin(w) * 0.05 : Math.sin(t * 1.3) * 0.03;
    this.head.rotation.x = (sitting ? 0.06 : 0) + (this.eating ? Math.max(0, Math.sin(t * 7)) * 0.16 : 0);

    const legSwing = walking ? Math.sin(w) * 0.55 : 0;
    this.legL.rotation.x = sitting ? -1.45 : legSwing;
    this.legR.rotation.x = sitting ? -1.45 : -legSwing;
    this.legL.position.y = this.legR.position.y = BODY.hipY + (sitting ? 0.04 : 0);

    // Arms: swinging at the sides, or held forward under what they carry, then raised by `reach`.
    // Under one plate the hands come in under its middle; under two, each stays under its own.
    // The shoulders come forward a little too, or the short arms would hold a plate in the belly.
    // (rz turns the left arm inward when positive and the right arm when negative.)
    const lerp = THREE.MathUtils.lerp;
    const r = THREE.MathUtils.clamp(this.reach, 0, 1);
    const swing = walking ? Math.sin(w) * 0.5 : Math.sin(t * 2.4) * 0.03;
    const forward = -1.4;
    const inward = carrying ? (this.held.length > 1 ? 0.1 : 0.5) : -0.28;
    this.armL.rotation.set(lerp(carrying ? forward : -swing, -1.95, r), 0, lerp(inward, 0.35, r));
    this.armR.rotation.set(lerp(carrying ? forward : swing, -1.95, r), 0, -lerp(inward, 0.35, r));
    this.armL.position.z = this.armR.position.z = (carrying ? 0.05 : 0) + r * 0.04;
    if (this.fanning) {
      // The right arm held out low over the coals and a little inward, the fan flapping about its
      // handle like a wrist would turn it; the left hand rests on the counter's edge. The arm
      // stays below the chin, or the big head would swallow the fan.
      this.fanT += dt * 15 * this.fanRate;
      const flap = Math.sin(this.fanT);
      this.armR.rotation.set(-1.9 + flap * 0.04, 0, -0.35);
      this.armL.rotation.set(-1.75, 0, 0.15);
      if (this.tool) this.tool.rotation.y = flap * 0.5;
    }
    if (this.strumming) {
      // The arm on +X holds the neck out to the side; the other brushes the strings over the
      // body in a lilt, and the player sways and nods along.
      const brush = Math.sin(t * 9) * (0.7 + 0.3 * Math.sin(t * 1.3));
      this.armR.rotation.set(-1.3, 0, -0.05);
      this.armL.rotation.set(-1.0 + brush * 0.12, 0, 0.55 + brush * 0.06);
      this.body.rotation.z = Math.sin(t * 2.1) * 0.05;
      this.head.rotation.z = Math.sin(t * 2.1 + 0.6) * 0.08;
      this.head.rotation.x = Math.max(0, Math.sin(t * 4.2)) * 0.06;
    }
    this.placeHeld();
    this.shadow.visible = !sitting;
  }
}

/** Raise a seated character so its torso rests on a seat of the given height. */
export function seatOffset(seatTop: number) {
  return seatTop - BODY.torsoBase - 0.06;
}

export type { Finish };
export { paint };
