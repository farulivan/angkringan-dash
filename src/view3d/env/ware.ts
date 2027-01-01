import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, paint, paintRadial, paintSplit, xform } from '../geom';
import { PAL } from '../materials';

/**
 * Enamelware, glasses and food packets shared by the cart, the tables and the washing-up, so a
 * plate in the cart's stack is the same plate that is served and later washed. Metres.
 */

/** Outer profile of a plate, bottom centre to lip. */
const PLATE: [number, number][] = [[0, 0], [0.11, 0], [0.15, 0.016], [0.168, 0.026]];

/** A cream enamel plate with the periwinkle rim enamelware is known for. */
export function plateGeometry(scale = 1): THREE.BufferGeometry {
  const g = G.vessel(PLATE.map(([r, y]) => [r * scale, y * scale] as [number, number]), 0.007, 36);
  return paintRadial(g, PAL.porcelain, PAL.periwinkle, 0.152 * scale, 0.02 * scale);
}

/**
 * One packet of nasi kucing: rice in banana leaf, wrapped in brown paper folded over the top. The
 * leaf shows as a green edge under the paper, which is what tells it apart from a bread roll.
 */
export function nasiKucingGeometry(): THREE.BufferGeometry {
  const parts = [
    paint(G.box(0.1, 0.042, 0.075, 0.018, 3), PAL.wrap),
    paint(xform(G.box(0.106, 0.01, 0.081, 0.004, 1), { y: -0.009 }), PAL.banana),
    paint(xform(G.box(0.102, 0.004, 0.018, 0.002, 1), { y: 0.021 }), '#d9b88a'),
  ];
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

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
