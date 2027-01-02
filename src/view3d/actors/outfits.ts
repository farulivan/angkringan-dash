import * as THREE from 'three';
import type { Animal, EventId, OutfitId } from '../../sim/content';
import { G, paintRows, paintSplit, xform, type Kit, type Motif } from '../geom';
import { PAL } from '../materials';
import { BODY } from './body';
import type { Pack } from './gear';
import type { HeadSpec, HeadSurface } from './head';
import { SPECIES } from './species';

/** What characters wear: outfits, the garments they're made of, and hats. Sizes in metres. */

interface Cloth {
  top: string;
  /** A woven or dyed pattern: lurik stripes, a batik motif or checks. `around` is how often it repeats round the torso. */
  motif?: { kind: Motif; color: string; period: number; around?: number };
}

export interface OutfitSpec extends Cloth {
  /** Colour below `split` on the torso (overalls, apron skirt, dress). */
  bottom?: string;
  split?: number;
  legs?: string;
  shoes?: string;
  /** Hiking boots on a thick sole, with socks in this colour showing over the top. */
  socks?: string;
  extra?: 'overalls' | 'hoodie' | 'apron' | 'chef' | 'scarf' | 'cardigan' | 'towel' | 'collar' | 'quilted' | 'windbreaker' | 'fleece' | 'jumper' | 'scout';
  trim?: string;
  /** Horizontal stripes in this colour across the top. */
  stripes?: string;
  /** The shirt under a vest, which is all its sleeves show. */
  shirt?: Cloth;
  /** A knitted hat, for animals with nothing growing on the crown. */
  beanie?: { color: string; trim: string };
  /** A headlamp, and a pack on the back for animals with no wings or broad tail there. */
  lamp?: boolean;
  pack?: Pack;
  /** A scout's neckerchief, and a beret in this colour for animals with nothing growing on the crown. */
  neckerchief?: boolean;
  beret?: string;
}

const TROUSERS = { grey: '#6f6888', plum: '#7a7392', dusk: '#6a6280' };
const BOOTS = '#b08a72';
/** Butter yellow with some red in it, since the forest's blue light turns plain butter khaki. */
const SAND = '#ffdc9c';

/** For an evening in town. Some guests wear batik, the way a crowd at a Yogyakarta angkringan dresses. */
const TOWN_CLOTHES = {
  hoodie: { top: PAL.sage, legs: '#7a7392', shoes: PAL.charcoal, extra: 'hoodie', trim: PAL.cream },
  stripes: { top: '#f8f2e8', stripes: '#9daee0', legs: '#7a7392', shoes: '#a88a78' },
  overalls: { top: PAL.butter, bottom: PAL.periwinkle, split: 0.42, legs: PAL.periwinkle, shoes: '#a88a78', extra: 'overalls', trim: PAL.honeyDeep },
  sweater: { top: '#a7b5e0', motif: { kind: 'kawung', color: '#f6efe2', period: 0.09 }, legs: '#6f6888', shoes: '#a88a78', extra: 'collar', trim: '#f6efe2' },
  scarf: { top: PAL.peach, legs: '#7d6f92', shoes: PAL.charcoal, extra: 'scarf', trim: PAL.butter },
  dress: { top: '#c9a385', motif: { kind: 'ceplok', color: '#f6ead6', period: 0.07 }, legs: '#6f6888', shoes: PAL.charcoal, extra: 'collar', trim: '#f6ead6' },
  vest: { top: PAL.periwinkle, legs: '#6f6888', shoes: '#a88a78', extra: 'collar', trim: PAL.cream },
  jacket: { top: '#a4b6d4', legs: '#6a6280', shoes: PAL.charcoal, extra: 'collar', trim: '#eef2f8' },
  tee: { top: PAL.rose, legs: '#7a7392', shoes: '#a88a78' },
  cardigan: { top: PAL.lilac, legs: '#6f6888', shoes: '#a88a78', extra: 'cardigan', trim: PAL.cream },
} satisfies Partial<Record<OutfitId, OutfitSpec>>;

/** For a cold night on the ridge: what people put on to sit round a campfire. */
const HIKING_CLOTHES = {
  puffer: { top: SAND, extra: 'quilted', trim: '#8fa6dc', legs: TROUSERS.plum, shoes: BOOTS, socks: PAL.cream, beanie: { color: '#9fb4ea', trim: PAL.cream } },
  downJacket: { top: '#a9cdec', extra: 'quilted', trim: PAL.cream, legs: TROUSERS.grey, shoes: BOOTS, socks: SAND },
  gilet: {
    top: PAL.lilac,
    extra: 'quilted',
    trim: SAND,
    shirt: { top: '#f4e6cd', motif: { kind: 'lurik', color: '#b58a78', period: 0.065, around: 18 } },
    legs: TROUSERS.dusk,
    shoes: BOOTS,
    socks: PAL.cream,
  },
  windbreaker: { top: SAND, bottom: '#93a7e0', extra: 'windbreaker', trim: PAL.cream, legs: TROUSERS.grey, shoes: BOOTS, socks: SAND },
  anorak: { top: PAL.cream, bottom: '#f0abc0', extra: 'windbreaker', trim: '#b583a6', legs: TROUSERS.plum, shoes: BOOTS, socks: PAL.rose, beanie: { color: '#f4b9c9', trim: PAL.cream } },
  fleece: { top: '#fbf0dc', extra: 'fleece', trim: '#8fa6dc', legs: TROUSERS.grey, shoes: BOOTS, socks: '#8fa6dc', beanie: { color: '#8fa6dc', trim: SAND } },
  halfZip: { top: PAL.peach, extra: 'fleece', trim: '#a891cf', legs: TROUSERS.dusk, shoes: BOOTS, socks: PAL.cream },
  flannel: { top: '#fbeedd', motif: { kind: 'check', color: '#c97f9e', period: 0.11, around: 12 }, extra: 'collar', trim: '#fbeedd', legs: TROUSERS.grey, shoes: BOOTS, socks: PAL.rose, beanie: { color: SAND, trim: PAL.cream } },
  flannelBlue: { top: '#f5f0e8', motif: { kind: 'check', color: '#6f8ad0', period: 0.11, around: 12 }, extra: 'collar', trim: '#f5f0e8', legs: TROUSERS.plum, shoes: BOOTS, socks: PAL.cream },
  jumper: { top: '#a9d9b6', extra: 'jumper', trim: PAL.cream, legs: TROUSERS.dusk, shoes: BOOTS, socks: PAL.cream, beanie: { color: '#bfe3c3', trim: SAND } },
} satisfies Partial<Record<OutfitId, OutfitSpec>>;

/** What a hiker on the way down carries with each of those. */
const PACKS: Partial<Record<OutfitId, Pack>> = {
  puffer: { color: '#93c9b4', mat: '#f0abc0' },
  downJacket: { color: '#f4b28a', mat: '#a9d9b6' },
  gilet: { color: '#f2cf8e', mat: '#8fa6dc' },
  windbreaker: { color: '#eea6ba', mat: '#a9cdec' },
  anorak: { color: '#9fb2e8', mat: SAND },
  fleece: { color: '#f4b28a', mat: '#93c9b4' },
  halfZip: { color: '#93c9b4', mat: '#c7b8e8' },
  flannel: { color: '#93c9b4', mat: '#a9cdec' },
  flannelBlue: { color: '#f2cf8e', mat: '#eea6ba' },
  jumper: { color: '#c3b0e6', mat: SAND },
};

/** What everyone wears on the night of the scout camp. */
const UNIFORM: OutfitSpec = { top: '#ecd0a2', extra: 'scout', trim: '#d8b283', legs: '#85675d', shoes: PAL.charcoal, neckerchief: true, beret: '#8d6c60' };
/** The shirt's khaki for an animal in the same colours. */
const PALE_KHAKI = '#f7e4c0';

/**
 * Outfits in the pastel palette. Rabbit keeps the one strong coral so the player is the first
 * thing the eye finds; guests wear soft, varied colours that never match the furniture. The
 * vendor wears a lurik shirt with a towel over the shoulder.
 */
export const OUTFITS: Record<OutfitId | 'hero' | 'cook', OutfitSpec> = {
  hero: { top: PAL.coral, legs: '#6a6280', shoes: PAL.charcoal, extra: 'apron', trim: PAL.cream },
  cook: { top: '#8d9bcd', motif: { kind: 'lurik', color: '#f1e6d2', period: 0.065 }, legs: '#6a6280', shoes: PAL.charcoal, extra: 'towel', trim: PAL.coral },
  ...TOWN_CLOTHES,
  ...HIKING_CLOTHES,
};

/**
 * A guest's look. A shirt or a hat the same colour as the fur would read as one blob, so the guest
 * changes: in town into batik, or stripes if it's the batik that blends in, and on the ridge into the
 * next of the hiking clothes that doesn't. On the night hikers come down, all of them carry their gear,
 * and on the night of the scout camp they're all in uniform.
 */
export function guestOutfit(animal: Animal, outfit: OutfitId, event?: EventId): OutfitSpec {
  if (event === 'scouts') return alike(SPECIES[animal].fur, new THREE.Color(UNIFORM.top)) ? { ...UNIFORM, top: PALE_KHAKI } : UNIFORM;
  const id = unlikeFur(animal, outfit);
  return event === 'hikers' ? { ...OUTFITS[id], lamp: true, pack: PACKS[id] } : OUTFITS[id];
}

/** Whether two colours are close enough to read as one. */
function alike(fur: string, cloth: THREE.Color): boolean {
  const skin = new THREE.Color(fur);
  return Math.abs(skin.r - cloth.r) + Math.abs(skin.g - cloth.g) + Math.abs(skin.b - cloth.b) < 0.32;
}

/** The outfit, or the one to wear instead if it blends in with the animal. */
function unlikeFur(animal: Animal, outfit: OutfitId): OutfitId {
  const { fur, hatless } = SPECIES[animal];
  const blends = (id: OutfitId) => {
    const { top, motif, beanie } = OUTFITS[id];
    const cloth = new THREE.Color(top);
    if (motif?.kind === 'check') cloth.lerp(new THREE.Color(motif.color), 0.5);
    return alike(fur, cloth) || (!hatless && !!beanie && alike(fur, new THREE.Color(beanie.color)));
  };
  if (!blends(outfit)) return outfit;
  if (!(outfit in HIKING_CLOTHES)) return outfit === 'sweater' ? 'stripes' : 'sweater';
  const rail = Object.keys(HIKING_CLOTHES) as OutfitId[];
  return [...rail.slice(rail.indexOf(outfit)), ...rail].find((id) => !blends(id)) ?? outfit;
}

/** Paint a torso with horizontal stripes. */
function striped(g: THREE.BufferGeometry, base: string, stripe: string) {
  const a = new THREE.Color(base);
  const b = new THREE.Color(stripe);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = Math.floor(pos.getY(i) / 0.055) % 2 ? b : a;
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** The torso's outline from the hem to the neck: radius, and height over `BODY.torsoBase`. */
const TORSO: [number, number][] = [
  [0.0, 0.0], [0.17, 0.0], [0.2, 0.04], [0.215, 0.12], [0.21, 0.24], [0.19, 0.34], [0.15, 0.42], [0.1, 0.46], [0.0, 0.48],
];

// ---------------------------------------------------------------------------
// Garments turned in rows
// ---------------------------------------------------------------------------

/** One ring of a garment: its radius, its height and its colour. Two rows at one height make a crisp edge. */
type Row = [number, number, string];

const turned = (rows: Row[], seg = 32) => paintRows(G.lathe(rows.map(([r, y]) => [r, y]), seg), rows.map((row) => row[2]));

/** The torso's radius at height `y` over its base. */
export function girth(y: number) {
  const i = Math.max(2, TORSO.findIndex(([, top]) => y <= top));
  const [r0, y0] = TORSO[i - 1];
  const [r1, y1] = TORSO[i];
  return THREE.MathUtils.lerp(r0, r1, (y - y0) / (y1 - y0));
}

/** A sleeve's radius, and how far under the shoulder its cuff ends. */
const SLEEVE = 0.06;
const CUFF = -0.2;

/** Rows in bands of colour, each `[where it ends, its colour]`, from `from` up. */
function bands(radius: (y: number) => number, from: number, list: [number, string][]): Row[] {
  const rows: Row[] = [];
  let y0 = from;
  for (const [y1, color] of list) {
    const n = Math.max(1, Math.round((y1 - y0) / 0.03));
    for (let i = 0; i <= n; i++) {
      const y = THREE.MathUtils.lerp(y0, y1, i / n);
      rows.push([radius(y), y, color]);
    }
    y0 = y1;
  }
  return rows;
}

/** Rows of quilting: the filling swells between each pair of seams, and the cloth darkens where it dips into one. */
function quilting(radius: (y: number) => number, y0: number, y1: number, n: number, puff: number, color: string): Row[] {
  const seam = `#${new THREE.Color(color).multiplyScalar(0.55).getHexString()}`;
  const rows: Row[] = [];
  for (let i = 0; i < n; i++) {
    for (const f of [0, 0.07, 0.22, 0.5, 0.78, 0.93, 1]) {
      const y = THREE.MathUtils.lerp(y0, y1, (i + f) / n);
      rows.push([radius(y) + puff * Math.sqrt(1 - (2 * f - 1) ** 2), y, f % 1 ? color : seam]);
    }
  }
  return rows;
}

/** Close a garment's rows over the shoulders and up to the neck. */
const toNeck = (color: string): Row[] => [[0.15, 0.42, color], [0.1, 0.46, color], [0, 0.48, color]];
/** Close a sleeve's rows over the shoulder. */
const toShoulder = (color: string): Row[] => [[0.056, 0.012, color], [0.04, 0.032, color], [0, 0.042, color]];

/** Stand a piece built facing +Z on the torso, `a` round from the front and `y` over its base. */
function onTorso(g: THREE.BufferGeometry, a: number, y: number, out = 0) {
  const r = girth(y) + out;
  return xform(g, { ry: a, x: Math.sin(a) * r, y: BODY.torsoBase + y, z: Math.cos(a) * r });
}

/** A zip up the front of the torso, standing `out` from it, with its pull hanging near the top. */
function zip(t: Kit, y0: number, y1: number, color: string, out: (y: number) => number) {
  const pts: THREE.Vector3[] = [];
  for (let y = y0; y <= y1 + 1e-6; y += (y1 - y0) / 8) pts.push(new THREE.Vector3(0, BODY.torsoBase + y, girth(y) + out(y)));
  t.add('satin', G.limb(pts, 0.008, 0.008, 6, 18), color);
  t.add('satin', onTorso(G.box(0.02, 0.036, 0.01, 0.004), 0, y1 - 0.055, out(y1 - 0.055) + 0.012), color);
}

/** Dress the torso in an outfit. */
export function dressTorso(t: Kit, o: OutfitSpec) {
  const trim = o.trim ?? PAL.cream;
  // The warm clothes are turned in rows of their own shape and colours.
  if (o.extra === 'quilted') {
    const puff = 0.019;
    const [hem, collar, n] = [0.006, 0.41, 4];
    t.addPainted('fabric', turned([[0, 0, o.top], [0.165, 0, o.top], ...quilting(girth, hem, collar, n, puff, o.top), ...toNeck(o.top)]), { y: BODY.torsoBase });
    zip(t, 0.03, 0.4, trim, (y) => puff * Math.abs(Math.sin(((y - hem) / (collar - hem)) * n * Math.PI)) ** 0.6 - 0.001);
    t.add('fabric', G.torus(0.118, 0.048, Math.PI * 2, 10, 28), trim, { y: BODY.torsoBase + 0.445, rx: Math.PI / 2 });
    return;
  }
  if (o.extra === 'windbreaker') {
    const body = o.bottom ?? o.top;
    const gathered = (y: number) => girth(y) + (y < 0.04 ? -0.012 : 0.008 * Math.max(0, 1 - y / 0.3));
    t.addPainted('fabric', turned([[0, 0, body], ...bands(gathered, 0, [[0.035, trim], [0.225, body], [0.245, trim], [0.4, o.top]]), ...toNeck(o.top)]), { y: BODY.torsoBase });
    zip(t, 0.045, 0.4, trim, () => 0.004);
    for (const s of [-1, 1]) t.add('fabric', onTorso(xform(G.capsule(0.007, 0.07, 6), { rz: s * 0.45 }), s * 0.62, 0.13, 0.004), trim);
    // The hood, lying down the back.
    t.add('fabric', G.torus(0.13, 0.055, Math.PI * 2, 10, 28), o.top, { y: BODY.torsoBase + 0.45, z: -0.05, rx: Math.PI / 2 + 0.3 });
    return;
  }
  if (o.extra === 'fleece') {
    t.addPainted('fur', turned([[0, 0, trim], ...bands(girth, 0, [[0.04, trim], [0.4, o.top]]), ...toNeck(trim)]), { y: BODY.torsoBase });
    zip(t, 0.045, 0.39, trim, () => 0.003);
    // A chest pocket with a flap over it.
    t.add('fabric', onTorso(G.box(0.1, 0.09, 0.018, 0.012, 2), -0.55, 0.235, 0.001), trim);
    t.add('fabric', onTorso(G.box(0.106, 0.034, 0.024, 0.01, 2), -0.55, 0.272, 0.002), o.top);
    t.add('fabric', G.torus(0.118, 0.048, Math.PI * 2, 10, 28), trim, { y: BODY.torsoBase + 0.445, rx: Math.PI / 2 });
    return;
  }
  if (o.extra === 'jumper') {
    const deep = `#${new THREE.Color(o.top).multiplyScalar(0.72).getHexString()}`;
    t.addPainted('fur', turned([[0, 0, trim], ...bands(girth, 0, [[0.035, trim], [0.13, o.top], [0.145, trim], [0.16, o.top], [0.235, deep], [0.25, o.top], [0.265, trim], [0.4, o.top]]), ...toNeck(o.top)]), { y: BODY.torsoBase });
    // A row of knitted diamonds round the dark band.
    for (let i = 0; i < 14; i++) t.add('fabric', onTorso(xform(new THREE.BoxGeometry(0.03, 0.03, 0.008), { rz: Math.PI / 4 }), ((i + 0.5) / 14) * Math.PI * 2, 0.1975), trim);
    t.add('fabric', G.torus(0.118, 0.045, Math.PI * 2, 10, 28), o.top, { y: BODY.torsoBase + 0.445, rx: Math.PI / 2 });
    return;
  }
  if (o.extra === 'scout') {
    const legs = o.legs ?? PAL.charcoal;
    t.addPainted('fabric', turned([[0, 0, legs], ...bands(girth, 0, [[0.06, legs], [0.4, o.top]]), ...toNeck(o.top)]), { y: BODY.torsoBase });
    const [belt, brass] = [PAL.charcoal, '#f3d79b'];
    t.add('satin', G.lathe([[girth(0.05), 0.046], [girth(0.05) + 0.012, 0.052], [girth(0.085) + 0.012, 0.083], [girth(0.09), 0.089]]), belt, { y: BODY.torsoBase });
    t.add('satin', onTorso(G.box(0.066, 0.052, 0.016, 0.01, 3), 0, 0.0675, 0.014), brass);
    // Chest pockets, each with a buttoned flap.
    for (const a of [-0.66, 0.66]) {
      t.add('fabric', onTorso(G.box(0.1, 0.094, 0.018, 0.012, 2), a, 0.215, 0.002), trim);
      t.add('fabric', onTorso(G.box(0.108, 0.038, 0.024, 0.01, 2), a, 0.255, 0.004), o.top);
      t.add('satin', onTorso(G.ball(0.0095, 10, 8), a, 0.247, 0.017), brass);
    }
    return;
  }
  // Enough rings that stripes and two-tone splits land on vertex rows.
  const torso = G.lathe(TORSO.flatMap(([r, y], i) => {
    if (i === TORSO.length - 1) return [[r, y]] as [number, number][];
    const [r2, y2] = TORSO[i + 1];
    return [0, 0.25, 0.5, 0.75].map((f) => [r + (r2 - r) * f, y + (y2 - y) * f] as [number, number]);
  }), 32);
  if (o.motif) {
    t.addMotif(torso, o.top, o.motif.color, o.motif.kind, o.motif.period, { y: BODY.torsoBase }, o.motif.around);
  } else if (o.stripes) {
    striped(torso, o.top, o.stripes);
    t.addPainted('fabric', torso, { y: BODY.torsoBase });
  } else if (o.bottom) {
    paintSplit(torso, o.top, o.bottom, o.split ?? 0.3);
    t.addPainted('fabric', torso, { y: BODY.torsoBase });
  } else {
    t.add('fabric', torso, o.top, { y: BODY.torsoBase });
  }
  const front = (y: number) => 0.205 - Math.abs(y - 0.2) * 0.25;
  switch (o.extra) {
    case 'overalls':
      t.add('fabric', G.box(0.22, 0.16, 0.04, 0.02), o.bottom ?? PAL.periwinkle, { y: BODY.torsoBase + 0.42, z: 0.16, rx: -0.25 });
      for (const s of [-1, 1]) {
        t.add('fabric', G.box(0.05, 0.24, 0.03, 0.012), o.bottom ?? PAL.periwinkle, { x: s * 0.1, y: BODY.torsoBase + 0.5, z: 0.08, rx: -0.5 });
        t.add('satin', G.ball(0.022, 10, 8), o.trim ?? PAL.honey, { x: s * 0.085, y: BODY.torsoBase + 0.47, z: 0.18 });
      }
      t.add('fabric', G.box(0.1, 0.07, 0.02, 0.01), o.bottom ?? PAL.periwinkle, { y: BODY.torsoBase + 0.24, z: front(0.24) + 0.01 });
      break;
    case 'hoodie':
      t.add('fabric', G.torus(0.13, 0.055, Math.PI * 2, 10, 28), o.top, { y: BODY.torsoBase + 0.45, z: -0.05, rx: Math.PI / 2 + 0.3 });
      for (const s of [-1, 1]) t.add('fabric', G.capsule(0.009, 0.12, 6), o.trim ?? PAL.cream, { x: s * 0.04, y: BODY.torsoBase + 0.36, z: 0.175 });
      t.add('fabric', G.box(0.2, 0.08, 0.03, 0.015), PAL.sageDark, { y: BODY.torsoBase + 0.16, z: front(0.16) + 0.005 });
      break;
    case 'cardigan':
      // Open front over a cream top, with a row of buttons.
      t.add('fabric', G.box(0.07, 0.36, 0.03, 0.012), o.trim ?? PAL.cream, { y: BODY.torsoBase + 0.25, z: front(0.25) - 0.004 });
      for (let i = 0; i < 3; i++) t.add('satin', G.ball(0.016, 10, 8), PAL.honeyDeep, { x: 0.05, y: BODY.torsoBase + 0.14 + i * 0.09, z: front(0.14 + i * 0.09) + 0.006 });
      break;
    case 'apron':
      t.add('fabric', xform(G.ball(1, 24, 16), { sx: 0.17, sy: 0.22, sz: 0.06 }), o.trim ?? PAL.cream, { y: BODY.torsoBase + 0.2, z: 0.165 });
      t.add('fabric', G.torus(0.212, 0.018, Math.PI * 2, 8, 36), o.trim ?? PAL.cream, { y: BODY.torsoBase + 0.3, rx: Math.PI / 2 });
      break;
    case 'chef':
      for (let i = 0; i < 3; i++) {
        for (const s of [-1, 1]) t.add('satin', G.ball(0.02, 10, 8), '#ddd5ca', { x: s * 0.06, y: BODY.torsoBase + 0.16 + i * 0.09, z: front(0.16 + i * 0.09) + 0.005 });
      }
      t.add('fabric', G.torus(0.12, 0.045, Math.PI * 2, 10, 28), o.trim ?? PAL.coral, { y: BODY.torsoBase + 0.44, rx: Math.PI / 2 });
      t.add('fabric', G.cone(0.06, 0.1, 12), o.trim ?? PAL.coral, { y: BODY.torsoBase + 0.37, z: 0.13, rx: Math.PI });
      break;
    case 'scarf':
      t.add('fabric', G.torus(0.13, 0.05, Math.PI * 2, 10, 28), o.trim ?? PAL.coral, { y: BODY.torsoBase + 0.44, rx: Math.PI / 2 });
      break;
    case 'towel': {
      // A small towel over the left shoulder, cream with a coral band near each end.
      const x = -0.115;
      t.add('fabric', G.box(0.1, 0.24, 0.018, 0.008), PAL.cream, { x, y: BODY.torsoBase + 0.34, z: 0.165, rx: -0.3 });
      t.add('fabric', G.box(0.1, 0.24, 0.018, 0.008), PAL.cream, { x, y: BODY.torsoBase + 0.34, z: -0.165, rx: 0.3 });
      t.add('fabric', G.capsule(0.03, 0.26, 8), PAL.cream, { x, y: BODY.torsoBase + 0.46, rx: Math.PI / 2, sx: 1.5 });
      for (const z of [0.2, -0.2]) t.add('fabric', G.box(0.104, 0.025, 0.02, 0.006), o.trim ?? PAL.coral, { x, y: BODY.torsoBase + 0.26, z: z * 0.97, rx: z > 0 ? -0.3 : 0.3 });
      break;
    }
    case 'collar':
      // A shirt collar and a placket of buttons, which is what makes batik read as a shirt.
      for (const sx of [-1, 1]) t.add('fabric', G.box(0.09, 0.05, 0.014, 0.008), o.trim ?? PAL.cream, { x: sx * 0.05, y: BODY.torsoBase + 0.44, z: 0.1, rx: -0.9, rz: sx * 0.55 });
      for (let i = 0; i < 3; i++) t.add('satin', G.ball(0.013, 8, 6), o.trim ?? PAL.cream, { y: BODY.torsoBase + 0.16 + i * 0.09, z: front(0.16 + i * 0.09) + 0.004 });
      break;
  }
}

/** A sleeve, hanging from the shoulder. */
export function sleeve(k: Kit, o: OutfitSpec) {
  const cloth = o.shirt ?? o;
  const trim = o.trim ?? PAL.cream;
  const arm = () => SLEEVE;
  if (cloth.motif) {
    // A sleeve is about a third as far round as the torso.
    k.addMotif(G.capsule(SLEEVE, 0.16, 12), cloth.top, cloth.motif.color, cloth.motif.kind, cloth.motif.period, { y: -0.1 }, cloth.motif.around && Math.round(cloth.motif.around / 3));
  } else if (o.extra === 'quilted') {
    k.addPainted('fabric', turned([...quilting(arm, CUFF, 0, 3, 0.014, o.top), ...toShoulder(o.top)], 20));
  } else if (o.extra === 'windbreaker' || o.extra === 'fleece' || o.extra === 'jumper') {
    const list: [number, string][] = o.extra === 'jumper' ? [[-0.165, trim], [-0.11, o.top], [-0.095, trim], [0, o.top]] : [[-0.165, trim], [0, o.top]];
    k.addPainted(o.extra === 'windbreaker' ? 'fabric' : 'fur', turned([...bands(arm, CUFF, list), ...toShoulder(o.top)], 20));
  } else {
    k.add('fabric', G.capsule(SLEEVE, 0.16, 12), o.top, { y: -0.1 });
  }
}

/**
 * A knitted beanie (kupluk) set back on the head: a ribbed cap, its brim turned up, and a bobble on
 * top. The ears come out through it, the way a toy's would.
 */
export function wearBeanie(h: Kit, { color, trim }: { color: string; trim: string }, head: HeadSpec) {
  const R = BODY.headR;
  const [sx, sy, sz] = head.shape ?? [1, 0.9, 0.94];
  const edge = 0.26;
  const tilt = -0.36;
  const ribs = 32;
  // Every other column of points sinks in and darkens, which is what makes the ribs.
  const ribbed = (g: THREE.BufferGeometry, light: string, depth: number) => {
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const on = new THREE.Color(light);
    const off = on.clone().multiplyScalar(0.68);
    for (let i = 0; i < pos.count; i++) {
      const groove = Math.round((Math.atan2(pos.getZ(i), pos.getX(i)) / Math.PI) * ribs) % 2 !== 0;
      (groove ? off : on).toArray(col, i * 3);
      if (groove) pos.setXYZ(i, pos.getX(i) * (1 - depth), pos.getY(i), pos.getZ(i) * (1 - depth));
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  const wear = (g: THREE.BufferGeometry) => xform(xform(g, { sx, sy, sz }), { rx: tilt });
  const cap = new THREE.SphereGeometry(R * 1.045, ribs * 2, 12, 0, Math.PI * 2, 0, Math.PI / 2 - edge);
  h.addPainted('fur', wear(ribbed(cap, color, 0.018)));
  const brim = xform(G.torus(R * 1.03 * Math.cos(edge), 0.028, Math.PI * 2, 10, ribs * 2), { rx: Math.PI / 2, sz: 1.7 });
  h.addPainted('fur', wear(ribbed(brim, trim, 0.016).translate(0, R * Math.sin(edge) + 0.02, 0)));
  const bobble = G.ball(0.072, 20, 14);
  const pos = bobble.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const k = 1 + 0.07 * Math.sin(x * 190 + 1) * Math.sin(y * 170) * Math.sin(z * 180 + 2);
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  bobble.computeVertexNormals();
  h.add('fur', xform(bobble.translate(0, R * 1.045 * sy + 0.045, 0), { rx: tilt }), trim);
}

export type Hat = 'chef' | 'headband' | 'blangkon';

/** Put a hat on a head built by `buildHead`. */
export function wearHat(h: Kit, hat: Hat, head: HeadSpec, surface: HeadSurface) {
  const R = BODY.headR;
  if (hat === 'chef') {
    h.add('fabric', G.cyl(0.22, 0.2, 0.16, 28), '#fdfbf7', { y: R * 0.82 + 0.06 });
    for (const [x, z, r] of [[0, 0, 0.17], [0.13, 0.04, 0.12], [-0.13, 0.04, 0.12], [0.06, -0.12, 0.12], [-0.06, -0.12, 0.12], [0, 0.13, 0.11]] as const) {
      h.add('fabric', G.ball(r, 18, 14), '#fdfbf7', { x, y: R * 0.82 + 0.22, z });
    }
  } else if (hat === 'blangkon') {
    // Yogyakarta blangkon: a fitted batik cap in dark sogan, set back on the head, with pleats
    // (wiru) on the sides and the knotted bun (mondolan) at the nape. The ears come out
    // through it, the way a toy's would.
    const [sx, sy, sz] = head.shape ?? [1, 0.9, 0.94];
    const edge = 0.2;
    const tilt = -0.22;
    const base = '#6e5649';
    const motif = '#c9ae8c';
    const cap = new THREE.SphereGeometry(R * 1.02, 48, 22, 0, Math.PI * 2, 0, Math.PI / 2 - edge);
    xform(cap, { sx, sy, sz });
    h.addMotif(xform(cap, { rx: tilt }), base, motif, 'kawung', 0.06);
    const ring = xform(G.torus(R * 1.02 * Math.cos(edge), 0.014, Math.PI * 2, 6, 56), { rx: Math.PI / 2 });
    xform(ring, { sx, sz, y: R * 1.02 * Math.sin(edge) * sy });
    h.add('fabric', xform(ring, { rx: tilt }), '#54423a');
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const pleat = G.capsule(0.009, 0.075, 6);
        h.add('fabric', surface.on(pleat, s * (1.2 + k * 0.16), 0.3 + k * 0.04, R * 0.02 + 0.006, s * 0.7), '#54423a');
      }
    }
    h.addMotif(xform(G.ball(1, 20, 14), { sx: 0.12, sy: 0.1, sz: 0.085 }), base, motif, 'kawung', 0.06, { y: -0.03 * sy, z: -R * sz - 0.03 });
  } else if (hat === 'headband') {
    const y = surface.point(0, 0.5).y;
    const rr = Math.hypot(surface.point(Math.PI / 2, 0.5).x, 0) * 1.02;
    h.add('fabric', G.torus(rr, 0.03, Math.PI * 2, 8, 40), PAL.coral, { y, rx: Math.PI / 2 - 0.22, z: -0.02 });
    h.add('fabric', G.ball(0.05, 12, 10), PAL.coral, { x: rr * 0.92, y: y + 0.02, z: -0.08 });
    h.add('fabric', xform(G.ball(1, 12, 10), { sx: 0.03, sy: 0.07, sz: 0.04 }), PAL.coral, { x: rr * 0.96, y: y - 0.06, z: -0.12, rz: 0.4 });
  }
}
