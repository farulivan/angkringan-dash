import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, Kit, paintGradient, paintRadial, paintSplit, xform } from '../geom';
import { PAL, tikarTexture } from '../materials';
import { lightPool } from './ground';
import { petromax } from './stall';
import { nasiKucingGeometry, plateGeometry } from './ware';
import type { DishId } from '../../sim/content';
import { RUNNER_H, SEAT_TOP_Y, TABLE_TOP_Y } from '../plan';

/**
 * Furniture and decor for the angkringan. Each builder returns a group standing on its own origin,
 * in metres.
 *
 * Colour rule: every surface that something else sits on contrasts with it in value or hue.
 * Food is warm, so plates are cream enamel, runners are sage lurik and table tops are pale wood;
 * nothing shares a colour with what lies on top of it.
 */

export { RUNNER_H, SEAT_TOP_Y, TABLE_TOP_Y } from '../plan';

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A bamboo pole standing on the floor, with darker rings at the nodes. */
function bambooPole(k: Kit, x: number, z: number, h: number, r: number) {
  k.add('toy', G.cyl(r, r * 1.08, h, 12), PAL.bamboo, { x, y: h / 2, z });
  for (let y = 0.34; y < h - 0.1; y += 0.42) k.add('toy', G.cyl(r * 1.13, r * 1.13, 0.024, 12), PAL.bambooDark, { x, y, z });
}

/** A paint bucket filled with cement, the way a bamboo pole is stood up on a sidewalk. */
function bucketBase(k: Kit, x: number, z: number) {
  k.add('toy', G.cyl(0.15, 0.13, 0.24, 20), PAL.periwinkle, { x, y: 0.12, z });
  k.add('matte', G.cyl(0.14, 0.14, 0.02, 20), '#b9b3c2', { x, y: 0.235, z });
  k.add('satin', G.torus(0.15, 0.008, Math.PI, 6, 16), PAL.steel, { x, y: 0.24, z, ry: Math.PI / 2 });
}

/**
 * Square dining table with a lurik runner across it. `size` is the top's edge length. A jar of
 * crackers and a pot of toothpicks sit on the corner at (-x, +z). The light comes from the bulb
 * strings overhead, so nothing on the table glows.
 */
export function buildTable(size: number): THREE.Group {
  const k = new Kit();
  const half = size / 2;
  k.add('toy', G.box(size, 0.07, size, 0.03), PAL.woodLight, { y: TABLE_TOP_Y - 0.035 });
  k.add('toy', G.box(size - 0.14, 0.07, size - 0.14, 0.02), PAL.woodMid, { y: TABLE_TOP_Y - 0.1 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.add('toy', G.box(0.075, TABLE_TOP_Y - 0.07, 0.075, 0.02), PAL.woodMid, { x: sx * (half - 0.1), y: (TABLE_TOP_Y - 0.07) / 2, z: sz * (half - 0.1) });
    }
  }
  // Lurik runner along X: woven pinstripes run the length of the cloth and down over both edges.
  const rw = Math.min(0.36, size * 0.36);
  const deep = '#6f9d8b';
  k.addMotif(G.box(size + 0.03, RUNNER_H, rw, 0.003), PAL.sage, deep, 'lurikH', rw / 2, { y: TABLE_TOP_Y + RUNNER_H / 2 });
  for (const s of [-1, 1]) {
    k.addMotif(G.box(0.012, 0.15, rw, 0.004), PAL.sage, deep, 'lurik', rw / 2, { x: s * (half + 0.012), y: TABLE_TOP_Y - 0.07 });
    for (let i = 0; i < 6; i++) {
      k.add('cloth', G.cyl(0.006, 0.004, 0.05, 4), PAL.cream, { x: s * (half + 0.014), y: TABLE_TOP_Y - 0.17, z: (i / 5 - 0.5) * (rw - 0.04) });
    }
  }
  // A jar of crackers and a pot of toothpicks on the guests' corner.
  const cx = -half + 0.13;
  const cz = half - 0.13;
  const jar = G.lathe([[0.0005, 0], [0.042, 0], [0.047, 0.01], [0.047, 0.11], [0.038, 0.125], [0.034, 0.13]], 18);
  k.addPainted('gloss', paintSplit(jar, '#e4ebf5', '#f7e6c4', 0.085), { x: cx, y: TABLE_TOP_Y, z: cz });
  k.add('satin', G.cyl(0.038, 0.038, 0.022, 16), PAL.honeyDeep, { x: cx, y: TABLE_TOP_Y + 0.14, z: cz });
  k.add('toy', G.cyl(0.018, 0.018, 0.045, 12), PAL.woodDark, { x: cx + 0.08, y: TABLE_TOP_Y + 0.0225, z: cz + 0.02 });
  for (let i = 0; i < 5; i++) k.add('toy', G.cyl(0.002, 0.002, 0.06, 3), PAL.woodLight, { x: cx + 0.08 + ((i % 3) - 1) * 0.006, y: TABLE_TOP_Y + 0.05, z: cz + 0.02 + (i > 2 ? 0.005 : -0.004) });
  return k.build();
}

/**
 * A backless wooden bench (bangku), the angkringan's seat, long enough for `seats` guests. Its
 * length runs along X and guests sit facing +Z. No backrest, so it never hides who sits on it.
 */
export function buildBench(seats: number): THREE.Group {
  const k = new Kit();
  const len = 0.5 * seats + 0.06;
  const d = 0.3;
  k.add('toy', G.box(len, 0.05, d, 0.02), PAL.wood, { y: SEAT_TOP_Y - 0.025 });
  k.add('toy', G.box(len - 0.04, 0.012, 0.012), PAL.woodDark, { y: SEAT_TOP_Y - 0.002, z: 0 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.add('toy', G.box(0.055, SEAT_TOP_Y - 0.05, 0.055, 0.015), PAL.woodMid, { x: sx * (len / 2 - 0.09), y: (SEAT_TOP_Y - 0.05) / 2, z: sz * (d / 2 - 0.06), rz: -sx * 0.06 });
    }
    k.add('toy', G.box(0.05, 0.04, d - 0.08, 0.01), PAL.woodDark, { x: sx * (len / 2 - 0.09), y: 0.14 });
  }
  k.add('toy', G.box(len - 0.2, 0.04, 0.04, 0.01), PAL.woodDark, { y: 0.14 });
  return k.build();
}

// ---------------------------------------------------------------------------
// Food and drink
// ---------------------------------------------------------------------------

const BOWL: [number, number][] = [[0, 0], [0.05, 0], [0.085, 0.018], [0.112, 0.06], [0.12, 0.078]];

const GLASS = '#e8eef8';

/**
 * A ribbed glass (gelas belimbing) as a vessel: the drink's colour below `fill` reads as the drink
 * seen through the glass. `fill` is a height in metres; 0 leaves it empty. `seg` is how many sides
 * it has; 16 still shows all eight ribs.
 */
export function glassGeometry(drink: string, fill: number, seg = 32): THREE.BufferGeometry {
  // Two rings on the wall either side of the fill line, so the drink ends in a sharp line instead
  // of fading into the glass all the way up the side.
  const outer: [number, number][] = [[0, 0], [0.03, 0], [0.033, 0.01], [0.04, 0.105]];
  const wall = (y: number): [number, number] => [0.033 + (0.007 * (y - 0.01)) / 0.095, y];
  if (fill > 0.012 && fill < 0.1) outer.splice(3, 0, wall(fill - 0.001), wall(fill + 0.001));
  const g = G.vessel(outer, 0.004, seg);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const f = 1 + 0.05 * Math.cos(Math.atan2(pos.getZ(i), pos.getX(i)) * 8);
    pos.setX(i, pos.getX(i) * f);
    pos.setZ(i, pos.getZ(i) * f);
  }
  g.computeVertexNormals();
  return paintSplit(g, GLASS, fill > 0 ? drink : GLASS, fill);
}

/** Dishes use the menu's ids; `wedang` is the ginger tea guests sip, and the rest are leftovers. */
export type Food = DishId | 'wedang' | 'dirty' | 'emptyGlass';

/** A dish or drink, standing on its own origin. */
export function buildDish(food: Food): THREE.Group {
  const k = new Kit();
  if (food === 'bakmiGodhog') {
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
    return k.build();
  }
  if (food === 'wedang' || food === 'emptyGlass') {
    // A glass on its saucer (lepek); ginger tea is pale amber.
    k.addPainted('gloss', plateGeometry(0.46));
    const fill = food === 'wedang' ? 0.08 : 0.012;
    k.addPainted('gloss', glassGeometry('#e3a964', fill), { y: 0.011 });
    k.add('satin', G.cyl(0.034, 0.034, 0.003, 20), food === 'wedang' ? '#d99a55' : '#cf9c6a', { y: 0.011 + fill });
    k.add('satin', G.between(v3(0.0, 0.03, 0.0), v3(0.028, 0.15, 0.012), 0.003, 4), PAL.steel);
    return k.build();
  }
  if (food === 'kopiJoss') {
    // Black coffee with a live coal dropped in: the coal sits at the surface, glowing, with a
    // second glass of the same beside it so the pair reads as a drink order from across the room.
    k.addPainted('gloss', plateGeometry(0.62));
    for (const [x, z] of [[-0.035, 0.01], [0.04, -0.015]] as const) {
      k.addPainted('gloss', glassGeometry('#6b4c4f', 0.085), { x, y: 0.011, z });
      k.add('satin', G.cyl(0.034, 0.034, 0.003, 20), '#5a3f44', { x, y: 0.096, z });
      k.add('matte', G.ball(0.014, 8, 6), PAL.soot, { x: x + 0.006, y: 0.099, z: z - 0.004, sy: 0.6 });
      k.add('glow', G.ball(0.009, 8, 6), PAL.ember, { x: x + 0.004, y: 0.101, z: z - 0.002, sy: 0.5 }, 1.6);
    }
    return k.build();
  }
  k.addPainted('gloss', plateGeometry());
  const top = 0.016;
  if (food === 'sate') {
    // Quail eggs and coiled chicken intestine on bamboo skewers, with a dab of sweet soy.
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.04;
      k.add('toy', G.cyl(0.0045, 0.0045, 0.24, 5), PAL.woodLight, { y: top + 0.024, z, rz: Math.PI / 2, ry: 0.16 });
      for (let j = 0; j < 3; j++) {
        const x = -0.055 + j * 0.045;
        if (i % 2) k.add('toy', G.ball(0.019, 12, 10), '#d8ae84', { x, y: top + 0.024, z: z - (j - 1) * 0.007 });
        else k.add('toy', G.torus(0.014, 0.008, Math.PI * 2, 6, 12), '#c48658', { x, y: top + 0.024, z: z - (j - 1) * 0.007, ry: Math.PI / 2 });
      }
    }
    k.add('satin', G.cyl(0.03, 0.03, 0.005, 14), '#8f6758', { x: 0.09, y: top + 0.002, z: 0.085, sz: 0.7 });
  } else if (food === 'nasiKucing') {
    // One packet opened flat on its banana leaf, rice with sambal and fish; one still wrapped.
    k.add('cloth', G.box(0.14, 0.003, 0.13), PAL.wrap, { x: -0.025, y: top, z: 0.01, ry: 0.3 });
    k.add('cloth', G.box(0.11, 0.004, 0.11), PAL.banana, { x: -0.025, y: top + 0.003, z: 0.01, ry: 1.0 });
    k.add('toy', G.ball(0.045, 16, 10), '#fffaf3', { x: -0.03, y: top + 0.012, z: 0.01, sy: 0.55, sx: 1.1 });
    k.add('toy', G.ball(0.014, 10, 8), '#e9826e', { x: -0.005, y: top + 0.035, z: -0.005, sy: 0.6 });
    for (let i = 0; i < 4; i++) k.add('toy', G.box(0.018, 0.006, 0.007, 0.002), '#dcc29c', { x: -0.055 + i * 0.012, y: top + 0.036, z: 0.03 - i * 0.004, ry: i });
    k.addPainted('toy', nasiKucingGeometry(), { x: 0.075, y: top + 0.02, z: -0.04, ry: -0.4 });
  } else if (food === 'jagungBakar') {
    // Two cobs of grilled corn, brushed with sweet chilli butter, charred in stripes.
    for (const [z, ry] of [[-0.035, 0.12], [0.04, -0.08]] as const) {
      k.add('toy', G.capsule(0.03, 0.16, 14), '#f5d27a', { y: top + 0.03, z, rz: Math.PI / 2, ry });
      for (let i = 0; i < 6; i++) {
        k.add('matte', G.box(0.012, 0.006, 0.05, 0.003), '#b9865e', { x: -0.07 + i * 0.028, y: top + 0.058, z, ry: ry + 0.3 });
      }
      k.add('satin', G.ball(0.012, 8, 6), '#ef8f6f', { x: 0.02, y: top + 0.06, z: z + 0.008, sy: 0.4 });
      k.add('toy', G.cyl(0.005, 0.005, 0.07, 5), PAL.woodLight, { x: 0.125, y: top + 0.03, z, rz: Math.PI / 2, ry });
    }
  } else if (food === 'gorengan') {
    // Fritters: tempe mendoan, a bakwan and stuffed tofu, golden on the plate, with green chillies.
    k.add('toy', G.box(0.1, 0.012, 0.07, 0.006), '#e4b873', { x: -0.04, y: top + 0.008, z: -0.035, ry: 0.3 });
    k.add('toy', G.box(0.1, 0.012, 0.07, 0.006), '#ebc47f', { x: -0.03, y: top + 0.02, z: 0.02, ry: -0.2 });
    k.add('toy', G.ball(0.042, 12, 8), '#e2b06a', { x: 0.055, y: top + 0.016, z: -0.03, sy: 0.42 });
    k.add('toy', G.box(0.06, 0.04, 0.045, 0.014), '#efc98a', { x: 0.05, y: top + 0.022, z: 0.05, ry: 0.5 });
    for (const [x, z] of [[0.0, 0.08], [0.09, 0.01]] as const) {
      k.add('toy', G.capsule(0.008, 0.045, 6), PAL.leafDark, { x, y: top + 0.01, z, rz: Math.PI / 2, ry: 0.9 });
    }
  } else if (food === 'rotiBakar') {
    // Thick toast cut in two, chocolate and cheese between the slices, more cheese grated on top.
    for (const [x, z, ry] of [[-0.04, 0.0, 0.25], [0.045, -0.005, -0.35]] as const) {
      k.add('toy', G.box(0.085, 0.022, 0.1, 0.01), '#e8bf88', { x, y: top + 0.012, z, ry });
      k.add('satin', G.box(0.08, 0.008, 0.094, 0.004), '#8f6758', { x, y: top + 0.026, z, ry });
      k.add('toy', G.box(0.085, 0.022, 0.1, 0.01), '#efcd98', { x, y: top + 0.041, z, ry });
      for (let i = 0; i < 5; i++) {
        k.add('toy', G.box(0.026, 0.004, 0.005, 0.002), PAL.butter, { x: x - 0.025 + (i % 3) * 0.022, y: top + 0.054, z: z - 0.03 + i * 0.014, ry: ry + i });
      }
    }
  } else if (food === 'bakmiGoreng') {
    // Fried noodles heaped on the plate with a fried egg, cucumber and a prawn cracker.
    k.add('satin', G.ball(0.085, 18, 10), '#d9a066', { y: top + 0.008, sy: 0.38 });
    for (let i = 0; i < 9; i++) {
      k.add('satin', G.torus(0.025 + (i % 3) * 0.016, 0.006, Math.PI * 1.2, 5, 16), '#e3ae74', { y: top + 0.028, rx: Math.PI / 2, rz: i * 0.7 });
    }
    k.add('toy', G.ball(0.034, 14, 10), PAL.porcelain, { x: 0.02, y: top + 0.038, z: -0.01, sy: 0.3 });
    k.add('toy', G.ball(0.016, 10, 8), '#f6c35c', { x: 0.02, y: top + 0.046, z: -0.01, sy: 0.5 });
    for (let i = 0; i < 3; i++) k.add('toy', G.cyl(0.016, 0.016, 0.006, 12), '#cfe8c2', { x: -0.09 + i * 0.012, y: top + 0.006 + i * 0.003, z: 0.06 - i * 0.012 });
    k.add('toy', G.ball(0.045, 12, 6), '#f8ecd6', { x: 0.075, y: top + 0.03, z: 0.055, sy: 0.18, rx: 0.5 });
  } else {
    // Leftovers: the paper and leaf a packet came in, crumpled, and two bare skewers.
    k.add('cloth', G.ball(0.04, 9, 7), PAL.wrap, { x: 0.03, y: top + 0.018, z: -0.02, sy: 0.5, rz: 0.5 });
    k.add('cloth', G.box(0.09, 0.004, 0.07), PAL.banana, { x: -0.04, y: top + 0.002, z: 0.03, ry: 0.7 });
    k.add('toy', G.ball(0.01, 8, 6), '#fffaf3', { x: -0.05, y: top + 0.006, z: 0.02 });
    for (const d of [-0.012, 0.012]) k.add('toy', G.cyl(0.0035, 0.0035, 0.22, 4), PAL.woodLight, { y: top + 0.008, z: d, rz: Math.PI / 2, ry: 0.5 });
  }
  return k.build();
}

// ---------------------------------------------------------------------------
// Decor
// ---------------------------------------------------------------------------

/** Wooden crates of fruit and a sack of rice, for the storage corner. */
export function buildCrates(): THREE.Group {
  const k = new Kit();
  const crate = (x: number, y: number, z: number, ry: number) => {
    k.add('toy', G.box(0.62, 0.38, 0.46, 0.02), PAL.wood, { x, y: y + 0.19, z, ry });
    for (const yy of [0.08, 0.2, 0.32]) {
      k.add('toy', G.box(0.64, 0.025, 0.48, 0.01), PAL.woodDark, { x, y: y + yy, z, ry });
    }
  };
  crate(0, 0, 0, 0.1);
  crate(0.05, 0.38, 0.02, -0.12);
  for (let i = 0; i < 9; i++) {
    k.add('toy', G.ball(0.075, 14, 10), i % 4 === 0 ? PAL.butter : PAL.apricot, { x: (i % 3) * 0.17 - 0.12, y: 0.82 + (i % 2) * 0.03, z: Math.floor(i / 3) * 0.13 - 0.12 });
  }
  k.add('toy', G.ball(0.05, 10, 8), PAL.leaf, { x: 0.02, y: 0.9, z: 0.02, sy: 0.35 });
  // Rice sack slumped against the crates.
  k.add('cloth', G.capsule(0.2, 0.22, 14), '#f1e6d2', { x: 0.05, y: 0.27, z: 0.48, sx: 1.1, sz: 0.85 });
  k.add('cloth', G.cyl(0.07, 0.11, 0.08, 14), '#e5d5bb', { x: 0.05, y: 0.58, z: 0.48 });
  return k.build();
}

/** Two 19-litre water gallons on a low stand: the stall's drinking water. */
export function buildWaterJugs(): THREE.Group {
  const k = new Kit();
  k.add('toy', G.box(0.5, 0.16, 0.9, 0.02), PAL.woodDark, { y: 0.08 });
  for (const z of [-0.22, 0.22]) {
    k.add('gloss', G.lathe([[0.0, 0], [0.17, 0], [0.19, 0.06], [0.19, 0.42], [0.14, 0.5], [0.05, 0.54], [0.05, 0.6], [0, 0.6]], 24), '#b9d4ee', { y: 0.16, z });
    k.add('satin', G.cyl(0.055, 0.055, 0.04, 14), PAL.periwinkle, { y: 0.78, z });
  }
  return k.build();
}

/** A snake plant (lidah mertua) in a clay pot, on every Javanese porch. */
export function buildPlant(scale = 1): THREE.Group {
  const k = new Kit();
  k.add('toy', G.lathe([[0.18, 0], [0.2, 0.06], [0.24, 0.36], [0.22, 0.4]], 28), '#e3a58f', { s: scale });
  k.add('toy', G.torus(0.23, 0.02, Math.PI * 2, 8, 32), '#cf8f7b', { y: 0.38 * scale, rx: Math.PI / 2, s: scale });
  k.add('matte', G.cyl(0.21, 0.21, 0.02, 24), '#7a6058', { y: 0.37 * scale, s: scale });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const lean = 0.18 + (i % 3) * 0.1;
    const leaf = G.ball(1, 12, 10);
    leaf.scale(0.05, 0.42, 0.012);
    leaf.translate(0, 0.38, 0);
    leaf.rotateX(lean);
    leaf.rotateY(a);
    leaf.translate(0, 0.36, 0);
    leaf.scale(scale, scale, scale);
    k.addPainted('toy', paintGradient(leaf, PAL.leafDark, '#b7d98f', 0.4 * scale, 1.1 * scale));
  }
  return k.build();
}

/** A banana plant in a big clay pot: a pale trunk and broad arching leaves. */
export function buildBananaPlant(scale = 1): THREE.Group {
  const k = new Kit();
  k.add('toy', G.lathe([[0.26, 0], [0.29, 0.06], [0.33, 0.42], [0.31, 0.46]], 28), '#dd9f8b', { s: scale });
  k.add('toy', G.torus(0.32, 0.024, Math.PI * 2, 8, 32), '#c98b78', { y: 0.44 * scale, rx: Math.PI / 2, s: scale });
  k.add('matte', G.cyl(0.3, 0.3, 0.02, 24), '#7a6058', { y: 0.43 * scale, s: scale });
  const trunkH = 1.15;
  k.addPainted('toy', paintGradient(G.cyl(0.07, 0.1, trunkH, 14), '#a9c98b', '#cfe0a6', -trunkH / 2, trunkH / 2), { y: (0.44 + trunkH / 2) * scale, s: scale });
  const leaves = 8;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + 0.3;
    const lean = 0.75 + (i % 3) * 0.22;
    // A broad leaf blade on its midrib, arching out and down from the crown.
    const blade = G.ball(1, 16, 10);
    blade.scale(0.2, 0.62, 0.014);
    blade.translate(0, 0.78, 0);
    const rib = G.box(0.018, 1.3, 0.02);
    rib.translate(0, 0.55, 0.004);
    for (const g of [blade, rib]) {
      g.rotateX(lean);
      g.rotateY(a);
      g.translate(0, 0.44 + trunkH - 0.05, 0);
      g.scale(scale, scale, scale);
    }
    k.addPainted('toy', paintGradient(blade, PAL.bananaDark, PAL.banana, (0.9 + trunkH) * scale, (1.9 + trunkH) * scale));
    k.add('toy', rib, '#c8dd9c');
  }
  return k.build();
}

/**
 * A bamboo pole set in a bucket of cement, with an arm holding a petromax lamp. Returns where its
 * light sits.
 */
export function buildLampPost(): { group: THREE.Group; light: THREE.Vector3 } {
  const k = new Kit();
  const glow = new Kit();
  bucketBase(k, 0, 0);
  bambooPole(k, 0, 0, 3.2, 0.05);
  k.add('toy', G.between(v3(-0.04, 3.05, 0), v3(0.7, 3.05, 0), 0.032), PAL.bamboo);
  k.add('toy', G.between(v3(0, 2.65, 0), v3(0.42, 3.04, 0), 0.022), PAL.bambooDark);
  const at = v3(0.6, 2.62, 0);
  petromax(k, glow, at, 3.03);
  // A kentongan, the bamboo slit drum every kampung night watch keeps, hung on the pole.
  const kx = 0.1;
  k.add('satin', G.between(v3(0.045, 2.2, 0), v3(kx, 2.1, 0), 0.004, 4), PAL.ink);
  k.add('toy', G.cyl(0.06, 0.06, 0.46, 14), PAL.bamboo, { x: kx, y: 1.85, z: 0 });
  for (const y of [1.62, 2.08]) k.add('toy', G.cyl(0.064, 0.064, 0.03, 14), PAL.bambooDark, { x: kx, y, z: 0 });
  k.add('matte', G.box(0.012, 0.28, 0.026, 0.006), PAL.inkDeep, { x: kx + 0.056, y: 1.85, z: 0 });
  k.add('toy', G.between(v3(kx + 0.03, 2.08, 0.07), v3(kx + 0.05, 1.7, 0.09), 0.012, 6), PAL.woodDark);
  const group = new THREE.Group();
  group.add(k.build(), glow.build());
  return { group, light: at.clone() };
}

/**
 * The washing-up corner, built facing +X with its length along Z. An angkringan has no plumbing:
 * water comes from a jerry can, unless the place has a spring (`can: false`). Dishes go one way
 * along a low bamboo bench, from the dirty basin at -Z through the wash and rinse basins to a
 * drying rack at +Z, the end nearest the cart.
 */
export function buildWashStation({ can = true } = {}): THREE.Group {
  const k = new Kit();
  const L = 1.9;
  const D = 0.62;
  const topY = 0.42;
  // Bamboo bench (lincak): slats along Z on a bamboo frame.
  for (let i = 0; i < 7; i++) k.add('toy', G.cyl(0.032, 0.032, L, 10), i % 2 ? PAL.bamboo : '#e2cd92', { x: -D / 2 + 0.05 + i * ((D - 0.1) / 6), y: topY - 0.03, rx: Math.PI / 2 });
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) k.add('toy', G.cyl(0.035, 0.035, topY - 0.03, 10), PAL.bambooDark, { x: sx * (D / 2 - 0.06), y: (topY - 0.03) / 2, z: sz * (L / 2 - 0.08) });
    k.add('toy', G.cyl(0.03, 0.03, D, 10), PAL.bambooDark, { y: topY - 0.07, z: sz * (L / 2 - 0.08), rz: Math.PI / 2 });
  }
  k.add('toy', G.cyl(0.025, 0.025, L - 0.1, 10), PAL.bambooDark, { x: D / 2 - 0.06, y: 0.12, rx: Math.PI / 2 });

  const basin = (z: number, color: string, rim: string) => {
    k.addPainted('gloss', paintRadial(G.vessel([[0, 0], [0.15, 0], [0.21, 0.12], [0.225, 0.14]], 0.01, 32), color, rim, 0.205, 0.11), { x: 0.02, y: topY, z });
  };
  // Dirty basin: used plates and a glass waiting their turn.
  const dz = -0.66;
  basin(dz, '#cbc3e6', '#b6acd8');
  for (let i = 0; i < 3; i++) k.addPainted('gloss', plateGeometry(0.88), { x: 0.03 + i * 0.008, y: topY + 0.03 + i * 0.02, z: dz - i * 0.006, rz: 0.08 * i });
  k.add('cloth', G.ball(0.03, 8, 6), PAL.wrap, { x: 0.05, y: topY + 0.1, z: dz + 0.02, sy: 0.5 });
  k.addPainted('gloss', glassGeometry('#e3a964', 0.01), { x: -0.08, y: topY + 0.02, z: dz + 0.08, rz: 0.5 });
  // Wash basin full of suds, with a dipper (gayung) floating in it.
  const wz = -0.14;
  basin(wz, '#f3c4cd', '#e6aebb');
  k.add('gloss', G.cyl(0.19, 0.19, 0.01, 28), '#cfe6f0', { x: 0.02, y: topY + 0.11, z: wz });
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const r = 0.04 + (i % 5) * 0.03;
    k.add('toy', G.ball(0.03 + (i % 3) * 0.012, 12, 10), '#ffffff', { x: 0.02 + Math.cos(a) * r, y: topY + 0.125 + (i % 2) * 0.014, z: wz + Math.sin(a) * r });
  }
  k.addPainted('gloss', paintRadial(G.vessel([[0, 0], [0.05, 0], [0.065, 0.07]], 0.006, 20), PAL.butter, PAL.butter, 1), { x: -0.08, y: topY + 0.1, z: wz + 0.08, rz: 0.4 });
  k.add('satin', G.cyl(0.012, 0.012, 0.16, 8), PAL.butter, { x: -0.16, y: topY + 0.2, z: wz + 0.08, rz: 0.9 });
  // Rinse basin of clear water.
  const rz = 0.38;
  basin(rz, '#bfe3d4', '#a6d3c1');
  k.add('gloss', G.cyl(0.19, 0.19, 0.01, 28), '#d6eef3', { x: 0.02, y: topY + 0.1, z: rz });
  // Bamboo drying rack at the cart end, plates standing in it.
  const cz = 0.76;
  k.add('toy', G.box(0.34, 0.03, 0.3, 0.01), PAL.bambooDark, { x: 0.02, y: topY + 0.015, z: cz });
  for (const sx of [-1, 1]) k.add('toy', G.cyl(0.012, 0.012, 0.3, 8), PAL.bamboo, { x: 0.02 + sx * 0.15, y: topY + 0.06, z: cz, rx: Math.PI / 2 });
  for (let i = 0; i < 5; i++) {
    k.addPainted('gloss', plateGeometry(0.82), { x: 0.02, y: topY + 0.15, z: cz - 0.11 + i * 0.055, rx: Math.PI / 2 - 0.12 });
  }
  // Soap bar and a cloth on the bench.
  k.add('satin', G.box(0.07, 0.025, 0.045, 0.01), PAL.sage, { x: 0.2, y: topY + 0.012, z: 0.14 });
  k.add('cloth', G.box(0.15, 0.025, 0.1, 0.01), PAL.butter, { x: 0.2, y: topY + 0.012, z: -0.4 });
  if (can) {
    // The jerry can that supplies the water, with its little tap.
    k.add('toy', G.box(0.2, 0.36, 0.3, 0.05), '#9fc0e6', { x: -0.08, y: 0.18, z: -L / 2 - 0.22 });
    k.add('toy', G.torus(0.06, 0.016, Math.PI, 6, 12), '#8aaedb', { x: -0.08, y: 0.36, z: -L / 2 - 0.28, ry: Math.PI / 2 });
    k.add('satin', G.cyl(0.03, 0.03, 0.03, 12), PAL.coralDark, { x: -0.08, y: 0.375, z: -L / 2 - 0.12 });
    k.add('satin', G.cyl(0.012, 0.012, 0.05, 8), PAL.steel, { x: 0.03, y: 0.06, z: -L / 2 - 0.22, rz: Math.PI / 2 });
  }
  // A bucket under the bench.
  k.add('toy', G.cyl(0.15, 0.12, 0.26, 24), PAL.periwinkle, { x: 0.0, y: 0.13, z: 0.1 });
  k.add('satin', G.torus(0.145, 0.01, Math.PI, 6, 18), PAL.steel, { x: 0.0, y: 0.26, z: 0.1, ry: Math.PI / 2 });
  return k.build();
}

/** A tall bamboo pole for bulb strings, stood in a bucket of cement. */
export function buildPole(h = 3.4): THREE.Group {
  const k = new Kit();
  bucketBase(k, 0, 0);
  bambooPole(k, 0, 0, h, 0.055);
  k.add('toy', G.cyl(0.06, 0.06, 0.03, 12), PAL.bambooDark, { y: h });
  return k.build();
}

/** A-frame chalkboard where the line starts, so guests know where to wait. Faces +Z. */
export function buildMenuBoard(): THREE.Group {
  const group = new THREE.Group();
  const w = 0.6;
  const h = 0.95;
  for (const s of [-1, 1]) {
    const face = new Kit();
    face.add('toy', G.box(w, h, 0.04, 0.02), PAL.woodMid);
    face.add('matte', G.box(w - 0.08, h - 0.1, 0.045, 0.01), '#5d5877', { y: -0.01 });
    face.add('toy', G.box(w - 0.16, 0.05, 0.05), PAL.cream, { y: h * 0.32 });
    for (let i = 0; i < 4; i++) {
      face.add('toy', G.box(w * (i % 2 ? 0.42 : 0.52), 0.018, 0.05), i === 0 ? PAL.butter : '#e9e3f0', { y: h * 0.12 - i * 0.11, x: -0.02 });
    }
    const board = face.build();
    // Two boards leaning together at the top, chalk sides facing out.
    board.position.set(0, h / 2, s * 0.1);
    board.rotation.set(-s * 0.2, s < 0 ? Math.PI : 0, 0);
    group.add(board);
  }
  return group;
}

/** Warm white with the odd pastel bulb, the way a kampung strings its lights for a celebration. */
const BULB_TINTS = ['#ffe6b8', '#ffe6b8', '#ffd2c2', '#ffe6b8', '#fff1c4', '#ffe6b8', '#d7f0dc', '#ffe6b8'];

/** A string of bare bulbs sagging between two points. Bulbs are instanced and sway a little. */
export class BulbString {
  readonly group = new THREE.Group();
  private readonly bulbs: THREE.InstancedMesh;
  private readonly sockets: THREE.InstancedMesh;
  private readonly anchors: THREE.Vector3[] = [];
  private readonly sway: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly p = new THREE.Vector3();

  constructor(a: THREE.Vector3, b: THREE.Vector3, sag: number, spacing: number, offset = 0) {
    const pts: THREE.Vector3[] = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(new THREE.Vector3().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.008, 4), new THREE.MeshBasicMaterial({ color: '#3a3050' }));
    this.group.add(wire);

    const count = Math.max(2, Math.floor(a.distanceTo(b) / spacing));
    const bulb = xform(G.lathe([[0.001, -0.1], [0.03, -0.092], [0.046, -0.07], [0.042, -0.045], [0.022, -0.025], [0.018, -0.02]], 14), { s: 1.3, y: 0.006 });
    const socket = mergeGeometries([xform(G.cyl(0.02, 0.022, 0.04, 10), { y: -0.002 }), G.between(v3(0, 0.02, 0), v3(0, 0.07, 0), 0.004, 4)]) ?? G.cyl(0.02, 0.022, 0.04, 10);
    this.bulbs = new THREE.InstancedMesh(bulb, new THREE.MeshBasicMaterial(), count - 1);
    this.sockets = new THREE.InstancedMesh(socket, new THREE.MeshBasicMaterial({ color: PAL.ink }), count - 1);
    const c = new THREE.Color();
    for (let i = 1; i < count; i++) {
      this.anchors.push(curve.getPoint(i / count));
      this.sway.push(Math.random() * 10);
      c.set(BULB_TINTS[(i + offset) % BULB_TINTS.length]).multiplyScalar(2.1);
      this.bulbs.setColorAt(i - 1, c);
    }
    this.bulbs.frustumCulled = false;
    this.sockets.frustumCulled = false;
    this.group.add(this.bulbs, this.sockets);
    this.update(0);
  }

  /** How many bulbs hang along the wire. */
  get length(): number {
    return this.anchors.length;
  }

  /** Where bulb `i` hangs, in world metres. */
  bulbAt(i: number, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.anchors[i]).setY(this.anchors[i].y - 0.07);
  }

  /** Light only the first `n` bulbs along the wire; the others aren't drawn. */
  light(n: number) {
    this.bulbs.count = THREE.MathUtils.clamp(Math.floor(n), 0, this.anchors.length);
  }

  update(now: number) {
    const t = now / 1000;
    for (let i = 0; i < this.anchors.length; i++) {
      const s = this.sway[i];
      this.e.set(Math.sin(t * 1.3 + s) * 0.06, 0, Math.cos(t * 1.05 + s) * 0.06);
      this.q.setFromEuler(this.e);
      // Each bulb hangs a hand's length below the wire on its flex.
      this.p.copy(this.anchors[i]).setY(this.anchors[i].y - 0.07);
      this.m.compose(this.p, this.q, this.one);
      this.bulbs.setMatrixAt(i, this.m);
      this.sockets.setMatrixAt(i, this.m);
    }
    this.bulbs.instanceMatrix.needsUpdate = true;
    this.sockets.instanceMatrix.needsUpdate = true;
  }
}

/** Where a shopfront's window and door are, for a front `w` wide and `h` tall. */
function shopOpenings(w: number, h: number) {
  return {
    window: { x: -w * 0.18, y: h * 0.4, w: w * 0.3, h: h * 0.28 },
    door: { x: w * 0.26, w: w * 0.24, h: h * 0.5 },
  };
}

/**
 * A kampung shop across the street: a plastered wall under a clay-tile roof, a porch roof on two
 * carved brackets, and the frames of its window and double door. Whether it's open for the night
 * is up to what goes in them: `buildShopShut` or `buildShopOpen`, built to the same size.
 */
export function buildShopfront(w: number, h: number, wall: string): THREE.Group {
  const k = new Kit();
  k.add('matte', G.box(w, h, 1.2, 0.04), wall, { y: h / 2, z: -0.6 });
  // Roof above the wall: clay tiles sloping back, over a wooden fascia.
  k.add('toy', G.box(w + 0.3, 0.12, 0.08, 0.02), PAL.woodDeep, { y: h + 0.04, z: 0.04 });
  for (let r = 0; r < 4; r++) {
    k.add('toy', G.box(w + 0.36, 0.05, 0.42, 0.02), r % 2 ? PAL.terracottaDark : PAL.terracotta, { y: h + 0.12 + r * 0.16, z: -0.06 - r * 0.36, rx: 0.42 });
  }
  // Porch roof (emperan) on two carved brackets, tiles in rows.
  const py = h * 0.7;
  for (let r = 0; r < 3; r++) {
    k.add('toy', G.box(w + 0.1, 0.045, 0.32, 0.015), r % 2 ? PAL.terracottaDark : PAL.terracotta, { y: py + 0.12 - r * 0.1, z: 0.14 + r * 0.25, rx: 0.36 });
  }
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.25);
    k.add('toy', G.torus(0.26, 0.028, Math.PI / 2, 6, 12), PAL.woodDark, { x, y: py - 0.2, z: 0.0, ry: -Math.PI / 2 });
    k.add('toy', G.ball(0.045, 10, 8), PAL.woodDark, { x, y: py - 0.2, z: 0.0 });
  }
  const { window: win, door } = shopOpenings(w, h);
  k.add('toy', G.box(win.w + 0.08, win.h + 0.08, 0.05, 0.015), PAL.woodDark, { x: win.x, y: win.y, z: 0 });
  k.add('toy', G.box(door.w, door.h + 0.06, 0.05, 0.015), PAL.woodDeep, { x: door.x, y: door.h / 2, z: 0 });
  return k.build();
}

/** Louvred shutters (krepyak): a leaf `w` wide and `h` tall, slats across it. */
function krepyak(k: Kit, x: number, y: number, z: number, w: number, h: number, trim: string, ry = 0) {
  k.add('toy', G.box(w, h, 0.03, 0.01), trim, { x, y, z, ry });
  for (let i = 0; i < 6; i++) k.add('toy', G.box(w - 0.05, 0.014, 0.02), PAL.woodDeep, { x, y: y - h / 2 + 0.05 + i * ((h - 0.1) / 5), z: z + 0.02 * Math.cos(ry), ry });
}

/**
 * A shop shut for the night: the shutters closed over a dark window, nothing lit behind the
 * ventilation holes, and the double door barred and padlocked.
 */
export function buildShopShut(w: number, h: number, trim: string): THREE.Group {
  const k = new Kit();
  const { window: win, door } = shopOpenings(w, h);
  for (const s of [-1, 1]) krepyak(k, win.x + s * (win.w / 4 + 0.005), win.y, 0.035, win.w / 2 - 0.01, win.h + 0.04, trim);
  for (let i = 0; i < 5; i++) k.add('matte', G.box(0.07, 0.07, 0.02), '#463d5c', { x: win.x - 0.2 + i * 0.1, y: win.y + win.h / 2 + 0.16, z: 0.01, rz: Math.PI / 4 });
  for (const s of [-1, 1]) k.add('toy', G.box(door.w / 2 - 0.02, door.h, 0.03, 0.01), trim, { x: door.x + s * (door.w / 4), y: door.h / 2, z: 0.035 });
  k.add('toy', G.box(door.w * 0.72, 0.035, 0.03, 0.008), PAL.woodDeep, { x: door.x, y: door.h * 0.52, z: 0.06 });
  k.add('metal', G.box(0.04, 0.05, 0.02, 0.006), PAL.steel, { x: door.x, y: door.h * 0.52 - 0.04, z: 0.07 });
  k.add('metal', G.torus(0.016, 0.004, Math.PI, 6, 10), PAL.steel, { x: door.x, y: door.h * 0.52 - 0.012, z: 0.07 });
  return k.build();
}

/**
 * A shop open late: the shutters swung back from a warm lit window, light behind the
 * ventilation holes, and one leaf of the door open with light spilling out onto the street. In
 * parts, so the window and the door can come on one after the other; each says where it's
 * centred, and the light on the street (`spill`) stands apart, flat on the ground.
 */
export function buildShopOpen(
  w: number,
  h: number,
  trim: string,
  seed = 1,
): { window: THREE.Group; door: THREE.Group; spill: THREE.Group; windowAt: THREE.Vector3; doorAt: THREE.Vector3 } {
  const { window: win, door } = shopOpenings(w, h);
  const k = new Kit();
  const glow = new Kit();
  glow.add('glow', G.box(win.w, win.h, 0.02), seed % 2 ? '#ffd5a0' : '#ffc9a0', { x: win.x, y: win.y, z: 0.02 }, 0.8);
  k.add('toy', G.box(0.03, win.h, 0.03), PAL.woodDeep, { x: win.x, y: win.y, z: 0.035 });
  for (const s of [-1, 1]) krepyak(k, win.x + s * (win.w / 2 + win.w / 4 + 0.05), win.y, 0.03, win.w / 2, win.h + 0.04, trim, s * 0.35);
  // Ventilation holes (lubang angin) above the window, lit from inside.
  for (let i = 0; i < 5; i++) {
    glow.add('glow', G.box(0.07, 0.07, 0.02), '#ffcf9a', { x: win.x - 0.2 + i * 0.1, y: win.y + win.h / 2 + 0.16, z: 0.01, rz: Math.PI / 4 }, 0.55);
  }
  const window = new THREE.Group();
  window.add(k.build(), glow.build());
  // The double door (kupu tarung), one leaf ajar with warm light spilling out.
  const d = new Kit();
  const dGlow = new Kit();
  dGlow.add('glow', G.box(w * 0.2, door.h, 0.02), '#f6b892', { x: door.x, y: door.h / 2, z: 0.01 }, 0.7);
  d.add('toy', G.box(w * 0.1, door.h, 0.03, 0.01), trim, { x: door.x - w * 0.05, y: door.h / 2, z: 0.035 });
  d.add('toy', G.box(w * 0.1, door.h, 0.03, 0.01), trim, { x: door.x + w * 0.13, y: door.h / 2, z: 0.1, ry: -0.9 });
  const doorGroup = new THREE.Group();
  doorGroup.add(d.build(), dGlow.build());
  // Warm pools on the street out front, the door's the brighter: from the deck the street is most
  // of what shows of the shops, so it's where their being open reads.
  const spill = new THREE.Group();
  const doorPool = lightPool('#ffc58f', 0.8, 0.42);
  doorPool.position.set(door.x, 0.012, 0.5);
  const winPool = lightPool('#ffd09c', 0.62, 0.26);
  winPool.position.set(win.x, 0.012, 0.42);
  spill.add(doorPool, winPool);
  return { window, door: doorGroup, spill, windowAt: new THREE.Vector3(win.x, win.y, 0.03), doorAt: new THREE.Vector3(door.x, door.h / 2, 0.03) };
}

/** A spoked wheel standing in the YZ plane (rolling along Z), centred on (x, r, z). */
function wheel(k: Kit, x: number, z: number, r: number, frame: string) {
  const w = { x, y: r, z };
  k.add('toy', G.torus(r, 0.028, Math.PI * 2, 8, 40), '#5a5170', { ...w, ry: Math.PI / 2 });
  k.add('satin', G.torus(r - 0.03, 0.01, Math.PI * 2, 6, 40), PAL.steel, { ...w, ry: Math.PI / 2 });
  for (let i = 0; i < 8; i++) k.add('satin', G.box(0.008, (r - 0.03) * 2, 0.008), PAL.steel, { ...w, rx: (i / 8) * Math.PI });
  k.add('satin', G.cyl(0.035, 0.035, 0.08, 12), frame, { ...w, rz: Math.PI / 2 });
}

/**
 * A becak, Yogyakarta's pedicab, parked on the street: passenger seat in front under a folding
 * hood, the rider's saddle over the single back wheel. Faces +Z. Pure scenery, outside the room.
 */
export function buildBecak(): THREE.Group {
  const k = new Kit();
  const frame = '#6f7fb3';
  wheel(k, -0.52, 0.38, 0.3, frame);
  wheel(k, 0.52, 0.38, 0.3, frame);
  wheel(k, 0, -0.98, 0.33, frame);
  k.add('satin', G.cyl(0.018, 0.018, 1.04, 8), frame, { y: 0.3, z: 0.38, rz: Math.PI / 2 });
  // The passenger tub, butter yellow with a sage band, and painted side panels.
  k.add('toy', G.box(0.86, 0.36, 0.62, 0.06), PAL.butter, { y: 0.62, z: 0.3 });
  k.add('toy', G.box(0.88, 0.05, 0.64, 0.02), PAL.sageDark, { y: 0.74, z: 0.3 });
  for (const sx of [-1, 1]) k.addMotif(G.box(0.012, 0.2, 0.42, 0.006), PAL.sage, PAL.cream, 'ceplok', 0.08, { x: sx * 0.435, y: 0.58, z: 0.3 });
  k.add('toy', G.box(0.78, 0.08, 0.5, 0.03), PAL.rose, { y: 0.84, z: 0.32 });
  k.add('toy', G.box(0.82, 0.42, 0.08, 0.04), PAL.rose, { y: 1.04, z: 0.04, rx: -0.18 });
  // Footrest and bumper at the front.
  k.add('toy', G.box(0.7, 0.04, 0.32, 0.015), frame, { y: 0.36, z: 0.78 });
  k.add('satin', G.between(v3(-0.38, 0.4, 0.95), v3(0.38, 0.4, 0.95), 0.018), frame);
  for (const sx of [-1, 1]) k.add('satin', G.between(v3(sx * 0.3, 0.36, 0.62), v3(sx * 0.3, 0.46, 0.5), 0.015), frame);
  // Folding hood over the seat: periwinkle cloth on ribs, with a cream fringe at the front.
  const hood = new THREE.CylinderGeometry(0.5, 0.5, 0.64, 28, 1, true, -Math.PI / 2, Math.PI);
  hood.rotateX(-Math.PI / 2);
  k.add('cloth', hood, PAL.periwinkle, { y: 1.0, z: 0.26 });
  const back = new THREE.CircleGeometry(0.5, 28, 0, Math.PI);
  back.rotateY(Math.PI);
  k.add('cloth', back, PAL.roofDark, { y: 1.0, z: -0.06 });
  for (const z of [-0.04, 0.26, 0.57]) k.add('satin', G.torus(0.505, 0.012, Math.PI, 6, 28), frame, { y: 1.0, z });
  k.add('cloth', G.torus(0.52, 0.02, Math.PI, 6, 28), PAL.cream, { y: 0.98, z: 0.6 });
  for (const sx of [-1, 1]) k.add('satin', G.between(v3(sx * 0.48, 0.8, 0.3), v3(sx * 0.5, 1.0, 0.3), 0.014), frame);
  // The rider's half: frame back to the rear wheel, saddle, handlebar behind the hood, pedals.
  k.add('satin', G.between(v3(0, 0.55, -0.02), v3(0, 0.33, -0.98), 0.024), frame);
  k.add('satin', G.between(v3(0, 0.36, -0.62), v3(0, 0.98, -0.74), 0.022), frame);
  k.add('toy', G.box(0.18, 0.06, 0.26, 0.03), PAL.inkDeep, { y: 1.0, z: -0.74 });
  k.add('satin', G.between(v3(-0.32, 1.2, -0.14), v3(0.32, 1.2, -0.14), 0.016), frame);
  for (const sx of [-1, 1]) k.add('toy', G.capsule(0.022, 0.08, 6), PAL.inkDeep, { x: sx * 0.36, y: 1.2, z: -0.14, rz: Math.PI / 2 });
  k.add('satin', G.cyl(0.07, 0.07, 0.02, 16), PAL.steel, { y: 0.36, z: -0.62, rz: Math.PI / 2 });
  for (const sx of [-1, 1]) k.add('toy', G.box(0.09, 0.02, 0.05), PAL.inkDeep, { x: sx * 0.08, y: 0.36 + sx * 0.06, z: -0.62 });
  k.add('satin', G.torus(0.36, 0.02, Math.PI * 0.7, 6, 20), frame, { y: 0.33, z: -0.98, ry: Math.PI / 2, rz: Math.PI * 0.15 });
  return k.build();
}

/** How far the line's mat stands off the street, in metres. */
export const MAT_TOP = 0.026;

/** The line's rope from one post to the next, tied near the posts' tops and sagging between them. */
export function ropeSpan(x0: number, x1: number, z: number): THREE.QuadraticBezierCurve3 {
  return new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, 0.86, z), new THREE.Vector3((x0 + x1) / 2, 0.68, z), new THREE.Vector3(x1, 0.86, z));
}

/**
 * The queue: a woven pandan mat (tikar) on the street, roped off along one side. Runs along X.
 * The rope hangs `z` from the mat's middle, between bamboo posts at `posts` along X.
 */
export function buildQueueRunner(length: number, width: number, z: number, posts: number[]): THREE.Group {
  const group = new THREE.Group();
  const tex = tikarTexture();
  tex.repeat.set(length, width);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(length - 0.08, width - 0.08), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.set(length / 2, MAT_TOP, 0);
  mat.receiveShadow = true;
  group.add(mat);
  const k = new Kit();
  // A bound edge all round the mat.
  k.add('cloth', G.box(length, 0.024, width, 0.008), PAL.sageDark, { x: length / 2, y: 0.012 });
  const rope = '#dcc69a';
  for (const x of posts) {
    k.add('toy', G.box(0.2, 0.06, 0.2, 0.02), PAL.woodDark, { x, y: 0.03, z });
    k.add('toy', G.cyl(0.032, 0.035, 0.92, 10), PAL.bamboo, { x, y: 0.5, z });
    for (const y of [0.35, 0.75]) k.add('toy', G.cyl(0.037, 0.037, 0.02, 10), PAL.bambooDark, { x, y, z });
    k.add('toy', G.cyl(0.036, 0.036, 0.02, 10), PAL.bambooDark, { x, y: 0.96, z });
  }
  for (let i = 0; i < posts.length - 1; i++) k.add('cloth', new THREE.TubeGeometry(ropeSpan(posts[i], posts[i + 1], z), 16, 0.022, 8), rope);
  group.add(k.build());
  return group;
}

/** Softens the street away from the deck into the night, so the lit deck is what the eye finds. */
export function buildFalloff(radius: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 40, 128, 128, 128);
  g.addColorStop(0, 'rgba(46,38,70,0)');
  g.addColorStop(0.55, 'rgba(46,38,70,0.25)');
  g.addColorStop(1, 'rgba(46,38,70,0.8)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}
