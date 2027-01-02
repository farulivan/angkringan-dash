import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, Kit, paint } from '../geom';
import { TENT_CLOTH, tentShadowsTexture } from '../materials';
import type { LightString } from '../reveal';
import { tentPatch, tentSkin } from './camp';

/** Lights on the hikers' tents: bulbs wound up the poles, and a lantern inside that throws shadows on the cloth. */

/** A tent's corner, by which side of it along X and along Z. */
type Corner = [x: -1 | 1, z: -1 | 1];

/** Each of the hikers' tents (`TENTS`): the corners whose poles the camera sees, and the lantern's light through its front. */
const TENT_LIGHT: { poles: readonly Corner[]; front: string }[] = [
  { poles: [[-1, 1], [1, 1], [-1, -1]], front: '#e4e2e6' },
  { poles: [[-1, 1], [1, 1]], front: '#dcdad2' },
];
/** And through the cream sides they both have. */
const SIDES = '#ffe9c4';

/** One of `TENTS` to light, and where it stands, in metres. */
export interface LitTent {
  x: number;
  z: number;
  face: number;
  tent: number;
}

export interface TentLights extends LightString {
  /** Turn the lanterns inside up from none (0) to all of their light (1). */
  glow(k: number): void;
  /** `now` in seconds. */
  update(now: number): void;
}

/** How many bulbs a pole has, from near its foot to the cap over the vent. */
const BULBS = 13;
const WARM = new THREE.Color('#ffdf9f').multiplyScalar(1.9);
const ROSY = new THREE.Color('#ffc9bd').multiplyScalar(1.9);

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Points at even steps up a pole at `corner`, in the tent's space: where the pole is, straight out from it, and off to its side. */
function upPole([sx, sz]: Corner, n: number): { at: THREE.Vector3; out: THREE.Vector3; side: THREE.Vector3 }[] {
  const line = Array.from({ length: 81 }, (_, i) => tentSkin(1, 0.05 + (i / 80) * 0.83));
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + line[i].distanceTo(line[i - 1]));
  const side = v3(-sz, 0, sx).normalize();
  return Array.from({ length: n }, (_, j) => {
    const d = (far[far.length - 1] * j) / (n - 1);
    const i = Math.max(1, far.findIndex((f) => f >= d - 1e-6));
    const [a, b] = [line[i - 1], line[i]];
    const at = a.clone().lerp(b, (d - far[i - 1]) / (far[i] - far[i - 1]));
    const along = b.clone().sub(a).multiply(v3(sx, 1, sz)).normalize();
    return { at: at.multiply(v3(sx, 1, sz)), out: side.clone().cross(along).negate(), side };
  });
}

/** Lights for `tents`, all drawn together: the bulbs come on pole by pole from the ground up. */
export function buildTentLights(tents: readonly LitTent[]): TentLights {
  const k = new Kit();
  const bulbs: { at: THREE.Vector3; way: THREE.Vector3 }[][] = Array.from({ length: BULBS }, () => []);
  const cloth: THREE.BufferGeometry[] = [];
  for (const { x, z, face, tent } of tents) {
    const { poles, front } = TENT_LIGHT[tent];
    const stand = <T extends THREE.BufferGeometry>(g: T): T => g.rotateY(face).translate(x, 0, z) as T;
    const point = (p: THREE.Vector3) => p.applyAxisAngle(v3(0, 1, 0), face).add(v3(x, 0, z));
    for (const corner of poles) {
      // Wound round the pole, so each bulb stands off the other side of it from the last.
      const wire = upPole(corner, BULBS * 2 - 1).map(({ at, out, side }, i) => at.addScaledVector(out, 0.021).addScaledVector(side, Math.sin((i * Math.PI) / 2 + 0.8) * 0.014));
      k.add('satin', stand(G.limb(wire, 0.0035, 0.0035, 5, 64)), '#7d7299');
      upPole(corner, BULBS).forEach(({ at, out, side }, i) => {
        const s = i % 2 ? 1 : -1;
        const way = out.clone().multiplyScalar(0.8).addScaledVector(side, s * 0.62).normalize();
        bulbs[i].push({ at: point(at.addScaledVector(out, 0.022).addScaledVector(side, s * 0.012)), way: way.applyAxisAngle(v3(0, 1, 0), face) });
      });
    }
    // The front with its own shadows, the two sides with none.
    for (const [ry, cell, tone] of [[0, tent, front], [Math.PI / 2, 2, SIDES], [-Math.PI / 2, 2, SIDES]] as const) {
      const g = tentPatch(0.015, 0.985, 0.113, 0.92, ry ? 0.005 : 0.03, 18, 18);
      const { position } = g.attributes;
      const uv = new Float32Array(position.count * 2);
      for (let i = 0; i < position.count; i++) uv.set([(cell + 0.5 + position.getX(i) / TENT_CLOTH.w) / 3, position.getY(i) / TENT_CLOTH.h], i * 2);
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      cloth.push(stand(paint(g, tone).rotateY(ry)));
    }
    // The cap over the vent takes the little that gets up there.
    const cap = G.ball(0.204, 20, 8).scale(1, 0.24, 1).translate(0, 0.99, 0);
    for (let i = 0; i < cap.attributes.uv.count; i++) cap.attributes.uv.setXY(i, 2.5 / 3, 0.96);
    cloth.push(stand(paint(cap, SIDES)));
  }
  const group = k.build({ castShadow: false });
  const glow = new THREE.Mesh(
    mergeGeometries(cloth),
    new THREE.MeshBasicMaterial({
      map: tentShadowsTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      fog: false,
      // Adds its light to the cloth and leaves the picture's alpha alone, which the bloom reads.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  );
  const rows = bulbs.length;
  const wide = bulbs[0].length;
  const bulb = G.lathe([[0.001, 0.058], [0.012, 0.054], [0.021, 0.041], [0.02, 0.026], [0.011, 0.01], [0.009, 0]], 12);
  const lit = new THREE.InstancedMesh(bulb, new THREE.MeshBasicMaterial({ fog: false }), rows * wide);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = v3(1, 1, 1);
  bulbs.flat().forEach(({ at, way }, i) => {
    lit.setMatrixAt(i, m.compose(at, q.setFromUnitVectors(v3(0, 1, 0), way), one));
    lit.setColorAt(i, (Math.floor(i / wide) + (i % wide) * 2) % 4 === 1 ? ROSY : WARM);
  });
  lit.frustumCulled = false;
  group.add(glow, lit);
  let bright = 1;
  return {
    group,
    length: rows,
    light(n) {
      lit.count = THREE.MathUtils.clamp(Math.floor(n), 0, rows) * wide;
    },
    bulbAt: (i) => bulbs[i][0].at.clone(),
    box: new THREE.Box3().setFromPoints(bulbs.flat().map(({ at }) => at)),
    glow(to) {
      bright = to;
    },
    update(now) {
      // A candle's flicker: slow, with a quicker one on top.
      glow.material.color.setScalar(bright * (0.95 + 0.035 * Math.sin(now * 2.3) + 0.02 * Math.sin(now * 7.1 + 1)));
    },
  };
}
