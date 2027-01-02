import * as THREE from 'three';
import { BODY } from '../actors/body';
import type { Character } from '../actors/character';
import { finishMaterial } from '../geom';

/** What a freezing night does to the Pine Forest, besides the frost on its floor and its leaves (`frost` in geom.ts). */

const { smoothstep } = THREE.MathUtils;

/**
 * Frost on things that lie about, painted into their colours: on the sides that face the sky,
 * thinner here and there. Given `clear`, only past that many metres from the middle of the floor plan.
 */
export function frostOver(group: THREE.Object3D, clear = -1) {
  const [white, c] = [new THREE.Color('#c6d5ee'), new THREE.Color()];
  const [leaf, wood] = [finishMaterial('leaf'), finishMaterial('toy')];
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.material === leaf) return;
    const { position, normal, color } = mesh.geometry.attributes;
    if (!color) return;
    // Logs are round and smooth: covered like a stone, they'd look like pipes.
    const most = mesh.material === wood ? 0.3 : 0.72;
    for (let i = 0; i < position.count; i++) {
      const up = smoothstep(normal.getY(i), 0.5, 0.95);
      if (!up) continue;
      const [x, z] = [position.getX(i), position.getZ(i)];
      const thick = 0.62 + 0.38 * Math.sin(x * 7.1 + z * 3.3) * Math.sin(z * 8.3 - x * 2.9);
      c.fromBufferAttribute(color, i).lerp(white, up * thick * most * smoothstep(Math.hypot(x, z), clear, clear + 0.9));
      color.setXYZ(i, c.r, c.g, c.b);
    }
    color.needsUpdate = true;
  });
}

/** How many puffs can hang in the air at once, how many make a breath, and how long each lasts in seconds. */
const PUFFS = { all: 160, each: 7, life: 1.7 };
/** Seconds between two breaths, and how much that varies. */
const PACE = { base: 2.5, more: 1.1 };

/** Breath that shows in the cold: a small cloud from the mouth of everyone who is `cold`, every few seconds. */
export class ColdBreath {
  readonly object: THREE.Points;
  private readonly time = { value: 0 };
  /** Where each puff leaves from and when, and which way it goes. */
  private readonly from = new THREE.BufferAttribute(new Float32Array(PUFFS.all * 4).fill(-100), 4);
  private readonly way = new THREE.BufferAttribute(new Float32Array(PUFFS.all * 3), 3);
  private readonly due = new WeakMap<object, number>();
  private next = 0;
  private readonly mouth = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFFS.all * 3), 3));
    g.setAttribute('from', this.from);
    g.setAttribute('way', this.way);
    const tall = { value: 1 };
    this.object = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { time: this.time, tall },
        transparent: true,
        depthWrite: false,
        vertexShader: `
attribute vec4 from;
attribute vec3 way;
uniform float time;
uniform float tall;
varying float vThick;
void main() {
  float t = ( time - from.w ) / ${PUFFS.life.toFixed(1)};
  // Out fast, then it hangs and rises.
  vec3 p = from.xyz + way * ( 1.0 - exp( -3.0 * t ) ) + vec3( 0.0, 0.14 * t * t, 0.0 );
  vThick = t < 0.0 || t > 1.0 ? 0.0 : smoothstep( 0.0, 0.1, t ) * pow( 1.0 - t, 1.4 );
  vec4 eye = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = vThick > 0.0 ? projectionMatrix * eye : vec4( 0.0, 0.0, 2.0, 1.0 );
  gl_PointSize = mix( 0.1, 0.42, sqrt( clamp( t, 0.0, 1.0 ) ) ) * projectionMatrix[ 1 ][ 1 ] * tall * 0.5 / - eye.z;
}`,
        fragmentShader: `
varying float vThick;
void main() {
  float d = length( gl_PointCoord - 0.5 ) * 2.0;
  gl_FragColor = vec4( vec3( 0.86, 0.9, 1.0 ), vThick * 0.62 * smoothstep( 1.0, 0.2, d ) );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      }),
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 3;
    this.object.onBeforeRender = (renderer) => {
      tall.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    };
  }

  /** `now` in seconds. */
  update(now: number, actors: Iterable<{ cold: boolean; moving: boolean; char: Character }>) {
    this.time.value = now;
    for (const a of actors) {
      // On the move they'd walk right through it.
      if (!a.cold || a.moving) continue;
      const due = this.due.get(a) ?? now + Math.random() * PACE.base;
      if (now < due) {
        this.due.set(a, due);
        continue;
      }
      this.due.set(a, now + PACE.base + Math.random() * PACE.more);
      this.breathe(now, a.char.head);
    }
  }

  private breathe(now: number, head: THREE.Object3D) {
    const { mouth, ahead, from, way } = this;
    head.localToWorld(mouth.set(0, BODY.headY - 0.13, BODY.headR + 0.05));
    // Out past one cheek or the other, so it shows against the night instead of their own clothes.
    head.localToWorld(ahead.set(Math.random() < 0.5 ? -0.3 : 0.3, BODY.headY - 0.13, BODY.headR + 0.32)).sub(mouth);
    for (let j = 0; j < PUFFS.each; j++) {
      const i = (this.next = (this.next + 1) % PUFFS.all);
      const far = 0.75 + 0.6 * Math.random();
      from.setXYZW(i, mouth.x, mouth.y, mouth.z, now + j * 0.07);
      way.setXYZ(i, ahead.x * far + (Math.random() - 0.5) * 0.16, ahead.y * far + Math.random() * 0.12, ahead.z * far + (Math.random() - 0.5) * 0.16);
    }
    from.needsUpdate = way.needsUpdate = true;
  }
}
