import * as THREE from 'three';
import { seeded } from '../../view/art';
import { G, Kit, xform } from '../geom';
import { PAL } from '../materials';
import { petromax } from './stall';

/**
 * What people have put up in the forest clearing: a railing along the drop, log steps on the trail,
 * a lamp at its head, the bamboo spring the dishes are washed at, and hikers' tents. Each builder
 * returns a group standing on its own origin, in metres.
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Sugar-palm fibre (ijuk), the dark cord bamboo is lashed with. */
export const IJUK = '#5f4f63';

/** Three turns of cord round a crossing at (x, y, z), the middle one straight and the others aslant. */
export function lashing(k: Kit, x: number, y: number, z: number, r: number) {
  for (const tilt of [-0.55, 0.55]) k.add('cloth', G.torus(r, 0.011, Math.PI * 2, 5, 12), IJUK, { x, y, z, rx: tilt, ry: Math.PI / 2 });
  k.add('cloth', G.torus(r * 1.02, 0.01, Math.PI * 2, 5, 12), IJUK, { x, y, z, rx: Math.PI / 2 });
}

/** A length of bamboo from `a` to `b` with its joints showing. */
export function bamboo(k: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number, tone: string = PAL.bamboo) {
  k.add('toy', G.between(a, b, r, 12), tone);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), dir.normalize());
  for (let d = 0.16; d < len - 0.05; d += 0.34) {
    const ring = G.cyl(r * 1.13, r * 1.13, 0.02, 12);
    ring.applyQuaternion(turn);
    k.add('toy', ring, PAL.bambooDark, { x: a.x + dir.x * d, y: a.y + dir.y * d, z: a.z + dir.z * d });
  }
}

/** The railing over the drop, `len` long along Z: three posts cut from branches, two bamboo rails lashed to them. */
export function buildRailing(len: number): THREE.Group {
  const k = new Kit();
  const rand = seeded(19);
  const half = len / 2;
  for (const z of [-half + 0.04, 0, half - 0.04]) {
    const [bx, bz] = [(rand() - 0.5) * 0.05, (rand() - 0.5) * 0.05];
    k.add('toy', G.limb([v3(0, -0.04, z), v3(bx, 0.5, z + bz), v3(0, 1.04, z)], 0.056, 0.047, 11, 9), PAL.woodDark);
    k.add('toy', G.cyl(0.044, 0.047, 0.014, 14), PAL.woodLight, { y: 1.043, z });
    for (const y of [0.5, 0.88]) lashing(k, 0.028, y, z, 0.062);
  }
  for (const [y, o] of [[0.5, 0.05], [0.88, -0.03]] as const) bamboo(k, v3(0.055, y, -half - 0.16 + o), v3(0.055, y + 0.012, half + 0.17 + o), 0.031);
  return k.build();
}

/** One step of the trail along X: a log sunk in the ground, worn pale where feet land, held by a stake at each end cut off level with it. */
export function trailStep(k: Kit, rand: () => number, len: number, x: number, z: number, turn: number) {
  const r = 0.098 + rand() * 0.016;
  const g = new THREE.CylinderGeometry(r * 0.93, r, len, 18, 14, true).rotateZ(Math.PI / 2);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const [side, worn, c] = [new THREE.Color(['#a07c6c', '#947266', '#aa8672'][Math.floor(rand() * 3)]), new THREE.Color('#dcb99c'), new THREE.Color()];
  const phase = rand() * 9;
  for (let i = 0; i < pos.count; i++) {
    const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const along = px / len;
    const knot = 1 + 0.05 * Math.sin(along * 19 + phase) + 0.03 * Math.sin(along * 43 + phase * 2 + Math.atan2(py, pz) * 2);
    pos.setXYZ(i, px, py * knot + 0.012 * Math.sin(along * 7 + phase), pz * knot + 0.018 * Math.sin(along * 5 + phase * 1.6));
    const foot = Math.exp(-((along * 3.1) ** 2)) * 0.5 + 0.5;
    c.copy(side).lerp(worn, THREE.MathUtils.smoothstep(py / r, 0.35, 0.95) * foot);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const lie = { x, y: 0.052 - r, z, ry: turn };
  k.addPainted('toy', g, lie);
  const [co, si] = [Math.cos(turn), Math.sin(turn)];
  for (const s of [-1, 1]) {
    // The cut ends, wherever the log's own crook has taken them.
    const [ey, ez] = [0.012 * Math.sin(s * 3.5 + phase), 0.018 * Math.sin(s * 2.5 + phase * 1.6)];
    const end = (rr: number, out: number, tone: string) => k.add('toy', xform(G.cyl(rr, rr, 0.012, 18), { rz: Math.PI / 2, x: s * (len / 2 + out), y: ey, z: ez }), tone, lie);
    end(r * (s > 0 ? 0.92 : 0.99), -0.005, PAL.woodLight);
    end(r * 0.62, 0, '#e3c39f');
    end(r * 0.26, 0.003, PAL.woodLight);
    const along = s * (len / 2 - 0.12 - rand() * 0.1);
    const out = r + 0.02;
    k.add('toy', G.cyl(0.026, 0.03, 0.1, 9), PAL.woodDark, { x: x + co * along + si * out, y: 0.006, z: z - si * along + co * out });
    k.add('toy', G.cyl(0.024, 0.026, 0.006, 9), PAL.woodLight, { x: x + co * along + si * out, y: 0.058, z: z - si * along + co * out });
  }
}

/**
 * A petromax hung on a trunk of radius `r`: a bent branch nailed to its side, reaching along -X from
 * the trunk's middle. Returns where its light sits.
 */
export function buildTrunkLamp(r: number): { group: THREE.Group; light: THREE.Vector3 } {
  const k = new Kit();
  const glow = new Kit();
  const tip = -r - 0.5;
  k.add('toy', G.limb([v3(-r * 0.72, 1.72, 0.02), v3(-r - 0.05, 1.86, 0.02), v3(-r - 0.24, 2.06, 0.01), v3(tip + 0.08, 2.12, 0), v3(tip - 0.06, 2.1, 0)], 0.034, 0.019, 9, 14), PAL.woodDark);
  // Rope round the trunk holds its foot.
  for (const y of [1.74, 1.785, 1.83]) k.add('cloth', G.torus(r * 1.01 + 0.012, 0.014, Math.PI * 2, 7, 30), y > 1.8 ? '#e2cda4' : '#d3ba8f', { y, rx: Math.PI / 2 });
  const at = v3(tip, 1.72, 0);
  petromax(k, glow, at, 2.12);
  const group = new THREE.Group();
  group.add(k.build(), glow.build());
  return { group, light: at.clone() };
}

/** Flat river stones laid close together, `w` across. Low enough to walk over. */
export function flagstone(k: Kit, rand: () => number, x: number, z: number, w: number) {
  const n = 6 + Math.floor(rand() * 3);
  const from = rand() * Math.PI * 2;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = from + ((i + (rand() - 0.5) * 0.45) / n) * Math.PI * 2;
    const r = w * 0.5 * (0.86 + rand() * 0.2);
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r * 0.9);
  });
  const mid = (i: number) => new THREE.Vector2().addVectors(pts[i % n], pts[(i + 1) % n]).multiplyScalar(0.5);
  const shape = new THREE.Shape();
  const start = mid(0);
  shape.moveTo(start.x, start.y);
  for (let i = 1; i <= n; i++) {
    const to = mid(i);
    shape.quadraticCurveTo(pts[i % n].x, pts[i % n].y, to.x, to.y);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.02, bevelOffset: -0.02, bevelSegments: 1, curveSegments: 3 });
  const tone = ['#c3b9bd', '#d0c6c5', '#b7adb6', '#c9bdb9'][Math.floor(rand() * 4)];
  k.add('toy', g, tone, { x, y: -0.012, z, rx: -Math.PI / 2 });
}

// ---------------------------------------------------------------------------
// The spring
// ---------------------------------------------------------------------------

/** Running water: pale streaks sliding along `uv.x`. Shared by the gutter and the fall under it. */
function waterMaterial(uniforms: { time: { value: number } }, speed: number, stretch: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, speed: { value: speed }, stretch: { value: stretch }, deep: { value: new THREE.Color('#8fb4dc') }, pale: { value: new THREE.Color('#eef8ff') } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
    fragmentShader: `
uniform float time;
uniform float speed;
uniform float stretch;
uniform vec3 deep;
uniform vec3 pale;
varying vec2 vAt;
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
void main() {
  float s = noise( vec2( vAt.x * stretch - time * speed, vAt.y * 9.0 ) );
  s = 0.6 * s + 0.4 * noise( vec2( vAt.x * stretch * 2.3 - time * speed * 1.5, vAt.y * 17.0 + 4.0 ) );
  float streak = smoothstep( 0.42, 0.66, s );
  gl_FragColor = vec4( mix( deep, pale, streak ), 0.72 + 0.28 * streak );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

/** A length of bamboo split open along its top, running from `a` to `b`. */
function gutter(k: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const len = a.distanceTo(b);
  const turn = new THREE.Matrix4().lookAt(a, b, v3(0, 1, 0)).setPosition(a);
  const half = (outer: number, inner: number, depth: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, outer, Math.PI * 0.95, Math.PI * 2.05, false);
    s.absarc(0, 0, inner, Math.PI * 2.05, Math.PI * 0.95, true);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
  };
  // `lookAt` points -Z at the target.
  const shell = half(r, r * 0.76, len).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, -len)).applyMatrix4(turn);
  k.add('toy', shell, PAL.bamboo);
  for (let d = 0.12; d < len - 0.04; d += 0.33) k.add('toy', half(r * 1.12, r * 0.98, 0.022).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, -d - 0.022)).applyMatrix4(turn), PAL.bambooDark);
}

/** A stake cut from a branch where it forks, holding something up at `at`. */
function forkedStake(k: Kit, at: THREE.Vector3, across: THREE.Vector3) {
  const y = at.y - 0.075;
  k.add('toy', G.limb([v3(at.x, -0.05, at.z), v3(at.x + 0.015, y * 0.5, at.z - 0.01), v3(at.x, y, at.z)], 0.034, 0.027, 9, 7), PAL.woodDark);
  for (const s of [-1, 1]) {
    const p = (o: number, h: number) => v3(at.x + across.x * o * s, y + h, at.z + across.z * o * s);
    k.add('toy', G.limb([p(0, -0.02), p(0.045, 0.035), p(0.062, 0.12)], 0.023, 0.014, 8, 6), PAL.woodDark);
  }
}

export interface Spring {
  object: THREE.Group;
  /** `now` in seconds. */
  update(now: number): void;
}

/**
 * A bamboo spring (pancuran): split bamboo on forked stakes brings the water down along `run`, from
 * its source to the mouth, and lets it fall into the basin whose water is at `into`.
 */
export function buildSpringPipe(run: readonly THREE.Vector3[], into: THREE.Vector3): Spring {
  const k = new Kit();
  const object = new THREE.Group();
  const time = { value: 0 };
  const r = 0.05;
  const mouth = run[run.length - 1];
  const flowing = waterMaterial({ time }, 1.6, 9);
  for (let i = 1; i < run.length; i++) {
    const [a, b] = [run[i - 1], run[i]];
    // Each length tips into the next, so its lower end sits over the other's upper one.
    const end = b.clone().addScaledVector(b.clone().sub(a).normalize(), i < run.length - 1 ? 0.07 : 0);
    gutter(k, a, end, r);
    const way = end.clone().sub(a);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(way.length(), r * 1.42).rotateX(-Math.PI / 2), flowing);
    const mid = a.clone().add(end).multiplyScalar(0.5);
    water.position.copy(mid).setY(mid.y - r * 0.18);
    water.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(a, end, v3(0, 1, 0))).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), Math.PI / 2));
    water.renderOrder = 1;
    object.add(water);
    const dir = way.clone().setY(0).normalize();
    const stand = a.clone().lerp(b, i === run.length - 1 ? 0.8 : 0.96);
    forkedStake(k, stand, v3(-dir.z, 0, dir.x));
  }
  // The fall: out of the mouth at the speed it ran, then straight down.
  const last = mouth.clone().sub(run[run.length - 2]).setY(0).normalize();
  const drop = mouth.y - into.y;
  const reach = Math.hypot(into.x - mouth.x, into.z - mouth.z);
  const pts = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    return v3(mouth.x + last.x * reach * t, mouth.y - 0.012 - (drop - 0.012) * t * t, mouth.z + last.z * reach * t);
  });
  const fall = new THREE.Mesh(G.limb(pts, 0.026, 0.02, 8, 14), waterMaterial({ time }, 2.6, 3.2));
  fall.renderOrder = 2;
  object.add(fall);
  // Rings spreading where it lands, one after the other.
  const rings = Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }));
    m.position.set(pts[6].x, into.y + 0.004, pts[6].z);
    m.renderOrder = 2;
    object.add(m);
    return m;
  });
  const foam = new Kit();
  for (let i = 0; i < 7; i++) foam.add('toy', G.ball(0.018 + (i % 3) * 0.006, 8, 6), '#ffffff', { x: pts[6].x + Math.cos(i * 2.4) * 0.034, y: into.y + 0.004, z: pts[6].z + Math.sin(i * 2.4) * 0.034, sy: 0.6 });
  object.add(k.build(), foam.build({ castShadow: false }));
  return {
    object,
    update(now) {
      time.value = now % 1000;
      rings.forEach((m, i) => {
        const t = (now * 0.8 + i / rings.length) % 1;
        m.scale.setScalar(0.04 + 0.13 * t);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - t);
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Tents
// ---------------------------------------------------------------------------

export interface TentTones {
  fly: string;
  /** The panels on the shorter sides, the door's frame and the vent's cap. */
  trim: string;
  door: string;
}

/** The hikers' two tents, periwinkle and rose. */
export const TENTS: TentTones[] = [
  { fly: '#a9b2e2', trim: '#f3e8d8', door: '#c9cff0' },
  { fly: '#f6bcc8', trim: '#f7ebd8', door: '#fbdde0' },
];

/** Half a tent's width, and its height, in metres. */
const TENT = { half: 0.62, h: 1.02 };

/** A tent pole's height and how far out it stands, from its foot (0) to the top of the tent (1). */
const rib = (t: number) => ({ out: TENT.half * Math.pow(Math.cos((t * Math.PI) / 2), 0.78), up: TENT.h * Math.pow(Math.sin((t * Math.PI) / 2), 0.92) });

/** The surface of a tent's front panel: `u` from one pole to the next, `t` up it, pushed `lift` outward. */
export function tentSkin(u: number, t: number, lift = 0): THREE.Vector3 {
  const { out, up } = rib(t);
  // Taut between the poles, so it bellies out a little low down and dips toward the top.
  const belly = Math.sin(Math.PI * u) * (0.05 * Math.sin(Math.PI * Math.min(1, t * 1.5)) - 0.045 * Math.sin(Math.PI * t));
  return v3((u * 2 - 1) * out, up, out + belly + lift);
}

/** A piece of a tent's front panel, `nu` by `nt` cells. */
export function tentPatch(u0: number, u1: number, t0: number, t1: number, lift: number, nu = 12, nt = 14): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nt; j++) {
    for (let i = 0; i <= nu; i++) {
      const p = tentSkin(u0 + ((u1 - u0) * i) / nu, t0 + ((t1 - t0) * j) / nt, lift);
      pos.push(p.x, p.y, p.z);
      if (i && j) {
        const [a, b] = [(j - 1) * (nu + 1) + i, j * (nu + 1) + i];
        idx.push(a - 1, a, b - 1, b - 1, a, b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A hiker's dome tent, its door facing +Z: four panels stretched over two crossed poles, a groundsheet
 * turned up round the bottom, a vent at the top and a line pegged out from each corner.
 */
export function buildTent({ fly, trim, door }: TentTones): THREE.Group {
  const k = new Kit();
  const { half, h } = TENT;
  for (let side = 0; side < 4; side++) {
    const ry = (side * Math.PI) / 2;
    k.add('fabric', tentPatch(0, 1, 0.1, 1, 0), side % 2 ? trim : fly, { ry });
    k.add('fabric', tentPatch(0, 1, 0, 0.11, 0.004, 10, 2), '#7f7896', { ry });
    // Its pole, in a sleeve down the corner.
    const pole = Array.from({ length: 9 }, (_, i) => tentSkin(1, i / 8, 0.006).add(v3(0.006, 0, 0)));
    k.add('satin', G.limb(pole, 0.016, 0.014, 8, 20), PAL.cream, { ry });
  }
  // The door: an arch with its zip, and a loop to pull.
  const arch = (w: number, tall: number, lift: number, color: string) => {
    const n = 18;
    const pos: number[] = [];
    const idx: number[] = [];
    const [u0, t0] = [0.5, 0.115];
    for (let ring = 0; ring <= 5; ring++) {
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (i / n);
        const f = ring / 5;
        // A D on its flat side: straight up from the ground, then round.
        const p = tentSkin(u0 + Math.cos(a) * w * f, t0 + Math.pow(Math.sin(a), 0.62) * tall * f, lift);
        pos.push(p.x, p.y, p.z);
        if (i && ring) {
          const [q, b] = [(ring - 1) * (n + 1) + i, ring * (n + 1) + i];
          idx.push(q - 1, b - 1, q, q, b - 1, b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.add('fabric', g, color);
  };
  arch(0.37, 0.52, 0.013, trim);
  arch(0.33, 0.48, 0.018, '#6d6284');
  arch(0.315, 0.465, 0.023, door);
  const zip = Array.from({ length: 6 }, (_, i) => tentSkin(0.5, 0.12 + (i / 5) * 0.44, 0.029));
  k.add('satin', G.limb(zip, 0.006, 0.006, 5, 10), '#6d6284');
  k.add('satin', G.ball(0.016, 8, 6), PAL.honey, { x: 0.012, y: tentSkin(0.5, 0.34).y, z: tentSkin(0.5, 0.34).z + 0.03 });
  // The vent's cap over the crossing.
  k.add('fabric', G.ball(0.2, 20, 8), trim, { y: h - 0.03, sy: 0.24 });
  k.add('satin', G.ball(0.022, 10, 8), PAL.cream, { y: h + 0.022 });
  // A line from each pole to its peg.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const { out, up } = rib(0.52);
    const from = v3(sx * out, up, sz * out);
    const to = v3(sx * (half + 0.24), 0.05, sz * (half + 0.24));
    k.add('satin', G.between(from, to, 0.0055, 5), PAL.cream);
    k.add('satin', G.box(0.018, 0.03, 0.018, 0.004), PAL.honeyDeep, { x: from.x * 0.45 + to.x * 0.55, y: from.y * 0.45 + to.y * 0.55, z: from.z * 0.45 + to.z * 0.55 });
    k.add('toy', G.cyl(0.013, 0.009, 0.11, 7), PAL.woodDeep, { x: to.x, y: 0.03, z: to.z, rx: sz * 0.35, rz: -sx * 0.35 });
  }
  return k.build();
}

/** A pair of hiking boots left outside, their toes to +Z. */
export function buildBoots(): THREE.Group {
  const k = new Kit();
  for (const s of [-1, 1]) {
    const [x, z, ry] = [s * 0.052, s * 0.014, s * 0.16];
    const part = (g: THREE.BufferGeometry, tone: string, finish: 'fabric' | 'satin' = 'fabric') => k.add(finish, xform(g, { ry }), tone, { x, z });
    part(G.box(0.074, 0.022, 0.176, 0.01, 1).translate(0, 0.011, 0), '#6f6480');
    part(G.box(0.068, 0.06, 0.11, 0.028).translate(0, 0.045, 0.03), '#b98f74');
    part(G.box(0.066, 0.1, 0.07, 0.026).translate(0, 0.075, -0.044), '#b98f74');
    part(G.cyl(0.034, 0.032, 0.022, 14).translate(0, 0.128, -0.044), PAL.cream);
    for (const y of [0.074, 0.094]) part(G.box(0.036, 0.006, 0.008).translate(0, y, -0.006), PAL.cream, 'satin');
  }
  return k.build();
}

/** A hiker's pack standing by itself, a mat rolled on top. Its front pocket faces +Z. */
export function buildBackpack(): THREE.Group {
  const k = new Kit();
  k.add('fabric', G.box(0.3, 0.42, 0.2, 0.08, 3), '#7fa89a', { y: 0.23 });
  k.add('fabric', G.box(0.24, 0.2, 0.09, 0.04), '#93bbab', { y: 0.17, z: 0.115 });
  k.add('satin', G.box(0.18, 0.012, 0.012), '#5f7f78', { y: 0.235, z: 0.162 });
  k.add('fabric', G.box(0.3, 0.11, 0.23, 0.05, 3), '#6f978a', { y: 0.45, z: 0.012 });
  for (const s of [-1, 1]) {
    k.add('fabric', G.box(0.07, 0.17, 0.13, 0.03), '#93bbab', { x: s * 0.17, y: 0.14 });
    k.add('satin', G.box(0.022, 0.17, 0.01), PAL.honeyDeep, { x: s * 0.08, y: 0.4, z: 0.112 });
  }
  k.add('cloth', G.cyl(0.062, 0.062, 0.36, 18), '#a7b4dc', { y: 0.565, rz: Math.PI / 2 });
  for (const s of [-1, 1]) {
    k.add('cloth', G.cyl(0.04, 0.04, 0.008, 14), '#8492c4', { x: s * 0.181, y: 0.565, rz: Math.PI / 2 });
    k.add('satin', G.torus(0.064, 0.007, Math.PI * 2, 6, 18), PAL.honeyDeep, { x: s * 0.1, y: 0.565, ry: Math.PI / 2 });
  }
  return k.build();
}

