import * as THREE from 'three';
import { G, paintSplit, xform, type Kit, type Motif } from '../geom';
import { PAL } from '../materials';
import { BODY } from './body';
import type { HeadSpec, HeadSurface } from './head';

/** What characters wear: outfits, the garments they're made of, and hats. Sizes in metres. */

export interface OutfitSpec {
  top: string;
  /** Colour below `split` on the torso (overalls, apron skirt, dress). */
  bottom?: string;
  split?: number;
  legs?: string;
  shoes?: string;
  extra?: 'overalls' | 'hoodie' | 'apron' | 'chef' | 'scarf' | 'cardigan' | 'towel' | 'collar';
  trim?: string;
  /** Horizontal stripes in this colour across the top. */
  stripes?: string;
  /** A Javanese textile on the shirt and sleeves: lurik stripes or a batik motif. */
  motif?: { kind: Motif; color: string; period: number };
}

/**
 * Outfits in the pastel palette. Rabbit keeps the one strong coral so the player is the first
 * thing the eye finds; guests wear soft, varied colours that never match the furniture. The
 * vendor wears a lurik shirt with a towel over the shoulder, and some guests wear batik, the way
 * an evening crowd at a Yogyakarta angkringan dresses.
 */
export const OUTFITS: Record<string, OutfitSpec> = {
  hero: { top: PAL.coral, legs: '#6a6280', shoes: PAL.charcoal, extra: 'apron', trim: PAL.cream },
  cook: { top: '#8d9bcd', motif: { kind: 'lurik', color: '#f1e6d2', period: 0.065 }, legs: '#6a6280', shoes: PAL.charcoal, extra: 'towel', trim: PAL.coral },
  batik: { top: '#a7b5e0', motif: { kind: 'kawung', color: '#f6efe2', period: 0.09 }, legs: '#6f6888', shoes: '#a88a78', extra: 'collar', trim: '#f6efe2' },
  batikSogan: { top: '#c9a385', motif: { kind: 'ceplok', color: '#f6ead6', period: 0.07 }, legs: '#6f6888', shoes: PAL.charcoal, extra: 'collar', trim: '#f6ead6' },
  overalls: { top: PAL.butter, bottom: PAL.periwinkle, split: 0.42, legs: PAL.periwinkle, shoes: '#a88a78', extra: 'overalls', trim: PAL.honeyDeep },
  hoodie: { top: PAL.sage, legs: '#7a7392', shoes: PAL.charcoal, extra: 'hoodie', trim: PAL.cream },
  stripes: { top: '#f8f2e8', stripes: '#9daee0', legs: '#7a7392', shoes: '#a88a78' },
  scarf: { top: PAL.peach, legs: '#7d6f92', shoes: PAL.charcoal, extra: 'scarf', trim: PAL.butter },
  cardigan: { top: PAL.lilac, legs: '#6f6888', shoes: '#a88a78', extra: 'cardigan', trim: PAL.cream },
};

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

const TORSO: [number, number][] = [
  [0.0, 0.0], [0.17, 0.0], [0.2, 0.04], [0.215, 0.12], [0.21, 0.24], [0.19, 0.34], [0.15, 0.42], [0.1, 0.46], [0.0, 0.48],
];

/** Dress the torso in an outfit. */
export function dressTorso(t: Kit, o: OutfitSpec) {
  // Enough rings that stripes and two-tone splits land on vertex rows.
  const torso = G.lathe(TORSO.flatMap(([r, y], i) => {
    if (i === TORSO.length - 1) return [[r, y]] as [number, number][];
    const [r2, y2] = TORSO[i + 1];
    return [0, 0.25, 0.5, 0.75].map((f) => [r + (r2 - r) * f, y + (y2 - y) * f] as [number, number]);
  }), 32);
  if (o.motif) {
    t.addMotif(torso, o.top, o.motif.color, o.motif.kind, o.motif.period, { y: BODY.torsoBase });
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
  if (o.motif) k.addMotif(G.capsule(0.06, 0.16, 12), o.top, o.motif.color, o.motif.kind, o.motif.period, { y: -0.1 });
  else k.add('fabric', G.capsule(0.06, 0.16, 12), o.top, { y: -0.1 });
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
