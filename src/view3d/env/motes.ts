import * as THREE from 'three';

/** Soft points of light in the air: the halo round something that glows, a firefly, or an ember off a fire. */

export interface Mote {
  at: THREE.Vector3;
  /** How far across its halo is, in metres. */
  size: number;
  color: THREE.ColorRepresentation;
  /** How bright it gets. */
  bright: number;
  /** Where in its own time it starts, in radians, and how fast that time runs: 1 is about six seconds a round. */
  phase: number;
  pace: number;
  /** How high it climbs each round, in metres, for one that rises. */
  rise?: number;
  /** How far it strays from `at`, in metres. */
  roam?: number;
}

export interface Motes {
  object: THREE.Points;
  /** How much of their light is on, from 0 to 1. */
  lit: { value: number };
  /** `now` in seconds. */
  update(now: number): void;
}

/**
 * Motes drawn together in one call. They `breathe`, never quite going out; `blink`, lighting up for a
 * moment and going dark again; or `rise` from where they are, over and over, and fade on the way.
 * Those that blink or rise have a bright speck in their middle.
 */
export function buildMotes(motes: readonly Mote[], life: 'breathe' | 'blink' | 'rise' = 'breathe'): Motes {
  const g = new THREE.BufferGeometry();
  const color = new THREE.Color();
  const put = (name: string, size: number, of: (m: Mote) => number[]) => g.setAttribute(name, new THREE.Float32BufferAttribute(motes.flatMap(of), size));
  put('position', 3, (m) => m.at.toArray());
  put('tint', 3, (m) => color.set(m.color).multiplyScalar(m.bright).toArray());
  put('life', 4, (m) => [m.phase, m.pace, m.roam ?? 0, m.size]);
  put('climb', 1, (m) => [m.rise ?? 0]);
  const time = { value: 0 };
  const lit = { value: 1 };
  /** The height of whatever it's drawn into, in pixels: the screen, or a small picture for the UI. */
  const tall = { value: 1 };
  const object = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { time, lit, tall },
      defines: life === 'breathe' ? {} : { [life === 'blink' ? 'BLINK' : 'RISE']: '', SPECK: '' },
      transparent: true,
      depthWrite: false,
      // Adds its colour and leaves the picture's alpha alone: bloom reads alpha, so a point that added
      // to it would show as a square. An ember's speck covers what's behind it, to show on pale things too.
      blending: life === 'rise' ? THREE.NormalBlending : THREE.AdditiveBlending,
      premultipliedAlpha: true,
      vertexShader: `
attribute vec3 tint;
attribute vec4 life;
attribute float climb;
uniform float time;
uniform float tall;
varying vec3 vTint;
void main() {
  float at = life.x + time * life.y;
  vec3 p = position + life.z * vec3( sin( at * 0.61 ) + 0.4 * sin( at * 1.7 ), 0.5 * sin( at * 0.83 + life.x * 3.0 ), cos( at * 0.53 ) + 0.4 * sin( at * 1.3 + 2.0 ) );
  #if defined( BLINK )
    vTint = tint * smoothstep( 0.1, 0.8, sin( at ) );
  #elif defined( RISE )
    // Fast off the flames, then slower as it cools.
    float gone = fract( at / 6.2832 );
    p = mix( position, p, gone );
    p.y = position.y + climb * ( 1.0 - ( 1.0 - gone ) * ( 1.0 - gone ) );
    vTint = tint * smoothstep( 0.0, 0.05, gone ) * smoothstep( 1.0, 0.35, gone ) * ( 0.75 + 0.25 * sin( time * 9.0 + life.x * 7.0 ) );
  #else
    vTint = tint * ( 0.8 + 0.2 * sin( at ) );
  #endif
  vec4 eye = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * eye;
  gl_PointSize = life.w * length( modelMatrix[ 0 ].xyz ) * projectionMatrix[ 1 ][ 1 ] * tall * 0.5 / - eye.z;
}`,
      fragmentShader: `
uniform float lit;
varying vec3 vTint;
void main() {
  float d = length( gl_PointCoord - 0.5 ) * 2.0;
  float glow = pow( max( 0.0, 1.0 - d ), 2.4 );
  float cover = 0.0;
  #ifdef SPECK
    float speck = smoothstep( 0.26, 0.1, d );
    glow = glow * 0.6 + speck;
  #endif
  #ifdef RISE
    cover = speck * min( 1.0, lit * dot( vTint, vec3( 0.5 ) ) );
  #endif
  gl_FragColor = vec4( vTint * glow * lit, cover );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }),
  );
  object.frustumCulled = false;
  object.renderOrder = 3;
  object.onBeforeRender = (renderer) => {
    tall.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
  };
  return {
    object,
    lit,
    update(now) {
      time.value = now;
    },
  };
}
