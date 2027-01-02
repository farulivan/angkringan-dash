import * as THREE from 'three';
import type { Vec } from '../../sim/layout';
import { radial } from '../../view/art';
import { M } from '../camera';
import { G, Kit, frost, wind } from '../geom';
import { PAL, canvas, mistTexture, needlesTexture, pavingTexture, planksTexture, poolTexture, tilesTexture } from '../materials';

/** The street sits a step below the deck, so the deck's edge reads as a raised platform. */
export const STREET_Y = -0.16;

/** Raised wooden deck covering [0, w] x [0, d] metres, top at y = 0, with a trim along its edges. */
export function buildDeck(w: number, d: number): THREE.Group {
  const group = new THREE.Group();
  const planks = planksTexture();
  planks.repeat.set(w / 4, d / 4);
  const top = new THREE.MeshStandardMaterial({ map: planks, roughness: 0.78 });
  const side = new THREE.MeshStandardMaterial({ color: PAL.woodDeep, roughness: 0.85 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(w, -STREET_Y, d), [side, side, top, side, side, side]);
  deck.position.set(w / 2, STREET_Y / 2, d / 2);
  deck.receiveShadow = true;
  group.add(deck);

  // Lighter trim along the two front edges, the ones the camera sees.
  const k = new Kit();
  k.add('toy', G.box(w + 0.06, 0.05, 0.08, 0.02), PAL.wood, { x: w / 2, y: -0.01, z: d + 0.01 });
  k.add('toy', G.box(0.08, 0.05, d + 0.06, 0.02), PAL.wood, { x: w + 0.01, y: -0.01, z: d / 2 });
  // Posts along the front edges hold up the platform.
  for (let x = 0.4; x < w; x += 1.6) k.add('toy', G.box(0.1, 0.16, 0.06, 0.02), PAL.woodDark, { x, y: STREET_Y / 2 - 0.01, z: d + 0.04 });
  for (let z = 0.4; z < d; z += 1.6) k.add('toy', G.box(0.06, 0.16, 0.1, 0.02), PAL.woodDark, { x: w + 0.04, y: STREET_Y / 2 - 0.01, z });
  group.add(k.build());
  return group;
}

/**
 * Patterned tile floor (tegel) for the staff area: a slab 1.2 cm proud of the deck covering
 * [0, w] x [0, d] metres of its own space, with a wooden edge strip. The change of floor marks the
 * back of house the way it does in a real restaurant, without a wall that would hide anything.
 */
export function buildTileFloor(w: number, d: number): THREE.Group {
  const group = new THREE.Group();
  const tiles = tilesTexture();
  tiles.repeat.set(w / 2.4, d / 2.4);
  const top = new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.55 });
  const side = new THREE.MeshStandardMaterial({ color: PAL.woodDark, roughness: 0.8 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), [side, side, top, side, side, side]);
  slab.position.set(w / 2, 0.006, d / 2);
  slab.receiveShadow = true;
  group.add(slab);
  const k = new Kit();
  k.add('toy', G.box(0.05, 0.02, d, 0.008), PAL.woodMid, { x: w, y: 0.01, z: d / 2 });
  k.add('toy', G.box(w, 0.02, 0.05, 0.008), PAL.woodMid, { x: w / 2, y: 0.01, z: d });
  group.add(k.build());
  return group;
}

/** The street around the deck, paved with the hexagonal blocks of an Indonesian sidewalk. */
export function buildStreet(size = 70): THREE.Mesh {
  const tex = pavingTexture();
  tex.repeat.set(size / 3, size / 3);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = STREET_Y;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------------------
// The forest floor
// ---------------------------------------------------------------------------

/** What can be painted on the forest floor: bare earth, moss, and the shade under what stands on it. */
export type FloorTone = 'earth' | 'moss' | 'shade';
const CHANNEL: Record<FloorTone, string> = { earth: '255,0,0', moss: '0,255,0', shade: '0,0,255' };
/** Texture pixels per metre of floor. The needles add the detail, so this can stay coarse. */
const PAINT_RES = 60;

/**
 * Where the forest floor is worn, grown over or shaded, painted in floor centimetres over one
 * rectangle of it. Outside that it's plain needles, so nothing should be painted up to its edge.
 */
export class FloorPaint {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(readonly area: { x0: number; y0: number; x1: number; y1: number }) {
    const k = PAINT_RES * M;
    this.canvas = canvas(Math.round((area.x1 - area.x0) * k), Math.round((area.y1 - area.y0) * k));
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.scale(k, k);
    this.ctx.translate(-area.x0, -area.y0);
    // Tones add up where they overlap, each in a colour channel of its own.
    this.ctx.globalCompositeOperation = 'lighter';
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
  }

  /** A soft round patch, `squash` times as deep as it is wide and turned by `turn`. */
  patch(tone: FloorTone, at: Vec, r: number, strength: number, squash = 1, turn = 0): this {
    const { ctx } = this;
    const c = CHANNEL[tone];
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(turn);
    ctx.scale(1, squash);
    ctx.fillStyle = radial(ctx, 0, 0, r, [[0, `rgba(${c},${strength})`], [0.5, `rgba(${c},${strength * 0.72})`], [1, `rgba(${c},0)`]]);
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
    return this;
  }

  /** Thin the paint out in blotches, so no edge runs true. The last thing to do to it. */
  weather(rand: () => number): this {
    const { ctx, area } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const n = Math.round(((area.x1 - area.x0) * (area.y1 - area.y0)) / 2600);
    for (let i = 0; i < n; i++) {
      const [x, y, r] = [area.x0 + rand() * (area.x1 - area.x0), area.y0 + rand() * (area.y1 - area.y0), 9 + rand() * 34];
      const g = Math.round(255 * (0.58 + rand() * 0.24));
      ctx.fillStyle = radial(ctx, x, y, r, [[0, `rgb(${g},${g},255)`], [1, '#fff']]);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
    return this;
  }

  /** A soft band along `points`, `width` across. */
  path(tone: FloorTone, points: readonly Vec[], width: number, strength: number): this {
    const { ctx } = this;
    // A wide band takes more passes, or their edges show as stripes.
    const passes = Math.max(10, Math.round(width / 9));
    ctx.strokeStyle = `rgba(${CHANNEL[tone]},${strength / passes})`;
    for (let i = 0; i < passes; i++) {
      ctx.lineWidth = width * (1.3 - (0.8 * i) / passes);
      ctx.beginPath();
      points.forEach((p, k) => {
        if (!k) ctx.moveTo(p.x, p.y);
        else if (k === points.length - 1) ctx.lineTo(p.x, p.y);
        // Round every bend, as feet do.
        else ctx.quadraticCurveTo(p.x, p.y, (p.x + points[k + 1].x) / 2, (p.y + points[k + 1].y) / 2);
      });
      ctx.stroke();
    }
    return this;
  }
}

const FLOOR = { earth: '#cba78c', moss: '#a2b483', shade: '#4b3853' };

/**
 * The forest floor inside this outline (floor cm): a carpet of pine needles, worn through to bare
 * earth or grown over with moss where `paint` says so. The needles' own pattern decides where each
 * edge runs, so it frays the way a real one does. The moon reaches it through the treetops, in
 * patches that stir with the wind. On a `frosty` night the needles are white wherever `frost` lies.
 */
export function buildForestFloor(outline: readonly Vec[], paint: FloorPaint, frosty = false): THREE.Mesh {
  const map = needlesTexture();
  map.repeat.set(1 / 3, 1 / 3);
  const painted = new THREE.CanvasTexture(paint.canvas);
  const { x0, y0, x1, y1 } = paint.area;
  const canopy = mistTexture();
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
  if (frosty) material.defines!.FROST = '';
  // The world frees the textures it finds on a material, and this one is only in its shader.
  material.addEventListener('dispose', () => painted.dispose());
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      paintMap: { value: painted },
      paintAt: { value: new THREE.Vector4(x0 * M, -y1 * M, 1 / ((x1 - x0) * M), 1 / ((y1 - y0) * M)) },
      earth: { value: new THREE.Color(FLOOR.earth) },
      moss: { value: new THREE.Color(FLOOR.moss) },
      shade: { value: new THREE.Color(FLOOR.shade) },
      canopy: { value: canopy },
      wind,
      frost,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 paintAt;\nvarying vec2 vPaint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = ( position.xy - paintAt.xy ) * paintAt.zw;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D paintMap;\nuniform vec3 earth;\nuniform vec3 moss;\nuniform vec3 shade;\nuniform sampler2D canopy;\nuniform float wind;\nuniform vec2 frost;\nvarying vec2 vPaint;')
      .replace(
        '#include <map_fragment>',
        `vec3 needles = texture2D( map, vMapUv ).rgb;
vec3 painted = texture2D( paintMap, vPaint ).rgb;
// How bright this bit of the carpet is: the needles on top are the pale ones.
float grain = saturate( ( dot( needles, vec3( 0.3333 ) ) - 0.17 ) * 4.4 );
vec3 ground = mix( needles, earth * ( 0.86 + 0.2 * grain ), smoothstep( 0.24, 0.72, painted.r + ( 0.5 - grain ) * 0.42 ) * 0.94 );
ground = mix( ground, moss * ( 0.64 + 0.34 * grain + 0.24 * min( painted.g, 0.6 ) ), smoothstep( 0.26, 0.74, painted.g + ( grain - 0.5 ) * 0.56 ) * 0.88 );
ground = mix( ground, ground * shade * 2.2, saturate( painted.b ) );
// Gaps in the treetops: where two layers of boughs both let the moon through.
vec2 above = vMapUv * 0.62;
vec2 stir = 0.012 * vec2( sin( wind * 0.5 ), cos( wind * 0.37 ) );
float gap = texture2D( canopy, above + stir ).r * texture2D( canopy, above * 1.7 - stir * 1.6 + 0.4 ).r;
ground *= mix( vec3( 0.83, 0.8, 0.88 ), vec3( 1.2, 1.17, 1.19 ), smoothstep( 0.05, 0.3, gap ) );
#ifdef FROST
// White on the needles that stick up, in drifts that thin out toward the fire. A crystal catches the moon here and there.
vec2 spot = vMapUv * 3.0;
float drift = texture2D( canopy, vMapUv * 0.9 + 0.31 ).r;
float cold = frost.x * smoothstep( -0.35, 0.55, length( spot ) - frost.y + ( drift - 0.35 ) * 1.5 );
float ice = cold * smoothstep( 0.34, 0.86, grain * 0.66 + drift * 0.75 - painted.b * 0.5 - painted.r * 0.12 );
ground = mix( ground, vec3( 0.7, 0.78, 0.92 ) * ( 0.7 + 0.38 * grain ), ice * 0.8 );
vec2 cell = floor( spot * 42.0 );
float lot = fract( sin( dot( cell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
float glint = step( 0.984, lot ) * ice * smoothstep( 0.45, 0.1, length( fract( spot * 42.0 ) - 0.5 ) ) * pow( max( 0.0, sin( wind * 1.1 + lot * 9000.0 ) ), 10.0 );
#endif
diffuseColor.rgb *= ground;`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef FROST\ntotalEmissiveRadiance += glint * vec3( 0.9, 0.96, 1.1 );\n#endif');
  };
  // The floor is built flat in x and y, then laid down, so its y is the floor plan's, the other way up.
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x * M, -p.y * M)));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

let pool: THREE.Texture | null = null;

/** A soft additive pool of light on the floor, sized in metres. Cheap stand-in for a point light. */
export function lightPool(color: THREE.ColorRepresentation, radius: number, strength = 0.5): THREE.Mesh {
  pool ??= poolTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: pool,
    color: new THREE.Color(color).multiplyScalar(strength),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
    // Lies on the floor: pull it toward the camera in depth so it never z-fights with the deck.
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.renderOrder = 2;
  return m;
}
