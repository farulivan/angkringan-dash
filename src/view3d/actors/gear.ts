import * as THREE from 'three';
import { G, xform, type Kit } from '../geom';
import { PAL } from '../materials';
import { BODY } from './body';
import type { HeadSpec } from './head';

/** What guests carry on the nights an event brings them in from somewhere. Sizes in metres. */

/** A small pack and the mat rolled up on top of it, by their colours. */
export interface Pack {
  color: string;
  mat: string;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const darker = (color: string, k: number) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`;

/** A hiker's day pack. It reaches 34 cm behind the middle of whoever wears it, which is all the room there is between two tables. */
export function carryPack(t: Kit, { color, mat }: Pack) {
  const [flap, seam, ends] = [darker(color, 0.8), darker(color, 0.55), darker(mat, 0.7)];
  const z = -0.245;
  t.add('fabric', G.box(0.28, 0.29, 0.13, 0.055, 3), color, { y: 0.415, z });
  t.add('fabric', G.box(0.285, 0.085, 0.145, 0.04, 3), flap, { y: 0.56, z });
  t.add('fabric', G.box(0.19, 0.13, 0.05, 0.022, 2), flap, { y: 0.35, z: -0.307 });
  t.add('fabric', G.box(0.15, 0.011, 0.01, 0.004), seam, { y: 0.388, z: -0.332 });
  t.add('fabric', G.cyl(0.052, 0.052, 0.33, 18), mat, { y: 0.645, z, rz: Math.PI / 2 });
  for (const s of [-1, 1]) {
    t.add('fabric', G.cyl(0.033, 0.033, 0.006, 14), ends, { x: s * 0.166, y: 0.645, z, rz: Math.PI / 2 });
    // One strap from the lid up over the mat, the other over the shoulder and back under the arm.
    t.add('fabric', G.torus(0.055, 0.009, Math.PI * 2, 6, 20), PAL.woodDark, { x: s * 0.085, y: 0.645, z, ry: Math.PI / 2 });
    t.add('satin', G.box(0.026, 0.022, 0.012, 0.004), PAL.honeyDeep, { x: s * 0.085, y: 0.528, z: -0.322 });
    t.add('fabric', G.limb([v3(s * 0.1, 0.6, -0.16), v3(s * 0.118, 0.652, -0.04), v3(s * 0.125, 0.6, 0.1), v3(s * 0.135, 0.47, 0.172), v3(s * 0.15, 0.37, 0.168), v3(s * 0.208, 0.31, 0.06), v3(s * 0.17, 0.3, -0.16)], 0.019, 0.016, 8, 30), flap);
  }
}

/** A headlamp on an elastic strap: round the brow, or round the turned-up brim of a beanie. */
export function wearHeadlamp(h: Kit, head: HeadSpec, beanie: boolean) {
  const [sx, sy, sz] = head.shape ?? [1, 0.9, 0.94];
  // Where the strap runs, as an angle over the middle of the head, how far it's tipped back, and how far off the skull it lies.
  const [up, tilt, out] = beanie ? [0.285, -0.36, 0.044] : [0.36, -0.2, head.scales ? 0.02 : 0.005];
  const R = BODY.headR + out;
  const on = (el: number, r = R): [number, number] => [r * Math.cos(el), r * Math.sin(el)];
  const half = 0.068;
  const edges = [on(up - half, R - 0.012), on(up - half), on(up - half / 2, R + 0.003), on(up + half / 2, R + 0.003), on(up + half), on(up + half, R - 0.012)];
  h.add('fabric', xform(G.lathe(edges, 60).scale(sx, sy, sz), { rx: tilt }), PAL.charcoal);
  // The lamp looks up a little, as the strap does over a brim, so its light shows from above.
  const [z, y] = on(up);
  const lamp = (g: THREE.BufferGeometry, ahead: number) => xform(xform(g, { z: ahead, rx: -0.36 - tilt }).translate(0, y * sy, z * sz), { rx: tilt });
  h.add('satin', lamp(G.box(0.115, 0.082, 0.045, 0.02, 3), 0.018), PAL.cream);
  h.add('satin', lamp(G.cyl(0.037, 0.04, 0.026, 22).rotateX(Math.PI / 2), 0.046), '#8fa3d8');
  h.add('glow', lamp(G.ball(1, 18, 12).scale(0.029, 0.029, 0.012), 0.058), '#fff0bf', undefined, 1.45);
}
