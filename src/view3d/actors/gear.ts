import * as THREE from 'three';
import { mesh } from '../env/wicker';
import { G, xform, type Kit } from '../geom';
import { PAL } from '../materials';
import { BODY } from './body';
import type { HeadSpec } from './head';
import { girth } from './outfits';

/** What guests carry and wear on the nights an event brings them in from somewhere. Sizes in metres. */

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

/** Red and white, as Indonesia's scouts wear them, in a red that leaves coral to the stall. */
const KACU = { red: '#ee7891', white: PAL.porcelain };

/** A scout's neckerchief: its point down the back, rolled round the neck, and through a ring on the chest into two tails. */
export function tieNeckerchief(t: Kit) {
  const red = new THREE.Color(KACU.red);
  const white = new THREE.Color(KACU.white);
  /** On the shirt, `across` metres round from the angle `a`, `y` over the hem and `out` off the cloth. */
  const on = (a: number, across: number, y: number, out: number) => {
    const r = girth(y) + out;
    return v3(Math.sin(a + across / r) * r, BODY.torsoBase + y, Math.cos(a + across / r) * r);
  };

  // The point at the back: white, with a red hem along both its edges that turns in to the shirt, and a soft fold down each side.
  const hem = 0.07;
  const half = [
    { in: 0, off: 0, color: red },
    { in: 0, off: 0.014, color: red },
    { in: hem / 2, off: 0.02, color: red },
    { in: hem, off: 0.019, color: red },
    { in: hem, off: 0.019, color: white },
    { in: hem * 1.4, off: 0.019, color: white },
    { in: hem * 1.8, off: 0.013, color: white.clone().multiplyScalar(0.8) },
    { in: hem * 2.2, off: 0.02, color: white },
    { in: 9, off: 0.023, color: white },
  ];
  const across = [...half.map((c) => ({ ...c, side: -1 })), ...half.slice(0, -1).reverse().map((c) => ({ ...c, side: 1 }))];
  const rows = 14;
  t.addPainted(
    'fabric',
    mesh(
      across.length,
      rows + 1,
      (i, j) => {
        const c = across[i];
        const up = j / rows;
        // Near the neck it lies over the roll.
        return on(Math.PI, c.side * Math.max(0, 0.27 * up - c.in), THREE.MathUtils.lerp(0.095, 0.445, up), c.off + 0.03 * up ** 6);
      },
      (i) => across[i].color,
    ),
  );

  const y = BODY.torsoBase;
  for (const s of [-1, 1]) {
    // The roll, red with the white showing along its inner side.
    for (const [color, r0, r1, up] of [[KACU.red, 0.032, 0.021, 0], [KACU.white, 0.025, 0.015, 0.02]] as const) {
      const k = 1 - up * 4;
      t.add('fabric', G.limb([v3(0, y + 0.455 + up, -0.118), v3(s * 0.1 * k, y + 0.465 + up, -0.05), v3(s * 0.13 * k, y + 0.45 + up, 0.035), v3(s * 0.088 * k, y + 0.385 + up, 0.142), v3(s * 0.016 * k, y + 0.305 + up, 0.212)], r0, r1, 10, 22), color);
    }
    // A tail, its outer half red, cut to a point.
    t.addPainted(
      'fabric',
      mesh(
        4,
        6,
        (i, j) => {
          const up = [0, 0.16, 0.3, 0.5, 0.75, 1][j];
          const wide = [0, 0.03, 0.037, 0.034, 0.026, 0.014][j];
          return on(0, s * THREE.MathUtils.lerp(0.066, 0.01, up) + [-1, 0, 0, 1][i] * wide, THREE.MathUtils.lerp(0.11, 0.29, up), i % 3 ? 0.021 : 0.014);
        },
        (i) => (i < 2 === s < 0 ? red : white),
      ),
    );
  }
  t.add('satin', G.torus(0.027, 0.012, Math.PI * 2, 10, 22), PAL.honeyDeep, { y: y + 0.292, z: 0.218, rx: Math.PI / 2 - 0.2 });
}

/** A beret, its band round the crown and its cloth pulled down over the right ear, with a plain badge over the left eye. */
export function wearBeret(h: Kit, color: string, head: HeadSpec) {
  const [sx, sy, sz] = head.shape ?? [1, 0.9, 0.94];
  const band = 0.172;
  const y = Math.sqrt(BODY.headR ** 2 - band ** 2);
  const wear = (g: THREE.BufferGeometry) => xform(xform(g, { sx, sy, sz }), { rx: -0.16, rz: 0.2 });
  const cloth = G.lathe([[band - 0.01, 0], [band, 0.014], [0.2, 0.014], [0.219, 0.03], [0.214, 0.05], [0.18, 0.068], [0.11, 0.08], [0.04, 0.084], [0, 0.084]], 48);
  const pos = cloth.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const [x, z] = [pos.getX(i), pos.getZ(i)];
    const r = Math.hypot(x, z);
    // How far round toward the right ear, and how far out past the band.
    const over = r > 0 ? (1 - x / r) / 2 : 0.5;
    const out = Math.max(0, r - band) / 0.05;
    pos.setXYZ(i, x - 0.03 * over * (r / 0.2), y + pos.getY(i) - over * out * 0.06, z);
  }
  cloth.computeVertexNormals();
  h.add('fabric', wear(cloth), color);
  h.add('satin', wear(G.torus(band, 0.014, Math.PI * 2, 8, 44).rotateX(Math.PI / 2).translate(0, y + 0.004, 0)), darker(color, 0.5));
  h.add('fabric', wear(G.capsule(0.008, 0.02, 8).translate(-0.02, y + 0.095, 0)), color);
  const pin = (g: THREE.BufferGeometry) => wear(xform(g, { rx: Math.PI / 2 - 0.5 }).translate(0, 0, band + 0.03).rotateY(0.55).translate(0, y + 0.034, 0));
  h.add('satin', pin(G.cyl(0.03, 0.03, 0.014, 20)), '#f3d79b');
  h.add('satin', pin(G.cyl(0.018, 0.018, 0.02, 18)), KACU.red);
}
