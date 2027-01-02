import * as THREE from 'three';
import { seeded } from '../../view/art';
import { propEyes } from '../actors/head';
import { G, Kit, paintGradient, xform } from '../geom';
import { PAL } from '../materials';
import { TENTS, buildTent } from './camp';
import { buildFirefly, buildGlowMushrooms, buildHydrangeas, buildSignpost, buildWindChimes } from './forestDecor';
import { buildJeep } from './jeep';
import { buildBananaPlant, buildBecak, buildPlant, buildShopOpen, buildShopfront, ropeSpan } from './props';
import { buildTentLights } from './tentLights';
import { BIRDCAGE_ARM } from '../../sim/places/townLayout';
import type { DecorId } from '../../sim/content';

/**
 * Decor the run's stars bring: nobody picks it, it comes as the nights go well (`Place.decor`).
 * Each builder returns a group standing on its own origin, in metres, facing +Z, and what keeps
 * it alive between frames. Where it stands is the world's business (`DECOR` in the layout).
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A piece of decor, and what moves it each frame (`now` in seconds). */
export interface LiveDecor {
  object: THREE.Group;
  update(dt: number, now: number): void;
}

/** Colour a geometry in horizontal bands: `band` between each pair of heights, `base` elsewhere. */
function paintBands(g: THREE.BufferGeometry, base: string, band: string, bands: [number, number][]): THREE.BufferGeometry {
  const a = new THREE.Color(base);
  const b = new THREE.Color(band);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    (bands.some(([y0, y1]) => y >= y0 && y <= y1) ? b : a).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// ---------------------------------------------------------------------------
// Potted flowers
// ---------------------------------------------------------------------------

const LEAF = '#6fae7f';
const LEAF_LIGHT = '#a6d69a';
const LEAF_GLOSSY = '#5c9a72';
/** Bougainvillea bracts, hibiscus petals and jasmine: pinks, butter and white, never Rabbit's coral. */
const BRACT = '#ee9cc4';
const BRACT_LIGHT = '#f8c9de';
const HIBISCUS = '#f6d272';
const HIBISCUS_EDGE = '#fbe7a6';
const HIBISCUS_EYE = '#e3889f';
const MELATI = '#fffaf0';

/**
 * A glazed pot standing on (x, z): a round belly on a narrow foot, a rolled lip, and a band of
 * a second glaze round the shoulder. Returns the soil's height.
 */
function glazedPot(k: Kit, x: number, z: number, r: number, h: number, glaze: string, band: string): number {
  const body = G.lathe([[r * 0.6, 0], [r * 0.66, 0.012], [r * 0.9, h * 0.3], [r, h * 0.62], [r * 0.93, h * 0.9], [r * 0.95, h]], 32);
  k.addPainted('gloss', paintBands(body, glaze, band, [[h * 0.5, h * 0.68]]), { x, z });
  k.add('gloss', G.torus(r * 0.95, Math.max(0.014, r * 0.08), Math.PI * 2, 10, 36), band, { x, y: h, z, rx: Math.PI / 2 });
  k.add('matte', G.cyl(r * 0.9, r * 0.9, 0.02, 24), '#7a6058', { x, y: h - 0.012, z });
  return h;
}

/** A leaf: a flattened, pointed blade, its base at the origin and its tip along +Y. */
function leafBlade(len: number, width: number): THREE.BufferGeometry {
  const g = G.ball(1, 6, 5);
  g.scale(width / 2, len / 2, width / 6);
  g.translate(0, len / 2, 0);
  return g;
}

/**
 * A shrub of leaves on a soft dome, for a pot whose soil is at the origin: leaves stand out from
 * the dome's surface, so the edge reads leafy, not round. Returns points on the dome's upper
 * surface for the flowers.
 */
function shrub(k: Kit, rng: () => number, r: number, h: number, leaves: number, leafLen: number, dark: string, light: string): THREE.Vector3[] {
  const core = G.ball(1, 14, 10);
  core.scale(r * 0.82, h * 0.5, r * 0.82);
  core.translate(0, h * 0.5, 0);
  k.addPainted('toy', paintGradient(core, dark, light, 0, h));
  const tops: THREE.Vector3[] = [];
  for (let i = 0; i < leaves; i++) {
    // Evenly round the dome (a golden-angle spiral), more of them toward the top.
    const u = (i + 0.5) / leaves;
    const el = Math.asin(Math.sqrt(u)) * 0.95;
    const az = i * 2.39996 + rng() * 0.4;
    const n = v3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const at = v3(n.x * r * 0.8, h * 0.5 + n.y * h * 0.48, n.z * r * 0.8);
    const blade = leafBlade(leafLen * (0.8 + rng() * 0.4), leafLen * 0.55);
    blade.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), n.clone().add(v3(0, 0.6, 0)).normalize()));
    blade.rotateY(rng() * 0.6 - 0.3);
    blade.translate(at.x, at.y, at.z);
    k.addPainted('toy', paintGradient(blade, dark, light, at.y - 0.02, at.y + leafLen));
    if (n.y > 0.35) tops.push(v3(n.x * r * 0.86, h * 0.5 + n.y * h * 0.52, n.z * r * 0.86));
  }
  return tops;
}

/** Turn a geometry built facing +Y to face `n`, and set it at `at`. */
function face(g: THREE.BufferGeometry, n: THREE.Vector3, at: THREE.Vector3): THREE.BufferGeometry {
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), n.clone().normalize()));
  g.translate(at.x, at.y, at.z);
  return g;
}

/**
 * A bougainvillea: a rounded bush so thick with papery pink bracts, in clusters of four, that
 * only a little of its green shows.
 */
function bougainvillea(k: Kit, rng: () => number) {
  const tops = shrub(k, rng, 0.27, 0.42, 70, 0.075, LEAF, LEAF_LIGHT);
  tops.forEach((p, i) => {
    if (i % 3 === 2) return;
    const n = v3(p.x, p.y - 0.12, p.z);
    for (let j = 0; j < 4; j++) {
      const bract = G.ball(1, 8, 6);
      bract.scale(0.044, 0.012, 0.034);
      bract.translate(0.032, 0, 0);
      bract.rotateY((j / 4) * Math.PI * 2 + rng() * 0.8);
      bract.rotateX(0.4);
      k.addPainted('toy', paintGradient(face(bract, n, p), BRACT, BRACT_LIGHT, p.y - 0.01, p.y + 0.03));
    }
  });
}

/** A hibiscus in a smaller pot: glossy leaves, and big butter flowers with a pink eye facing out. */
function hibiscus(k: Kit, rng: () => number) {
  shrub(k, rng, 0.17, 0.3, 36, 0.085, LEAF_GLOSSY, LEAF);
  const blooms: [number, number, number][] = [[0.11, 0.26, 0.09], [-0.09, 0.3, 0.1], [0.02, 0.37, -0.04], [0.14, 0.17, -0.08]];
  for (const [x, y, z] of blooms) {
    const at = v3(x, y, z);
    const n = v3(x * 1.6, 0.9, z + 0.6).normalize();
    const bloom = new Kit();
    for (let i = 0; i < 5; i++) {
      const petal = G.ball(1, 10, 6);
      petal.scale(0.045, 0.012, 0.034);
      petal.translate(0.046, 0.012, 0);
      petal.rotateZ(0.32);
      petal.rotateY((i / 5) * Math.PI * 2);
      bloom.addPainted('satin', paintGradient(petal, HIBISCUS_EYE, HIBISCUS, 0.0, 0.02));
      const edge = G.ball(1, 8, 4);
      edge.scale(0.026, 0.008, 0.026);
      edge.translate(0.075, 0.03, 0);
      edge.rotateY((i / 5) * Math.PI * 2);
      bloom.add('satin', edge, HIBISCUS_EDGE);
    }
    bloom.add('satin', G.cyl(0.004, 0.004, 0.07, 6), HIBISCUS_EYE, { y: 0.045 });
    bloom.add('toy', G.ball(0.009, 8, 6), PAL.butter, { y: 0.082 });
    for (const [finish, list] of bloom.drain()) for (const g of list) k.addPainted(finish, face(g, n, at));
  }
}

/** Melati, jasmine: a low bush of small leaves starred with white five-petalled flowers. */
function melati(k: Kit, rng: () => number) {
  const tops = shrub(k, rng, 0.14, 0.22, 34, 0.05, LEAF, LEAF_LIGHT);
  for (const p of tops) {
    const n = v3(p.x, p.y - 0.05, p.z);
    for (let i = 0; i < 5; i++) {
      const petal = G.ball(1, 6, 4);
      petal.scale(0.017, 0.005, 0.01);
      petal.translate(0.015, 0, 0);
      petal.rotateY((i / 5) * Math.PI * 2);
      k.add('satin', face(petal, n, p), MELATI);
    }
    k.add('satin', face(G.ball(0.006, 6, 4), n, p), PAL.butter);
  }
}

/**
 * Three potted flowers stood together on the street: a bougainvillea in a big periwinkle pot at
 * the back, a hibiscus in a terracotta pot at the right and melati in a lilac one at the front.
 * Each bush sways a little on its own.
 */
export function buildFlowerPots(): LiveDecor {
  const rng = seeded(11);
  const object = new THREE.Group();
  const pots = new Kit();
  const plants: { pivot: THREE.Group; phase: number }[] = [];
  const pot = (x: number, z: number, r: number, h: number, glaze: string, band: string, grow: (k: Kit) => void) => {
    const soil = glazedPot(pots, x, z, r, h, glaze, band);
    const k = new Kit();
    grow(k);
    const pivot = new THREE.Group();
    pivot.position.set(x, soil - 0.02, z);
    pivot.add(k.build());
    object.add(pivot);
    plants.push({ pivot, phase: plants.length * 1.9 });
  };
  pot(-0.17, -0.12, 0.22, 0.4, '#8fa3dc', PAL.cream, (k) => bougainvillea(k, rng));
  pot(0.25, 0.0, 0.16, 0.3, '#df9f88', PAL.butter, (k) => hibiscus(k, rng));
  pot(-0.02, 0.24, 0.12, 0.22, PAL.lilac, PAL.cream, (k) => melati(k, rng));
  object.add(pots.build());
  return {
    object,
    update(_dt, now) {
      for (const { pivot, phase } of plants) {
        pivot.rotation.set(Math.sin(now * 0.7 + phase) * 0.02, 0, Math.sin(now * 0.9 + phase) * 0.025);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// The perkutut in its cage
// ---------------------------------------------------------------------------

/** Where the hook at the end of the stand's arm is, from the stand's foot: the arm runs along -X. */
const HOOK = v3(-BIRDCAGE_ARM / 100, 1.28, 0);
/** The cage: bars round a circle this wide, from its base up to the dome. */
const CAGE_R = 0.23;
const BARS_Y = [0.08, 0.5];
const DOME_H = 0.15;
/** From the cage's base to the ring it hangs by. */
const CAGE_H = BARS_Y[1] + DOME_H + 0.075;
const CAGE_BARS = '#fbf1de';
const CAGE_WOOD = '#c99263';
const CAGE_BAND = '#ef9fb4';
const BRASS = '#e7b65a';
/** The bird: a zebra dove, lilac grey with fine bars, a rosy breast and a blue-grey head. */
const DOVE = '#c9c1de';
const DOVE_BAR = '#8f86ab';
const DOVE_BREAST = '#f4c5bc';
const DOVE_HEAD = '#b3bfe2';
/** The two perches, low at the left and high at the right, where the bird stands on each. */
const PERCHES = [v3(-0.09, 0.19, 0.03), v3(0.09, 0.31, -0.01)];
/** The dove is drawn larger than life, so it reads through the bars from across the stall. */
const BIRD_SCALE = 1.45;

/** Fine dark bars across a geometry's back half, the zebra dove's barring. */
function paintBarred(g: THREE.BufferGeometry, base: string, bar: string, period: number, from: number): THREE.BufferGeometry {
  const a = new THREE.Color(base);
  const b = new THREE.Color(bar);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const stripe = pos.getY(i) > from && Math.sin((pos.getZ(i) / period) * Math.PI * 2) > 0.55;
    (stripe ? b : a).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/**
 * The perkutut, standing at the origin on its perch, facing +Z. Returns its body, which puffs up
 * when it coos, and its head, which turns and bows.
 */
function perkutut(): { object: THREE.Group; body: THREE.Object3D; head: THREE.Object3D } {
  const object = new THREE.Group();
  const b = new Kit();
  // The body leans back a little on the perch, breast forward.
  const body = G.ball(1, 24, 16);
  body.scale(0.046, 0.05, 0.07);
  body.rotateX(-0.45);
  const col = new Float32Array(body.attributes.position.count * 3);
  const breast = new THREE.Color(DOVE_BREAST);
  const back = new THREE.Color(DOVE);
  const bar = new THREE.Color(DOVE_BAR);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const front = p.getZ(i) > 0.01 && p.getY(i) < 0.035;
    const stripe = !front && p.getY(i) > -0.01 && Math.sin((p.getZ(i) / 0.016) * Math.PI * 2) > 0.6;
    (front ? breast : stripe ? bar : back).toArray(col, i * 3);
  }
  body.setAttribute('color', new THREE.BufferAttribute(col, 3));
  b.addPainted('fur', body, { y: 0.05 });
  // Folded wings, barred, and a long tail with a pale tip.
  for (const s of [-1, 1]) {
    const wing = G.ball(1, 14, 10);
    wing.scale(0.016, 0.034, 0.062);
    b.addPainted('fur', paintBarred(wing, DOVE, DOVE_BAR, 0.017, -0.02), { x: s * 0.036, y: 0.058, z: -0.012, rx: -0.5, ry: s * 0.12 });
  }
  const tail = G.box(0.042, 0.008, 0.11, 0.004);
  paintGradient(tail, '#f2eef8', DOVE_BAR, -0.055, 0.0);
  b.addPainted('fur', xform(tail, { rx: 0.5 }), { y: 0.034, z: -0.085 });
  // Coral-pink feet round the perch.
  for (const s of [-1, 1]) b.add('toy', G.cyl(0.004, 0.004, 0.026, 6), '#f0a3a0', { x: s * 0.014, y: 0.012, z: 0.006 });
  const bodyMesh = b.build();
  const breathe = new THREE.Group();
  breathe.add(bodyMesh);

  // The head on its own pivot at the neck: a round blue-grey head and a dark bill.
  const h = new Kit();
  const r = 0.034;
  h.add('fur', G.ball(r, 20, 14), DOVE_HEAD);
  h.add('satin', G.cone(0.008, 0.026, 10), '#6d6386', { y: -0.004, z: r + 0.009, rx: Math.PI / 2 });
  propEyes(h, v3(0, 0, 0), r, 0.2, 0.62, 0.12);
  const head = new THREE.Group();
  head.add(h.build());
  const neck = new THREE.Group();
  neck.position.set(0, 0.102, 0.034);
  neck.add(head);
  object.add(breathe, neck);
  return { object, body: breathe, head: neck };
}

/**
 * The bird's cage, hanging from its ring at the origin: a turned wooden base with a pink band,
 * cream bars round it, a ribbed dome under a brass finial, two perches, and a cup each of seed
 * and water.
 */
function sangkar(): THREE.Group {
  const k = new Kit();
  const y0 = -CAGE_H;
  // The base: a shallow turned drum with a band of colour and a brass rim.
  k.addPainted('gloss', paintBands(G.lathe([[0.001, 0], [CAGE_R * 0.86, 0], [CAGE_R + 0.012, 0.018], [CAGE_R + 0.016, 0.05], [CAGE_R + 0.004, 0.072], [0.001, 0.072]], 36), CAGE_WOOD, CAGE_BAND, [[0.026, 0.046]]), { y: y0 });
  k.add('metal', G.torus(CAGE_R + 0.006, 0.006, Math.PI * 2, 6, 40), BRASS, { y: y0 + BARS_Y[0], rx: Math.PI / 2 });
  // Bars, few enough for the bird to show between them, and rings at the top and halfway up.
  const bars = 20;
  for (let i = 0; i < bars; i++) {
    const a = (i / bars) * Math.PI * 2;
    k.add('satin', G.cyl(0.0042, 0.0042, BARS_Y[1] - BARS_Y[0], 5), CAGE_BARS, { x: Math.cos(a) * CAGE_R, y: y0 + (BARS_Y[0] + BARS_Y[1]) / 2, z: Math.sin(a) * CAGE_R });
  }
  for (const y of [0.29, BARS_Y[1]]) k.add('satin', G.torus(CAGE_R, 0.006, Math.PI * 2, 6, 40), y === BARS_Y[1] ? CAGE_WOOD : CAGE_BARS, { y: y0 + y, rx: Math.PI / 2 });
  // The dome: ribs curving in from the top ring to a carved cap.
  const ribs = 10;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    const pts = Array.from({ length: 7 }, (_, j) => {
      const t = (j / 6) * (Math.PI / 2) * 0.86;
      const rr = CAGE_R * Math.cos(t);
      return v3(Math.cos(a) * rr, y0 + BARS_Y[1] + DOME_H * Math.sin(t) / Math.sin((Math.PI / 2) * 0.86), Math.sin(a) * rr);
    });
    k.add('satin', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.0042, 4), CAGE_BARS);
  }
  const capY = y0 + BARS_Y[1] + DOME_H;
  k.add('gloss', G.lathe([[0.001, -0.012], [0.05, -0.006], [0.046, 0.012], [0.024, 0.026], [0.001, 0.03]], 24), CAGE_WOOD, { y: capY });
  k.add('metal', G.ball(0.019, 14, 10), BRASS, { y: capY + 0.042 });
  k.add('metal', G.torus(0.022, 0.0045, Math.PI * 2, 6, 18), PAL.steel, { y: -0.012 });
  // Inside: the perches, and a seed cup and a water cup clipped to the bars at the front.
  for (const p of PERCHES) k.add('toy', G.cyl(0.008, 0.008, CAGE_R * 1.7, 6), PAL.woodMid, { x: 0, y: y0 + p.y - 0.004, z: p.z, rz: Math.PI / 2 });
  for (const [s, cup, fill] of [[-1, PAL.periwinkle, '#cfe3f6'], [1, PAL.cream, '#e4c27a']] as const) {
    const at = { x: s * 0.12, y: y0 + 0.1, z: CAGE_R - 0.045 };
    k.add('gloss', G.vessel([[0, 0], [0.028, 0], [0.032, 0.03]], 0.004, 16), cup, at);
    k.add('matte', G.cyl(0.026, 0.026, 0.006, 14), fill, { ...at, y: at.y + 0.024 });
  }
  return k.build();
}

/**
 * A perkutut in a carved cage, hung from the arm of a bamboo stand on a crossed wooden foot,
 * the way a kampung keeps its songbird. The stand's arm runs along -X so the cage hangs beside
 * the pole. The dove looks about, coos with a puffed breast and a bow now and then, and hops
 * from one perch to the other, which sets the cage swinging.
 */
export function buildBirdcage(): LiveDecor & { cage: THREE.Object3D } {
  const k = new Kit();
  // A crossed wooden foot with a block at the middle, and the bamboo pole up out of it.
  for (const ry of [0, Math.PI / 2]) k.add('toy', G.box(0.46, 0.05, 0.075, 0.016), PAL.woodDark, { y: 0.025, ry });
  k.add('toy', G.box(0.12, 0.1, 0.12, 0.02), PAL.woodMid, { y: 0.07 });
  k.add('toy', G.cyl(0.032, 0.036, HOOK.y + 0.08, 12), PAL.bamboo, { y: (HOOK.y + 0.08) / 2 });
  for (let y = 0.4; y < HOOK.y; y += 0.42) k.add('toy', G.cyl(0.037, 0.037, 0.022, 12), PAL.bambooDark, { y });
  // The arm, with a brace under it and a rope lashing where it meets the pole.
  k.add('toy', G.between(v3(0.03, HOOK.y + 0.03, 0), v3(HOOK.x - 0.04, HOOK.y + 0.03, 0), 0.024, 10), PAL.bamboo);
  k.add('toy', G.between(v3(-0.01, HOOK.y - 0.3, 0), v3(HOOK.x * 0.55, HOOK.y + 0.02, 0), 0.016, 8), PAL.bambooDark);
  for (let i = 0; i < 3; i++) k.add('cloth', G.torus(0.04, 0.006, Math.PI * 2, 5, 14), '#dcc69a', { y: HOOK.y + 0.01 + i * 0.02, rx: Math.PI / 2 });
  k.add('metal', G.torus(0.02, 0.004, Math.PI * 2, 6, 14), PAL.steel, { x: HOOK.x, y: HOOK.y + 0.005, ry: Math.PI / 2 });
  const object = new THREE.Group();
  object.add(k.build());

  // The cage swings from the hook.
  const cage = new THREE.Group();
  cage.position.copy(HOOK).add(v3(0, -0.02, 0));
  cage.add(sangkar());
  const bird = perkutut();
  bird.object.scale.setScalar(BIRD_SCALE);
  cage.add(bird.object);
  object.add(cage);

  const rng = seeded(5);
  const y0 = -CAGE_H;
  const perchAt = (i: number) => v3(PERCHES[i].x, y0 + PERCHES[i].y + 0.004, PERCHES[i].z);
  let perch = 0;
  bird.object.position.copy(perchAt(perch));
  let swing = 0;
  let swingV = 0;
  let look = 0;
  let lookAt = 0.3;
  let nextLook = 1;
  let nextHop = 5;
  let hop: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;
  let coo = -1;
  let nextCoo = 3;
  let clock = 0;
  return {
    object,
    cage,
    update(dt) {
      clock += dt;
      // Looking about, in little turns of the head.
      nextLook -= dt;
      if (nextLook <= 0) {
        lookAt = (rng() - 0.5) * 1.5;
        nextLook = 0.8 + rng() * 2;
      }
      look += (lookAt - look) * Math.min(1, dt * 10);
      // A hop to the other perch, now and then; the cage swings as the bird lands.
      nextHop -= dt;
      if (!hop && coo < 0 && nextHop <= 0) {
        perch = 1 - perch;
        hop = { from: bird.object.position.clone(), to: perchAt(perch), t: 0 };
        nextHop = 6 + rng() * 6;
      }
      if (hop) {
        hop.t = Math.min(1, hop.t + dt / 0.36);
        bird.object.position.lerpVectors(hop.from, hop.to, hop.t);
        bird.object.position.y += Math.sin(hop.t * Math.PI) * 0.08;
        if (hop.t >= 1) {
          swingV += (hop.to.x > hop.from.x ? -1 : 1) * 0.5;
          hop = null;
        }
      }
      // Cooing: the breast puffs and the head bows three times.
      nextCoo -= dt;
      if (coo < 0 && !hop && nextCoo <= 0) {
        coo = 0;
        nextCoo = 9 + rng() * 6;
      }
      let bow = 0;
      let puff = 0;
      if (coo >= 0) {
        coo += dt;
        const k = Math.min(1, coo / 0.3, (2.2 - coo) / 0.3);
        puff = Math.max(0, k) * 0.14;
        bow = Math.max(0, Math.sin(coo * Math.PI * 2 * 1.4)) * 0.5 * Math.max(0, k);
        if (coo > 2.2) coo = -1;
      }
      bird.body.scale.set(1 + puff, 1 + puff * 0.8, 1 + puff * 0.6);
      bird.head.rotation.set(bow + Math.sin(clock * 5) * 0.03, look * (1 - Math.min(1, puff * 6)), 0);
      // A pendulum, damped, about the hook.
      swingV += (-swing * 30 - swingV * 1.6) * dt;
      swing += swingV * dt;
      cage.rotation.z = swing;
    },
  };
}

// ---------------------------------------------------------------------------
// Decoration flags
// ---------------------------------------------------------------------------

/** Pastels a shade deeper than the palette's, to hold their colour out on the dark street. */
const PENNANTS = ['#ef9fb4', '#f6d272', '#8fcbb0', '#b6a2e2', '#8fa3dc'];
/** A pennant's top edge and its depth to the tip, and the gap between pennants, in metres. */
const PENNANT_W = 0.24;
const PENNANT_H = 0.3;
const PENNANT_STEP = 0.3;

function pennant(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-PENNANT_W / 2, 0);
  s.lineTo(PENNANT_W / 2, 0);
  s.quadraticCurveTo(PENNANT_W * 0.12, -PENNANT_H * 0.55, 0, -PENNANT_H);
  s.quadraticCurveTo(-PENNANT_W * 0.12, -PENNANT_H * 0.55, -PENNANT_W / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: false, curveSegments: 5 });
  g.translate(0, 0, -0.0025);
  return g;
}

/**
 * Strings of paper pennants tied along the line's rope, the way a kampung dresses a street for a
 * celebration. Built in the queue runner's frame (`buildQueueRunner`): its posts at these X along
 * the line at `z`. One string per span, each swaying in the breeze on its own; the strings are
 * returned for popping in one by one.
 */
export function buildDecorationFlags(posts: number[], z: number): LiveDecor & { strings: THREE.Object3D[] } {
  const object = new THREE.Group();
  const strings: THREE.Group[] = [];
  let n = 0;
  for (let i = 0; i < posts.length - 1; i++) {
    const curve = ropeSpan(posts[i], posts[i + 1], z);
    const a = curve.v0;
    const b = curve.v2;
    // The string swings about the line between its posts, so its origin sits on that line.
    const origin = a.clone().lerp(b, 0.5);
    const k = new Kit();
    const len = curve.getLength();
    const count = Math.floor((len - 0.12) / PENNANT_STEP);
    for (let j = 0; j < count; j++) {
      const t = curve.getUtoTmapping((j + 0.5) / count, 0);
      const p = curve.getPoint(t).sub(origin);
      const tangent = curve.getTangent(t);
      const g = pennant();
      g.rotateZ(Math.atan2(tangent.y, tangent.x));
      g.translate(p.x, p.y - 0.012, p.z);
      k.add('cloth', g, PENNANTS[n++ % PENNANTS.length]);
    }
    const string = new THREE.Group();
    string.position.copy(origin);
    string.add(k.build());
    object.add(string);
    strings.push(string);
  }
  return {
    object,
    strings,
    update(_dt, now) {
      strings.forEach((s, i) => (s.rotation.x = Math.sin(now * 1.5 + i * 1.7) * 0.13 + Math.sin(now * 3.1 + i) * 0.04));
    },
  };
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

/** How the night report pictures a piece of decor. */
export interface DecorPicture {
  object: THREE.Object3D;
  /** The angle it's seen from: round it from the front, and from above, in radians. */
  yaw: number;
  pitch: number;
  /** The part of it to fill the picture with, when that isn't all of it. */
  frame?: THREE.Sphere;
}

/**
 * The model the night report pictures for a piece of decor. The shops are pictured as one small
 * shop open late, the decoration flags as one string on its rope, and the birdcage as the cage
 * alone, without its tall stand.
 */
export function decorModel(id: DecorId): DecorPicture {
  switch (id) {
    case 'snakePlant':
      return { object: buildPlant(1.05), yaw: 0.3, pitch: 0.5 };
    case 'banana':
      return { object: buildBananaPlant(1), yaw: 0.4, pitch: 0.42 };
    case 'flowers':
      return { object: buildFlowerPots().object, yaw: 0.15, pitch: 0.5 };
    case 'birdcage': {
      const { cage } = buildBirdcage();
      cage.position.set(0, 0, 0);
      return { object: cage, yaw: 0.2, pitch: 0.32 };
    }
    case 'becak':
      return { object: buildBecak(), yaw: 1.0, pitch: 0.42 };
    case 'shopLights': {
      const object = new THREE.Group();
      const lit = buildShopOpen(1.5, 2.1, PAL.sage, 1);
      object.add(buildShopfront(1.5, 2.1, '#86728d'), lit.window, lit.door);
      return { object, yaw: 0.25, pitch: 0.3 };
    }
    case 'flags': {
      const object = new THREE.Group();
      const k = new Kit();
      for (const x of [0, 1.3]) k.add('toy', G.cyl(0.032, 0.035, 0.92, 10), PAL.bamboo, { x, y: 0.46 });
      k.add('cloth', new THREE.TubeGeometry(ropeSpan(0, 1.3, 0), 16, 0.022, 8), '#dcc69a');
      object.add(k.build(), buildDecorationFlags([0, 1.3], 0).object);
      return { object, yaw: 0.2, pitch: 0.3 };
    }
    case 'mushrooms':
      return { object: buildGlowMushrooms().object, yaw: 0, pitch: 0.42 };
    case 'signpost':
      // The boards, and as much of the post as fits under them.
      return { object: buildSignpost(), yaw: 0, pitch: 0.16, frame: new THREE.Sphere(v3(0, 0.99, 0), 0.43) };
    case 'hydrangeas':
      return { object: buildHydrangeas(), yaw: 0, pitch: 0.5 };
    case 'chimes':
      // The shell and the tubes: with the sail under them they'd be too thin to read.
      return { object: buildWindChimes().object, yaw: Math.PI / 4, pitch: 0.24, frame: new THREE.Sphere(v3(0, -0.4, 0), 0.38) };
    case 'jeep':
      return { object: buildJeep(), yaw: 0.62, pitch: 0.36, frame: new THREE.Sphere(v3(0, 0.72, 0), 1.24) };
    case 'tentLights': {
      const object = new THREE.Group();
      object.add(buildTent(TENTS[0]), buildTentLights([{ x: 0, z: 0, face: 0, tent: 0 }]).group);
      return { object, yaw: -0.42, pitch: 0.42, frame: new THREE.Sphere(v3(0, 0.44, 0), 0.98) };
    }
    case 'fireflies':
      return { object: buildFirefly(), yaw: 0.34, pitch: 0.08, frame: new THREE.Sphere(v3(0, 0.008, 0), 0.345) };
  }
}
