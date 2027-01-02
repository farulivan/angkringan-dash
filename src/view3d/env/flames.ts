import * as THREE from 'three';

/** Flame colours from the edge in. The middle is bright enough to bloom. */
const FLAME = { edge: ['#f58a5c', 1.05], body: ['#ffbd6c', 1.4], core: ['#fff0b8', 1.9] } as const;

/** One fire's flames: where their foot is, how large they are next to a campfire's, and how many seconds ahead of the others they run. */
export interface Flame {
  at: THREE.Vector3;
  size: number;
  ahead: number;
}

/** The sheet a campfire's flames are drawn on, in metres, a little larger than they ever get. */
const SHEET = { w: 1.1, h: 1.5 };

/**
 * Flames drawn on upright sheets turned to a camera at yaw 45, all in one draw call: tongues that
 * sway more the higher they reach, in three flat colours with smooth edges. Logs and stones are
 * solid, so they cover the flames' foot from the front and the flames cover the ones behind.
 * `tall` and `wide` are in metres at a campfire's size.
 */
export function buildFlames(flames: readonly Flame[]) {
  const tint = ([color, boost]: readonly [string, number]) => new THREE.Color(color).multiplyScalar(boost);
  const uniforms = {
    time: { value: 0 },
    tall: { value: 0 },
    wide: { value: 0.2 },
    edge: { value: tint(FLAME.edge) },
    body: { value: tint(FLAME.body) },
    core: { value: tint(FLAME.core) },
  };
  const g = new THREE.BufferGeometry();
  const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].map(([x, y]) => [x * SHEET.w, y * SHEET.h]);
  const across = Math.SQRT1_2;
  g.setAttribute('position', new THREE.Float32BufferAttribute(flames.flatMap(({ at, size }) => corners.flatMap(([x, y]) => [at.x + x * size * across, at.y + y * size, at.z - x * size * across])), 3));
  g.setAttribute('sheet', new THREE.Float32BufferAttribute(flames.flatMap(({ ahead }) => corners.flatMap(([x, y]) => [x, y, ahead])), 3));
  g.setIndex(flames.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((j) => i * 4 + j)));
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
attribute vec3 sheet;
uniform float time;
varying vec2 vAt;
varying float vTime;
void main() {
  vAt = sheet.xy;
  vTime = time + sheet.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
    fragmentShader: `
uniform float tall;
uniform float wide;
uniform vec3 edge;
uniform vec3 body;
uniform vec3 core;
varying vec2 vAt;
varying float vTime;

float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}

// How far inside one tongue a point is, in metres: round at the foot, drawn out to a point.
float tongue( float foot, float reach, float half_, float seed ) {
  float h = tall * reach * ( 0.82 + 0.3 * noise( vec2( vTime * 2.1, seed ) ) );
  float y = vAt.y / h;
  float sway = ( noise( vec2( vAt.y * 3.4 - vTime * 2.3, seed * 3.1 ) ) - 0.5 ) * 0.3 * y + sin( vTime * 2.6 + seed * 5.0 + vAt.y * 5.0 ) * 0.03 * y;
  float w = half_ * wide * 2.6 * sqrt( clamp( y + 0.05, 0.0, 1.0 ) ) * ( 1.0 - y );
  return w - abs( vAt.x - foot * wide * ( 1.0 - 0.5 * y ) - sway );
}

// Two tongues run into one with no crease between them.
float join( float a, float b ) {
  float k = 0.035;
  float h = clamp( 0.5 + 0.5 * ( a - b ) / k, 0.0, 1.0 );
  return mix( b, a, h ) + k * h * ( 1.0 - h );
}

void main() {
  float f = tongue( 0.0, 1.0, 0.62, 1.7 );
  f = join( f, tongue( -0.62, 0.7, 0.4, 4.3 ) );
  f = join( f, tongue( 0.66, 0.62, 0.4, 7.9 ) );
  f = join( f, tongue( 0.24, 0.84, 0.36, 11.3 ) );
  float up = vAt.y / tall;
  f -= ( noise( vec2( vAt.x * 8.0, vAt.y * 5.0 - vTime * 3.6 ) ) - 0.4 ) * 0.09 * smoothstep( 0.2, 1.0, up );
  float aa = fwidth( f );
  float a = smoothstep( -aa, aa, f );
  if ( a < 0.004 ) discard;
  float d = f - 0.034 - 0.03 * up;
  vec3 c = mix( edge, body, smoothstep( -aa, aa, d ) );
  c = mix( c, core, smoothstep( -aa, aa, d - 0.036 - 0.05 * up ) );
  gl_FragColor = vec4( c, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 3;
  return { mesh, uniforms };
}
