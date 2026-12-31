import * as THREE from 'three';
import { TUNING } from '../../sim/content';
import { seeded } from '../../view/art';
import { G, Kit, xform, type Xform } from '../geom';
import { PAL } from '../materials';
import { lightPool } from './ground';

/**
 * The campfire the guests sit round and Rabbit keeps fed. How much of it is left has to read from
 * across the clearing, so it shows in the flames themselves: tall while there's plenty, low once
 * it needs a log, and only embers when it's out. Its light on the ground follows them.
 */
export interface CampfireModel {
  object: THREE.Group;
  /** Show this much of the fire left, from 1 (just fed) to 0 (out). The flames follow in a moment. */
  burn(fuel: number): void;
  /** A log lands in it: the flames leap up and settle. */
  flare(): void;
  /** The tip of the flames, in world metres. */
  tip(out: THREE.Vector3): THREE.Vector3;
  update(dt: number, now: number): void;
}

/** The flames' height in metres: when full, just before they count as low, just after, and right before they go out. */
const TALL = { full: 0.92, plenty: 0.66, low: 0.4, last: 0.2 };
/** How far the fire's light reaches, in metres: over the four warm tables and short of the two cold ones. */
const GLOW = 3.05;
const LIGHT = { color: '#ffcb9c', intensity: 5.6, range: 5.4 };
const POOL = { color: '#ffcda2', strength: 0.24 };
/** What the embers alone give off once the flames are gone. */
const EMBER_GLOW = 0.07;

/** Flame colours from the edge in. The middle is bright enough to bloom. */
const FLAME = { edge: ['#f58a5c', 1.05], body: ['#ffbd6c', 1.4], core: ['#fff0b8', 1.9] } as const;

function tallAt(fuel: number): number {
  const { lerp } = THREE.MathUtils;
  if (fuel <= 0) return 0;
  const low = TUNING.lowFire;
  return fuel < low ? lerp(TALL.last, TALL.low, fuel / low) : lerp(TALL.plenty, TALL.full, (fuel - low) / (1 - low));
}

// ---------------------------------------------------------------------------
// Firewood
// ---------------------------------------------------------------------------

const BARK = [PAL.woodDark, PAL.woodDeep, '#8a6a5c'];

/** One log along X, its pale cut ends showing. `burnt` blackens its middle, from 0 to 1. */
function log(k: Kit, len: number, r: number, t: Xform, tone = 0, burnt = 0) {
  const bark = new THREE.CylinderGeometry(r, r * 0.94, len, 11, 6, true);
  const pos = bark.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const a = new THREE.Color(BARK[tone % BARK.length]);
  const b = new THREE.Color(PAL.soot);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const mid = 1 - Math.abs(pos.getY(i)) / (len / 2);
    c.copy(a).lerp(b, burnt * THREE.MathUtils.smoothstep(mid, 0.1, 0.5));
    col.set([c.r, c.g, c.b], i * 3);
  }
  bark.setAttribute('color', new THREE.BufferAttribute(col, 3));
  k.addPainted('toy', xform(xform(bark, { rz: Math.PI / 2 }), t));
  for (const s of [-1, 1]) {
    const end = (rr: number, out: number) => xform(xform(G.cyl(rr, rr, 0.01, 14), { rz: Math.PI / 2, x: s * (len / 2 + out) }), t);
    k.add('toy', end(r * 0.97, -0.004), PAL.woodLight);
    k.add('toy', end(r * 0.45, 0), '#e3c39f');
  }
}

/** A log for Rabbit to carry, lying across the hands. */
export function buildLog(): THREE.Group {
  const k = new Kit();
  log(k, 0.42, 0.055, { y: 0.045 });
  return k.build();
}

/** Split firewood stacked between two stakes, its cut ends facing +Z. */
export function buildWoodpile(): THREE.Group {
  const k = new Kit();
  const rand = seeded(41);
  const r = 0.056;
  for (let row = 0; row < 3; row++) {
    const n = 5 - row;
    for (let i = 0; i < n; i++) {
      log(k, 0.46 + rand() * 0.06, r, { ry: Math.PI / 2 + (rand() - 0.5) * 0.08, x: (i - (n - 1) / 2) * r * 2.04, y: r + row * r * 1.76, z: (rand() - 0.5) * 0.05 }, Math.floor(rand() * 3));
    }
  }
  for (const s of [-1, 1]) k.add('toy', G.cyl(0.018, 0.022, 0.4, 8), PAL.woodDeep, { x: s * 0.315, y: 0.2, z: 0.12, rz: s * -0.05 });
  return k.build();
}

// ---------------------------------------------------------------------------
// Flames
// ---------------------------------------------------------------------------

/** The sheet the flames are drawn on, in metres, a little larger than they ever get. */
const SHEET = { w: 1.1, h: 1.5 };

/**
 * Flames drawn on one upright sheet turned to the camera: tongues that sway more the higher they
 * reach, in three flat colours with smooth edges. The logs and stones are solid, so they cover
 * the flames' foot from the front and the flames cover the ones behind.
 */
function buildFlames() {
  const tint = ([color, boost]: readonly [string, number]) => new THREE.Color(color).multiplyScalar(boost);
  const uniforms = {
    time: { value: 0 },
    tall: { value: 0 },
    wide: { value: 0.2 },
    edge: { value: tint(FLAME.edge) },
    body: { value: tint(FLAME.body) },
    core: { value: tint(FLAME.core) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
    fragmentShader: `
uniform float time;
uniform float tall;
uniform float wide;
uniform vec3 edge;
uniform vec3 body;
uniform vec3 core;
varying vec2 vAt;

float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}

// How far inside one tongue a point is, in metres: round at the foot, drawn out to a point.
float tongue( float foot, float reach, float half_, float seed ) {
  float h = tall * reach * ( 0.82 + 0.3 * noise( vec2( time * 2.1, seed ) ) );
  float y = vAt.y / h;
  float sway = ( noise( vec2( vAt.y * 3.4 - time * 2.3, seed * 3.1 ) ) - 0.5 ) * 0.3 * y + sin( time * 2.6 + seed * 5.0 + vAt.y * 5.0 ) * 0.03 * y;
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
  f -= ( noise( vec2( vAt.x * 8.0, vAt.y * 5.0 - time * 3.6 ) ) - 0.4 ) * 0.09 * smoothstep( 0.2, 1.0, up );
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
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SHEET.w, SHEET.h).translate(0, SHEET.h / 2, 0), material);
  mesh.renderOrder = 3;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------------------
// The whole fire
// ---------------------------------------------------------------------------

/** Stones and crossed logs `r` metres out to the edge of the ring, the flames turned to a camera at yaw 45. */
export function buildCampfire(r: number): CampfireModel {
  const rand = seeded(7);
  const k = new Kit();
  // A bed of ash, and a ring of stones off the hillside, each its own size and grey.
  k.add('matte', G.cyl(r * 0.82, r * 0.86, 0.02, 28), '#6a6178', { y: 0.01 });
  const greys = ['#a49eb6', '#8f89a3', '#b1abc1', '#837d97'];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.14;
    const s = 0.074 + rand() * 0.02;
    k.add('matte', G.ball(s, 12, 9), greys[i % greys.length], { x: Math.sin(a) * (r - s), z: Math.cos(a) * (r - s), y: s * 0.55, sx: 1.12, sy: 0.82 + rand() * 0.16, sz: 0.92, ry: a + rand() });
  }
  // Two logs on the ash and two across them, burnt through where they cross.
  for (const s of [-1, 1]) log(k, 0.52, 0.05, { x: s * 0.03, y: 0.065, z: s * 0.115, ry: 0.32 }, 1, 1);

  // The logs on top burn down with the fire.
  const upper = new Kit();
  for (const s of [-1, 1]) log(upper, 0.48, 0.046, { x: s * 0.1, y: 0.155, z: s * -0.02, ry: 0.32 + Math.PI / 2 + s * 0.18, rz: s * 0.06 }, s + 1, 1);
  const kindling = upper.build();

  const glowing = new Kit();
  for (let i = 0; i < 34; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r * 0.62;
    const lit = i % 4 !== 3;
    const at = { x: Math.sin(a) * d, z: Math.cos(a) * d, y: 0.03 + rand() * 0.02, sy: 0.7, ry: a };
    if (lit) glowing.add('glow', G.ball(0.02 + rand() * 0.016, 8, 6), i % 2 ? PAL.ember : '#ff7f4e', at, 1.45);
    else k.add('matte', G.ball(0.03, 8, 6), PAL.soot, at);
  }
  const embers = glowing.build();
  const emberMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  embers.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = emberMat;
  });

  const { mesh: flames, uniforms } = buildFlames();
  flames.position.y = 0.03;
  flames.rotation.y = Math.PI / 4;
  const light = new THREE.PointLight(LIGHT.color, LIGHT.intensity, LIGHT.range, 2);
  // A little to the camera's side of the flames, so what faces the camera catches their light.
  light.position.set(0.14, 0.62, 0.14);
  const pool = lightPool(POOL.color, GLOW, POOL.strength);
  const poolMat = pool.material as THREE.MeshBasicMaterial;
  const poolColor = new THREE.Color(POOL.color);

  const object = new THREE.Group();
  object.add(k.build(), kindling, embers, flames, light, pool);

  let fuel = 1;
  let tall = tallAt(1);
  let leap = 0;
  return {
    object,
    burn(left) {
      fuel = left;
    },
    flare() {
      leap = 1;
    },
    tip: (out) => object.localToWorld(out.set(0, 0.03 + uniforms.tall.value, 0)),
    update(dt, now) {
      const t = now / 1000;
      tall += (tallAt(fuel) - tall) * (1 - Math.exp(-dt * 7));
      leap = Math.max(0, leap - dt * 1.7);
      const heat = tall / TALL.full;
      const jump = leap * leap;
      uniforms.time.value = t % 1000;
      uniforms.tall.value = tall * (1 + 0.42 * jump);
      uniforms.wide.value = 0.13 + 0.09 * heat + 0.05 * jump;
      flames.visible = tall > 0.03;
      const flicker = 1 + 0.05 * Math.sin(t * 7.3) + 0.035 * Math.sin(t * 12.7 + 1.3) + 0.03 * Math.sin(t * 19.1 + 0.4);
      const glow = (EMBER_GLOW + (1 - EMBER_GLOW) * heat) * flicker * (1 + 0.45 * jump);
      light.intensity = LIGHT.intensity * glow;
      poolMat.color.copy(poolColor).multiplyScalar(POOL.strength * glow);
      emberMat.color.setScalar((0.42 + 0.58 * Math.min(1, heat * 1.6)) * (0.88 + 0.12 * Math.sin(t * 1.9)));
      kindling.scale.setScalar(0.62 + 0.38 * THREE.MathUtils.clamp(fuel, 0, 1));
    },
  };
}
