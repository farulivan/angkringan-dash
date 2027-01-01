import * as THREE from 'three';
import { seeded } from '../../view/art';
import { G, Kit, besideLamp, finishMaterial, paintMotif, type Motif } from '../geom';
import { PAL } from '../materials';
import { kettle } from './stall';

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
