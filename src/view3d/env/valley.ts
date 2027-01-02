import * as THREE from 'three';
import type { Vec } from '../../sim/layout';
import { onScreen } from '../../sim/places/forestLayout';
import { radial, seeded } from '../../view/art';
import { M } from '../camera';
import { canvas, mistTexture } from '../materials';
import { gameView } from '../plan';
import { mesh } from './wicker';

/**
 * The valley under the ridge: pine hills standing out of the mist, rice terraces, a village on a
 * slope and the town's lights at the bottom. It's a small model, about twice as far from the camera
 * as the clearing, with its light painted into its colours: one mesh, and no lamp ever reaches it.
 *
 * It's laid out by where things show on the floor plan, in `onScreen` centimetres, because the
 * camera only ever looks down on it from one side.
 */

/** How far below the ridge the valley is built, in metres: within the camera's reach, deep enough that nothing touches it. */
const VALLEY_Y = -18;
const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** The point `y` metres up (or down) that shows where floor point `p` would, seen past the ridge's edge. */
function beyond(p: Vec, y = VALLEY_Y, out = new THREE.Vector3()): THREE.Vector3 {
  const { yaw, pitch, distance, target } = gameView();
  const [turn, down] = [THREE.MathUtils.degToRad(yaw), THREE.MathUtils.degToRad(pitch)];
  const eye = Math.sin(down) * distance;
  const away = Math.cos(down) * distance;
  const foot = { x: target.x * M + Math.sin(turn) * away, z: target.y * M + Math.cos(turn) * away };
  const k = (eye - y) / eye;
  return out.set(foot.x + (p.x * M - foot.x) * k, y, foot.z + (p.y * M - foot.z) * k);
}

// ---------------------------------------------------------------------------
// The lie of the land
// ---------------------------------------------------------------------------

/** How much of the valley is modelled, past what the widest screen shows of it. */
const LAND = { right0: -1350, right1: 420, down0: -1180, down1: 420 };
/** The middle of town, in the open between the HUD and the ridge. */
const TOWN = { right: -344, down: -508 };

/** Hills: their middle, how far they reach to the sides and toward the camera, and their height in metres. */
const HILLS = [
  { right: -250, down: -965, wide: 400, deep: 215, h: 3 },
  { right: -800, down: -980, wide: 340, deep: 230, h: 3.5 },
  { right: 130, down: -900, wide: 250, deep: 220, h: 3.6 },
  { right: -640, down: -640, wide: 200, deep: 135, h: 2.3 },
  { right: -84, down: -640, wide: 170, deep: 125, h: 2 },
  { right: -500, down: -240, wide: 230, deep: 150, h: 1.9 },
  { right: -372, down: -372, wide: 130, deep: 66, h: 1.1 },
  { right: -960, down: -390, wide: 250, deep: 180, h: 2.9 },
];
/** The slope with the rice terraces, below the railing. */
const TERRACES = HILLS[5];
/** From one terrace up to the next, in metres. */
const STEP = 0.105;

const hash = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Smooth noise from 0 to 1, a bump about every 1 unit. */
function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smoothstep(x - i, 0, 1), smoothstep(y - j, 0, 1)];
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

/** The ground's height above the valley floor, in metres. */
function land(right: number, down: number): number {
  let h = 0;
  for (const hill of HILLS) {
    const d = ((right - hill.right) / hill.wide) ** 2 + ((down - hill.down) / hill.deep) ** 2;
    if (d < 1) h = Math.max(h, hill.h * (1 - d) ** 1.4) + Math.min(h, hill.h * (1 - d) ** 1.4) * 0.3;
  }
  return h + (noise(right / 95, down / 80) - 0.5) * 0.7 + (noise(right / 38 + 7, down / 34) - 0.5) * 0.22;
}

/** How much of a spot is rice terraces, from 0 to 1: the hill's sides, under the trees on its top. */
function terraced(right: number, down: number): number {
  if (land(right, down) > TERRACES.h * 0.86) return 0;
  const d = ((right - TERRACES.right) / (TERRACES.wide * 0.8)) ** 2 + ((down - TERRACES.down + 8) / (TERRACES.deep * 0.8)) ** 2;
  return smoothstep(1 - d + (noise(right / 34, down / 30) - 0.5) * 0.9, 0.16, 0.24);
}

// ---------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------

/** Moonlight on this valley comes from up behind it and off to the left, as it does in the clearing. */
const MOON = new THREE.Vector3(-0.44, 0.81, -0.38).normalize();

/** One big triangle soup with a colour at each corner, and what the shader needs to draw terraces on the ground. */
class Model {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly ground: number[] = [];
  private readonly idx: number[] = [];

  /** Add a corner; `rise` is the ground's height and `terrace` how much of it is rice fields. */
  corner(x: number, y: number, z: number, c: THREE.Color, rise = 0, terrace = 0): number {
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.ground.push(rise, terrace);
    return this.pos.length / 3 - 1;
  }

  face(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('ground', new THREE.Float32BufferAttribute(this.ground, 2));
    g.setIndex(this.idx);
    return g;
  }
}

const tone = (hex: string) => new THREE.Color(hex);
const WOODS = { deep: tone('#41506f'), lit: tone('#688c93') };
const MEADOW = { deep: tone('#5a7381'), lit: tone('#8fb193') };
const PINES = [
  { deep: tone('#3b566d'), mid: tone('#588682'), tip: tone('#93bc9b') },
  { deep: tone('#405c70'), mid: tone('#62928a'), tip: tone('#a3c79e') },
  { deep: tone('#3a4f6b'), mid: tone('#517c80'), tip: tone('#84b09a') },
];
const LEAFY = [
  { deep: tone('#4a6a75'), mid: tone('#74a28a'), tip: tone('#b0cf9b') },
  { deep: tone('#516c78'), mid: tone('#80a68c'), tip: tone('#bdd3a0') },
];

const c0 = new THREE.Color();
const c1 = new THREE.Color();
const at = new THREE.Vector3();

function groundMesh(model: Model) {
  const [cols, rows] = [118, 104];
  const { right0, right1, down0, down1 } = LAND;
  const e = 6;
  const n = new THREE.Vector3();
  const first = new Map<number, number>();
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const right = lerp(right0, right1, i / cols);
      const down = lerp(down0, down1, j / rows);
      const h = land(right, down);
      const s = (e * 2 * M) * 2.06;
      // The slope along the screen's own axes, then turned to the world's.
      const [dr, dd] = [(land(right + e, down) - land(right - e, down)) / s, (land(right, down + e) - land(right, down - e)) / s];
      n.set(-(dr + dd) * Math.SQRT1_2, 1, -(dd - dr) * Math.SQRT1_2).normalize();
      const lit = smoothstep(n.dot(MOON), 0.42, 0.95);
      const open = smoothstep(noise(right / 70 + 31, down / 60 + 5), 0.56, 0.7);
      c0.copy(WOODS.deep).lerp(WOODS.lit, lit);
      c0.lerp(c1.copy(MEADOW.deep).lerp(MEADOW.lit, lit), open);
      beyond(onScreen(right, down), VALLEY_Y, at);
      const id = model.corner(at.x, VALLEY_Y + h, at.z, c0, h, terraced(right, down));
      first.set(j * (cols + 1) + i, id);
      if (i && j) {
        const [a, b, c, d] = [first.get((j - 1) * (cols + 1) + i - 1)!, first.get((j - 1) * (cols + 1) + i)!, first.get(j * (cols + 1) + i - 1)!, id];
        model.face(a, c, b);
        model.face(b, c, d);
      }
    }
  }
}

type Tones = { deep: THREE.Color; mid: THREE.Color; tip: THREE.Color };

/** A tree of stacked cones, `r` wide and `h` tall, its side to the moon paler. */
function pine(model: Model, p: THREE.Vector3, r: number, h: number, t: Tones, turn: number, tiers: number) {
  for (let k = 0; k < tiers; k++) {
    const [y0, y1] = [h * (0.1 + 0.36 * k), h * (tiers === 1 ? 1 : 0.62 + 0.38 * k)];
    const wide = r * (1 - 0.36 * k);
    const top = model.corner(p.x, p.y + y1, p.z, k === tiers - 1 ? t.tip : c0.copy(t.mid).lerp(t.tip, 0.4));
    const ring: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = turn + (i / 6) * Math.PI * 2;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const lit = smoothstep(cx * MOON.x + cz * MOON.z, -0.25, 0.55);
      ring.push(model.corner(p.x + cx * wide, p.y + y0, p.z + cz * wide, c0.copy(t.deep).lerp(t.mid, 0.25 * k + lit * 0.75)));
    }
    for (let i = 0; i < 6; i++) model.face(top, ring[(i + 1) % 6], ring[i]);
  }
}

/** A round-headed tree. */
function leafy(model: Model, p: THREE.Vector3, r: number, h: number, t: Tones, turn: number) {
  const top = model.corner(p.x, p.y + h, p.z, t.tip);
  const rings = [0.72, 0.34].map((f, k) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = turn + ((i + k * 0.5) / 6) * Math.PI * 2;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const lit = smoothstep(cx * MOON.x + cz * MOON.z, -0.2, 0.7);
      return model.corner(p.x + cx * r * (k ? 1 : 0.78), p.y + h * f, p.z + cz * r * (k ? 1 : 0.78), c0.copy(k ? t.deep : t.mid).lerp(k ? t.mid : t.tip, lit * 0.7));
    }),
  );
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    model.face(top, rings[0][j], rings[0][i]);
    model.face(rings[0][i], rings[0][j], rings[1][i]);
    model.face(rings[0][j], rings[1][j], rings[1][i]);
  }
}

const WALL = [tone('#a79dc0'), tone('#b7a8bd'), tone('#9a96bd')];
const ROOF = [tone('#7c6a8e'), tone('#8d7088'), tone('#6f6a94')];
const WINDOW = tone('#ffd08c').multiplyScalar(1.7);

/** A little house with a hipped roof, one lit window to the camera. */
function house(model: Model, p: THREE.Vector3, size: number, rand: () => number) {
  const turn = Math.PI / 4 + (rand() - 0.5) * 0.9;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [w, d, h] = [size * (0.55 + rand() * 0.18), size * 0.4, size * 0.42];
  const spot = (x: number, y: number, z: number, col: THREE.Color) => model.corner(p.x + c * x + s * z, p.y + y, p.z - s * x + c * z, col);
  const wall = WALL[Math.floor(rand() * WALL.length)];
  const roof = ROOF[Math.floor(rand() * ROOF.length)];
  const [dim, pale] = [wall.clone().multiplyScalar(0.62), roof.clone().lerp(tone('#d5dcf5'), 0.5)];
  const quad = (a: number, b: number, e: number, f: number) => {
    model.face(a, b, e);
    model.face(a, e, f);
  };
  // The two walls the camera sees.
  quad(spot(-w, -0.1, d, dim), spot(w, -0.1, d, dim), spot(w, h, d, wall), spot(-w, h, d, wall));
  quad(spot(w, -0.1, d, dim), spot(w, -0.1, -d, dim), spot(w, h, -d, dim), spot(w, h, d, dim));
  const [W, D, H] = [w * 1.28, d * 1.4, h + size * 0.42];
  const eaves = [spot(-W, h, D, roof), spot(W, h, D, roof), spot(W, h, -D, roof), spot(-W, h, -D, pale)];
  const ridge = [spot(-w * 0.45, H, 0, pale), spot(w * 0.45, H, 0, pale)];
  quad(eaves[0], eaves[1], ridge[1], ridge[0]);
  model.face(eaves[1], eaves[2], ridge[1]);
  quad(eaves[2], eaves[3], ridge[0], ridge[1]);
  model.face(eaves[3], eaves[0], ridge[0]);
  const x = (rand() - 0.5) * w * 0.7;
  const [a, b] = [size * 0.1, size * 0.13];
  quad(spot(x - a, h * 0.3, d + 0.004, WINDOW), spot(x + a, h * 0.3, d + 0.004, WINDOW), spot(x + a, h * 0.3 + b * 1.6, d + 0.004, WINDOW), spot(x - a, h * 0.3 + b * 1.6, d + 0.004, WINDOW));
}

/** Terraces, mist and haze over the model's own colours. The mist stands `rise` metres higher than on a clear night. */
function landMaterial(time: { value: number }, mist: THREE.Texture, rise: number): THREE.ShaderMaterial {
  const color = (hex: string) => ({ value: tone(hex) });
  const town = beyond(onScreen(TOWN.right, TOWN.down));
  const near = beyond(onScreen(0, 0));
  const far = beyond(onScreen(0, -1000));
  const away = far.clone().sub(near).setY(0);
  return new THREE.ShaderMaterial({
    uniforms: {
      time,
      mistMap: { value: mist },
      floorY: { value: VALLEY_Y },
      rise: { value: rise },
      town: { value: town },
      // Projected onto this, a point reads 0 below the clearing and 1 at the top of the picture.
      away: { value: new THREE.Vector4(away.x, away.z, near.dot(away), 1 / away.lengthSq()) },
      mistLow: color('#8b85b6'),
      mistHigh: color('#b9b3e0'),
      glow: color('#ffc49a'),
      haze: color('#827cae'),
      water: color('#94a0cf'),
      paddy: color('#83a88f'),
      bank: color('#566f7f'),
      lip: color('#b4cba9'),
      stepHeight: { value: STEP },
    },
    vertexColors: true,
    vertexShader: `
attribute vec2 ground;
varying vec3 vColorAt;
varying vec3 vWorld;
varying vec2 vGround;
void main() {
  vColorAt = color;
  vWorld = position;
  vGround = ground;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
    fragmentShader: `
uniform float time;
uniform sampler2D mistMap;
uniform float floorY;
uniform float rise;
uniform vec3 town;
uniform vec4 away;
uniform vec3 mistLow;
uniform vec3 mistHigh;
uniform vec3 glow;
uniform vec3 haze;
uniform vec3 water;
uniform vec3 paddy;
uniform vec3 bank;
uniform vec3 lip;
uniform float stepHeight;
varying vec3 vColorAt;
varying vec3 vWorld;
varying vec2 vGround;
float hash( float n ) { return fract( sin( n * 91.7 ) * 43758.5453 ); }
void main() {
  vec3 c = vColorAt;
  // Terraces: flat fields one step apart, each with a bank under its lip. Some still stand in water.
  float s = vGround.x / stepHeight;
  float f = fract( s );
  float soft = fwidth( s ) * 1.2;
  vec3 field = mix( paddy, water, step( 0.64, hash( floor( s ) ) ) );
  field *= 0.9 + 0.2 * hash( floor( s ) + 3.0 );
  field = mix( bank, field, smoothstep( 0.3 - soft, 0.3 + soft, f ) );
  field = mix( field, lip, smoothstep( 0.3 - soft, 0.32, f ) * ( 1.0 - smoothstep( 0.42, 0.42 + soft, f ) ) * 0.75 );
  c = mix( c, field, vGround.y );
  // Mist lies in the low ground and drifts; round the town it thins and takes the lamps' warmth.
  vec2 q = vWorld.xz * 0.05;
  float n = texture2D( mistMap, q + time * vec2( 0.0042, 0.0018 ) ).r * 0.62 + texture2D( mistMap, q * 2.6 - time * vec2( 0.0061, 0.0034 ) ).r * 0.38;
  vec2 d = vWorld.xz - town.xz;
  float close = exp( - dot( d, d ) / ( 13.0 + rise * 9.0 ) );
  float up = vWorld.y - floorY - rise + ( n - 0.35 ) * 2.2;
  float thick = 1.0 - smoothstep( 0.1, 1.55 - close * 0.7, up );
  vec3 veil = mix( mistLow, mistHigh, smoothstep( 0.2, 0.62, n ) );
  veil = mix( veil, glow, close * 0.62 );
  c = mix( c, veil, thick * ( 0.94 - close * 0.24 ) );
  c += glow * close * 0.09;
  float deep = clamp( ( dot( vWorld.xz, away.xy ) - away.z ) * away.w, 0.0, 1.0 );
  c = mix( c, haze, deep * deep * 0.62 );
  // The tone mapping at the end darkens dark colours a little; this is what it takes away.
  float m = min( c.r, min( c.g, c.b ) );
  c += max( m + 0.04 >= 0.08 ? 0.04 : sqrt( m / 6.25 ) - m, 0.0 );
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

// ---------------------------------------------------------------------------
// Lights
// ---------------------------------------------------------------------------

/** A soft round spot, fading out from the middle. */
function spotTexture(): THREE.CanvasTexture {
  const c = canvas(64, 64);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = radial(ctx, 32, 32, 32, [[0, 'rgba(255,255,255,1)'], [0.22, 'rgba(255,255,255,0.86)'], [0.42, 'rgba(255,255,255,0.24)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Light {
  at: THREE.Vector3;
  color: string;
  bright: number;
}

/** Points of light `size` metres across, each flickering a little in its own time. */
function lightPoints(scene: THREE.Scene, spot: THREE.Texture, time: { value: number }, size: number, lights: readonly Light[], rand: () => number): THREE.Points {
  const color = new THREE.Color();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(lights.flatMap((l) => l.at.toArray()), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(lights.flatMap((l) => color.set(l.color).multiplyScalar(l.bright).toArray()), 3));
  g.setAttribute('phase', new THREE.Float32BufferAttribute(lights.map(() => rand() * 6.28), 1));
  const m = new THREE.PointsMaterial({ size, map: spot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float phase;\nuniform float time;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= 0.84 + 0.16 * sin( time * ( 1.1 + fract( phase * 3.7 ) * 2.2 ) + phase );');
  };
  m.customProgramCacheKey = () => 'valley-lights';
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  scene.add(points);
  return points;
}

/** The sky, standing along the valley's far edge: how far it goes to each side, and its colours by metres up from the valley floor. */
const SKY = {
  down: LAND.down0 - 10,
  right: [-1900, 1100],
  clear: [[-1, '#a199cc'], [1.2, '#a199cc'], [3, '#7f78ab'], [6, '#5f588a'], [12, '#5f588a']],
  misty: [[-1, '#a7a0d2'], [1.2, '#a7a0d2'], [3, '#8c85b6'], [6, '#726a9b'], [12, '#726a9b']],
} as const;

/** The night sky behind the far hills, palest where it meets them. Only the squarer screens reach up to it. */
function buildSky(misty: boolean): THREE.Mesh {
  const sides = SKY.right.map((right) => beyond(onScreen(right, SKY.down)));
  const rows = misty ? SKY.misty : SKY.clear;
  const g = mesh(
    2,
    rows.length,
    (i, j) => sides[i].clone().setY(VALLEY_Y + rows[j][0]),
    (_, j) => tone(rows[j][1]),
  );
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
}

/** Everything below the ridge, its mist standing `rise` metres higher than on a clear night. `update` takes the time in seconds. */
export function buildValley(scene: THREE.Scene, rise = 0): { update(now: number): void } {
  const time = { value: 0 };
  const rand = seeded(29);
  const model = new Model();
  groundMesh(model);

  /** The ground at a spot, `up` metres over it. */
  const ground = (right: number, down: number, up = 0) => {
    const p = beyond(onScreen(right, down));
    p.y += land(right, down) + up;
    return p;
  };

  // A village on the slope between the terraces and the town.
  const homes: { right: number; down: number }[] = [];
  for (let i = 0; homes.length < 16 && i < 600; i++) {
    const [right, down] = [-500 + rand() * 230, -440 + rand() * 90];
    if (land(right, down) < 0.72 || terraced(right, down) > 0.1) continue;
    if (homes.some((h) => Math.hypot(h.right - right, (h.down - down) * 1.5) < 19)) continue;
    homes.push({ right, down });
    house(model, ground(right, down), 0.25 + rand() * 0.06, rand);
  }

  // Trees, thickest on the hills and none where people farm or live.
  const { right0, right1, down0, down1 } = LAND;
  const gap = 11.5;
  for (let down = down0; down < down1; down += gap) {
    for (let right = right0; right < right1; right += gap) {
      const [r, d] = [right + (rand() - 0.5) * gap * 1.3, down + (rand() - 0.5) * gap * 1.3];
      const [keep, kind, size, turn] = [rand(), rand(), rand(), rand()];
      const h = land(r, d);
      if (h < 0.55 || terraced(r, d) > 0.08) continue;
      if (keep > 0.94 - 0.72 * smoothstep(noise(r / 70 + 31, d / 60 + 5), 0.54, 0.7)) continue;
      if (homes.some((o) => Math.hypot(o.right - r, (o.down - d) * 1.3) < 13)) continue;
      const tall = 0.34 + size * 0.22;
      if (kind < 0.76) pine(model, ground(r, d, -0.04), tall * 0.33, tall, PINES[Math.floor(turn * PINES.length)], turn * 6, 2);
      else leafy(model, ground(r, d, -0.04), tall * 0.38, tall * 0.72, LEAFY[Math.floor(turn * LEAFY.length)], turn * 6);
    }
  }
  const mist = mistTexture();
  scene.add(new THREE.Mesh(model.build(), landMaterial(time, mist, rise)), buildSky(rise > 0));

  const spot = spotTexture();
  /** Lights of one size. Through deep mist each is a wide, faint glow. */
  const lights = (size: number, list: readonly Light[]) =>
    lightPoints(scene, spot, time, size * (1 + rise * 0.7), list.map((l) => ({ ...l, bright: l.bright * (1 - rise * 0.34) })), rand);
  const tones = ['#ffd9a0', '#ffc98a', '#fff0cc', '#ffb98a', '#dfe6ff'];
  const pick = () => tones[Math.floor(rand() * tones.length)];
  const many = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
  /** The road over the hills: along the valley, through town, and back and forth up the far slope. */
  const road = new THREE.CatmullRomCurve3(
    [[-1180, -520], [-900, -540], [-720, -470], [-560, -500], [-430, -482], [-320, -520], [-222, -560], [-300, -640], [-196, -700], [-318, -760], [-214, -816], [-330, -868]].map(([right, down]) => ground(right, down, 0.2)),
  );
  lights(1.05, many(80, (i) => ({ at: road.getPointAt((i + 0.5) / 80), color: '#ffd49c', bright: 1.5 })));
  lights(
    0.86,
    many(190, () => {
      const [a, d] = [rand() * Math.PI * 2, Math.pow(rand(), 0.75) * 140];
      return { at: ground(TOWN.right + Math.cos(a) * d * 1.5, TOWN.down + Math.sin(a) * d * 0.72, 0.1 + rand() * 0.16), color: pick(), bright: 0.7 + rand() * 0.9 };
    }),
  );
  // Farms on their own out on the slopes.
  lights(0.8, many(34, () => ({ at: ground(-1150 + rand() * 1250, -820 + rand() * 700, 0.2), color: pick(), bright: 0.5 + rand() * 0.4 })));
  // Two cars on the road, one each way.
  const cars = lights(1.3, [{ at: road.getPointAt(0), color: '#fff6e0', bright: 1.5 }, { at: road.getPointAt(1), color: '#ffb0a0', bright: 1.2 }]);
  const spots = cars.geometry.attributes.position as THREE.BufferAttribute;

  // Stars, more of them higher up, where the sky is darker.
  const star = () => {
    const p = beyond(onScreen(lerp(-1500, 400, rand()), SKY.down));
    p.y += 2.2 + Math.sqrt(rand()) * 6;
    return { at: p, color: '#eceaff', bright: 0.7 + rand() ** 3 * 1.5 };
  };
  if (!rise) lights(0.72, many(110, star));

  return {
    update(now) {
      time.value = now;
      [now * 0.0125, 1 - ((now * 0.0105 + 0.4) % 1)].forEach((t, i) => {
        road.getPointAt(clamp(t % 1, 0, 1), at);
        spots.setXYZ(i, at.x, at.y + 0.02, at.z);
      });
      spots.needsUpdate = true;
    },
  };
}
