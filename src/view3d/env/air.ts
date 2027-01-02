import * as THREE from 'three';
import { mistTexture } from '../materials';

/** Mist between the trees. Each bank is one sheet facing the camera, soft on every side. */

export interface MistBank {
  /** The middle of its foot, in world metres. */
  at: THREE.Vector3;
  wide: number;
  tall: number;
  /** How much it hides at its thickest, from 0 to 1. */
  thick: number;
}

/** Banks of mist standing behind one another, drifting slowly sideways. `update` takes the time in seconds. */
export function buildMist(banks: readonly MistBank[], color: THREE.ColorRepresentation, yaw: number): { object: THREE.Group; update(now: number): void } {
  const object = new THREE.Group();
  const time = { value: 0 };
  const map = mistTexture();
  banks.forEach(({ at, wide, tall, thick }, i) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(wide, tall).translate(0, tall / 2, 0),
      new THREE.ShaderMaterial({
        uniforms: { time, map: { value: map }, color: { value: new THREE.Color(color) }, thick: { value: thick }, span: { value: new THREE.Vector2(wide / 7, tall / 5) }, seed: { value: i * 0.37 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
        fragmentShader: `
uniform float time;
uniform sampler2D map;
uniform vec3 color;
uniform float thick;
uniform vec2 span;
uniform float seed;
varying vec2 vAt;
void main() {
  vec2 q = vAt * span + seed;
  float n = texture2D( map, q + vec2( time * 0.011, 0.0 ) ).r * 0.6 + texture2D( map, q * 2.1 - vec2( time * 0.017, time * 0.002 ) ).r * 0.4;
  float a = smoothstep( 0.12, 0.62, n );
  // Thickest a little off the ground, gone at the sides, the top and right at its foot.
  a *= smoothstep( 0.0, 0.24, vAt.y ) * smoothstep( 1.0, 0.24, vAt.y );
  a *= smoothstep( 0.0, 0.18, vAt.x ) * smoothstep( 1.0, 0.82, vAt.x );
  gl_FragColor = vec4( color, a * thick );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      }),
    );
    m.position.copy(at);
    m.rotation.y = yaw;
    m.renderOrder = 1;
    object.add(m);
  });
  return {
    object,
    update(now) {
      time.value = now;
    },
  };
}
