import * as THREE from 'three';
import { G, paintGradient, paintRows, paintSplit, xform, type Kit } from '../geom';
import type { HeadSurface } from './head';

/**
 * Parts only some animals have, built onto a head's surface: quills, scales, antlers, crests,
 * tusks, and the tails that hang from the body. Most of them grow on the crown, which is what the
 * game's camera sees first. Sizes in metres.
 */

const UP = new THREE.Vector3(0, 1, 0);
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------
// The crown
// ---------------------------------------------------------------------------

/**
 * A place on the crown, by rows: `over` runs from the face (0) up over the top (π/2) to the nape
 * (π), and `side` out to either ear. Azimuth and elevation pinch together at the top of the head,
 * where these parts are thickest, so they're laid out this way instead.
 */
function crown(head: HeadSurface, over: number, side: number) {
  const x = Math.sin(side);
  const y = Math.cos(side) * Math.sin(over);
  const z = Math.cos(side) * Math.cos(over);
  const az = Math.atan2(x, z);
  const el = Math.asin(THREE.MathUtils.clamp(y, -1, 1));
  const normal = head.normal(az, el);
  // Along the surface, toward the nape.
  const back = v3(0, Math.cos(over), -Math.sin(over));
  back.addScaledVector(normal, -back.dot(normal)).normalize();
  return { at: head.point(az, el), normal, back };
}

/** Stand `g`, built up along +Y from the origin, on the crown. `lean` tips it back toward the nape. */
function stand(head: HeadSurface, g: THREE.BufferGeometry, over: number, side: number, lean: number, sink = 0.012) {
  const c = crown(head, over, side);
  const dir = c.normal.clone().addScaledVector(c.back, lean).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
  c.at.addScaledVector(c.normal, -sink);
  return g.translate(c.at.x, c.at.y, c.at.z);
}

/** A hair or feather: round in section, widest `belly` of the way up, pointed at the top. */
function blade(w: number, len: number, d: number, belly = 0.35, seg = 10) {
  const g = new THREE.SphereGeometry(1, seg, 8);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 1) / 2;
    const r = t < belly ? Math.sin((t / belly) * (Math.PI / 2)) ** 0.7 : Math.cos(((t - belly) / (1 - belly)) * (Math.PI / 2)) ** 0.85;
    const ring = Math.hypot(pos.getX(i), pos.getZ(i)) || 1;
    pos.setXYZ(i, (pos.getX(i) / ring) * r * w, t * len, (pos.getZ(i) / ring) * r * d);
  }
  g.computeVertexNormals();
  return g;
}

export interface Quills {
  shaft: string;
  band: string;
}

/** A porcupine's quills: rows of them over the crown, short at the brow and long at the back. */
export function quills(kit: Kit, head: HeadSurface, spec: Quills) {
  const quill = (len: number) => {
    const r = 0.015;
    const ys = [0, 0.12, 0.121, 0.5, 0.501, 0.7, 0.701, 1];
    const rs = [1, 1, 1, 0.92, 0.92, 0.74, 0.74, 0.04];
    const g = G.lathe(ys.map((y, i) => [r * rs[i], y * len]), 6);
    return paintRows(g, [spec.band, spec.band, spec.shaft, spec.shaft, spec.band, spec.band, spec.shaft, spec.shaft]);
  };
  let k = 0;
  for (let row = 0; row < 8; row++) {
    const over = 0.98 + row * 0.25;
    const n = row % 2 ? 9 : 8;
    for (let i = 0; i < n; i++) {
      const side = ((i - (n - 1) / 2) / 8) * 2.1;
      // A little unevenness, the same on every porcupine.
      const wild = Math.sin(k * 12.9898) * 0.5;
      const len = (0.15 + 0.1 * Math.min(1, row / 3)) * (1 + wild * 0.2) * (1 - Math.abs(side) * 0.2);
      kit.addPainted('satin', stand(head, quill(len), over + wild * 0.05, side, 1.15 - row * 0.05 + wild * 0.2));
      k++;
    }
  }
}

export interface Scales {
  root: string;
  edge: string;
}

/**
 * A pangolin's scales: a hood of them from the brow to the nape, each lying over the one behind it
 * like a shingle, pale at the edge so the rows read from across the clearing.
 */
export function scales(kit: Kit, head: HeadSurface, spec: Scales) {
  for (let row = 0; row < 9; row++) {
    const over = 0.86 + row * 0.27;
    const n = row % 2 ? 6 : 7;
    for (let i = 0; i < n; i++) {
      const side = ((i - (n - 1) / 2) / 6) * 2.5;
      const c = crown(head, over, side);
      const g = new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
      g.rotateX(Math.PI / 2);
      const pos = g.attributes.position;
      // Drawn to a blunt point at the free edge, which is toward -Y here.
      for (let j = 0; j < pos.count; j++) pos.setX(j, pos.getX(j) * (1 - 0.34 * Math.max(0, -pos.getY(j)) ** 2));
      const w = 0.064 * (1 - 0.12 * Math.abs(side));
      xform(g, { sx: w, sy: 0.07, sz: 0.017 });
      paintGradient(g, spec.edge, spec.root, -0.062, 0.03);
      // The free edge lifts off the one it covers.
      xform(g, { rx: -0.2 });
      const y = c.back.clone().negate();
      g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, c.normal), y, c.normal));
      c.at.addScaledVector(c.normal, 0.004);
      kit.addPainted('satin', g.translate(c.at.x, c.at.y, c.at.z));
    }
  }
}

/** A deer's antlers: a beam curving up and out, a tine over the brow and a fork at the top. */
export function antlers(kit: Kit, head: HeadSurface, color: string, tip: string) {
  for (const s of [-1, 1]) {
    const foot = crown(head, 1.28, s * 0.42).at;
    const on = (...pts: [number, number, number][]) => pts.map(([x, y, z]) => v3(foot.x + s * x, foot.y + y, foot.z + z));
    const limb = (pts: THREE.Vector3[], r0: number, r1: number) => {
      const top = pts[pts.length - 1].y;
      kit.addPainted('satin', paintGradient(G.limb(pts, r0, r1, 9, 12), color, tip, foot.y + 0.02, Math.max(top, foot.y + 0.12)));
      kit.add('satin', G.ball(r1, 10, 8), tip, { x: pts[pts.length - 1].x, y: top, z: pts[pts.length - 1].z });
    };
    limb(on([0, -0.02, 0], [0.035, 0.06, -0.02], [0.085, 0.135, -0.045], [0.1, 0.22, -0.04], [0.075, 0.285, -0.02]), 0.024, 0.012);
    limb(on([0.012, 0.025, -0.006], [0.03, 0.06, 0.045], [0.032, 0.115, 0.075]), 0.017, 0.01);
    limb(on([0.088, 0.14, -0.045], [0.145, 0.175, -0.065], [0.175, 0.235, -0.07]), 0.016, 0.01);
    // The rough ring each antler grows from.
    kit.add('fur', G.ball(0.032, 14, 10), color, { x: foot.x, y: foot.y - 0.006, z: foot.z, sy: 0.55 });
  }
}

/** Dark spots over the crown and cheeks, single at the front and broken into rosettes at the back. */
export function spots(kit: Kit, head: HeadSurface, color: string) {
  // The visible half of a flat bead, facing +Z.
  const bead = () => new THREE.SphereGeometry(1, 14, 3, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  const spot = (az: number, el: number, w: number, h: number, spin = 0) =>
    kit.add('fur', head.on(xform(bead(), { sx: w, sy: h, sz: 0.005 }), az, el, -0.001, spin), color);
  // Down the middle of the brow, then out to each side.
  spot(0, 0.66, 0.019, 0.027);
  for (const s of [-1, 1]) {
    spot(s * 0.24, 0.52, 0.021, 0.027, s * 0.3);
    spot(s * 0.2, 0.86, 0.024, 0.031, s * 0.2);
    spot(s * 0.5, 0.42, 0.02, 0.026, s * 0.5);
    spot(s * 1.02, 0.16, 0.026, 0.022);
    spot(s * 1.12, -0.16, 0.024, 0.019);
    spot(s * 0.94, -0.38, 0.021, 0.017);
  }
  // Rosettes: three short dashes round an open middle.
  const rosette = (az: number, el: number, r: number, turn: number) => {
    const at = head.point(az, el);
    const n = head.normal(az, el);
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), n);
    for (let i = 0; i < 3; i++) {
      const a = turn + (i / 3) * Math.PI * 2;
      const g = xform(bead(), { sx: r * 0.72, sy: r * 0.34, sz: 0.005, rz: a + Math.PI / 2 });
      g.translate(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, -((r * 0.72) ** 2) / 0.66);
      g.applyQuaternion(q).translate(at.x, at.y, at.z);
      kit.add('fur', g, color);
    }
  };
  for (const s of [-1, 1]) {
    rosette(s * 0.62, 1.12, 0.05, 0.4);
    rosette(s * 1.5, 0.52, 0.052, 1.2);
    rosette(s * 2.1, 0.86, 0.054, 2);
    rosette(s * 2.05, 0.2, 0.054, 0.7);
    rosette(s * 2.7, 0.5, 0.054, 1.6);
  }
}

// ---------------------------------------------------------------------------
// Crests
// ---------------------------------------------------------------------------

export interface Crest {
  type: 'eagle' | 'peafowl' | 'hair';
  color: string;
  tip: string;
}

export function crest(kit: Kit, head: HeadSurface, spec: Crest) {
  if (spec.type === 'eagle') {
    // The Javan hawk-eagle's long crest feathers, dark with white ends.
    for (const [over, side, len, lean] of [[1.52, 0, 0.33, 0.62], [1.6, -0.1, 0.27, 0.8], [1.6, 0.1, 0.27, 0.8], [1.72, -0.17, 0.2, 1.05], [1.72, 0.17, 0.2, 1.05]] as const) {
      const g = blade(0.03, len, 0.01, 0.55, 12);
      paintSplit(g, spec.tip, spec.color, len * 0.78);
      kit.addPainted('fur', stand(head, xform(g, { rz: -side * 1.5 }), over, side, lean));
    }
  } else if (spec.type === 'peafowl') {
    // A narrow upright fan of bare stalks, each ending in a drop with an eye in it.
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.2;
      const len = 0.19 - Math.abs(i - 2) * 0.016;
      const drop = (g: THREE.BufferGeometry, z = 0) => stand(head, xform(g, { y: len, z, rz: -a }), 1.5, a * 0.35, 0.1);
      kit.add('satin', stand(head, xform(G.capsule(0.0055, len, 6), { y: len / 2, rz: -a }), 1.5, a * 0.35, 0.1), spec.color);
      kit.add('fur', drop(xform(G.ball(1, 14, 10), { sx: 0.026, sy: 0.036, sz: 0.012 })), spec.tip);
      kit.add('fur', drop(xform(G.ball(1, 12, 8), { sx: 0.013, sy: 0.018, sz: 0.006 }), 0.009), spec.color);
    }
  } else {
    // A langur's long hair, standing out all round the face: two rings of locks from one cheek over the
    // brow to the other, the longest on top.
    for (const [ring, n, from] of [[1.0, 15, 0.015], [1.2, 16, 0.02], [1.42, 17, 0.04]] as const) {
      for (let i = 0; i < n; i++) {
        const round = ((i + 0.5) / n - 0.5) * 4.5;
        const top = Math.cos(round / 2) ** 2;
        const len = 0.07 + (ring - 0.9) * 0.16 + 0.1 * top;
        // Out from the middle of the face, `round` away from straight up.
        const d = v3(Math.sin(round) * Math.sin(ring), Math.cos(round) * Math.sin(ring) - 0.06, Math.cos(ring)).normalize();
        const az = Math.atan2(d.x, d.z);
        const el = Math.asin(d.y);
        const normal = head.normal(az, el);
        const out = v3(Math.sin(round), Math.cos(round), 0);
        const dir = out.addScaledVector(normal, 0.55).addScaledVector(v3(0, 0, -1), 0.3).normalize();
        const g = paintGradient(blade(0.038, len, 0.028, 0.22, 8), spec.color, spec.tip, len * 0.35, len);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
        const at = head.point(az, el).addScaledVector(normal, -from);
        kit.addPainted('fur', g.translate(at.x, at.y, at.z));
      }
    }
  }
}

/** A boar's mane: a ridge of bristles down the middle of the head. */
export function bristles(kit: Kit, head: HeadSurface, color: string, tip: string) {
  for (let i = 0; i < 11; i++) {
    const over = 0.94 + i * 0.19;
    const len = 0.1 + 0.06 * Math.sin((i / 10) * Math.PI);
    for (const side of i % 2 ? [-0.1, 0, 0.1] : [-0.05, 0.05]) {
      const g = xform(blade(0.03, len * (1 - Math.abs(side)), 0.03, 0.25, 8), { rz: -side * 2 });
      kit.addPainted('fur', stand(head, paintGradient(g, color, tip, len * 0.3, len), over, side, 0.8, 0.02));
    }
  }
}

// ---------------------------------------------------------------------------
// Ears
// ---------------------------------------------------------------------------

/** A round ear like a cup, tipped back so its lining shows from above. */
export function cupEar(kit: Kit, head: HeadSurface, s: number, at: { az: number; el: number }, e: number, color: string, inner: string) {
  const p = head.point(s * at.az, at.el).addScaledVector(head.normal(s * at.az, at.el), e * 0.12);
  const on = (g: THREE.BufferGeometry) => xform(g, { rx: -0.5, ry: s * 0.18 }).translate(p.x, p.y, p.z);
  kit.add('fur', on(xform(G.ball(e, 20, 14), { sz: 0.5 })), color);
  kit.add('fur', on(xform(G.ball(e * 0.66, 18, 12), { sz: 0.2, y: -e * 0.06, z: e * 0.38 })), inner);
}

/**
 * A pointed ear shaped like a leaf, cupped forward, with its lining: a deer's, out to the side, or a
 * flying fox's, tall on top of the head. `tuft` puts a few hairs on its tip, as a squirrel has.
 */
export function leafEar(
  kit: Kit,
  head: HeadSurface,
  s: number,
  at: { az: number; el: number },
  o: { w: number; len: number; dir: [number, number, number]; color: string; inner?: string; tuft?: string },
) {
  const p = head.point(s * at.az, at.el).addScaledVector(head.normal(s * at.az, at.el), -0.03);
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, v3(s * o.dir[0], o.dir[1], o.dir[2]).normalize());
  const on = (g: THREE.BufferGeometry) => g.applyQuaternion(turn).translate(p.x, p.y, p.z);
  kit.add('fur', on(blade(o.w, o.len, o.w * 0.42, 0.42, 16)), o.color);
  if (o.inner) kit.add('fur', on(xform(blade(o.w * 0.62, o.len * 0.74, o.w * 0.2, 0.42, 14), { y: o.len * 0.1, z: o.w * 0.3 })), o.inner);
  if (o.tuft) {
    for (const rz of [-0.28, 0, 0.28]) kit.add('fur', on(xform(blade(0.012, 0.07, 0.012, 0.3, 6), { rz, y: o.len * 0.86 })), o.tuft);
  }
}

// ---------------------------------------------------------------------------
// Snouts and beaks
// ---------------------------------------------------------------------------

/** A boar's snout: a short barrel ending in a flat disc with two nostrils, and a tusk on each side. */
export function snout(kit: Kit, head: HeadSurface, o: { color: string; disc: string; nostril: string; tusks?: string }) {
  const el = -0.19;
  const on = (g: THREE.BufferGeometry, lift = 0) => head.on(g, 0, el, lift);
  const barrel = G.lathe([[0, -0.05], [0.112, -0.05], [0.104, 0.01], [0.088, 0.055], [0.078, 0.066], [0, 0.066]], 28);
  kit.add('fur', on(xform(barrel, { rx: Math.PI / 2, sy: 0.86 })), o.color);
  kit.add('satin', on(xform(G.ball(1, 24, 12), { sx: 0.088, sy: 0.073, sz: 0.018, z: 0.066 })), o.disc);
  for (const s of [-1, 1]) {
    kit.add('satin', on(xform(G.ball(1, 12, 8), { sx: 0.014, sy: 0.021, sz: 0.006, x: s * 0.031, y: 0.004, z: 0.082 })), o.nostril);
    if (o.tusks) {
      const path = [v3(s * 0.08, -0.06, 0.005), v3(s * 0.128, -0.062, 0.032), v3(s * 0.152, -0.012, 0.05), v3(s * 0.146, 0.045, 0.05)];
      kit.add('satin', on(G.limb(path, 0.021, 0.006, 10, 12)), o.tusks);
    }
  }
}

/** A curved beak with the soft cere at its root: an eagle's hook, or at a smaller `size` a peafowl's. */
export function hookedBeak(kit: Kit, head: HeadSurface, { cere, beak, size = 1 }: { cere: string; beak: string; size?: number }) {
  const on = (g: THREE.BufferGeometry) => head.on(xform(g, { s: size }), 0, -0.1, 0);
  kit.add('satin', on(xform(G.ball(1, 20, 14), { sx: 0.07, sy: 0.05, sz: 0.05, y: 0.008 })), cere);
  const hook = [v3(0, 0.008, 0.02), v3(0, 0.012, 0.07), v3(0, -0.006, 0.106), v3(0, -0.05, 0.112)];
  kit.add('satin', on(xform(G.limb(hook, 0.044, 0.008, 14, 14), { sx: 1.1 })), beak);
  kit.add('satin', on(xform(G.ball(1, 16, 10), { sx: 0.036, sy: 0.018, sz: 0.05, y: -0.034, z: 0.03 })), beak);
}

/** Two front teeth under the mouth (squirrels and porcupines). */
export function frontTeeth(kit: Kit, place: (g: THREE.BufferGeometry) => THREE.BufferGeometry) {
  for (const s of [-1, 1]) kit.add('satin', place(xform(G.box(0.017, 0.026, 0.01, 0.005, 2), { x: s * 0.009 })), '#fffaf3');
}

// ---------------------------------------------------------------------------
// Tails
// ---------------------------------------------------------------------------

export interface TailSpec {
  /** `wings` are a flying fox's, folded down its back, which hang from the same bone. */
  type: 'plume' | 'long' | 'train' | 'wings';
  color: string;
  tip: string;
  /** Rings of another colour round a long tail. */
  rings?: string;
}

/** A tube along `pts` whose radius follows `radii`, closed at both ends, its colour running from one end to the other. */
function plume(pts: THREE.Vector3[], radii: number[], from: string, to: string, turn: number, seg = 14, steps = 26) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, steps, 1, seg);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const a = new THREE.Color(from);
  const b = new THREE.Color(to);
  const mix = new THREE.Color();
  const c = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, c);
    const f = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const r = THREE.MathUtils.lerp(radii[k], radii[k + 1], THREE.MathUtils.smoothstep(f - k, 0, 1));
    mix.copy(a).lerp(b, THREE.MathUtils.smoothstep(t, turn - 0.08, turn + 0.08));
    for (let j = 0; j <= seg; j++) {
      const n = i * (seg + 1) + j;
      pos.setXYZ(n, c.x + (pos.getX(n) - c.x) * r, c.y + (pos.getY(n) - c.y) * r, c.z + (pos.getZ(n) - c.z) * r);
      mix.toArray(col, n * 3);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A flying fox's wings, folded down its back like a short cape: skin with a scalloped hem, and the
 * long finger bones it's stretched over.
 */
function foldedWings(kit: Kit, skin: string, bone: string) {
  const top = 0.335;
  for (const s of [-1, 1]) {
    // `u` runs from the spine out to the wing's leading edge and `v` from the shoulder to the hem.
    const on = (u: number, v: number, lift: number) => {
      const hem = THREE.MathUtils.lerp(-0.045, -0.13, u) + 0.055 * Math.sin(Math.PI * ((u * 3) % 1));
      const x = 0.01 + u * THREE.MathUtils.lerp(0.165, 0.335, Math.sin((v * Math.PI) / 2));
      const round = THREE.MathUtils.lerp(0.17, 0.225, THREE.MathUtils.smoothstep(v, 0, 0.5));
      return v3(s * x, THREE.MathUtils.lerp(top, hem, v), 0.165 - Math.sqrt(Math.max(0.002, round ** 2 - (x * 0.56) ** 2)) - lift);
    };
    for (const side of [-1, 1]) {
      const g = new THREE.PlaneGeometry(1, 1, 24, 10);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) + 0.5;
        const v = 0.5 - pos.getY(i);
        const p = on(s * side < 0 ? u : 1 - u, v, 0.014 - side * 0.007 * Math.min(1, v * 8, (1 - v) * 8, u * 12, (1 - u) * 12));
        pos.setXYZ(i, p.x, p.y, p.z);
      }
      g.computeVertexNormals();
      kit.addPainted('fur', paintGradient(g, skin, bone, -0.02, top + 0.1));
    }
    for (const u of [0, 1 / 3, 2 / 3, 1]) {
      kit.add('fur', G.limb([0, 0.35, 0.7, 1].map((v) => on(u, v, 0.016)), u === 1 ? 0.02 : 0.012, 0.007, 8, 12), bone);
    }
    // The arm, from the shoulder to the wrist.
    kit.add('fur', G.limb([v3(s * 0.05, top - 0.02, -0.01), v3(s * 0.11, top + 0.012, 0), on(1, 0, 0.012)], 0.024, 0.022, 8, 8), bone);
    kit.add('fur', G.ball(0.026, 14, 10), bone, { x: s * 0.175, y: top, z: on(1, 0, 0.012).z });
  }
}

/**
 * A tail, in the space of the bone it hangs from: the small of the back, behind the torso. Walkers
 * pass close behind the benches, so it reaches no further back than the head does, and it comes out
 * to one side, below the head and behind the next guest's arm, where it shows from the front.
 */
export function tail(kit: Kit, spec: TailSpec) {
  if (spec.type === 'plume') {
    // A squirrel's, thick and round, curling up past the shoulder.
    const pts = [v3(0, 0.02, 0), v3(0.12, -0.03, -0.03), v3(0.25, 0.05, -0.04), v3(0.315, 0.2, -0.04), v3(0.32, 0.36, -0.04), v3(0.37, 0.48, -0.05), v3(0.44, 0.5, -0.05)];
    kit.addPainted('fur', plume(pts, [0.03, 0.075, 0.115, 0.135, 0.125, 0.085, 0.012], spec.color, spec.tip, 0.8, 16, 30));
  } else if (spec.type === 'long') {
    const pts = [v3(0, 0, 0), v3(0.1, -0.1, -0.11), v3(0.25, -0.12, -0.11), v3(0.35, 0.0, -0.07), v3(0.37, 0.15, -0.03), v3(0.33, 0.26, 0.0)];
    kit.addPainted('fur', plume(pts, [0.03, 0.03, 0.03, 0.031, 0.034, 0.02], spec.color, spec.tip, 0.82, 10, 30));
    if (spec.rings) {
      const curve = new THREE.CatmullRomCurve3(pts);
      for (const t of [0.42, 0.53, 0.64, 0.74]) {
        const g = G.torus(0.029, 0.007, Math.PI * 2, 6, 14);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), curve.getTangentAt(t)));
        const p = curve.getPointAt(t);
        kit.add('fur', g.translate(p.x, p.y, p.z), spec.rings);
      }
    }
  } else if (spec.type === 'wings') {
    foldedWings(kit, spec.color, spec.tip);
  } else {
    // A peafowl's train, folded: long feathers hanging to the ground, an eye at the end of each.
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.13;
      const len = 0.4 - Math.abs(i - 3) * 0.022;
      const on = (g: THREE.BufferGeometry) => xform(xform(g, { rz: a }), { rx: 0.34, z: -0.02 - Math.abs(i - 3) * 0.004, y: 0.06 });
      kit.addPainted('fur', on(xform(paintGradient(blade(0.05, len, 0.014, 0.6, 10), spec.color, spec.tip, len * 0.3, len * 0.9), { rz: Math.PI })));
      kit.add('fur', on(xform(G.ball(1, 12, 8), { sx: 0.027, sy: 0.034, sz: 0.008, y: -len * 0.76, z: -0.012 })), '#f3d38b');
      kit.add('fur', on(xform(G.ball(1, 12, 8), { sx: 0.016, sy: 0.021, sz: 0.008, y: -len * 0.75, z: -0.017 })), '#5d7fc0');
    }
  }
}
