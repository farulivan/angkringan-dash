import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Bamboo weaving. Sizes in metres; everything stands on its own origin and comes out painted, for `Kit.addPainted`. */

/** The outline of something woven, from its foot to its rim: its height, half its width along X and half its depth along Z. */
export interface WickerShape {
  y: [foot: number, rim: number];
  x: [foot: number, rim: number];
  z: [foot: number, rim: number];
  /** 2 for an ellipse; the higher, the squarer its corners. */
  corners: number;
}

/**
 * A point `u` of the way round an outline and `v` of the way up it, `out` metres off its surface
 * and `up` metres over it. It starts in the middle of the +Z side and goes round by +X.
 */
export type Surface = (u: number, v: number, out?: number, up?: number) => THREE.Vector3;

const AROUND = 360;

/** Equal steps of `u` are equal lengths of bamboo, whatever the corners. */
export function outline({ y, x, z, corners }: WickerShape): Surface {
  const { lerp } = THREE.MathUtils;
  const bend = (c: number) => Math.sign(c) * Math.abs(c) ** (2 / corners);
  const at = (a: number, v: number) => [lerp(x[0], x[1], v) * bend(Math.sin(a)), lerp(z[0], z[1], v) * bend(Math.cos(a))];
  const turn = (i: number) => (i / AROUND) * Math.PI * 2;
  const length = [0];
  for (let i = 1; i <= AROUND; i++) {
    const [p, q] = [at(turn(i - 1), 0.5), at(turn(i), 0.5)];
    length.push(length[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return (u, v, out = 0, up = 0) => {
    const d = (u - Math.floor(u)) * length[AROUND];
    let i = 1;
    while (length[i] < d) i++;
    const a = turn(i - 1 + (d - length[i - 1]) / (length[i] - length[i - 1]));
    const [px, pz] = at(a, v);
    const [ax, az] = at(a - 0.02, v);
    const [bx, bz] = at(a + 0.02, v);
    const l = Math.hypot(bx - ax, bz - az);
    return new THREE.Vector3(px - ((bz - az) / l) * out, lerp(y[0], y[1], v) + up, pz + ((bx - ax) / l) * out);
  };
}

/** A mesh of `cols` by `rows` points, each with its colour. Seen from its front, columns go right and rows go up. */
export function mesh(cols: number, rows: number, at: (i: number, j: number) => THREE.Vector3, tone: (i: number, j: number) => THREE.Color): THREE.BufferGeometry {
  const pos = new Float32Array(cols * rows * 3);
  const col = new Float32Array(cols * rows * 3);
  const index: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const b = j * cols + i;
      at(i, j).toArray(pos, b * 3);
      tone(i, j).toArray(col, b * 3);
      if (i && j) index.push(b - cols - 1, b - cols, b, b - cols - 1, b, b - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const shade = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);

export interface Weave {
  /** Uprights round it, an even number so each strand meets its own end. */
  stakes: number;
  rows: number;
  strand: string;
  stake: string;
}

/** How far a strand stands out where it goes over a stake, and in where it goes under. */
const OVER = 0.0042;

/** A woven wall: each row a strand that goes over one stake and under the next, the other way about from the row below. */
export function weave(shape: WickerShape, { stakes, rows, strand, stake }: Weave): THREE.BufferGeometry {
  const on = outline(shape);
  const [dim, light] = [shade(strand, 0.5), shade(strand, 1)];
  const [side, front] = [shade(stake, 0.6), shade(stake, 1)];
  const parts: THREE.BufferGeometry[] = [];
  for (let j = 0; j < rows; j++) {
    const wave = (i: number) => Math.cos((i / 4 + j) * Math.PI);
    parts.push(
      mesh(
        stakes * 4 + 1,
        3,
        (i, r) => on(i / (stakes * 4), (j + [0.04, 0.5, 0.96][r]) / rows, OVER * wave(i) + (r === 1 ? 0.0035 : 0)),
        (i, r) => dim.clone().lerp(light, (0.5 + 0.5 * wave(i)) * (r === 1 ? 1 : 0.7)),
      ),
    );
    // The stakes it goes under.
    for (let s = (j + 1) % 2; s < stakes; s += 2) {
      parts.push(
        mesh(
          3,
          3,
          (i, r) => on((s + (i - 1) * 0.3) / stakes, (j + [-0.14, 0.5, 1.14][r]) / rows, (r === 1 ? OVER : -0.001) + (i === 1 ? 0.003 : 0)),
          (i) => (i === 1 ? front : side),
        ),
      );
    }
  }
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

/** The inside of a wall, down to a floor `deep` of the way from the rim to the foot, and the underside. */
export function lining(shape: WickerShape, tone: string, deep: number): THREE.BufferGeometry {
  const on = outline(shape);
  const n = 32;
  const floor = 1 - deep;
  const middle = (v: number) => new THREE.Vector3(0, THREE.MathUtils.lerp(shape.y[0], shape.y[1], v), 0);
  const shades = [0.45, 0.5, 1].map((k) => shade(tone, k));
  const inside = mesh(n + 1, 3, (i, j) => (j ? on(-i / n, j === 1 ? floor : 1, -0.008) : middle(floor)), (_, j) => shades[j]);
  const under = mesh(n + 1, 2, (i, j) => (j ? on(i / n, 0) : middle(0)), () => shades[0]);
  const g = mergeGeometries([inside, under], false)!;
  inside.dispose();
  under.dispose();
  return g;
}

/** A thick rim, `r` its radius, bound with a cord. */
export function rim(shape: WickerShape, r: number, tone: string, cord: string): THREE.BufferGeometry {
  const on = outline(shape);
  const [a, b] = [shade(tone, 1), shade(cord, 1)];
  const [n, sides] = [72, 8];
  const turn = (j: number) => (j / sides) * Math.PI * 2;
  return mesh(n + 1, sides + 1, (i, j) => on(i / n, 1, -Math.cos(turn(j)) * r, -Math.sin(turn(j)) * r), (i, j) => ((i + j) % 6 ? a : b));
}
