import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Small modelling kit. Props and characters are built from rounded primitives in metres,
 * painted with vertex colours and merged into one mesh per surface finish, so a whole stall
 * costs a handful of draw calls.
 */

/**
 * Surface finishes. `fur` and `fabric` are for characters: matte, with a soft rim light so a
 * light-coloured guest still separates from a light floor. `eye` is a dark, low-shine dome; the
 * catch-lights are painted on as separate pieces, so no stray specular dot ever competes with them.
 * `leaf` is for thin blades, seen and lit alike from both sides: it has the rim light too, and moves
 * in the wind (see `wind`).
 */
export type Finish = 'matte' | 'toy' | 'satin' | 'gloss' | 'metal' | 'cloth' | 'glow' | 'fur' | 'furMask' | 'fabric' | 'eye' | 'batik' | 'leaf';

/**
 * Javanese textile motifs, drawn per pixel by the `batik` finish. `lurik` is the woven stripe of
 * everyday Javanese cloth (a broad band and pinstripes per repeat), running up and down; `lurikH`
 * runs it across, for bands and hems. `kawung` is the four-petal palm-fruit motif and `ceplok` a
 * small round flower on a grid.
 */
export type Motif = 'lurik' | 'kawung' | 'ceplok' | 'lurikH' | 'check';
const MOTIF_ID: Record<Motif, number> = { lurik: 1, kawung: 2, ceplok: 3, lurikH: 4, check: 5 };

export interface Xform {
  x?: number;
  y?: number;
  z?: number;
  /** Rotations in radians, applied in XYZ order. */
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  /** Uniform scale, multiplied into sx, sy and sz. */
  s?: number;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();

export function xform<T extends THREE.BufferGeometry>(g: T, t: Xform): T {
  const s = t.s ?? 1;
  tmpE.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
  tmpQ.setFromEuler(tmpE);
  tmpP.set(t.x ?? 0, t.y ?? 0, t.z ?? 0);
  tmpS.set((t.sx ?? 1) * s, (t.sy ?? 1) * s, (t.sz ?? 1) * s);
  g.applyMatrix4(tmpM.compose(tmpP, tmpQ, tmpS));
  return g;
}

/** Primitive factories. Every size is in metres and every shape is centred on the origin. */
export const G = {
  box: (w: number, h: number, d: number, r = 0, seg = 2) =>
    r > 0 ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d),
  ball: (r: number, ws = 28, hs = 20) => new THREE.SphereGeometry(r, ws, hs),
  cyl: (rTop: number, rBottom: number, h: number, seg = 24, open = false) =>
    new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open),
  capsule: (r: number, len: number, seg = 16) => new THREE.CapsuleGeometry(r, len, 6, seg),
  cone: (r: number, h: number, seg = 24) => new THREE.ConeGeometry(r, h, seg),
  torus: (R: number, r: number, arc = Math.PI * 2, rs = 10, ts = 36) => new THREE.TorusGeometry(R, r, rs, ts, arc),
  /**
   * Surface of revolution around Y from [radius, height] pairs, bottom to top. Only the outside
   * is visible: use `vessel` for anything seen from above with its inside showing.
   */
  lathe: (pts: [number, number][], seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg),
  /**
   * A closed dish, bowl or tub from its outer profile (bottom centre first, lip last): the outer
   * wall, a rounded lip, then the inner wall and floor `wall` metres inside, all facing outward.
   */
  vessel: (outer: [number, number][], wall = 0.008, seg = 32) => {
    const pts: [number, number][] = [...outer];
    const [rl, yl] = outer[outer.length - 1];
    pts.push([rl - wall * 0.5, yl + wall * 0.45]);
    for (let i = outer.length - 1; i >= 1; i--) {
      const [r, y] = outer[i];
      pts.push([Math.max(0.0005, r - wall), y + (i === outer.length - 1 ? 0 : wall)]);
    }
    pts.push([0.0005, outer[0][1] + wall]);
    return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  },
  /** A round limb along a smooth curve through `pts`, `r0` thick at its foot and `r1` at its tip (roots, branches, stems). */
  limb: (pts: THREE.Vector3[], r0: number, r1: number, seg = 7, steps = 10) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, steps, 1, seg);
    // The tube comes out a metre thick all along, so each ring is drawn in to its own radius.
    const pos = g.attributes.position;
    const c = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      curve.getPointAt(i / steps, c);
      const r = r0 + ((r1 - r0) * i) / steps;
      for (let j = 0; j <= seg; j++) {
        const k = i * (seg + 1) + j;
        pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * r, c.y + (pos.getY(k) - c.y) * r, c.z + (pos.getZ(k) - c.z) * r);
      }
    }
    return g;
  },
  /** A round rod from point a to point b (bamboo poles, rafters, cords). */
  between: (a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 10) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const g = new THREE.CylinderGeometry(r, r, dir.length(), seg, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    return g;
  },
};

const KEEP = new Set(['position', 'normal', 'uv', 'color', 'aMaskD', 'aMaskColor', 'aMotif', 'aMotifColor', 'aMotifPos', 'aMotifN', 'skinIndex', 'skinWeight']);

/** Keep only the attributes every primitive shares, and make sure the geometry is indexed. */
function normalize(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of Object.keys(g.attributes)) {
    if (!KEEP.has(name)) g.deleteAttribute(name);
  }
  if (!g.index) {
    const n = g.attributes.position.count;
    const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  return g;
}

const tmpC = new THREE.Color();

/** Fill a geometry's vertex colours. `boost` above 1 makes unlit glow parts bright enough to bloom. */
export function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, boost = 1) {
  tmpC.set(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = tmpC.r * boost;
    arr[i * 3 + 1] = tmpC.g * boost;
    arr[i * 3 + 2] = tmpC.b * boost;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Paint a lathe row by row, from the first point of its profile up. Two rows at one height make a crisp edge between colours. */
export function paintRows(g: THREE.LatheGeometry, colors: THREE.ColorRepresentation[]) {
  const rows = colors.map((c) => new THREE.Color(c));
  const col = new Float32Array(g.attributes.position.count * 3);
  // A lathe lists its points column by column, each from the bottom up.
  for (let i = 0; i < g.attributes.position.count; i++) rows[i % rows.length].toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Two colours split at a local height: above `split` gets `top`. */
export function paintSplit(g: THREE.BufferGeometry, top: THREE.ColorRepresentation, bottom: THREE.ColorRepresentation, split: number) {
  const a = new THREE.Color(top);
  const b = new THREE.Color(bottom);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = pos.getY(i) > split ? a : b;
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Two colours split by distance from the Y axis: beyond `r` gets `outer` (a plate's rim band). */
export function paintRadial(g: THREE.BufferGeometry, inner: THREE.ColorRepresentation, outer: THREE.ColorRepresentation, r: number, above = -Infinity) {
  const a = new THREE.Color(inner);
  const b = new THREE.Color(outer);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = Math.hypot(pos.getX(i), pos.getZ(i)) > r && pos.getY(i) > above ? b : a;
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A vertical gradient from `bottom` at y0 to `top` at y1, in local space. */
export function paintGradient(g: THREE.BufferGeometry, bottom: THREE.ColorRepresentation, top: THREE.ColorRepresentation, y0: number, y1: number, boost = 1) {
  const a = new THREE.Color(bottom);
  const b = new THREE.Color(top);
  const c = new THREE.Color();
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    c.copy(a).lerp(b, THREE.MathUtils.clamp((pos.getY(i) - y0) / (y1 - y0), 0, 1)).multiplyScalar(boost);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/**
 * Paint a geometry for the `batik` finish: `base` is the cloth, `motif` the colour of the pattern,
 * and `period` the motif's repeat in metres of the geometry's own space. `around` lays that many
 * repeats round a lathe or a capsule, so the cloth wraps it without a join.
 */
export function paintMotif(g: THREE.BufferGeometry, base: THREE.ColorRepresentation, motif: THREE.ColorRepresentation, kind: Motif, period: number, around = 0) {
  paint(g, base);
  const n = g.attributes.position.count;
  const m = new THREE.Color(motif);
  const col = new Float32Array(n * 3);
  const info = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    col.set([m.r, m.g, m.b], i * 3);
    info.set([MOTIF_ID[kind], period], i * 2);
  }
  g.setAttribute('aMotifColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMotif', new THREE.BufferAttribute(info, 2));
  // The motif is laid out in the piece's own space, so it stays put on the cloth when the piece
  // is baked into a scene batch or a character's skinned mesh, and moves with it when it bends.
  const at = new Float32Array(g.attributes.position.array);
  const facing = new Float32Array(g.attributes.normal.array);
  if (around) {
    for (let i = 0; i < n; i++) {
      at.set([g.attributes.uv.getX(i) * around * period, at[i * 3 + 1], 0], i * 3);
      facing.set([0, 0, 1], i * 3);
    }
  }
  g.setAttribute('aMotifPos', new THREE.BufferAttribute(at, 3));
  g.setAttribute('aMotifN', new THREE.BufferAttribute(facing, 3));
  return g;
}

/**
 * Add a soft rim light: surfaces turning away from the camera pick up a pale lavender edge,
 * like moonlight wrapping around the silhouette.
 */
function withRim(m: THREE.MeshStandardMaterial, color: string, strength: number) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = { value: new THREE.Color(color) };
    shader.uniforms.rimStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;')
      .replace(
        '#include <opaque_fragment>',
        'float rimF = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );\noutgoingLight += rimColor * pow( rimF, 2.6 ) * rimStrength;\n#include <opaque_fragment>',
      );
  };
  m.customProgramCacheKey = () => `rim:${color}:${strength}`;
  return m;
}

/**
 * Per-pixel fur patterns. Each vertex carries a signed distance to the pattern's edge (`aMaskD`,
 * negative inside) and the pattern's colour (`aMaskColor`); the fragment shader switches colour
 * where the interpolated distance crosses zero, antialiased with fwidth. The edge comes out crisp
 * and smooth at any tessellation, where per-vertex colours would zigzag along the triangles.
 */
function withMask(m: THREE.MeshStandardMaterial) {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMaskD;\nattribute vec3 aMaskColor;\nvarying float vMaskD;\nvarying vec3 vMaskColor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMaskD = aMaskD;\nvMaskColor = aMaskColor;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMaskD;\nvarying vec3 vMaskColor;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat maskAA = fwidth( vMaskD );\ndiffuseColor.rgb = mix( diffuseColor.rgb, vMaskColor, 1.0 - smoothstep( -maskAA, maskAA, vMaskD ) );',
      );
  };
  m.customProgramCacheKey = () => `${prevKey.call(m)}:mask`;
  return m;
}

/**
 * Batik, lurik and checked cloth drawn in the fragment shader from the geometry's own coordinates, so a motif
 * keeps its size on every part and stays crisp at any distance (edges are antialiased with
 * fwidth). The motif is projected along whichever axis the surface faces most, which is enough
 * for cloth on rounded bodies and flat panels alike.
 */
function withMotif(m: THREE.MeshStandardMaterial) {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aMotif;\nattribute vec3 aMotifColor;\nattribute vec3 aMotifPos;\nattribute vec3 aMotifN;\nvarying vec2 vMotif;\nvarying vec3 vMotifColor;\nvarying vec3 vMotifPos;\nvarying vec3 vMotifN;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMotif = aMotif;\nvMotifColor = aMotifColor;\nvMotifPos = aMotifPos;\nvMotifN = aMotifN;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vMotif;
varying vec3 vMotifColor;
varying vec3 vMotifPos;
varying vec3 vMotifN;
// Signed distances in motif units, negative inside the motif.
float motifLurik( float x ) {
  float s = fract( x );
  float band = abs( s - 0.16 ) - 0.09;
  float pin1 = abs( s - 0.42 ) - 0.022;
  float pin2 = abs( s - 0.52 ) - 0.022;
  float pin3 = abs( s - 0.78 ) - 0.012;
  return min( min( band, pin1 ), min( pin2, pin3 ) );
}
float motifKawung( vec2 p ) {
  vec2 q = fract( p ) - 0.5;
  vec2 r = abs( vec2( q.x + q.y, q.x - q.y ) ) * 0.70710678;
  if ( r.y > r.x ) r = r.yx;
  float petal = ( length( vec2( ( r.x - 0.355 ) / 0.25, r.y / 0.135 ) ) - 1.0 ) * 0.13;
  float seed = length( q ) - 0.055;
  return min( petal, seed );
}
float motifCeplok( vec2 p ) {
  vec2 q = fract( p ) - 0.5;
  float a = atan( q.y, q.x );
  float r = 0.17 + 0.05 * cos( a * 4.0 );
  return length( q ) - r;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if ( vMotif.x > 0.5 ) {
  vec3 an = abs( normalize( vMotifN ) );
  vec2 uv = an.y > max( an.x, an.z ) ? vMotifPos.xz : ( an.x > an.z ? vMotifPos.zy : vMotifPos.xy );
  uv /= vMotif.y;
  float dye;
  if ( vMotif.x < 4.5 ) {
    float d = vMotif.x < 1.5 ? motifLurik( uv.x ) : ( vMotif.x < 2.5 ? motifKawung( uv ) : ( vMotif.x < 3.5 ? motifCeplok( uv ) : motifLurik( uv.y ) ) );
    float aa = fwidth( d ) * 0.75;
    dye = 1.0 - smoothstep( -aa, aa, d );
  } else {
    // Checks: half the dye in the bands each way, so all of it where they cross.
    vec2 d = abs( fract( uv ) - 0.5 ) - 0.25;
    vec2 aa = fwidth( d ) * 0.75 + 0.001;
    vec2 band = 1.0 - smoothstep( -aa, aa, d );
    dye = 0.5 * ( band.x + band.y );
  }
  diffuseColor.rgb = mix( diffuseColor.rgb, vMotifColor, dye );
}`,
      );
  };
  m.customProgramCacheKey = () => `${prevKey.call(m)}:motif`;
  return m;
}

/** The wind's clock, in seconds. A place with anything on the `leaf` finish moves it on each frame. */
export const wind = { value: 0 };

/**
 * Frost on the forest floor and everything on the `leaf` finish: how thick it is, from 0 to 1, and
 * how many metres round the middle of the floor plan stay clear of it. Each world sets it when it's built.
 */
export const frost = { value: new THREE.Vector2() };

/**
 * Sway each vertex by its `uv.y`, which holds how far the wind can push it, in metres. Both sides of
 * a blade take the light by the normal it was given: turned over for the back, as three.js does,
 * half of every fern would go dark.
 */
function withWind(m: THREE.MeshStandardMaterial) {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    Object.assign(shader.uniforms, { wind, frost });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;\nuniform vec2 frost;\nvarying float vFrost;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
// On what faces the sky, most of all at the tips.
vFrost = frost.x * smoothstep( 0.1, 0.8, normal.y ) * smoothstep( -0.3, 0.4, length( ( modelMatrix * vec4( position, 1.0 ) ).xz ) - frost.y ) * ( 0.55 + 0.45 * smoothstep( 0.0, 0.02, uv.y ) );
float gust = 0.65 + 0.35 * sin( wind * 0.31 + position.x * 0.23 );
transformed.xz += uv.y * gust * vec2( sin( wind * 1.3 + position.x * 1.7 + position.z ), sin( wind * 1.04 + position.z * 1.9 + 1.7 ) );`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFrost;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.8, 0.88, 0.97 ), vFrost * 0.72 );')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );');
  };
  m.customProgramCacheKey = () => `${prevKey.call(m)}:wind`;
  return m;
}

const finishes = new Map<Finish, THREE.Material>();

/** One shared material per finish; colour comes from the vertices. */
export function finishMaterial(f: Finish): THREE.Material {
  let m = finishes.get(f);
  if (m) return m;
  switch (f) {
    case 'glow':
      m = new THREE.MeshBasicMaterial({ vertexColors: true });
      break;
    case 'metal':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.8 });
      break;
    case 'gloss':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0 });
      break;
    case 'satin':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0 });
      break;
    case 'toy':
      // Soft vinyl-toy sheen for fur and faces.
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 });
      break;
    case 'cloth':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
      break;
    case 'fur':
      m = withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), '#d9d2ff', 0.34);
      break;
    case 'furMask':
      m = withMask(withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), '#d9d2ff', 0.34));
      break;
    case 'fabric':
      m = withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 }), '#d9d2ff', 0.26);
      break;
    case 'eye':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 0.3 });
      break;
    case 'leaf':
      m = withWind(withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0, side: THREE.DoubleSide }), '#d6e2e6', 0.16));
      break;
    case 'batik':
      m = withMotif(withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), '#d9d2ff', 0.18));
      break;
    default:
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  }
  // Thin pieces like the roof are single surfaces; they still need to cast shadows.
  m.shadowSide = THREE.DoubleSide;
  // Shared by every world built this session; freeing it would recompile its shader next time.
  m.userData.shared = true;
  finishes.set(f, m);
  return m;
}

const lampside = new Map<THREE.Material, THREE.Material>();

/**
 * Get `group` ready to stand right beside a lamp or in a fire. A point light has no size, so at arm's
 * length it burns even dark wood out to white. Everything in the group takes its light as if it came
 * from no nearer than 1.4 m.
 */
export function besideLamp(group: THREE.Group): THREE.Group {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    if (!(mesh.material instanceof THREE.MeshStandardMaterial)) return;
    let m = lampside.get(mesh.material);
    if (!m) {
      const from = mesh.material;
      m = from.clone();
      m.onBeforeCompile = (shader, renderer) => {
        from.onBeforeCompile(shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_pars_begin>',
          THREE.ShaderChunk.lights_pars_begin.replace('max( pow( lightDistance, decayExponent ), 0.01 )', 'max( pow( lightDistance, decayExponent ), 2.0 )'),
        );
      };
      m.customProgramCacheKey = () => `${from.customProgramCacheKey()}:lampside`;
      lampside.set(from, m);
    }
    mesh.material = m;
  });
  return group;
}

/** Collects painted primitives and merges them into one mesh per finish. */
export class Kit {
  private readonly parts = new Map<Finish, THREE.BufferGeometry[]>();

  add(finish: Finish, geom: THREE.BufferGeometry, color: THREE.ColorRepresentation, t?: Xform, boost = 1): this {
    if (t) xform(geom, t);
    paint(geom, color, boost);
    const list = this.parts.get(finish) ?? [];
    list.push(normalize(geom));
    this.parts.set(finish, list);
    return this;
  }

  /** Add cloth with a motif (see `paintMotif`), on the `batik` finish. */
  addMotif(geom: THREE.BufferGeometry, base: THREE.ColorRepresentation, motif: THREE.ColorRepresentation, kind: Motif, period: number, t?: Xform, around = 0): this {
    if (t) xform(geom, t);
    paintMotif(geom, base, motif, kind, period, around);
    const list = this.parts.get('batik') ?? [];
    list.push(normalize(geom));
    this.parts.set('batik', list);
    return this;
  }

  /** Add a geometry that already has vertex colours. */
  addPainted(finish: Finish, geom: THREE.BufferGeometry, t?: Xform): this {
    if (t) xform(geom, t);
    const list = this.parts.get(finish) ?? [];
    list.push(normalize(geom));
    this.parts.set(finish, list);
    return this;
  }

  get empty() {
    return this.parts.size === 0;
  }

  /** Hand over everything collected so far, by finish, and start empty. */
  drain(): Map<Finish, THREE.BufferGeometry[]> {
    const out = new Map(this.parts);
    this.parts.clear();
    return out;
  }

  /** Merge everything into a group of meshes, one per finish. */
  build(opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    for (const [finish, list] of this.parts) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) continue;
      for (const g of list) if (g !== merged) g.dispose();
      const mesh = new THREE.Mesh(merged, finishMaterial(finish));
      mesh.castShadow = finish !== 'glow' && (opts.castShadow ?? true);
      mesh.receiveShadow = finish !== 'glow' && (opts.receiveShadow ?? true);
      mesh.name = finish;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

/**
 * Free the geometry and the bones under a node. Materials are left alone: characters and dishes
 * share them, and freeing one in use would make the renderer recompile its shader mid-shift.
 */
export function disposeGeometry(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    m.geometry?.dispose();
    m.skeleton?.dispose();
  });
}

/**
 * Static batching: bake every mesh under `root` into world space and merge meshes that share a
 * material. Only for scenery that never moves; textured meshes keep their own draw call.
 */
export function batchStatic(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const keep: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material)) {
      if (mesh.isMesh) keep.push(mesh);
      return;
    }
    if (!mesh.geometry.attributes.color) {
      keep.push(mesh);
      return;
    }
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const list = byMat.get(mesh.material) ?? [];
    list.push(normalize(g));
    byMat.set(mesh.material, list);
  });
  const out = new THREE.Group();
  for (const [mat, list] of byMat) {
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    const glow = mat instanceof THREE.MeshBasicMaterial;
    m.castShadow = !glow;
    m.receiveShadow = !glow;
    out.add(m);
  }
  for (const mesh of keep) {
    mesh.updateMatrixWorld(true);
    mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    out.add(mesh);
  }
  return out;
}
