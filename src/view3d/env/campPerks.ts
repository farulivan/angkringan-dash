import * as THREE from 'three';
import { seeded } from '../../view/art';
import { Character, seatOffset } from '../actors/character';
import type { OutfitSpec } from '../actors/outfits';
import { G, Kit, besideLamp, finishMaterial, paintMotif, paintRows, type Motif } from '../geom';
import { PAL } from '../materials';
import { log } from './campfire';
import { kettle } from './stall';
import type { SnackStand } from './stops';
import { buildMusician, type Busker } from './upgrades';
import { lining, mesh, outline, rim, weave, type WickerShape } from './wicker';

/**
 * What the Pine Forest's perks put in the clearing, apart from the firewood and the hearth, which
 * belong to the fire itself (`campfire.ts`). Each builder returns its thing standing on its own
 * origin, in metres, with what the scene needs to put it to use.
 */

/** The things the scene uses through the night, as far as the stall has them. */
export interface CampThings {
  kettle?: FireKettle;
  mugs?: Mugs;
  sarongs?: Sarong[];
  /** Where the sarongs wait while nobody has them on. */
  closet?: THREE.Group;
  drum?: Drum;
  singer?: Busker;
  /** Where notes rise from the singer, in world metres. */
  songFrom?: THREE.Vector3;
  snacks?: SnackStand;
  /** The trail lanterns: where their flames are in the world, and how much of their light is on. */
  lanterns?: { flames: THREE.Vector3[]; lit(): number };
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------
// Ginger drink
// ---------------------------------------------------------------------------

export interface FireKettle {
  object: THREE.Group;
  /** The tip of the spout, in world metres. */
  spout(out: THREE.Vector3): THREE.Vector3;
  /** It tips to fill a mug, and swings back. */
  pour(): void;
  update(dt: number, now: number): void;
}

/** Where the poles cross and how far out their feet stand, in metres: clear of the hearth's stones and of the walkway round it. */
const TRIPOD = { top: 1.02, out: 0.56 };
/** How much larger than the cart's kettles this one is. */
const KETTLE_SCALE = 1.3;
/** The top of its handle, where it hangs. */
const HOOK_Y = 0.73;

/**
 * A kettle hung over the fire from three poles, its spout along +X. Seen from +Z the feet stand to
 * either side of the flames and behind them, so nothing crosses in front.
 */
export function buildFireKettle(): FireKettle {
  const k = new Kit();
  const top = v3(0, TRIPOD.top, 0);
  for (const [i, deg] of [150, 30, 270].entries()) {
    const a = THREE.MathUtils.degToRad(deg);
    const foot = v3(Math.cos(a) * TRIPOD.out, -0.03, Math.sin(a) * TRIPOD.out);
    const up = top.clone().sub(foot).normalize();
    // They cross side by side, each a pole's width off the middle.
    const past = top.clone().add(v3(Math.cos(a + 1.9) * 0.022, 0, Math.sin(a + 1.9) * 0.022)).addScaledVector(up, 0.1 + i * 0.02);
    const bend = foot.clone().lerp(past, 0.5).add(v3(Math.cos(a) * 0.014, 0, Math.sin(a) * 0.014));
    k.add('toy', G.limb([foot, bend, past], 0.026, 0.02, 9, 10), ['#b18a75', '#a47e6b', '#bb947d'][i]);
    k.add('toy', G.cyl(0.0195, 0.0195, 0.006, 12), PAL.woodLight, { x: past.x, y: past.y, z: past.z });
  }
  for (const [y, r] of [[-0.022, 0.05], [0, 0.047], [0.022, 0.05]]) k.add('cloth', G.torus(r, 0.011, Math.PI * 2, 6, 20), '#d8bf92', { y: TRIPOD.top + y, rx: Math.PI / 2 });

  // The chain, and the kettle on its hook. They hang from the crossing, so they swing together.
  const hung = new Kit();
  const drop = TRIPOD.top - 0.03 - HOOK_Y;
  const links = Math.round(drop / 0.034);
  for (let i = 0; i < links; i++) hung.add('satin', G.torus(0.016, 0.0052, Math.PI * 2, 5, 10), '#8b849c', { y: -(i + 0.5) * (drop / links), ry: (i % 2) * (Math.PI / 2), sy: 1.25 });
  const chain = hung.build();
  chain.position.y = TRIPOD.top - 0.03;
  const pot = new Kit();
  kettle(pot, pot, { y: -0.226 * KETTLE_SCALE, s: KETTLE_SCALE });
  const held = pot.build();
  held.position.y = -drop;
  chain.add(held);

  const object = new THREE.Group();
  object.add(k.build(), chain);
  besideLamp(object);
  const spoutAt = v3(0.185, -0.226 + 0.142, 0).multiplyScalar(KETTLE_SCALE);
  let tip = 0;
  return {
    object,
    spout: (out) => held.localToWorld(out.copy(spoutAt)),
    pour() {
      tip = 1;
    },
    update(dt, now) {
      const t = now / 1000;
      tip = Math.max(0, tip - dt * 2.4);
      chain.rotation.z = Math.sin(t * 1.1) * 0.02;
      held.rotation.z = -Math.sin(Math.PI * Math.min(1, tip * 1.15)) * 0.42;
    },
  };
}

/** The mugs a size up from life, like everything else on the tables. */
const MUG_SCALE = 1.5;

/** An enamel mug (cangkir blirik), green with cream speckles and a dark rim, full of amber ginger drink. */
function mugGeometry(): THREE.BufferGeometry {
  const k = new Kit();
  const rand = seeded(53);
  const [r, h] = [0.04, 0.068];
  const green = '#9fd0a4';
  k.add('gloss', G.vessel([[0, 0], [r * 0.9, 0], [r, 0.008], [r, h]], 0.004, 18), green);
  k.add('gloss', G.torus(r - 0.001, 0.0036, Math.PI * 2, 5, 18), '#4f8a78', { y: h, rx: Math.PI / 2 });
  k.add('gloss', G.torus(0.021, 0.0062, Math.PI * 1.1, 6, 12), green, { x: r - 0.003, y: h * 0.52, rz: -Math.PI / 2 - 0.05 * Math.PI });
  for (let i = 0; i < 20; i++) {
    const a = i * 2.39996 + rand() * 0.5;
    const size = 0.0032 + rand() * 0.0032;
    k.add('gloss', G.cyl(size, size, 0.0016, 6), '#fff6e2', { x: Math.cos(a) * (r + 0.0006), y: 0.012 + rand() * (h - 0.022), z: Math.sin(a) * (r + 0.0006), rz: -Math.PI / 2, ry: -a });
  }
  k.add('gloss', G.cyl(r - 0.004, r - 0.004, 0.002, 18), '#f0ae5c', { y: h - 0.01 });
  // A slice of ginger afloat.
  k.add('gloss', G.cyl(0.011, 0.011, 0.003, 10), '#fbe2a4', { x: -0.008, y: h - 0.008, z: 0.01, sx: 1.35, ry: 0.6 });
  const mesh = k.build().children[0] as THREE.Mesh;
  return mesh.geometry.scale(MUG_SCALE, MUG_SCALE, MUG_SCALE);
}

/** The most mugs out at once: every seat in the clearing, and a few still being cleared. */
const MUGS_MAX = 24;

/** The mugs on the tables and on their way there. Each is moved like any object, and they're all drawn in one go. */
export class Mugs {
  readonly object = new THREE.InstancedMesh(mugGeometry(), finishMaterial('gloss'), MUGS_MAX);
  private readonly out: THREE.Object3D[] = [];

  constructor() {
    this.object.count = 0;
    this.object.castShadow = this.object.receiveShadow = true;
    // They're all over the clearing, and how far apart changes all night.
    this.object.frustumCulled = false;
  }

  add(): THREE.Object3D {
    const mug = new THREE.Object3D();
    this.out.push(mug);
    return mug;
  }

  remove(mug: THREE.Object3D) {
    const i = this.out.indexOf(mug);
    if (i >= 0) this.out.splice(i, 1);
    mug.removeFromParent();
  }

  /** Once whatever moves them has moved them this frame. */
  update() {
    this.object.count = Math.min(MUGS_MAX, this.out.length);
    for (let i = 0; i < this.object.count; i++) {
      this.out[i].updateMatrix();
      this.object.setMatrixAt(i, this.out[i].matrix);
    }
    this.object.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// Warm sarongs
// ---------------------------------------------------------------------------

/** How high up a guest's body a sarong sits, in the space of `Character.body`. */
export const NECK = 0.62;

export interface Sarong {
  /** Folded over the railing. This is what flies to a guest and back. */
  hung: THREE.Group;
  /** Where it hangs, in world metres. */
  home: THREE.Vector3;
  /** Round a guest, hanging from the neck down. */
  worn: THREE.Group;
}

interface Cloth {
  base: string;
  motif: string;
  kind: Motif;
  period: number;
}

/** Lurik stripes and the checks of an everyday sarong. Coral stays the stall's own. */
const SARONGS: Cloth[] = [
  { base: '#f6e2b0', motif: '#a594cf', kind: 'check', period: 0.08 },
  { base: '#93a5df', motif: '#fbeccb', kind: 'lurik', period: 0.066 },
  { base: '#f6c6cf', motif: '#c987a5', kind: 'check', period: 0.072 },
  { base: '#bfe3cf', motif: '#6fa99c', kind: 'lurik', period: 0.06 },
  { base: '#cdbdee', motif: '#fff3d8', kind: 'check', period: 0.08 },
];

/**
 * A sheet of cloth `w` across, its pattern painted while it's flat so it follows the cloth, then
 * laid by `lay`: `u` runs across it from the middle and `v` down it, from `v0` to `v1`, in metres.
 */
function sheet(w: number, [v0, v1]: [number, number], nu: number, nv: number, { base, motif, kind, period }: Cloth, lay: (u: number, v: number, out: THREE.Vector3) => void): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, v1 - v0, nu, nv).translate(0, -(v0 + v1) / 2, 0);
  paintMotif(g, base, motif, kind, period);
  const pos = g.attributes.position;
  const p = v3(0, 0, 0);
  for (let i = 0; i < pos.count; i++) {
    lay(pos.getX(i), -pos.getY(i), p);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Half the rail's thickness with the cloth on it, in metres. */
const RAIL_R = 0.039;
/** A folded sarong's width along the railing. */
const FOLDED = 0.16;

/** Folded over a rail along Z, its longer end down the +X side. The origin is the rail's middle. */
function foldedSarong(cloth: Cloth, seed: number): THREE.Group {
  const k = new Kit();
  const phase = seeded(seed)() * 6;
  const drape = (front: number, back: number, lift: number, w: number) => {
    const r = RAIL_R + lift;
    const half = (Math.PI / 2) * r;
    // `v` is 0 on top of the rail for every layer, so the pattern runs on from one to the next.
    k.addPainted('batik', sheet(w, [-half - back, half + front], 8, 48, cloth, (u, v, out) => {
      const down = Math.max(0, Math.abs(v) - half);
      const a = THREE.MathUtils.clamp(v / r, -Math.PI / 2, Math.PI / 2);
      // It hangs in soft folds that open toward the hem.
      const open = down / 0.44;
      const wave = Math.sin(u * 52 + phase) * 0.012 * open + 0.022 * open * open;
      out.set(Math.sin(a) * r + (v > 0 ? wave : -wave * 0.6), Math.cos(a) * r - down, -u * (1 + 0.06 * open));
    }));
  };
  drape(0.33, 0.28, 0.011, FOLDED);
  // The lower half of the fold, tucked in under it and a hand longer.
  drape(0.44, 0.36, 0, FOLDED * 0.82);
  return k.build();
}

/** The outline of a sarong held closed round a guest, from the rolled top edge down: along the cloth, half its width, half its depth, and its height from the neck. */
const ROUND: [v: number, wide: number, deep: number, y: number][] = [
  [0, 0.168, 0.152, 0.002],
  [0.025, 0.194, 0.178, 0.026],
  [0.055, 0.226, 0.204, 0.012],
  [0.1, 0.264, 0.228, -0.028],
  [0.16, 0.289, 0.245, -0.084],
  [0.26, 0.297, 0.252, -0.18],
  [0.36, 0.305, 0.258, -0.276],
  [0.44, 0.313, 0.265, -0.35],
];

/** Held closed round the shoulders, its ends crossing at the front. The origin is at the neck. */
function wornSarong(cloth: Cloth, seed: number): THREE.Group {
  const k = new Kit();
  const phase = seeded(seed)() * 6;
  const [w, len] = [1.72, 0.44];
  const { lerp, smoothstep } = THREE.MathUtils;
  k.addPainted('batik', sheet(w, [0, len], 64, 16, cloth, (u, v, out) => {
    const i = Math.max(1, ROUND.findIndex(([at]) => v <= at + 1e-6));
    const [a, b] = [ROUND[i - 1], ROUND[i]];
    const t = (v - a[0]) / (b[0] - a[0]);
    // Its middle is at the back, and its ends cross at the front, where the outer edge slants down.
    const hem = smoothstep(v, 0.1, len);
    const way = Math.PI + (u / w) * Math.PI * 2.14 + 0.34 * (v / len);
    const fold = 1 + 0.085 * (u / w) + Math.sin(way * 11 + phase) * 0.02 * hem + Math.sin(way * 5 + 2) * 0.014 * hem;
    out.set(Math.sin(way) * lerp(a[1], b[1], t) * fold, lerp(a[3], b[3], t), Math.cos(way) * lerp(a[2], b[2], t) * fold);
  }));
  return k.build();
}

/** How many sarongs hang on the railing. */
export const SARONG_COUNT = SARONGS.length;

/** Sarong `i`, hung over a rail at `home`. */
export function buildSarong(i: number, home: THREE.Vector3): Sarong {
  const cloth = SARONGS[i % SARONGS.length];
  const hung = foldedSarong(cloth, 61 + i);
  hung.position.copy(home);
  const worn = wornSarong(cloth, 71 + i);
  worn.position.y = NECK;
  worn.visible = false;
  return { hung, home, worn };
}

// ---------------------------------------------------------------------------
// Back basket
// ---------------------------------------------------------------------------

export interface BackBasket {
  /** Goes on the wearer's `body`, so it sways with each step. */
  object: THREE.Group;
  /** Over its mouth, in world space, for something on its way in. */
  mouth(out: THREE.Vector3): THREE.Vector3;
  /** Stand these plates in it, the first against the wearer's back. */
  stow(plates: THREE.Object3D[]): void;
}

/** Flat enough that nothing behind Rabbit is in its way at any table (`BASKET` in forestLayout.ts). */
const BASKET_SHAPE: WickerShape = { y: [0.19, 0.5], x: [0.115, 0.15], z: [0.062, 0.083], corners: 2.8 };
/** Its middle, this far behind the wearer's. */
const BASKET_BACK = 0.286;
/** The size of a plate in it, next to one on a table. */
export const STOWED = 0.7;
const SLING = ['#9fb2ea', '#fff1d6', '#8497d8', '#fff1d6', '#9fb2ea'];
/** The sling's stripes, each from one edge to the other as shares of its width. */
const SLING_AT = [0, 0.3, 0.42, 0.58, 0.7, 1];
/** A strap's way from beside the basket's rim over a shoulder, down the chest and back under the arm. */
const STRAP: [x: number, y: number, z: number][] = [
  [0.125, 0.47, -0.2], [0.118, 0.57, -0.168], [0.113, 0.638, -0.085], [0.11, 0.66, 0], [0.113, 0.64, 0.09], [0.12, 0.57, 0.165], [0.132, 0.485, 0.208],
  [0.158, 0.41, 0.19], [0.2, 0.355, 0.118], [0.226, 0.335, 0], [0.205, 0.33, -0.11], [0.15, 0.33, -0.2],
];

/** A strip of the sling along `path`, `width` wide, lying on whatever is `inward` of it. */
function slingStrip(path: THREE.Vector3[], width: number, inward: (p: THREE.Vector3) => THREE.Vector3): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(path);
  const steps = 28;
  const colors = SLING.map((c) => new THREE.Color(c));
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const p = curve.getPoint(i / steps);
    const out = p.clone().sub(inward(p)).normalize();
    return { p, out, side: new THREE.Vector3().crossVectors(out, curve.getTangent(i / steps)).normalize() };
  });
  // Two points at each edge between two colours keep it crisp, and one more tucks each side of the strip in.
  const last = SLING.length * 2 + 1;
  return mesh(
    steps + 1,
    last + 1,
    (i, j) => {
      const { p, out, side } = rows[i];
      const edge = j === 0 || j === last;
      const at = SLING_AT[Math.min(SLING_AT.length - 1, Math.floor(j / 2))];
      return p.clone().addScaledVector(side, (at - 0.5) * width).addScaledVector(out, edge ? -0.012 : 0);
    },
    (_, j) => colors[THREE.MathUtils.clamp(Math.floor((j - 1) / 2), 0, SLING.length - 1)],
  );
}

/**
 * A woven basket in a lurik sling, for carrying on the back (keranjang gendong). Built round the
 * wearer's own origin, facing +Z.
 */
export function buildBackBasket(): BackBasket {
  const k = new Kit();
  const back = { z: -BASKET_BACK };
  k.addPainted('toy', weave(BASKET_SHAPE, { stakes: 16, rows: 6, strand: '#f3cc92', stake: '#dba768' }), back);
  k.addPainted('toy', lining(BASKET_SHAPE, '#c9965a', 0.6), back);
  k.addPainted('toy', rim(BASKET_SHAPE, 0.0125, '#f8dca6', '#b9824c'), back);
  // The sling cradles the basket low on its back, and two straps go over the shoulders.
  const on = outline(BASKET_SHAPE);
  const cradle = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return on(0.14 + t * 0.72, 0.6 - Math.sin(Math.PI * t) * 0.24, 0.0115);
  });
  k.addPainted('fabric', slingStrip(cradle, 0.088, (p) => v3(0, p.y, 0)), back);
  for (const s of [-1, 1]) {
    k.addPainted('fabric', slingStrip(STRAP.map(([x, y, z]) => v3(x * s, y, z)), 0.05, (p) => v3(0, Math.min(p.y, 0.5), 0)));
  }
  const object = k.build();
  return {
    object,
    mouth: (out) => object.localToWorld(out.set(0, BASKET_SHAPE.y[1] + 0.04, -BASKET_BACK)),
    stow(plates) {
      plates.forEach((o, i) => {
        object.add(o);
        // On edge and leaning on the wearer, each turned its own way, with what's left on it facing back.
        o.position.set([-0.016, 0.018, -0.01, 0.014][i], 0.525 + (i % 2) * 0.012, -BASKET_BACK + 0.058 - i * 0.03);
        o.rotation.set(-Math.PI / 2 + 0.3, 0, 0);
        o.rotateY([-0.3, 0.5, 1.2, -0.9][i]);
        o.scale.setScalar(STOWED);
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Bamboo drum
// ---------------------------------------------------------------------------

export interface Drum {
  object: THREE.Group;
  /** The cord it hangs from, up to the tarp. */
  cord: THREE.Group;
  /** Panda takes the stick and gives it three strokes. */
  beat(): void;
  /** Call after the cook's own update: the strokes take over the cook's free arm. */
  update(dt: number): void;
}

/** When each stroke lands, in seconds from `beat`. */
export const STROKES = [0.22, 0.4, 0.58];
const STROKE_S = STROKES[1] - STROKES[0];
/** Seconds Panda takes to turn to the drum, or back to the grill. */
const TURN_S = 0.13;
/** Its middle, in metres from where the cook stands: off the hand without the fan. */
const DRUM_OFF = { x: -0.72, y: 0.7, z: 0.02 };
const DRUM = { len: 0.42, r: 0.066 };
/** Where the stick hangs, from the drum's middle. */
const STICK_AT = { x: 0.15, y: 0.13 };
/** How far Panda turns to it, in radians. */
const DRUM_TURN = -0.25;
/** The arm with the stick raised, and as it lands. */
const RAISED = { x: -2.58, z: -0.6 };
const LANDED = { x: -1.7, z: -1.17 };

/**
 * A slit drum (kentongan) hung on a long cord from the tent, beside the cook. It's of old, reddened
 * bamboo with its ends painted in the stall's colours, so it stands out from the woven wall behind it.
 */
export function buildDrum(cook: Character): Drum {
  const { lerp, clamp, smoothstep } = THREE.MathUtils;
  const face = cook.root.rotation.y;
  const { len, r } = DRUM;
  const top = len / 2;

  const d = new Kit();
  const band = (y: number, h: number, tone: string, out = 1) => d.add('toy', G.cyl(r * out, r * out, h, 22), tone, { y });
  band(0, len, '#c98a5c');
  for (const s of [-1, 1]) {
    band(s * (top - 0.03), 0.062, PAL.coral, 1.03);
    band(s * (top - 0.071), 0.02, PAL.cream, 1.04);
  }
  d.add('toy', G.cyl(r * 0.8, r * 0.8, 0.004, 20), PAL.woodDeep, { y: top });
  // The slit, toward the camera, with the pale wood of the cut round it.
  const slit = (w: number, h: number, out: number, tone: string) => d.add('matte', G.capsule(w, h, 10), tone, { x: Math.SQRT1_2 * (r + out), z: Math.SQRT1_2 * (r + out), ry: Math.PI / 4, sz: 0.3 });
  slit(0.021, 0.16, -0.003, '#eec79a');
  slit(0.013, 0.16, 0, PAL.inkDeep);
  // Two cords off its rim into one that goes up to the tarp.
  const knot = top + 0.1;
  for (const s of [-1, 1]) d.add('satin', G.between(v3(s * 0.045, top - 0.01, 0), v3(0, knot, 0), 0.0045, 5), PAL.ink);
  d.add('satin', G.ball(0.01, 8, 6), PAL.ink, { y: knot });
  const drum = d.build();
  // What they hang from, and a second cord off it for the stick.
  const c = new Kit();
  c.add('satin', G.between(v3(0, knot, 0), v3(0, 1.9, 0), 0.0045, 5), PAL.ink);
  c.add('satin', G.between(v3(0, knot + 0.14, 0), v3(STICK_AT.x, STICK_AT.y + 0.03, 0), 0.0035, 5), PAL.ink);

  // The stick points down, the way a hand holds it. Out of use it hangs between the drum and the cook.
  const st = new Kit();
  st.add('toy', G.cyl(0.0115, 0.0115, 0.28, 8), PAL.woodDeep, { y: -0.11 });
  st.add('toy', G.ball(0.03, 14, 10), PAL.coral, { y: -0.255 });
  const stick = st.build();
  const object = new THREE.Group();
  object.add(drum);
  object.position.copy(cook.root.position).add(v3(DRUM_OFF.x, DRUM_OFF.y, DRUM_OFF.z));
  const cord = c.build();
  cord.position.copy(object.position);
  const hang = () => {
    object.add(stick);
    stick.position.set(STICK_AT.x, STICK_AT.y, 0);
  };
  hang();

  let clock = Infinity;
  let turned = 0;
  let landed = 0;
  /** Seconds since the last stroke. The drum's swing dies down with it. */
  let since = Infinity;
  return {
    object,
    cord,
    beat() {
      clock = landed = 0;
    },
    update(dt) {
      clock += dt;
      since += dt;
      const was = turned;
      turned = clamp(turned + (clock < STROKES[STROKES.length - 1] + 0.05 ? dt : -dt) / TURN_S, 0, 1);
      if (clock >= STROKES[landed]) {
        landed++;
        since = 0;
      }
      drum.rotation.z = since < 2 ? -Math.sin(since * 17) * Math.exp(-since * 4) * 0.16 : 0;
      const { armL, head, root } = cook;
      if (turned > 0 && !was) {
        armL.add(stick);
        stick.position.set(0, -0.21, 0);
      } else if (!turned && was) hang();
      const on = smoothstep(turned, 0, 1);
      root.rotation.y = face + DRUM_TURN * on;
      if (!on) return;
      // Up beside the head, then down faster and faster until it lands.
      const u = clamp((clock - STROKES[0]) / STROKE_S + 1, 0, STROKES.length);
      const part = u === STROKES.length ? 1 : u % 1;
      const down = part < 0.5 ? 1 - smoothstep(part, 0, 0.5) : (part * 2 - 1) ** 2;
      armL.rotation.x = lerp(armL.rotation.x, lerp(RAISED.x, LANDED.x, down), on);
      armL.rotation.z = lerp(armL.rotation.z, lerp(RAISED.z, LANDED.z, down), on);
      head.rotation.x = down * 0.08 * on;
    },
  };
}

// ---------------------------------------------------------------------------
// Campfire songs
// ---------------------------------------------------------------------------

/** Pale blue, so the honey wood of the guitar stands out. */
const SINGER_OUTFIT: OutfitSpec = { top: '#c3d2f4', legs: '#7a7392', shoes: '#b08a72', socks: PAL.cream, extra: 'scarf', trim: '#ffe6b4' };
const SEAT = { len: 0.6, r: 0.165 };

/** A bear with a guitar, sitting on a log and facing +Z. */
export function buildSinger(): Busker {
  const character = new Character({ species: 'bear', outfit: SINGER_OUTFIT });
  character.pose = 'sit';
  // The forest's music is slower than the town's.
  character.strumRate = 0.83;
  const singer = buildMusician(character, seatOffset(SEAT.r * 2 - 0.01), 1.38);
  const k = new Kit();
  log(k, SEAT.len, SEAT.r, { y: SEAT.r - 0.01, z: -0.02 }, { around: 22, ends: 1.18 });
  singer.object.add(k.build());
  return singer;
}

// ---------------------------------------------------------------------------
// Trail lanterns
// ---------------------------------------------------------------------------

export interface TrailLantern {
  object: THREE.Group;
  /** Where its flame is, in the lantern's own space. */
  flame: THREE.Vector3;
  update(now: number): void;
}

/** The post's bend, from its foot to the tip the lantern hangs from: across and up, in metres. */
const CROOK: [x: number, y: number][] = [[-0.06, -0.04], [-0.1, 0.45], [-0.115, 0.85], [-0.08, 1.12], [0, 1.24], [0.075, 1.235], [0.11, 1.17]];
const LANTERN = { r: 0.078, h: 0.22 };

/** A lantern woven from split bamboo, hanging from a thin culm bent over at the top. It hangs to the +X side. */
export function buildTrailLantern(i: number): TrailLantern {
  const k = new Kit();
  const curve = CROOK.map(([x, y]) => v3(x, y, 0));
  k.add('toy', G.limb(curve, 0.025, 0.011, 10, 26), PAL.bamboo);
  for (const [x, y, r] of [[-0.082, 0.2, 0.0235], [-0.103, 0.5, 0.021], [-0.113, 0.78, 0.0185]]) k.add('toy', G.cyl(r * 1.12, r * 1.12, 0.018, 12), PAL.bambooDark, { x, y });

  const { r, h } = LANTERN;
  const tip = CROOK[CROOK.length - 1];
  const w = new Kit();
  const top = -0.06;
  const mid = top - 0.025 - h / 2;
  w.add('toy', G.between(v3(0, 0.01, 0), v3(0, top, 0), 0.004, 5), PAL.ink);
  w.add('toy', G.lathe([[0.001, 0.03], [0.03, 0.026], [0.07, 0.008], [0.09, -0.008], [0.088, -0.022], [0.001, -0.022]].reverse() as [number, number][], 22), PAL.woodDark, { y: top });
  w.add('toy', G.cyl(0.085, 0.08, 0.02, 22), PAL.woodDark, { y: mid - h / 2 - 0.006 });
  for (let j = 0; j < 9; j++) {
    const a = (j / 9) * Math.PI * 2 + 0.2;
    w.add('toy', G.box(0.014, h, 0.005, 0.002), '#c08a55', { x: Math.sin(a) * r, y: mid, z: Math.cos(a) * r, ry: a });
  }
  for (let j = 0; j < 4; j++) w.add('toy', G.torus(r + 0.001, 0.0055, Math.PI * 2, 5, 24), '#b27c49', { y: mid + ((j + 0.5) / 4 - 0.5) * h, rx: Math.PI / 2, sz: 1.3 });
  // Brightest halfway up, where the flame is.
  const shade = G.lathe([-0.5, -0.25, 0, 0.25, 0.5].map((y) => [r - 0.01, y * h]), 20);
  w.addPainted('glow', paintRows(shade, ['#f2a95c', '#ffd58c', '#fff3c9', '#ffe0a0', '#f5b468'].map((c, j) => new THREE.Color(c).multiplyScalar([0.95, 1.25, 1.75, 1.3, 0.95][j]))), { y: mid });
  const hung = w.build();
  hung.position.set(tip[0], tip[1], 0);

  const object = new THREE.Group();
  object.add(k.build(), hung);
  besideLamp(object);
  return {
    object,
    flame: v3(tip[0], tip[1] + mid, 0),
    update(now) {
      const t = now / 1000 + i * 2.1;
      hung.rotation.set(Math.sin(t * 0.9) * 0.035, 0, Math.sin(t * 1.25) * 0.05);
    },
  };
}
