import * as THREE from 'three';
import type { DishId } from '../../sim/content';
import { G, Kit, paintRadial } from '../geom';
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

const BOWL: [number, number][] = [[0, 0], [0.05, 0], [0.085, 0.018], [0.112, 0.06], [0.12, 0.078]];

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
    k.addPainted('gloss', paintRadial(G.vessel(BOWL, 0.008, 36), PAL.porcelain, PAL.periwinkle, 0.105, 0.05));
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
