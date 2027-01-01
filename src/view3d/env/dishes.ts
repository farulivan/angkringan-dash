import * as THREE from 'three';
import type { DishId } from '../../sim/content';
import { G, Kit, paintRadial, xform } from '../geom';
import { PAL } from '../materials';
import { glassGeometry, nasiKucingGeometry, plateGeometry } from './ware';

/**
 * Everything that's served at a table, one builder each, in metres. Food is warm in colour, so it
 * lies on cream enamel.
 */

/** The menu's dishes by id; `wedang` is the ginger tea guests sip, and the rest are leftovers. */
export type Food = DishId | 'wedang' | 'dirty' | 'emptyGlass';

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** How high a plate's eating side is over its foot. */
const TOP = 0.016;
/** Herbs and chillies, yellower than the plants around the stall: the night light cools every green. */
const GREEN = '#a9d676';
const GREEN_DEEP = '#86bf5e';

/** An enamel bowl (mangkuk) with the same periwinkle rim as the plates. */
function enamelBowl() {
  const g = G.vessel([[0, 0], [0.05, 0], [0.085, 0.018], [0.112, 0.06], [0.12, 0.078]], 0.008, 36);
  return paintRadial(g, PAL.porcelain, PAL.periwinkle, 0.105, 0.05);
}

/** Colour a piece of food by how far it is from its middle, `rx` and `rz` being where it ends. */
function paintFrom(g: THREE.BufferGeometry, middle: string, edge: string, rx: number, rz: number) {
  const a = new THREE.Color(middle);
  const b = new THREE.Color(edge);
  const c = new THREE.Color();
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    c.copy(a).lerp(b, THREE.MathUtils.smoothstep(Math.hypot(pos.getX(i) / rx, pos.getZ(i) / rz), 0.45, 1)).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Something thin, flat and squarish that lies along `wave`, like a sheet of batter. */
function sheet(w: number, d: number, h: number, middle: string, edge: string, wave: (x: number, z: number) => number) {
  const g = G.ball(1, 36, 12);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const square = (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** -0.25 * (1 + 0.035 * Math.sin(a * 5 + w * 90));
    const y = pos.getY(i);
    pos.setXYZ(i, pos.getX(i) * square * (w / 2), Math.sign(y) * Math.sqrt(Math.abs(y)) * (h / 2), pos.getZ(i) * square * (d / 2));
  }
  paintFrom(g, middle, edge, w / 2, d / 2);
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + wave(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  return g;
}

/** A leaf standing on its stem, `w` across at the widest and `len` tall. */
function leaf(w: number, len: number) {
  const g = G.ball(1, 12, 8);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 1) / 2;
    pos.setXYZ(i, pos.getX(i) * w * 0.5 * (1.15 - 0.3 * t), t * len, pos.getZ(i) * 0.0022 + 0.35 * t * t * len * 0.4);
  }
  g.computeVertexNormals();
  return g;
}

/** A green bird's-eye chilli (cabe rawit) lying on its side. */
function chilli(k: Kit, x: number, y: number, z: number, ry: number) {
  const at = (g: THREE.BufferGeometry) => xform(g, { x, y, z, ry });
  k.add('satin', at(G.limb([v3(-0.026, 0, 0), v3(0, 0.002, 0.003), v3(0.028, 0, -0.004)], 0.0085, 0.003, 8, 8)), GREEN_DEEP);
  k.add('satin', at(xform(G.ball(0.0085, 8, 6), { x: -0.026 })), GREEN_DEEP);
  k.add('satin', at(G.between(v3(-0.03, 0.001, 0), v3(-0.045, 0.006, 0.002), 0.0022, 5)), '#8a7a55');
}

/** A glass on its saucer (lepek), full of ginger tea or down to the last drop. */
function tea(k: Kit, full: boolean) {
  k.addPainted('gloss', plateGeometry(0.46));
  const fill = full ? 0.08 : 0.012;
  k.addPainted('gloss', glassGeometry('#e3a964', fill), { y: 0.011 });
  k.add('satin', G.cyl(0.034, 0.034, 0.003, 20), full ? '#d99a55' : '#cf9c6a', { y: 0.011 + fill });
  k.add('satin', G.between(v3(0.0, 0.03, 0.0), v3(0.028, 0.15, 0.012), 0.003, 4), PAL.steel);
}

const MODELS: Record<Food, (k: Kit) => void> = {
  sate(k) {
    // Quail eggs and coiled chicken intestine on bamboo skewers, with a dab of sweet soy.
    k.addPainted('gloss', plateGeometry());
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.04;
      k.add('toy', G.cyl(0.0045, 0.0045, 0.24, 5), PAL.woodLight, { y: TOP + 0.024, z, rz: Math.PI / 2, ry: 0.16 });
      for (let j = 0; j < 3; j++) {
        const x = -0.055 + j * 0.045;
        if (i % 2) k.add('toy', G.ball(0.019, 12, 10), '#d8ae84', { x, y: TOP + 0.024, z: z - (j - 1) * 0.007 });
        else k.add('toy', G.torus(0.014, 0.008, Math.PI * 2, 6, 12), '#c48658', { x, y: TOP + 0.024, z: z - (j - 1) * 0.007, ry: Math.PI / 2 });
      }
    }
    k.add('satin', G.cyl(0.03, 0.03, 0.005, 14), '#8f6758', { x: 0.09, y: TOP + 0.002, z: 0.085, sz: 0.7 });
  },
  nasiKucing(k) {
    // One packet opened flat on its banana leaf, rice with sambal and fish; one still wrapped.
    k.addPainted('gloss', plateGeometry());
    k.add('cloth', G.box(0.14, 0.003, 0.13), PAL.wrap, { x: -0.025, y: TOP, z: 0.01, ry: 0.3 });
    k.add('cloth', G.box(0.11, 0.004, 0.11), PAL.banana, { x: -0.025, y: TOP + 0.003, z: 0.01, ry: 1.0 });
    k.add('toy', G.ball(0.045, 16, 10), '#fffaf3', { x: -0.03, y: TOP + 0.012, z: 0.01, sy: 0.55, sx: 1.1 });
    k.add('toy', G.ball(0.014, 10, 8), '#e9826e', { x: -0.005, y: TOP + 0.035, z: -0.005, sy: 0.6 });
    for (let i = 0; i < 4; i++) k.add('toy', G.box(0.018, 0.006, 0.007, 0.002), '#dcc29c', { x: -0.055 + i * 0.012, y: TOP + 0.036, z: 0.03 - i * 0.004, ry: i });
    k.addPainted('toy', nasiKucingGeometry(), { x: 0.075, y: TOP + 0.02, z: -0.04, ry: -0.4 });
  },
  jagungBakar(k) {
    // Two cobs of grilled corn, brushed with sweet chilli butter, charred in stripes.
    k.addPainted('gloss', plateGeometry());
    for (const [z, ry] of [[-0.035, 0.12], [0.04, -0.08]] as const) {
      k.add('toy', G.capsule(0.03, 0.16, 14), '#f5d27a', { y: TOP + 0.03, z, rz: Math.PI / 2, ry });
      for (let i = 0; i < 6; i++) {
        k.add('matte', G.box(0.012, 0.006, 0.05, 0.003), '#b9865e', { x: -0.07 + i * 0.028, y: TOP + 0.058, z, ry: ry + 0.3 });
      }
      k.add('satin', G.ball(0.012, 8, 6), '#ef8f6f', { x: 0.02, y: TOP + 0.06, z: z + 0.008, sy: 0.4 });
      k.add('toy', G.cyl(0.005, 0.005, 0.07, 5), PAL.woodLight, { x: 0.125, y: TOP + 0.03, z, rz: Math.PI / 2, ry });
    }
  },
  gorengan(k) {
    // Fritters: tempe mendoan, a bakwan and stuffed tofu, golden on the plate, with green chillies.
    k.addPainted('gloss', plateGeometry());
    k.add('toy', G.box(0.1, 0.012, 0.07, 0.006), '#e4b873', { x: -0.04, y: TOP + 0.008, z: -0.035, ry: 0.3 });
    k.add('toy', G.box(0.1, 0.012, 0.07, 0.006), '#ebc47f', { x: -0.03, y: TOP + 0.02, z: 0.02, ry: -0.2 });
    k.add('toy', G.ball(0.042, 12, 8), '#e2b06a', { x: 0.055, y: TOP + 0.016, z: -0.03, sy: 0.42 });
    k.add('toy', G.box(0.06, 0.04, 0.045, 0.014), '#efc98a', { x: 0.05, y: TOP + 0.022, z: 0.05, ry: 0.5 });
    for (const [x, z] of [[0.0, 0.08], [0.09, 0.01]] as const) {
      k.add('toy', G.capsule(0.008, 0.045, 6), PAL.leafDark, { x, y: TOP + 0.01, z, rz: Math.PI / 2, ry: 0.9 });
    }
  },
  rotiBakar(k) {
    // Thick toast cut in two, chocolate and cheese between the slices, more cheese grated on top.
    k.addPainted('gloss', plateGeometry());
    for (const [x, z, ry] of [[-0.04, 0.0, 0.25], [0.045, -0.005, -0.35]] as const) {
      k.add('toy', G.box(0.085, 0.022, 0.1, 0.01), '#e8bf88', { x, y: TOP + 0.012, z, ry });
      k.add('satin', G.box(0.08, 0.008, 0.094, 0.004), '#8f6758', { x, y: TOP + 0.026, z, ry });
      k.add('toy', G.box(0.085, 0.022, 0.1, 0.01), '#efcd98', { x, y: TOP + 0.041, z, ry });
      for (let i = 0; i < 5; i++) {
        k.add('toy', G.box(0.026, 0.004, 0.005, 0.002), PAL.butter, { x: x - 0.025 + (i % 3) * 0.022, y: TOP + 0.054, z: z - 0.03 + i * 0.014, ry: ry + i });
      }
    }
  },
  bakmiGodhog(k) {
    // Javanese boiled noodles in an enamel bowl: brown broth, egg, greens.
    k.addPainted('gloss', enamelBowl());
    k.add('satin', G.cyl(0.1, 0.1, 0.01, 28), '#e8c48e', { y: 0.058 });
    for (let i = 0; i < 9; i++) {
      k.add('satin', G.torus(0.03 + (i % 3) * 0.018, 0.006, Math.PI * 1.2, 5, 16), PAL.butter, { y: 0.066, rx: Math.PI / 2, rz: i * 0.7 });
    }
    k.add('toy', G.ball(0.03, 14, 10), PAL.porcelain, { x: 0.035, y: 0.07, z: -0.02, sy: 0.6 });
    k.add('toy', G.ball(0.016, 10, 8), '#f6c35c', { x: 0.035, y: 0.082, z: -0.02, sy: 0.6 });
    k.add('toy', G.ball(0.024, 10, 8), PAL.leaf, { x: -0.04, y: 0.07, z: 0.03, sy: 0.4 });
    k.add('toy', G.ball(0.012, 8, 6), '#f2d08e', { x: -0.02, y: 0.074, z: -0.05, sy: 0.5 });
  },
  bakmiGoreng(k) {
    // Fried noodles heaped on the plate with a fried egg, cucumber and a prawn cracker.
    k.addPainted('gloss', plateGeometry());
    k.add('satin', G.ball(0.085, 18, 10), '#d9a066', { y: TOP + 0.008, sy: 0.38 });
    for (let i = 0; i < 9; i++) {
      k.add('satin', G.torus(0.025 + (i % 3) * 0.016, 0.006, Math.PI * 1.2, 5, 16), '#e3ae74', { y: TOP + 0.028, rx: Math.PI / 2, rz: i * 0.7 });
    }
    k.add('toy', G.ball(0.034, 14, 10), PAL.porcelain, { x: 0.02, y: TOP + 0.038, z: -0.01, sy: 0.3 });
    k.add('toy', G.ball(0.016, 10, 8), '#f6c35c', { x: 0.02, y: TOP + 0.046, z: -0.01, sy: 0.5 });
    for (let i = 0; i < 3; i++) k.add('toy', G.cyl(0.016, 0.016, 0.006, 12), '#cfe8c2', { x: -0.09 + i * 0.012, y: TOP + 0.006 + i * 0.003, z: 0.06 - i * 0.012 });
    k.add('toy', G.ball(0.045, 12, 6), '#f8ecd6', { x: 0.075, y: TOP + 0.03, z: 0.055, sy: 0.18, rx: 0.5 });
  },
  kopiJoss(k) {
    // Black coffee with a live coal dropped in: the coal sits at the surface, glowing, with a
    // second glass of the same beside it so the pair reads as a drink order from across the room.
    k.addPainted('gloss', plateGeometry(0.62));
    for (const [x, z] of [[-0.035, 0.01], [0.04, -0.015]] as const) {
      k.addPainted('gloss', glassGeometry('#6b4c4f', 0.085), { x, y: 0.011, z });
      k.add('satin', G.cyl(0.034, 0.034, 0.003, 20), '#5a3f44', { x, y: 0.096, z });
      k.add('matte', G.ball(0.014, 8, 6), PAL.soot, { x: x + 0.006, y: 0.099, z: z - 0.004, sy: 0.6 });
      k.add('glow', G.ball(0.009, 8, 6), PAL.ember, { x: x + 0.004, y: 0.101, z: z - 0.002, sy: 0.5 }, 1.6);
    }
  },
  jadahTempe(k) {
    // Slabs of pounded sticky rice off the grill and tempe braised in palm sugar, stacked on banana
    // leaf, with green chillies to bite between mouthfuls.
    k.addPainted('gloss', plateGeometry());
    k.add('cloth', G.box(0.25, 0.004, 0.15, 0.002), PAL.banana, { y: TOP + 0.004, ry: 0.35 });
    k.add('cloth', G.box(0.25, 0.005, 0.006, 0.002), PAL.bananaDark, { y: TOP + 0.005, ry: 0.35 });
    const slab = (x: number, y: number, z: number, ry: number) => {
      k.add('toy', G.box(0.088, 0.026, 0.074, 0.01), '#fffaf0', { x, y, z, ry });
      // Marks from the grill's bars.
      for (const d of [-0.024, 0, 0.024]) {
        k.add('matte', G.box(0.009, 0.004, 0.062, 0.002), '#c99f72', { x: x + Math.cos(ry) * d, y: y + 0.0125, z: z - Math.sin(ry) * d, ry });
      }
    };
    const tempe = (x: number, y: number, z: number, ry: number) => {
      k.add('satin', G.box(0.092, 0.02, 0.078, 0.008), '#a9683f', { x, y, z, ry });
      for (let i = 0; i < 7; i++) {
        const [u, v] = [(((i * 5) % 7) / 6 - 0.5) * 0.066, (((i * 3) % 7) / 6 - 0.5) * 0.054];
        k.add('satin', G.ball(0.0075, 8, 6), '#cf935f', { x: x + Math.cos(ry) * u + Math.sin(ry) * v, y: y + 0.009, z: z - Math.sin(ry) * u + Math.cos(ry) * v, sy: 0.5 });
      }
    };
    tempe(-0.058, TOP + 0.017, 0.012, 0.5);
    slab(-0.052, TOP + 0.04, 0.004, 0.25);
    slab(0.05, TOP + 0.019, -0.022, 0.1);
    tempe(0.056, TOP + 0.042, -0.018, -0.15);
    for (const [x, z, ry] of [[0.03, 0.062, 0.5], [0.062, 0.052, 0.15]] as const) chilli(k, x, TOP + 0.014, z, ry);
  },
  mendoan(k) {
    // Tempe in a thin batter, fried so briefly that it stays limp, with sweet soy and chilli to dip it in.
    k.addPainted('gloss', plateGeometry());
    for (const [x, y, z, ry, seed] of [[-0.045, 0.01, -0.03, 0.5, 1], [-0.03, 0.022, 0.035, -0.25, 2], [0.045, 0.034, -0.012, 0.15, 3]] as const) {
      const wave = (px: number, pz: number) => 0.006 * Math.sin(px * 34 + seed * 2) + 0.005 * Math.cos(pz * 42 + seed);
      const batter = sheet(0.17, 0.12, 0.011, '#dda25c', '#f9dd9b', wave);
      k.addPainted('toy', batter, { x, y: TOP + y, z, ry });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + seed;
        const r = 0.32 + ((i * 7) % 9) * 0.06;
        const [u, v] = [Math.cos(a) * r * 0.08, Math.sin(a) * r * 0.056];
        const leek = xform(G.ball(1, 8, 6), { sx: 0.0075, sy: 0.0022, sz: 0.004, ry: a * 2, x: u, y: 0.0052 + wave(u, v), z: v });
        k.add('toy', leek, i % 3 ? GREEN : GREEN_DEEP, { x, y: TOP + y, z, ry });
      }
    }
    k.addPainted('gloss', paintRadial(G.vessel([[0, 0], [0.026, 0], [0.04, 0.026]], 0.005, 24), PAL.porcelain, PAL.periwinkle, 0.036, 0.02), { x: 0.085, y: TOP, z: 0.075 });
    k.add('gloss', G.cyl(0.034, 0.034, 0.004, 20), '#6b4540', { x: 0.085, y: TOP + 0.02, z: 0.075 });
    for (const [x, z, c] of [[0.076, 0.068, '#f0907c'], [0.094, 0.08, GREEN], [0.084, 0.088, '#f0907c']] as const) k.add('satin', G.torus(0.0062, 0.0028, Math.PI * 2, 5, 10), c, { x, y: TOP + 0.0225, z, rx: Math.PI / 2 });
  },
  ubiBakar(k) {
    // Sweet potato baked in the embers until it runs with its own syrup: one broken open in front of
    // one still whole.
    k.addPainted('gloss', plateGeometry());
    k.add('cloth', G.box(0.2, 0.003, 0.19, 0.001), PAL.wrap, { y: TOP + 0.004, ry: 0.5 });
    const root = (bulge: number) => {
      const g = G.ball(1, 28, 18);
      const pos = g.attributes.position;
      // Drawn out to a point at either end, one blunter than the other.
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const r = (1 - 0.35 * Math.abs(x) ** 3) * (1 + bulge * x) * (1 + 0.03 * Math.sin(x * 11));
        pos.setXYZ(i, x, pos.getY(i) * r, pos.getZ(i) * r);
      }
      g.computeVertexNormals();
      return g;
    };
    const skin = '#bb8a93';
    for (const [x, z, ry, rx] of [[-0.008, 0.002, 0.14, 0.32], [0.012, 0.068, -0.04, 0.16]] as const) {
      const half = (g: THREE.BufferGeometry) => xform(g, { rx, ry, x, y: TOP + 0.034, z });
      k.add('toy', half(xform(root(0.14), { sx: 0.108, sy: 0.033, sz: 0.039 })), skin);
      // The flesh, deep orange at the rim where the syrup gathers.
      const flesh = xform(root(0.14), { sx: 0.1, sy: 0.013, sz: 0.034, y: 0.0265 });
      k.addPainted('gloss', half(paintFrom(flesh, '#ffc56e', '#f2914a', 0.1, 0.034)));
    }
    const whole = { ry: 0.24, x: 0.008, y: TOP + 0.04, z: -0.072 };
    k.add('toy', xform(root(-0.16), { sx: 0.104, sy: 0.038, sz: 0.04, ...whole }), skin);
    // Scorched where it lay against the coals.
    for (const [x, w] of [[-0.052, 0.016], [-0.016, 0.026], [0.024, 0.02], [0.058, 0.012]] as const) {
      const r = 1 - 0.35 * Math.abs(x / 0.104) ** 3;
      k.add('matte', xform(xform(G.ball(1, 10, 6), { sx: w * 0.5, sy: 0.004, sz: 0.02 * r, x, y: 0.0365 * r * Math.sqrt(1 - (x / 0.104) ** 2), z: 0.008 }), whole), '#8a6070');
    }
  },
  miOngklok(k) {
    // Noodles under a thick, glossy gravy with chives and cabbage, and satay laid across the bowl.
    k.addPainted('gloss', enamelBowl());
    k.addPainted('gloss', paintFrom(G.ball(1, 32, 12), '#cf9a62', '#b57b4a', 0.104, 0.104), { sx: 0.104, sy: 0.016, sz: 0.104, y: 0.06 });
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      k.add('satin', G.torus(0.026 + (i % 3) * 0.019, 0.0066, Math.PI * 1.15, 6, 18), '#f9df9c', { x: Math.cos(a) * 0.012, y: 0.0725 + (i % 2) * 0.003, z: Math.sin(a) * 0.012, rx: Math.PI / 2, rz: a });
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = 0.022 + (i % 4) * 0.017;
      k.add('toy', G.cyl(0.0042, 0.0042, 0.02, 7), i % 3 ? GREEN : GREEN_DEEP, { x: Math.cos(a) * r, y: 0.081, z: Math.sin(a) * r, rz: Math.PI / 2, ry: a * 1.7 });
    }
    for (const [z, ry] of [[-0.03, 0.42], [0.022, 0.3]] as const) {
      const from = v3(-0.1, 0.098, z + 0.045);
      const along = v3(Math.cos(ry), 0, -Math.sin(ry));
      k.add('toy', G.between(from, from.clone().addScaledVector(along, 0.27), 0.0042, 5), PAL.woodLight);
      for (let j = 0; j < 4; j++) {
        const p = from.clone().addScaledVector(along, 0.022 + j * 0.033);
        k.add('satin', G.box(0.031, 0.024, 0.028, 0.009), j % 2 ? '#9a5f45' : '#a86c4e', { x: p.x, y: p.y, z: p.z, ry });
      }
    }
  },
  wedangRonde(k) {
    // Sticky rice balls in pink, green and white, floating in hot ginger with roasted peanuts.
    k.addPainted('gloss', enamelBowl());
    k.add('gloss', G.cyl(0.107, 0.107, 0.008, 32), '#edbd74', { y: 0.06 });
    for (const [x, z, c] of [[-0.046, -0.03, '#f8b3c4'], [0.022, -0.052, '#fffaf3'], [0.058, 0.008, '#b5dba4'], [-0.006, 0.012, '#f8b3c4'], [-0.058, 0.034, '#fffaf3'], [0.016, 0.062, '#fffaf3']] as const) {
      k.add('satin', G.ball(0.0265, 18, 14), c, { x, y: 0.068, z });
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1 + 0.4;
      const r = 0.05 + (i % 3) * 0.018;
      k.add('satin', G.ball(0.0078, 8, 6), '#c98f5e', { x: Math.cos(a) * r, y: 0.066, z: Math.sin(a) * r, sx: 1.4, sy: 0.7, ry: a });
    }
    k.add('satin', G.between(v3(0.05, 0.062, 0.05), v3(0.15, 0.125, 0.085), 0.0052, 6), '#d9dde8');
  },
  wedangUwuh(k) {
    // Sappanwood turns it red, and everything it's brewed from stays in the glass: cinnamon, clove
    // and nutmeg leaves. Rock sugar on the side.
    k.addPainted('gloss', plateGeometry(0.66));
    for (const [x, z, turn] of [[-0.044, 0.008, 0.4], [0.044, -0.02, 2.1]] as const) {
      k.addPainted('gloss', glassGeometry('#ea93a0', 0.088), { x, y: 0.011, z });
      k.add('gloss', G.cyl(0.035, 0.035, 0.003, 20), '#f2a8b0', { x, y: 0.1, z });
      const on = (g: THREE.BufferGeometry, a: number) => xform(g, { ry: turn + a, x, y: 0.1, z });
      for (const [a, c] of [[0, GREEN_DEEP], [1.5, '#c2a968'], [2.7, GREEN]] as const) k.add('toy', on(xform(leaf(0.021, 0.07), { rz: -0.95, x: 0.006 }), a), c);
      k.add('toy', on(xform(G.cyl(0.0075, 0.0075, 0.1, 10), { rz: 0.42, x: -0.012, y: 0.022 }), 4.1), '#c08a62');
    }
    for (const [x, z, s, r] of [[0.004, 0.066, 0.013, 0.3], [0.03, 0.056, 0.01, 1.2], [-0.018, 0.058, 0.009, 2]] as const) k.add('gloss', new THREE.OctahedronGeometry(s), '#fbe8c8', { x, y: 0.013 + s * 0.7, z, rx: r, rz: r * 2 });
  },
  wedang: (k) => tea(k, true),
  emptyGlass: (k) => tea(k, false),
  dirty(k) {
    // Leftovers: the paper and leaf a packet came in, crumpled, and two bare skewers.
    k.addPainted('gloss', plateGeometry());
    k.add('cloth', G.ball(0.04, 9, 7), PAL.wrap, { x: 0.03, y: TOP + 0.018, z: -0.02, sy: 0.5, rz: 0.5 });
    k.add('cloth', G.box(0.09, 0.004, 0.07), PAL.banana, { x: -0.04, y: TOP + 0.002, z: 0.03, ry: 0.7 });
    k.add('toy', G.ball(0.01, 8, 6), '#fffaf3', { x: -0.05, y: TOP + 0.006, z: 0.02 });
    for (const d of [-0.012, 0.012]) k.add('toy', G.cyl(0.0035, 0.0035, 0.22, 4), PAL.woodLight, { y: TOP + 0.008, z: d, rz: Math.PI / 2, ry: 0.5 });
  },
};

/** A dish or drink, standing on its own origin. */
export function buildDish(food: Food): THREE.Group {
  const k = new Kit();
  MODELS[food](k);
  return k.build();
}
