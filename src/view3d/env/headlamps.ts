import * as THREE from 'three';
import { poolTexture } from '../materials';

/** The most lamps that can be lit at once: a full line and a full house. */
const MOST = 48;
/** The lit patch of ground, in metres: how far ahead its middle is, and how wide and long it is. */
const PATCH = { ahead: 1.25, wide: 1.5, long: 2.2 };
const LIGHT = { color: '#ffe2ae', strength: 0.34 };

/** Somebody who may be wearing a headlamp, in floor centimetres. */
interface Wearer {
  x: number;
  y: number;
  /** The way they face. */
  face: number;
  moving: boolean;
  char: { lamp: boolean };
}

/** The patch of light each headlamp throws on the ground ahead, for as long as whoever wears it is walking. */
export class LampLight {
  readonly object: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly lit = new WeakMap<Wearer, number>();
  private readonly at = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly color = new THREE.Color(LIGHT.color);

  constructor() {
    this.object = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(PATCH.wide, PATCH.long).rotateX(-Math.PI / 2).translate(0, 0, PATCH.ahead),
      new THREE.MeshBasicMaterial({
        map: poolTexture(),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        // Lies on the floor, like every pool of light.
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      MOST,
    );
    this.object.count = 0;
    this.object.frustumCulled = false;
    this.object.renderOrder = 2;
    this.object.position.y = 0.013;
  }

  update(dt: number, wearers: Iterable<Wearer>) {
    const { object, lit, at, tint, color } = this;
    let n = 0;
    for (const w of wearers) {
      if (!w.char.lamp) continue;
      const was = lit.get(w) ?? 0;
      const is = was + ((w.moving ? 1 : 0) - was) * (1 - Math.exp(-dt * 5));
      lit.set(w, is);
      if (is < 0.01 || n === MOST) continue;
      at.position.set(w.x / 100, 0, w.y / 100);
      at.rotation.y = w.face;
      at.updateMatrix();
      object.setMatrixAt(n, at.matrix);
      object.setColorAt(n++, tint.copy(color).multiplyScalar(LIGHT.strength * is));
    }
    object.count = n;
    object.instanceMatrix.needsUpdate = true;
    if (object.instanceColor) object.instanceColor.needsUpdate = true;
  }
}
