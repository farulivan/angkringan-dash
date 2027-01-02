import * as THREE from 'three';
import { G, paint, paintGradient, xform, type Kit } from '../geom';
import { BODY } from './body';
import { antlers, bristles, crest, cupEar, frontTeeth, hookedBeak, leafEar, quills, scales, snout, spots, type Crest, type Quills, type Scales, type TailSpec } from './parts';

/**
 * Heads in the cast's style: a round skull, big dark eyes with two catch-lights, and the parts that
 * tell one animal from another, stuck onto its surface. Which animal has which parts is in
 * `species.ts`. Sizes in metres; a head is centred on the origin and faces +Z.
 */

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
  /** `cup` ears are round ones whose lining shows, `leaf` ears point out to the sides (deer), `tall` ones stand up like a leaf on its stem (flying foxes, boars). */
  type: 'round' | 'long' | 'pointy' | 'floppy' | 'cup' | 'leaf' | 'tall';
  color?: string;
  inner?: string;
  size?: number;
  az?: number;
  el?: number;
  /** A few hairs on the tip, on `tall` ears. */
  tuft?: string;
}

/** A patch of another colour in the coat: an ellipse lying on the head, sized in radians. */
export interface Patch {
  color: string;
  az: number;
  el: number;
  /** Half its width and half its height. */
  w: number;
  h: number;
  /** Turned on the surface. */
  spin?: number;
  /** A second one, mirrored on the other side of the face. */
  pair?: boolean;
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
  cheeks?: string | null;
  /** Patches in the coat, for an animal of more than one colour. Patches of two colours can't overlap. */
  patches?: Patch[];
  /** How much bigger the eyes are than everyone else's, for animals of the night. */
  eyeScale?: number;
  /** Small slanted brows (eagles). */
  brows?: string;
  quills?: Quills;
  scales?: Scales;
  antlers?: { color: string; tip: string };
  spots?: string;
  crest?: Crest;
  /** A ridge of stiff hair down the middle of the head (boars). */
  bristles?: { color: string; tip: string };
  snout?: { color: string; disc: string; nostril: string; tusks?: string };
  hookedBeak?: { cere: string; beak: string; size?: number };
  /** Two front teeth showing under the mouth. */
  teeth?: boolean;
  tail?: TailSpec;
  /** Something on the crown that no beanie fits over, or that the animal wouldn't be known without. */
  hatless?: boolean;
}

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

/** Give the head patches in its coat, drawn per pixel by the `furMask` finish. `shape` and `R` are the head's own. */
function patchHead(g: THREE.BufferGeometry, fur: string, patches: Patch[], R: number, [sx, sy, sz]: [number, number, number]) {
  paint(g, fur);
  const all = patches
    .flatMap((p) => (p.pair ? [p, { ...p, az: -p.az, spin: -(p.spin ?? 0) }] : [p]))
    .map((p) => {
      const middle = new THREE.Vector3(Math.sin(p.az) * Math.cos(p.el), Math.sin(p.el), Math.cos(p.az) * Math.cos(p.el));
      const across = new THREE.Vector3(Math.cos(p.az), 0, -Math.sin(p.az));
      const up = new THREE.Vector3().crossVectors(middle, across);
      const c = Math.cos(p.spin ?? 0);
      const s = Math.sin(p.spin ?? 0);
      return { ...p, tint: new THREE.Color(p.color), middle, u: across.clone().multiplyScalar(c).addScaledVector(up, s), v: up.clone().multiplyScalar(c).addScaledVector(across, -s) };
    });
  const pos = g.attributes.position;
  const dist = new Float32Array(pos.count);
  const col = new Float32Array(pos.count * 3);
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i) / sx, pos.getY(i) / sy, pos.getZ(i) / sz).divideScalar(R).normalize();
    dist[i] = Infinity;
    for (const p of all) {
      // How far round the head from the patch's middle, across it and up it.
      const turn = Math.acos(THREE.MathUtils.clamp(d.dot(p.middle), -1, 1));
      const k = turn / Math.max(1e-4, Math.sin(turn));
      const edge = (Math.hypot((d.dot(p.u) * k) / p.w, (d.dot(p.v) * k) / p.h) - 1) * Math.min(p.w, p.h);
      if (edge >= dist[i]) continue;
      dist[i] = edge;
      p.tint.toArray(col, i * 3);
    }
  }
  g.setAttribute('aMaskD', new THREE.BufferAttribute(dist, 1));
  g.setAttribute('aMaskColor', new THREE.BufferAttribute(col, 3));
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

/** Build a head of radius `R` into `kit`, its eyes into `eyes` if they have kits of their own. */
export function buildHead(kit: Kit, spec: HeadSpec, R: number, eyes?: PetEyes) {
  const [sx, sy, sz] = spec.shape ?? [1, 0.9, 0.94];
  const head = new Surface(R, sx, sy, sz);
  const skull = xform(G.ball(R, 56, 40), { sx, sy, sz });
  if (spec.mask) kit.addPainted('furMask', maskHead(skull, spec.fur, spec.mask, MASK_BULGE));
  else if (spec.patches) kit.addPainted('furMask', patchHead(skull, spec.fur, spec.patches, R, [sx, sy, sz]));
  else kit.add('fur', skull, spec.fur);
  // Features sit on the head; a painted mask swells the face, so they sit that much further out.
  const face = head;
  const faceLift = spec.mask ? MASK_BULGE : 0;

  // Ears.
  const ears = spec.ears;
  if (ears) {
    const col = ears.color ?? spec.fur;
    for (const s of [-1, 1]) {
      if (ears.type === 'cup') {
        cupEar(kit, head, s, { az: ears.az ?? 0.72, el: ears.el ?? 0.66 }, (ears.size ?? 1) * R * 0.34, col, ears.inner ?? col);
      } else if (ears.type === 'leaf') {
        const e = ears.size ?? 1;
        leafEar(kit, head, s, { az: ears.az ?? 1.12, el: ears.el ?? 0.5 }, { w: 0.066 * e, len: 0.21 * e, dir: [0.92, 0.34, 0.12], color: col, inner: ears.inner });
      } else if (ears.type === 'tall') {
        const e = ears.size ?? 1;
        leafEar(kit, head, s, { az: ears.az ?? 0.62, el: ears.el ?? 0.78 }, { w: 0.074 * e, len: 0.24 * e, dir: [0.34, 0.92, 0.06], color: col, inner: ears.inner, tuft: ears.tuft });
      } else if (ears.type === 'round') {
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
    const sized = (g: THREE.BufferGeometry) => (spec.eyeScale ? xform(g, { s: spec.eyeScale }) : g);
    open.addPainted('eye', face.on(sized(eyeDome()), az, eyeEl, lift));
    open.add('glow', face.on(sized(catchLight(-0.36, 0.4, 0.023)), az, eyeEl, lift), '#ffffff', undefined, 0.92);
    open.add('glow', face.on(sized(catchLight(0.38, -0.44, 0.0095)), az, eyeEl, lift), '#ffffff', undefined, 0.92);
    if (spec.brows) kit.add('fur', face.on(xform(G.capsule(0.0125, 0.075, 8), { rz: Math.PI / 2 }), s * 0.36, eyeEl + 0.3, 0.004, s * 0.26), spec.brows);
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
    if (spec.teeth) frontTeeth(kit, (g) => face.on(onEllipsoid(g, mx, my, mz, 0, -0.52), 0, el, lift));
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
  if (spec.hookedBeak) hookedBeak(kit, head, spec.hookedBeak);
  if (spec.snout) {
    snout(kit, head, spec.snout);
    for (const arc of mouthGeometry(0.075)) kit.add('satin', head.on(arc, 0, -0.56, 0.004), MOUTH);
  }
  if (spec.quills) quills(kit, head, spec.quills);
  if (spec.scales) scales(kit, head, spec.scales);
  if (spec.antlers) antlers(kit, head, spec.antlers.color, spec.antlers.tip);
  if (spec.spots) spots(kit, head, spec.spots);
  if (spec.crest) crest(kit, head, spec.crest);
  if (spec.bristles) bristles(kit, head, spec.bristles.color, spec.bristles.tip);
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
