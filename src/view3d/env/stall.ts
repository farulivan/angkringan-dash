import * as THREE from 'three';
import { seeded } from '../../view/art';
import { G, Kit, paintGradient, paintRadial, paintSplit, xform, type Xform } from '../geom';
import { PAL, bannerTexture, gedekTexture } from '../materials';
import { nasiKucingGeometry, plateGeometry } from './ware';
import { COUNTER_Y } from '../plan';

/**
 * The angkringan: a wooden pushcart (gerobak) under a striped tarp on bamboo poles. Three kettles
 * sit on a charcoal stove at one end, keeping water hot for tea, ginger drinks and kopi joss, and
 * a round charcoal grill in front of the vendor warms satay to order. The rest of the cart top is
 * the day's food the way an angkringan lays it out: stainless trays of satay, tempe, tofu and
 * chicken along the front, nasi kucing heaped in a basket behind them, and stacked plates by the
 * grill. Built facing +X (the side guests are served from) with its length along Z, centred on
 * the origin. Metres.
 */
export const STALL = {
  /** The tent's span along Z. */
  length: 4.2,
  /** Front face of the cart. */
  counterX: 0.62,
  /** Top of the cart, where plates wait. */
  counterY: COUNTER_Y,
  /**
   * The vendor stands on a step behind the cart, high enough that the face clears the food and
   * the hands reach the cart top.
   */
  stepY: 0.4,
  eaveY: 2.8,
  ridgeY: 3.22,
  frontX: 0.95,
  backX: -1.2,
  ridgeX: -0.12,
};

export interface StallParts {
  group: THREE.Group;
  /** Where the vendor stands, local. */
  cookSpot: THREE.Vector3;
  /** The cloth banner across the front. */
  sign: THREE.Object3D;
  /** Light sources, local: the petromax, then the glow of the charcoal in the stove and grill. */
  lamps: THREE.Vector3[];
  /** Kettle spouts, where steam rises, local. */
  steam: THREE.Vector3[];
  /** The grill, where smoke rises, local. */
  smoke: THREE.Vector3[];
  /** The Extra Grill's satay grill, its own piece of the cart, and the point it stands on, local. */
  sate?: { object: THREE.Object3D; base: THREE.Vector3 };
  /** Embers breathe and the middle kettle's lid rattles; `roaring` while a fan blows on them. */
  update(now: number, roaring?: boolean): void;
}

/** The cart body under the food, separate from the tent around it. */
const CART = { z0: -1.55, z1: 1.25, back: -0.26, front: 0.62, bottom: 0.4, top: 0.89 };
const HALF = STALL.length / 2;
/** The tarp's stripe: the stall's coral, a shade softer because it covers so much of the frame. */
const TARP = '#ee9f94';
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);
/** Stainless steel for the trays and spoons, a shade darker inside a tray. */
const STEEL = '#d7dae6';
const STEEL_IN = '#c3c7d7';
/** The grill's wire grate. */
const GRATE = '#7f7a92';

/** A bamboo pole between two points, with darker rings at the nodes. */
function bamboo(kit: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  kit.add('toy', G.between(a, b, r, 12), PAL.bamboo);
  const len = a.distanceTo(b);
  for (let d = 0.38; d < len - 0.1; d += 0.42) {
    const p = a.clone().lerp(b, d / len);
    kit.add('toy', G.between(p.clone().addScaledVector(b.clone().sub(a).normalize(), -0.012), p.clone().addScaledVector(b.clone().sub(a).normalize(), 0.012), r * 1.12, 12), PAL.bambooDark);
  }
}

/** Height and sag of the tarp at slope position v (0 ridge, 1 eave) and length position z. */
function tarpY(v: number, z: number) {
  const bay = (((z + HALF) / (STALL.length / 4)) % 1 + 1) % 1;
  return STALL.ridgeY - (STALL.ridgeY - STALL.eaveY) * v - 0.04 * Math.sin(Math.PI * bay) * Math.sin(Math.PI * Math.min(1, v * 1.15)) - 0.02 * Math.sin(Math.PI * v);
}

/** One stripe of one slope of the tarp, from z0 to z1. Built so its top side faces up. */
function tarpStripe(edgeX: number, z0: number, z1: number): THREE.BufferGeometry {
  const segU = 6;
  const segV = 10;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= segV; j++) {
    const v = j / segV;
    for (let i = 0; i <= segU; i++) {
      const z = z0 + ((z1 - z0) * i) / segU;
      pos.push(STALL.ridgeX + v * (edgeX - STALL.ridgeX), tarpY(v, z), z);
    }
  }
  const stride = segU + 1;
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * stride + i;
      idx.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Flip the winding if the first normal points down, so both slopes face the sky.
  if (g.attributes.normal.getY(0) < 0) {
    const arr = g.index!.array as Uint16Array | Uint32Array;
    for (let k = 0; k < arr.length; k += 3) [arr[k + 1], arr[k + 2]] = [arr[k + 2], arr[k + 1]];
    g.computeVertexNormals();
  }
  return g;
}

/** A scalloped flap of the front valance under one stripe, facing +X. */
function valance(z0: number, z1: number, drop = 0.2, dip = 0.08): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-z1, 0);
  s.lineTo(-z0, 0);
  s.lineTo(-z0, -drop);
  s.quadraticCurveTo(-(z0 + z1) / 2, -drop - dip * 2, -z1, -drop);
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 8);
  g.rotateY(Math.PI / 2);
  return g;
}

/**
 * An aluminium kettle (ceret), squat and slightly conical, sooted where it sits in the charcoal,
 * with a thick spout along +X and a handle arching over the lid. `lid` receives the lid instead
 * of the body kit, so one lid can rattle on its own.
 */
export function kettle(kit: Kit, lid: Kit, at: Xform) {
  const body = G.lathe([[0.0005, 0], [0.1, 0], [0.108, 0.012], [0.104, 0.06], [0.092, 0.108], [0.072, 0.142], [0.052, 0.156]], 28);
  kit.addPainted('satin', xform(paintGradient(body, PAL.soot, PAL.alu, 0.0, 0.075), at));
  const spout = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(v3(0.07, 0.035, 0), v3(0.155, 0.045, 0), v3(0.18, 0.13, 0)), 12, 0.016, 8);
  kit.add('satin', xform(spout, at), PAL.alu);
  const handle = xform(G.torus(0.074, 0.009, Math.PI, 6, 18), { y: 0.142 });
  kit.add('satin', xform(handle, at), '#9ea2b4');
  kit.add('toy', xform(G.capsule(0.014, 0.04, 6), { rz: Math.PI / 2, y: 0.218 }), PAL.woodDark, at);
  lid.add('satin', xform(xform(G.cyl(0.054, 0.056, 0.012, 20), { y: 0.162 }), at), PAL.alu);
  lid.add('satin', xform(xform(G.ball(0.05, 16, 8), { sy: 0.28, y: 0.168 }), at), PAL.alu);
  lid.add('satin', xform(xform(G.ball(0.014, 10, 8), { y: 0.186 }), at), PAL.woodDark);
}

/** A glass jar (toples) of something, with a coloured lid. */
function toples(kit: Kit, x: number, y: number, z: number, fill: string, lid: string) {
  const body = G.lathe([[0.0005, 0], [0.055, 0], [0.062, 0.012], [0.062, 0.14], [0.05, 0.16], [0.044, 0.17]], 20);
  kit.addPainted('gloss', paintSplit(body, '#e4ebf5', fill, 0.105), { x, y, z });
  kit.add('satin', G.cyl(0.05, 0.05, 0.028, 18), lid, { x, y: y + 0.182, z });
}

/**
 * A shallow stainless tray (nampan) on the cart top, `w` along X and `d` along Z: a floor, four
 * low walls and a rolled rim, open so the food sits down inside it.
 */
function steelTray(kit: Kit, top: number, x: number, z: number, w: number, d: number, h = 0.034) {
  const t = 0.005;
  kit.add('satin', G.box(w, t, d), STEEL_IN, { x, y: top + t / 2, z });
  for (const s of [-1, 1]) {
    kit.add('satin', G.box(t, h, d), STEEL, { x: x + s * (w / 2 - t / 2), y: top + h / 2, z });
    kit.add('satin', G.box(w, h, t), STEEL, { x, y: top + h / 2, z: z + s * (d / 2 - t / 2) });
    kit.add('satin', G.between(v3(x + (s * w) / 2, top + h, z - d / 2), v3(x + (s * w) / 2, top + h, z + d / 2), 0.0055, 6), STEEL);
    kit.add('satin', G.between(v3(x - w / 2, top + h, z + (s * d) / 2), v3(x + w / 2, top + h, z + (s * d) / 2), 0.0055, 6), STEEL);
  }
}

type Sate = 'usus' | 'puyuh' | 'ati';
/** Two tones per kind so a tray of them doesn't read as one lump. Braised in palm sugar (bacem), so warm browns. */
const SATE_TONES: Record<Sate, [string, string]> = {
  usus: ['#d69c74', '#c98d68'],
  puyuh: ['#dfb68e', '#e9c7a0'],
  ati: ['#a2705f', '#8f6156'],
};

/**
 * One satay: three pieces on a bamboo skewer, from the food end at `base` along `dir`. Usus is
 * chicken intestine coiled round the stick, puyuh are quail eggs, ati is liver and gizzard.
 */
function sate(kit: Kit, kind: Sate, base: THREE.Vector3, dir: THREE.Vector3, seed: number) {
  const d = dir.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
  const along = (g: THREE.BufferGeometry, t: number) => g.applyQuaternion(q).translate(base.x + d.x * t, base.y + d.y * t, base.z + d.z * t);
  const len = 0.19;
  kit.add('toy', along(G.cyl(0.004, 0.004, len, 5), len / 2), PAL.woodLight);
  const [a, b] = SATE_TONES[kind];
  for (let i = 0; i < 3; i++) {
    const piece =
      kind === 'usus'
        ? xform(G.torus(0.012, 0.0075, Math.PI * 2, 6, 12), { rx: Math.PI / 2 + (i % 2 ? 0.3 : -0.3) })
        : kind === 'puyuh'
          ? xform(G.ball(0.0155, 10, 8), { sy: 1.15 })
          : xform(G.ball(0.017, 6, 4), { sx: 1.25, sz: 0.8, ry: seed * 1.7 + i });
    kit.add('satin', along(piece, 0.022 + i * 0.03), (seed + i) % 2 ? a : b);
  }
}

/**
 * A tray of one kind of satay, piled so the skewers stand up in a fan. They lean away from the
 * camera, which draws them upright on screen, the way a row of trays looks from a bench.
 */
function satayTray(kit: Kit, top: number, x: number, z: number, w: number, d: number, kind: Sate, seed: number) {
  steelTray(kit, top, x, z, w, d);
  const rnd = seeded(seed * 7919 + 17);
  const rows = 3;
  const cols = 4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const el = 0.85 + rnd() * 0.25;
      const az = -0.75 * Math.PI + (c / (cols - 1) - 0.5) * 0.7 + (rnd() - 0.5) * 0.3;
      const dir = v3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
      const bx = x - w / 2 + 0.07 + (r / (rows - 1)) * (w - 0.1) + (rnd() - 0.5) * 0.02;
      const bz = z - d / 2 + 0.06 + (c / (cols - 1)) * (d - 0.08) + (rnd() - 0.5) * 0.015;
      sate(kit, kind, v3(bx, top + 0.008 + r * 0.005, bz), dir, seed + r * cols + c);
    }
  }
}

/** Tempe bacem: slabs of tempeh braised in palm sugar, laid overlapping in rows. */
function tempeTray(kit: Kit, top: number, x: number, z: number, w: number, d: number) {
  steelTray(kit, top, x, z, w, d);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const at = { x: x - w / 2 + 0.05 + r * 0.08, y: top + 0.016 + c * 0.006, z: z + d / 2 - 0.035 - c * 0.034, rx: -0.35, ry: ((r + c) % 3 - 1) * 0.08 };
      kit.add('satin', G.box(0.07, 0.016, 0.048, 0.007), (r + c) % 2 ? '#b8835f' : '#a9775a', at);
    }
  }
}

/** Tahu bacem: tofu braised golden, in a layer of cubes with a few piled on top. */
function tahuTray(kit: Kit, top: number, x: number, z: number, w: number, d: number) {
  steelTray(kit, top, x, z, w, d);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      const at = { x: x - w / 2 + 0.04 + r * 0.06, y: top + 0.021, z: z - d / 2 + 0.035 + c * 0.052, ry: (((r * 3 + c) % 3) - 1) * 0.15 };
      kit.add('satin', G.box(0.046, 0.034, 0.042, 0.009), (r + c) % 2 ? '#e2ab6c' : '#d69c5e', at);
    }
  }
  for (let i = 0; i < 3; i++) {
    kit.add('satin', G.box(0.046, 0.034, 0.042, 0.009), '#e8b77c', { x: x - 0.06 + i * 0.06, y: top + 0.052, z: z + (i - 1) * 0.02, ry: 0.5 + i * 0.6, rx: 0.18 });
  }
}

/**
 * Chicken, braised then fried golden: drumsticks with their bones propped up on each other and
 * pointing away from the camera, so the bone ends show and they read as chicken.
 */
function ayamTray(kit: Kit, top: number, x: number, z: number, w: number, d: number) {
  steelTray(kit, top, x, z, w, d);
  const rnd = seeded(4242);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const base = v3(x - w / 2 + 0.085 + r * 0.095 + (rnd() - 0.5) * 0.015, top + 0.022 + r * 0.008, z - d / 2 + 0.045 + c * ((d - 0.07) / 2));
      const az = -0.75 * Math.PI + (c - 1) * 0.35 + (rnd() - 0.5) * 0.3;
      const el = 0.32 + rnd() * 0.15;
      const dir = v3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
      const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
      const at = (g: THREE.BufferGeometry, t: number) => g.applyQuaternion(q).translate(base.x + dir.x * t, base.y + dir.y * t, base.z + dir.z * t);
      kit.add('satin', at(xform(G.ball(1, 12, 9), { sx: 0.028, sy: 0.045, sz: 0.026 }), 0), (r + c) % 2 ? '#d8995f' : '#cc8b55');
      kit.add('toy', at(G.capsule(0.0078, 0.03, 6), 0.06), '#f3e6d2');
      kit.add('toy', at(G.ball(0.0125, 8, 6), 0.08), '#f3e6d2');
    }
  }
}

/**
 * Nasi kucing heaped in a plastic basket, the stall's namesake: fist-sized packets of rice with a
 * little sambal and fish, in banana leaf and paper. The basket's slatted sides show the packets.
 */
function riceBasket(kit: Kit, top: number, x: number, z: number) {
  const w = 0.27;
  const d = 0.37;
  const h = 0.085;
  const rim = PAL.rose;
  const slat = '#e9a3b3';
  kit.add('toy', G.box(w, 0.008, d, 0.004), slat, { x, y: top + 0.004, z });
  for (const s of [-1, 1]) {
    kit.add('toy', G.box(0.014, 0.016, d + 0.004, 0.006), rim, { x: x + (s * w) / 2, y: top + h - 0.008, z });
    kit.add('toy', G.box(w + 0.004, 0.016, 0.014, 0.006), rim, { x, y: top + h - 0.008, z: z + (s * d) / 2 });
    kit.add('toy', G.box(0.01, 0.018, d, 0.004), rim, { x: x + s * (w / 2 - 0.001), y: top + 0.009, z });
    kit.add('toy', G.box(w, 0.018, 0.01, 0.004), rim, { x, y: top + 0.009, z: z + s * (d / 2 - 0.001) });
    for (let i = 0; i < 11; i++) kit.add('toy', G.box(0.007, h - 0.03, 0.014), slat, { x: x + s * (w / 2 - 0.002), y: top + h / 2, z: z - d / 2 + 0.02 + (i * (d - 0.04)) / 10 });
    for (let i = 0; i < 8; i++) kit.add('toy', G.box(0.014, h - 0.03, 0.007), slat, { x: x - w / 2 + 0.02 + (i * (w - 0.04)) / 7, y: top + h / 2, z: z + s * (d / 2 - 0.002) });
  }
  // A full layer, then a heap above the rim.
  const pile: [number, number, number, number][] = [];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) pile.push([(i - 0.5) * 0.115, 0.03, (j - 1.5) * 0.082, (i + j) % 2 ? 0.12 : -0.1]);
  pile.push([-0.05, 0.07, -0.08, 0.5], [0.06, 0.07, -0.05, -0.3], [-0.04, 0.07, 0.06, 0.9], [0.05, 0.07, 0.1, 0.2], [0.0, 0.07, -0.15, 1.3], [0.01, 0.105, 0.0, 0.4], [-0.03, 0.1, -0.1, 1.1]);
  pile.forEach(([px, py, pz, ry], i) => {
    kit.addPainted('toy', nasiKucingGeometry(), { x: x + px, y: top + py, z: z + pz, ry, rz: ((i % 3) - 1) * 0.12, rx: ((i % 2) - 0.5) * 0.14 });
  });
}

/** Lemper and pepes in banana leaf, each pinned with a sliver of bamboo, on a small bamboo tray. */
function leafParcels(kit: Kit, top: number, x: number, z: number) {
  kit.add('toy', G.vessel([[0, 0], [0.11, 0], [0.135, 0.022]], 0.008, 28), PAL.bamboo, { x, y: top, z });
  kit.add('toy', G.torus(0.135, 0.008, Math.PI * 2, 6, 28), PAL.bambooDark, { x, y: top + 0.022, z, rx: Math.PI / 2 });
  const spots: [number, number, number, number][] = [[-0.05, 0.024, -0.045, 0.3], [0.05, 0.024, -0.05, -0.2], [0.0, 0.024, 0.06, 1.4], [-0.065, 0.024, 0.045, 1.0], [0.07, 0.024, 0.04, 2.0], [0.0, 0.054, -0.01, 0.8]];
  for (const [px, py, pz, ry] of spots) {
    const at = { x: x + px, y: top + py, z: z + pz, ry };
    kit.add('toy', G.box(0.09, 0.03, 0.048, 0.014, 2), PAL.banana, at);
    kit.add('toy', G.box(0.092, 0.005, 0.014, 0.002), PAL.bananaDark, { ...at, y: at.y + 0.014 });
    for (const e of [-1, 1]) {
      kit.add('toy', G.cyl(0.0022, 0.0022, 0.05, 4), PAL.woodLight, { x: at.x + Math.cos(ry) * e * 0.034, y: at.y + 0.008, z: at.z - Math.sin(ry) * e * 0.034 });
    }
  }
}

/** A small bowl of sambal or sweet soy with a spoon in it. */
function sauceBowl(kit: Kit, top: number, x: number, z: number, sauce: string) {
  kit.addPainted('gloss', paintRadial(G.vessel([[0, 0], [0.028, 0], [0.048, 0.022], [0.054, 0.032]], 0.004, 24), PAL.porcelain, PAL.periwinkle, 0.048, 0.024), { x, y: top, z });
  kit.add('satin', G.cyl(0.045, 0.045, 0.004, 20), sauce, { x, y: top + 0.025, z });
  kit.add('satin', G.between(v3(x - 0.012, top + 0.028, z + 0.006), v3(x + 0.05, top + 0.08, z - 0.03), 0.0032, 5), STEEL);
  kit.add('satin', G.ball(0.011, 8, 6), STEEL, { x: x - 0.012, y: top + 0.03, z: z + 0.006, sy: 0.4 });
}

/** A stack of enamel plates, a little out of true the way a real stack is. */
function plateStack(kit: Kit, top: number, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) kit.addPainted('gloss', plateGeometry(0.86), { x: x + Math.sin(i * 2.1) * 0.004, y: top + i * 0.0125, z: z + Math.cos(i * 1.7) * 0.004 });
}

/** Woven bamboo plate holders, each lined with a sheet of paper when it's served. */
function holderStack(kit: Kit, top: number, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    const y = top + i * 0.012;
    const at = { x: x + Math.sin(i * 1.3) * 0.005, y, z: z + Math.cos(i * 2.3) * 0.005 };
    kit.add('toy', G.vessel([[0, 0], [0.1, 0], [0.13, 0.02], [0.138, 0.026]], 0.006, 28), i % 2 ? PAL.bamboo : '#e3cf96', at);
    kit.add('toy', G.torus(0.138, 0.0065, Math.PI * 2, 5, 28), PAL.bambooDark, { ...at, y: y + 0.026, rx: Math.PI / 2 });
  }
  kit.add('cloth', G.box(0.16, 0.002, 0.16), PAL.paper, { x, y: top + (n - 1) * 0.012 + 0.008, z, ry: 0.5 });
}

/**
 * The round charcoal grill the vendor warms satay on to order, low like a yakiniku table grill: a
 * shallow clay brazier with a metal band, a wire grate over live coals, and an air hole glowing at
 * the front. Low enough that the vendor can fan it from behind. Satay, tempe and a knob of ginger
 * for the wedang are on it. Coals and the air hole go into `embers` so they breathe with the
 * stove's. Returns where the smoke rises from, local.
 */
export function charcoalGrill(kit: Kit, embers: Kit, top: number, x: number, z: number): THREE.Vector3 {
  const R = 0.175;
  const h = 0.065;
  const pot = G.vessel([[0, 0], [R - 0.025, 0], [R - 0.01, 0.012], [R - 0.004, 0.05], [R, h]], 0.016, 36);
  kit.addPainted('toy', paintGradient(pot, PAL.terracotta, '#a9776f', 0.02, h), { x, y: top, z });
  kit.add('satin', G.torus(R + 0.002, 0.009, Math.PI * 2, 6, 40), '#8c87a0', { x, y: top + h + 0.002, z, rx: Math.PI / 2 });
  embers.add('glow', G.box(0.012, 0.018, 0.05, 0.005), PAL.ember, { x: x + R - 0.004, y: top + 0.026, z }, 1.4);
  kit.add('matte', G.cyl(R - 0.03, R - 0.03, 0.01, 24), PAL.soot, { x, y: top + 0.03, z });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const r = 0.02 + (i % 4) * 0.032;
    const at = { x: x + Math.cos(a) * r, y: top + 0.038 + (i % 3) * 0.004, z: z + Math.sin(a) * r, sy: 0.6, ry: a };
    if (i % 3 === 0) kit.add('matte', G.ball(0.022, 7, 5), PAL.soot, at);
    else embers.add('glow', G.ball(0.02, 7, 5), i % 2 ? '#ff8a52' : PAL.ember, at, 1.3);
  }
  const gy = top + h + 0.007;
  for (let i = -4; i <= 4; i++) {
    const dx = i * 0.034;
    const half = Math.sqrt((R - 0.012) ** 2 - dx * dx);
    kit.add('satin', G.between(v3(x + dx, gy, z - half), v3(x + dx, gy, z + half), 0.0032, 5), GRATE);
  }
  kit.add('satin', G.torus(R - 0.01, 0.005, Math.PI * 2, 5, 40), GRATE, { x, y: gy, z, rx: Math.PI / 2 });
  // Skewers lie across the bars with their handles out toward the front.
  const lie = v3(1, 0.04, 0);
  sate(kit, 'usus', v3(x - 0.1, gy + 0.012, z - 0.065), lie, 3);
  sate(kit, 'ati', v3(x - 0.1, gy + 0.012, z - 0.012), lie, 4);
  sate(kit, 'puyuh', v3(x - 0.1, gy + 0.012, z + 0.04), lie, 5);
  kit.add('satin', G.box(0.065, 0.014, 0.045, 0.006), '#a9775a', { x: x - 0.055, y: gy + 0.01, z: z + 0.105, ry: 0.3 });
  // Ginger, charred on the coals before it is crushed into the drink.
  for (let k = 0; k < 3; k++) {
    kit.add('toy', G.capsule(0.011, 0.026, 6), k ? '#d9b57f' : '#c7a06c', { x: x + 0.05 + k * 0.022, y: gy + 0.01, z: z + 0.1 - k * 0.012, rz: Math.PI / 2, ry: 0.4 + k * 0.7 });
  }
  return v3(x, gy + 0.05, z);
}

/**
 * The vendor's woven bamboo fan for the charcoal, built to sit in a hand: the handle runs from the
 * fist along -Y, with the blade beyond it, face along Z.
 */
export function bambooFan(): THREE.Group {
  const k = new Kit();
  k.add('toy', G.cyl(0.008, 0.008, 0.16, 6), PAL.bambooDark, { y: -0.06 });
  k.add('toy', G.box(0.14, 0.15, 0.012, 0.006), PAL.bamboo, { y: -0.2 });
  k.add('toy', G.box(0.146, 0.01, 0.016, 0.004), PAL.bambooDark, { y: -0.125 });
  return k.build();
}

/**
 * The Extra Grill: a long satay grill (panggangan sate), a tin trough of live coals with a row of
 * skewers lying across it, handles out toward the front. Long and narrow, so it never reads as a
 * copy of the round grill beside it. Coals and air holes go into `embers`. Returns where its smoke
 * rises from, local.
 */
function sateGrill(kit: Kit, embers: Kit, top: number, x: number, z: number): THREE.Vector3 {
  const w = 0.15;
  const l = 0.34;
  const h = 0.07;
  const tin = '#8c87a0';
  kit.add('satin', G.box(w, 0.012, l, 0.004), tin, { x, y: top + 0.006, z });
  for (const s of [-1, 1]) {
    kit.add('satin', G.box(0.012, h, l + 0.012, 0.004), tin, { x: x + (s * w) / 2, y: top + h / 2, z });
    kit.add('satin', G.box(w, h, 0.012, 0.004), tin, { x, y: top + h / 2, z: z + (s * l) / 2 });
    kit.add('satin', G.cyl(0.008, 0.008, l + 0.02, 8), GRATE, { x: x + (s * w) / 2, y: top + h + 0.004, z, rx: Math.PI / 2 });
  }
  // A bed of coals, glowing between the black lumps, and air holes along the front wall.
  kit.add('matte', G.box(w - 0.02, 0.012, l - 0.02), PAL.soot, { x, y: top + h - 0.03, z });
  for (let i = 0; i < 16; i++) {
    const at = { x: x - w / 2 + 0.03 + (i % 3) * 0.045, y: top + h - 0.02 + (i % 2) * 0.004, z: z - l / 2 + 0.03 + Math.floor(i / 3) * 0.058, sy: 0.6, ry: i };
    if (i % 3 === 1) kit.add('matte', G.ball(0.02, 7, 5), PAL.soot, at);
    else embers.add('glow', G.ball(0.019, 7, 5), i % 2 ? '#ff8a52' : PAL.ember, at, 1.3);
  }
  for (let i = 0; i < 4; i++) embers.add('glow', G.cyl(0.009, 0.009, 0.006, 10), PAL.ember, { x: x + w / 2 + 0.005, y: top + 0.024, z: z - l / 2 + 0.06 + i * 0.073, rz: Math.PI / 2 }, 1.4);
  // Six skewers across the trough, the meat over the coals and the sticks out to the front.
  const kinds: Sate[] = ['ati', 'usus', 'puyuh'];
  for (let i = 0; i < 6; i++) sate(kit, kinds[i % 3], v3(x - w / 2 - 0.01, top + h + 0.012, z - l / 2 + 0.03 + i * 0.056), v3(1, 0.05, 0), 20 + i);
  return v3(x - 0.03, top + h + 0.03, z);
}

/**
 * A petromax pressure lamp hanging from a cord: brass tank, bright glass globe and a vented hood.
 * `at` is the globe's centre and `cordTop` the height the cord hangs from.
 */
export function petromax(kit: Kit, glow: Kit, at: THREE.Vector3, cordTop: number) {
  const { x, y, z } = at;
  kit.add('satin', G.between(v3(x, cordTop, z), v3(x, y + 0.2, z), 0.005, 4), PAL.ink);
  kit.add('satin', G.torus(0.022, 0.005, Math.PI * 2, 4, 10), PAL.steel, { x, y: y + 0.2, z });
  kit.add('satin', G.cone(0.1, 0.07, 18), PAL.alu, { x, y: y + 0.13, z });
  kit.add('satin', G.cyl(0.022, 0.03, 0.05, 10), PAL.alu, { x, y: y + 0.18, z });
  glow.addPainted('glow', paintGradient(G.lathe([[0.04, 0], [0.068, 0.03], [0.07, 0.06], [0.06, 0.09], [0.04, 0.1]], 20), '#fff4dc', '#ffe2b0', 0, 0.1, 2.0), { x, y: y - 0.02, z });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    kit.add('satin', G.cyl(0.004, 0.004, 0.12, 4), PAL.alu, { x: x + Math.cos(a) * 0.075, y: y + 0.035, z: z + Math.sin(a) * 0.075 });
  }
  kit.add('satin', G.cyl(0.085, 0.09, 0.07, 20), PAL.honeyDeep, { x, y: y - 0.06, z });
  kit.add('satin', G.cyl(0.012, 0.012, 0.05, 8), PAL.honeyDeep, { x: x + 0.09, y: y - 0.06, z, rz: Math.PI / 2 });
}

export interface StallOptions {
  /** The Extra Grill perk's long satay grill, on the cart top. */
  sateGrill?: boolean;
  /** The place stands the cart as its mirror image, so the banner's lettering is laid on backwards to read right. */
  mirrored?: boolean;
}

export function buildStall(kind: string, name: string, opts: StallOptions = {}): StallParts {
  const kit = new Kit();
  const S = STALL;
  const cz = (CART.z0 + CART.z1) / 2;
  const clen = CART.z1 - CART.z0;
  const cx = (CART.back + CART.front) / 2;
  const cw = CART.front - CART.back;

  // --- The cart -------------------------------------------------------------------------------
  kit.add('toy', G.box(cw, CART.top - CART.bottom, clen, 0.035), PAL.woodMid, { x: cx, y: (CART.top + CART.bottom) / 2, z: cz });
  // Teak frame on the front face, so the cart reads as built from boards.
  for (const y of [CART.bottom + 0.03, CART.top - 0.03]) kit.add('toy', G.box(0.03, 0.05, clen + 0.02, 0.012), PAL.woodDark, { x: CART.front + 0.01, y, z: cz });
  for (const z of [CART.z0 + 0.04, CART.z1 - 0.04]) kit.add('toy', G.box(0.03, CART.top - CART.bottom, 0.06, 0.012), PAL.woodDark, { x: CART.front + 0.01, y: (CART.top + CART.bottom) / 2, z });
  // Cart top, overhanging the front where plates are passed out.
  kit.add('toy', G.box(1.1, 0.06, clen + 0.14, 0.025), PAL.woodLight, { x: 0.23, y: S.counterY - 0.03, z: cz });
  kit.add('toy', G.box(0.05, 0.08, clen + 0.14, 0.02), PAL.wood, { x: 0.79, y: S.counterY - 0.04, z: cz });
  // Chassis, legs at the back end, and the push handles.
  for (const x of [0.5, -0.15]) kit.add('toy', G.box(0.06, 0.06, clen + 0.1, 0.015), PAL.woodDark, { x, y: CART.bottom - 0.03, z: cz });
  for (const x of [0.52, -0.18]) kit.add('toy', G.box(0.07, CART.bottom, 0.07, 0.015), PAL.woodDark, { x, y: CART.bottom / 2, z: CART.z0 + 0.08 });
  for (const x of [0.48, -0.12]) {
    kit.add('toy', G.between(v3(x, 0.82, CART.z0 + 0.05), v3(x, 0.9, CART.z0 - 0.5), 0.025), PAL.woodDark);
    kit.add('toy', G.capsule(0.03, 0.12, 8), PAL.woodDeep, { x, y: 0.905, z: CART.z0 - 0.52, rx: Math.PI / 2 - 0.15 });
  }
  // Two spoked wheels at the front end.
  for (const x of [CART.front + 0.09, CART.back - 0.07]) {
    const w = { x, y: 0.34, z: 0.95 };
    kit.add('toy', G.torus(0.32, 0.045, Math.PI * 2, 10, 40), PAL.woodDark, { ...w, ry: Math.PI / 2 });
    kit.add('satin', G.torus(0.32, 0.02, Math.PI * 2, 8, 40), PAL.steel, { ...w, x: w.x + Math.sign(x) * 0.035, ry: Math.PI / 2 });
    kit.add('toy', G.cyl(0.07, 0.07, 0.1, 18), PAL.woodDeep, { ...w, rz: Math.PI / 2 });
    for (let k = 0; k < 8; k++) kit.add('toy', G.box(0.026, 0.6, 0.03), PAL.wood, { ...w, rx: (k / 8) * Math.PI });
  }
  kit.add('satin', G.cyl(0.025, 0.025, cw + 0.2, 8), PAL.charcoal, { x: cx, y: 0.34, z: 0.95, rz: Math.PI / 2 });

  // A batik cloth hangs across the front, hiding the stock below; a lurik band edges it.
  const skirtZ0 = CART.z0 + 0.06;
  const skirtZ1 = 0.58;
  const skirt = new THREE.PlaneGeometry(skirtZ1 - skirtZ0, 0.56, 64, 1);
  skirt.rotateY(Math.PI / 2);
  const sp = skirt.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setX(i, 0.012 * Math.sin((sp.getZ(i) / 0.17) * Math.PI * 2));
  skirt.computeVertexNormals();
  kit.addMotif(skirt, PAL.soganLight, PAL.sogan, 'kawung', 0.16, { x: CART.front + 0.045, y: CART.top - 0.3, z: (skirtZ0 + skirtZ1) / 2 });
  kit.addMotif(G.box(0.025, 0.075, skirtZ1 - skirtZ0 + 0.04, 0.008), PAL.honey, PAL.coralDark, 'lurikH', 0.075, { x: CART.front + 0.055, y: CART.top - 0.04, z: (skirtZ0 + skirtZ1) / 2 });

  // --- Charcoal stove and the three kettles -----------------------------------------------
  const top = S.counterY;
  const stove = { x: 0.22, z: 0.86, w: 0.44, d: 0.8, h: 0.16 };
  kit.add('satin', G.box(stove.w, stove.h, stove.d, 0.02), '#6f6683', { x: stove.x, y: top + stove.h / 2, z: stove.z });
  kit.add('satin', G.box(stove.w + 0.03, 0.025, stove.d + 0.03, 0.01), '#827a96', { x: stove.x, y: top + stove.h, z: stove.z });
  const embers = new Kit();
  for (const dz of [-0.26, 0, 0.26]) {
    embers.add('glow', G.box(0.012, 0.045, 0.14, 0.006), PAL.ember, { x: stove.x + stove.w / 2 + 0.002, y: top + 0.06, z: stove.z + dz }, 1.5);
  }
  embers.add('glow', G.box(stove.w - 0.08, 0.012, stove.d - 0.08), '#ff8a52', { x: stove.x, y: top + stove.h + 0.006, z: stove.z }, 1.25);
  for (let i = 0; i < 9; i++) {
    kit.add('matte', G.ball(0.026, 8, 6), PAL.soot, { x: stove.x - 0.13 + (i % 3) * 0.13, y: top + stove.h + 0.012, z: stove.z - 0.3 + Math.floor(i / 3) * 0.3 + (i % 2) * 0.05, sy: 0.55 });
  }
  const lids = new Kit();
  const steam: THREE.Vector3[] = [];
  const kettleY = top + stove.h + 0.012;
  [-0.26, 0, 0.26].forEach((dz, i) => {
    const at: Xform = { x: stove.x - 0.02, y: kettleY - 0.012, z: stove.z + dz, ry: 0.55 + i * 0.18, s: i === 1 ? 1.0 : 0.92 };
    kettle(kit, i === 1 ? lids : kit, at);
    steam.push(v3(0.18, 0.135, 0).multiplyScalar(at.s ?? 1).applyEuler(new THREE.Euler(0, at.ry ?? 0, 0)).add(v3(at.x!, at.y!, at.z!)));
  });
  // --- The grill, at the back edge where the vendor can reach it ------------------------------
  const smoke = [charcoalGrill(kit, embers, top, -0.1, 0.12)];
  const sateKit = new Kit();
  const sateEmbers = new Kit();
  if (opts.sateGrill) smoke.push(sateGrill(sateKit, sateEmbers, top, -0.07, -0.25));

  // --- The day's food, laid out the way an angkringan does it --------------------------------
  // Along the front: trays of satay, braised tempe and tofu, and chicken, skewers fanned up.
  const trays = ['usus', 'tempe', 'puyuh', 'tahu', 'ati', 'ayam'] as const;
  const tray = { x: 0.6, w: 0.26, d: 0.172, step: 0.19, z0: -0.5 };
  trays.forEach((kind, i) => {
    const z = tray.z0 - i * tray.step;
    if (kind === 'tempe') tempeTray(kit, top, tray.x, z, tray.w, tray.d);
    else if (kind === 'tahu') tahuTray(kit, top, tray.x, z, tray.w, tray.d);
    else if (kind === 'ayam') ayamTray(kit, top, tray.x, z, tray.w, tray.d);
    else satayTray(kit, top, tray.x, z, tray.w, tray.d, kind, i + 1);
  });
  // Behind them: nasi kucing in a basket, fritters, and parcels in banana leaf.
  riceBasket(kit, top, 0.22, -0.64);
  // Fritters (gorengan) on an enamel tray: golden on white, so they read from across the room.
  const fry = { x: 0.22, z: -1.03 };
  kit.add('gloss', G.box(0.32, 0.025, 0.26, 0.01), PAL.periwinkle, { x: fry.x, y: top + 0.012, z: fry.z });
  kit.add('gloss', G.box(0.28, 0.006, 0.22, 0.004), PAL.porcelain, { x: fry.x, y: top + 0.024, z: fry.z });
  for (let i = 0; i < 9; i++) {
    const at = { x: fry.x - 0.085 + (i % 3) * 0.085, y: top + 0.04 + (i % 2) * 0.006, z: fry.z - 0.07 + Math.floor(i / 3) * 0.07, ry: i * 0.9 };
    if (i % 3 === 1) kit.add('toy', G.ball(0.04, 12, 8), '#e2b06a', { ...at, sy: 0.42 });
    else kit.add('toy', G.box(0.08, 0.014, 0.06, 0.006), i % 2 ? '#ebc47f' : '#e4b873', at);
  }
  leafParcels(kit, top, 0.22, -1.38);
  // Sambal and sweet soy between the grills and the rice, leaving the back edge by the vendor free
  // for a second grill and the service bell.
  sauceBowl(kit, top, 0.1, -0.38, '#e27f70');
  sauceBowl(kit, top, 0.03, -0.48, '#6f5654');
  // Plates stacked at the hot end, where orders are plated. The pass between the grill and the
  // trays stays clear, so a ready plate never gets lost among the food on display.
  holderStack(kit, top, 0.6, 0.72, 8);
  plateStack(kit, top, 0.6, 1.06, 11);
  // Upturned glasses on a tray, ready for tea.
  kit.add('toy', G.box(0.2, 0.02, 0.2, 0.008), PAL.woodDark, { x: -0.12, y: top + 0.01, z: 0.42 });
  for (let i = 0; i < 4; i++) {
    kit.add('gloss', G.cyl(0.03, 0.036, 0.085, 12), '#e6ecf6', { x: -0.165 + (i % 2) * 0.09, y: top + 0.063, z: 0.375 + Math.floor(i / 2) * 0.09 });
  }
  // A step-shelf of jars along the back: crackers, sugar, tea, coffee, peanuts, sweets.
  kit.add('toy', G.box(0.2, 0.13, 0.98, 0.015), PAL.woodMid, { x: -0.16, y: top + 0.065, z: -1.0 });
  const jars: [string, string][] = [['#f6e7c8', PAL.coral], ['#fbf8f2', PAL.sageDark], ['#9c7b67', PAL.honeyDeep], ['#7d6460', PAL.lilac], ['#e9b98a', PAL.periwinkle]];
  jars.forEach(([fill, lid], i) => toples(kit, -0.16, top + 0.13, -1.4 + i * 0.2, fill, lid));

  // --- Back wall, step and stock ------------------------------------------------------------
  kit.add('toy', G.box(0.7, S.stepY, 2.6, 0.02), PAL.woodDark, { x: -0.62, y: S.stepY / 2, z: cz });
  // Shelf on the woven back wall: a floral thermos, enamel plates, a jar of sugar. The radio is a
  // perk, and stands out on the deck where it can be seen.
  const shelfY = 1.46;
  kit.add('toy', G.box(0.26, 0.04, 3.4, 0.012), PAL.woodMid, { x: -0.99, y: shelfY, z: 0 });
  for (const z of [-1.5, 0, 1.5]) kit.add('toy', G.box(0.2, 0.12, 0.04, 0.01), PAL.woodDark, { x: -1.0, y: shelfY - 0.08, z });
  kit.addMotif(G.cyl(0.055, 0.055, 0.26, 18), PAL.rose, PAL.cream, 'ceplok', 0.05, { x: -0.98, y: shelfY + 0.15, z: -0.55 });
  kit.add('satin', G.cyl(0.04, 0.05, 0.05, 16), PAL.cream, { x: -0.98, y: shelfY + 0.305, z: -0.55 });
  for (let i = 0; i < 5; i++) {
    kit.addPainted('gloss', paintSplit(G.vessel([[0, 0], [0.1, 0], [0.13, 0.016], [0.14, 0.022]], 0.006, 28), PAL.periwinkle, PAL.porcelain, 0.016), { x: -0.98, y: shelfY + 0.02 + i * 0.018, z: 0.75 });
  }
  toples(kit, -0.98, shelfY + 0.02, 1.25, '#fbf8f2', PAL.coral);
  // A sack of charcoal behind the stove end.
  kit.add('cloth', G.capsule(0.2, 0.25, 12), '#eee6da', { x: -0.72, y: 0.3, z: 1.72, sx: 1.05, sz: 0.85 });
  for (let i = 0; i < 6; i++) kit.add('matte', G.ball(0.05, 8, 6), PAL.soot, { x: -0.76 + (i % 3) * 0.05, y: 0.6 + (i % 2) * 0.02, z: 1.68 + Math.floor(i / 3) * 0.07 });

  // --- Tent: bamboo frame, woven back wall and a striped tarp -----------------------------
  const frame = new Kit();
  const pz = HALF - 0.08;
  for (const z of [-pz, pz]) {
    bamboo(frame, v3(S.frontX - 0.04, 0, z), v3(S.frontX - 0.04, S.eaveY, z), 0.045);
    bamboo(frame, v3(S.backX + 0.06, 0, z), v3(S.backX + 0.06, S.eaveY, z), 0.045);
    bamboo(frame, v3(S.ridgeX, 0, z), v3(S.ridgeX, S.ridgeY, z), 0.045);
  }
  bamboo(frame, v3(S.ridgeX, S.ridgeY + 0.02, -HALF - 0.1), v3(S.ridgeX, S.ridgeY + 0.02, HALF + 0.1), 0.04);
  bamboo(frame, v3(S.frontX - 0.04, S.eaveY - 0.02, -HALF - 0.1), v3(S.frontX - 0.04, S.eaveY - 0.02, HALF + 0.1), 0.036);
  bamboo(frame, v3(S.backX + 0.06, S.eaveY - 0.02, -HALF - 0.1), v3(S.backX + 0.06, S.eaveY - 0.02, HALF + 0.1), 0.036);
  bamboo(frame, v3(S.backX + 0.06, 1.86, -pz), v3(S.backX + 0.06, 1.86, pz), 0.03);

  const tarp = new Kit();
  const stripes = 12;
  const sw = (STALL.length + 0.2) / stripes;
  for (let i = 0; i < stripes; i++) {
    const z0 = -HALF - 0.1 + i * sw;
    const z1 = z0 + sw;
    const col = i % 2 ? PAL.cream : TARP;
    tarp.add('cloth', tarpStripe(S.frontX + 0.02, z0, z1), col);
    tarp.add('cloth', tarpStripe(S.backX - 0.02, z0, z1), col);
    tarp.add('cloth', valance(z0, z1), col, { x: S.frontX + 0.035, y: S.eaveY + 0.01 });
  }

  // --- Hanging from the front beam: lamps, coffee sachets and a bunch of bananas -------------
  const glow = new Kit();
  const beamY = S.eaveY - 0.04;
  const lampX = S.frontX - 0.1;
  const pm = v3(lampX, 2.36, -1.42);
  petromax(kit, glow, pm, beamY);
  // The charcoal is the cart's second light: a low orange glow between the stove and the grill.
  const coals = v3(0.5, top + 0.75, 0.4);
  // Strips of coffee and tea sachets (renteng), a fixture of every Indonesian stall.
  const sachets = ['#f6b6ab', '#f8e3a3', '#a9d4c2', '#c7b8e8'];
  [-1.95, -1.82, -1.69].forEach((z, s) => {
    for (let i = 0; i < 8; i++) {
      kit.add('satin', G.box(0.01, 0.085, 0.065, 0.004), sachets[(s + i) % sachets.length], { x: lampX + 0.02, y: beamY - 0.06 - i * 0.088, z, rx: Math.sin(i + s) * 0.05 });
    }
  });
  // Bananas hanging by their stem at the other end.
  kit.add('toy', G.between(v3(lampX, beamY, 1.82), v3(lampX, beamY - 0.3, 1.82), 0.012, 6), PAL.leafDark);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const b = xform(G.capsule(0.022, 0.13, 8), { rz: 0.5, ry: a, y: 0 });
    kit.add('toy', b, i % 3 ? PAL.butter : '#e6e39a', { x: lampX + Math.cos(a) * 0.05, y: beamY - 0.36 - (i % 2) * 0.06, z: 1.82 + Math.sin(a) * 0.05 });
  }

  // --- Assemble ---------------------------------------------------------------------------------
  const group = new THREE.Group();
  const emberMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const glowing = (k: Kit) => {
    const mesh = k.build();
    mesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = emberMat;
    });
    return mesh;
  };
  const lid = lids.build();
  group.add(kit.build(), frame.build(), tarp.build(), glow.build(), glowing(embers), lid);
  let sate: StallParts['sate'];
  if (opts.sateGrill) {
    const object = new THREE.Group();
    object.add(sateKit.build(), glowing(sateEmbers));
    group.add(object);
    sate = { object, base: v3(-0.07, top, -0.25) };
  }

  // The woven bamboo back wall (gedek), the stall's windbreak.
  const gedek = gedekTexture();
  gedek.repeat.set((STALL.length - 0.2) / 0.8, 1.86 / 0.8);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(STALL.length - 0.2, 1.86), new THREE.MeshStandardMaterial({ map: gedek, roughness: 0.86 }));
  wall.rotation.y = Math.PI / 2;
  wall.position.set(S.backX + 0.03, 0.93, 0);
  wall.receiveShadow = true;
  group.add(wall);

  // The cloth banner, tied on a bamboo rod just under the front beam, facing the street like a
  // real stall's. Turned toward the camera it would swing back under the tarp and be cut off by
  // the valance, so it stays square to the front with its face tipped up a little. Hung this
  // high, it covers only the back strip of the cart top from the game camera.
  const bw = 1.7;
  const bh = 0.62;
  const cloth = new THREE.PlaneGeometry(bw, bh, 24, 1);
  const cp = cloth.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, 0.016 * Math.sin((cp.getX(i) / bw) * Math.PI * 3));
  if (opts.mirrored) {
    const uv = cloth.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  }
  cloth.computeVertexNormals();
  const board = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: bannerTexture(kind, name), roughness: 0.9, side: THREE.DoubleSide }));
  board.castShadow = true;
  const sign = new THREE.Group();
  const rod = new Kit();
  rod.add('toy', G.cyl(0.018, 0.018, bw + 0.14, 10), PAL.bamboo, { y: bh / 2 + 0.01, rz: Math.PI / 2 });
  for (const x of [-bw / 2 + 0.08, bw / 2 - 0.08]) rod.add('satin', G.between(v3(x, bh / 2 + 0.01, 0), v3(x, bh / 2 + 0.05, -0.14), 0.004, 4), PAL.ink);
  sign.add(board, rod.build());
  // Centred a little right of the vendor, so its left end clears Panda's head on screen.
  sign.position.set(S.frontX + 0.1, S.eaveY - bh / 2 - 0.07, 0.0);
  // Turn to face +X first, then tip about the banner's own horizontal axis.
  sign.rotation.set(-0.08, Math.PI / 2, 0, 'YXZ');
  group.add(sign);

  const lidBase = lid.position.clone();
  return {
    group,
    cookSpot: v3(-0.52, S.stepY, 0.12),
    sign,
    lamps: [pm.clone(), coals],
    steam,
    smoke,
    sate,
    update(now: number, roaring = false) {
      const t = now / 1000;
      const breathe = roaring ? 1.12 + 0.1 * Math.sin(t * 6.3) + 0.06 * Math.sin(t * 13.1 + 1.7) : 0.82 + 0.12 * Math.sin(t * 2.1) + 0.06 * Math.sin(t * 5.3 + 1.7);
      emberMat.color.setScalar(breathe);
      // The lid jumps in short bursts, the way it does when the water is at a rolling boil.
      const burst = Math.max(0, Math.sin(t * 1.3)) ** 6;
      lid.position.y = lidBase.y + Math.abs(Math.sin(t * 38)) * 0.006 * burst;
    },
  };
}
