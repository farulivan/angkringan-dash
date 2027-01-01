import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPEAKER_OFF, STOVE_OFF } from '../../sim/places/townLayout';
import { seeded } from '../../view/art';
import { Character } from '../actors/character';
import { petHead, propEyes, taperedTube, type HeadSpec } from '../actors/head';
import type { OutfitSpec } from '../actors/outfits';
import type { Species } from '../actors/species';
import { G, Kit, paintGradient, paintRadial, paintSplit, xform } from '../geom';
import { PAL } from '../materials';
import { bambooFan, charcoalGrill } from './stall';
import { glassGeometry, plateGeometry } from './ware';

/**
 * The things perks add to the stall. Each builder returns a group standing on its own origin, in
 * metres, facing +Z unless it says otherwise; the ones that move or react also return what drives
 * them. Where they stand is the world's business (`PERK_SPOTS` in the layout, or a spot on the
 * cart or a table).
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------
// Lights
// ---------------------------------------------------------------------------

/**
 * A bamboo pole lashed out from the cart's front beam, a bare bulb hanging from its tip on a flex
 * and a rope bracing it back to the ridge: how a stall lights its first tables before it has
 * strings. Built in world metres between the points given. Returns where the bulb glows.
 */
export function buildBareBulb(from: THREE.Vector3, tip: THREE.Vector3, ridge: THREE.Vector3): { object: THREE.Group; bulb: THREE.Vector3 } {
  const k = new Kit();
  const glow = new Kit();
  k.add('toy', G.between(from, tip.clone().add(v3(0.04, 0, 0)), 0.028, 10), PAL.bamboo);
  const len = from.distanceTo(tip);
  for (let d = 0.4; d < len - 0.1; d += 0.45) {
    const p = from.clone().lerp(tip, d / len);
    k.add('toy', G.between(p.clone().add(v3(-0.012, 0, 0)), p.clone().add(v3(0.012, 0, 0)), 0.031, 10), PAL.bambooDark);
  }
  // Rope lashings at the beam, and the brace back up to the ridge.
  for (let i = 0; i < 3; i++) k.add('cloth', G.torus(0.035, 0.006, Math.PI * 2, 5, 14), '#dcc69a', { x: from.x + 0.04 + i * 0.02, y: from.y, z: from.z, ry: Math.PI / 2 });
  k.add('cloth', G.between(tip, ridge, 0.005, 4), '#dcc69a');
  // The cable drops the bulb to just above head height, so its light falls on the tables.
  const bulb = tip.clone().add(v3(0, -0.75, 0));
  k.add('satin', G.between(tip, bulb.clone().add(v3(0, 0.08, 0)), 0.006, 4), PAL.ink);
  k.add('satin', G.cyl(0.028, 0.03, 0.06, 10), PAL.ink, { x: bulb.x, y: bulb.y + 0.06, z: bulb.z });
  glow.add('glow', G.lathe([[0.001, -0.1], [0.03, -0.092], [0.046, -0.07], [0.042, -0.045], [0.022, -0.025], [0.018, -0.02]], 16), '#ffe6b8', { x: bulb.x, y: bulb.y + 0.045, z: bulb.z, s: 2 }, 2.6);
  const object = new THREE.Group();
  object.add(k.build(), glow.build());
  return { object, bulb: bulb.clone().add(v3(0, -0.12, 0)) };
}

/** Top of a rope post above the street (`buildQueueRunner`). */
const POST_TOP = 0.96;
const LAMP_SCALE = 1.35;

/**
 * A hurricane lamp (lampu badai) on a little shelf nailed to the top of a rope post, the way a
 * stall lights the people waiting to come in. Blue enamel tank and cap, a wire guard round a
 * glowing globe, a ring to carry it by. Built at the post's foot; returns where the flame glows.
 */
export function buildPostLamp(): { object: THREE.Group; flame: THREE.Vector3 } {
  const k = new Kit();
  const glow = new Kit();
  const y0 = POST_TOP + 0.022;
  // The shelf, pegged onto the post's cap.
  k.add('toy', G.box(0.15, 0.022, 0.15, 0.008), PAL.woodMid, { y: POST_TOP + 0.011 });
  // The tank: a squat drum with a rolled rim, and the wick's brass knob on one side.
  k.add('gloss', G.lathe([[0.001, 0], [0.068, 0], [0.074, 0.01], [0.074, 0.045], [0.066, 0.058], [0.03, 0.064], [0.001, 0.064]], 18), PAL.periwinkle, { y: y0 });
  k.add('metal', G.torus(0.071, 0.005, Math.PI * 2, 6, 18), PAL.steel, { y: y0 + 0.052, rx: Math.PI / 2 });
  k.add('metal', G.cyl(0.012, 0.012, 0.028, 10), PAL.honeyDeep, { x: 0.058, y: y0 + 0.074, rz: Math.PI / 2 });
  // The globe, brightest where the flame burns.
  const globe = G.lathe([[0.026, 0], [0.046, 0.022], [0.058, 0.07], [0.05, 0.112], [0.03, 0.132], [0.026, 0.14]], 18);
  paintGradient(globe, '#ffcf8e', '#fff1cf', 0.01, 0.07, 2.3);
  glow.addPainted('glow', globe, { y: y0 + 0.064 });
  // The wire guard: four bowed rods from the tank to the cap.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pts = [0, 0.05, 0.1, 0.15].map((h, j) => v3(Math.cos(a) * (j === 0 || j === 3 ? 0.05 : 0.068), y0 + 0.064 + h, Math.sin(a) * (j === 0 || j === 3 ? 0.05 : 0.068)));
    k.add('metal', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0035, 5), PAL.steel);
  }
  // The cap with its vents, and the carrying ring.
  const capY = y0 + 0.064 + 0.15;
  k.add('gloss', G.lathe([[0.062, 0], [0.058, 0.018], [0.036, 0.04], [0.018, 0.048], [0.001, 0.05]], 18), PAL.periwinkle, { y: capY });
  k.add('metal', G.torus(0.04, 0.004, Math.PI, 6, 16), PAL.steel, { y: capY + 0.05 });
  // A size up from life, so the lamps read at a glance from the camera. They sit on the shelf.
  const object = new THREE.Group();
  const lamp = new THREE.Group();
  lamp.add(k.build(), glow.build());
  lamp.scale.setScalar(LAMP_SCALE);
  lamp.position.y = POST_TOP * (1 - LAMP_SCALE);
  object.add(lamp);
  return { object, flame: v3(0, POST_TOP + (0.022 + 0.064 + 0.06) * LAMP_SCALE, 0) };
}

// ---------------------------------------------------------------------------
// On the tables: teh nasgitel and boiled peanuts
// ---------------------------------------------------------------------------

/** Tea the way the name says it: panas, legi, kenthel. Hot, sweet and thick, so a deep amber. */
const TEA = '#c9763f';
const TEA_TOP = '#9a4f2a';

/** The teapot's outline, bottom to the neck: a round belly that reads as a teapot from any side. */
const TEKO: [number, number][] = [[0.001, 0], [0.06, 0], [0.078, 0.01], [0.094, 0.045], [0.097, 0.08], [0.09, 0.115], [0.072, 0.142], [0.056, 0.156], [0.054, 0.164]];

/** The teapot's radius at a height, from `TEKO`. */
function tekoR(y: number): number {
  for (let i = 1; i < TEKO.length; i++) {
    const [r0, y0] = TEKO[i - 1];
    const [r1, y1] = TEKO[i];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return TEKO[TEKO.length - 1][0];
}

/** Red blirik enamel: the stall's coral, so the pot stands out against the sage runner. */
const BLIRIK = PAL.coral;
const BLIRIK_RIM = PAL.coralDark;

/**
 * A teko blirik, the speckled enamel teapot angkringan pour from, on its own origin with the spout
 * along +X. Glossy red enamel with cream speckles, the rims and knob a shade deeper. Returns the
 * spout's tip.
 */
function tekoBlirik(k: Kit): THREE.Vector3 {
  k.add('gloss', G.lathe(TEKO, 20), BLIRIK);
  // Speckles: little cream flecks lying on the belly, scattered but even.
  const rand = seeded(7);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996 + rand() * 0.4;
    const y = 0.022 + rand() * 0.12;
    const r = tekoR(y) + 0.0008;
    const size = 0.006 + rand() * 0.006;
    k.add('gloss', G.cyl(size, size, 0.002, 8), PAL.cream, { x: Math.cos(a) * r, y, z: Math.sin(a) * r, rz: -Math.PI / 2, ry: -a });
  }
  k.add('gloss', G.torus(0.056, 0.006, Math.PI * 2, 6, 20), BLIRIK_RIM, { y: 0.163, rx: Math.PI / 2 });
  k.add('gloss', G.lathe([[0.058, 0], [0.056, 0.01], [0.045, 0.028], [0.022, 0.04], [0.001, 0.043]], 20), BLIRIK, { y: 0.164 });
  k.add('gloss', G.ball(0.017, 10, 8), BLIRIK_RIM, { y: 0.214, sy: 0.8 });
  // The spout climbs out of the belly in three tapering lengths; the handle curls on the far side.
  const pts = [v3(0.078, 0.05, 0), v3(0.122, 0.084, 0), v3(0.152, 0.124, 0), v3(0.17, 0.158, 0)];
  const radii = [0.021, 0.017, 0.014];
  for (let i = 0; i < 3; i++) {
    k.add('gloss', G.between(pts[i], pts[i + 1], radii[i], 14), BLIRIK);
    if (i) k.add('gloss', G.ball(radii[i], 8, 6), BLIRIK, { x: pts[i].x, y: pts[i].y, z: pts[i].z });
  }
  k.add('gloss', G.torus(0.013, 0.004, Math.PI * 2, 6, 16), BLIRIK_RIM, { x: 0.17, y: 0.158, rz: -0.55, rx: Math.PI / 2 });
  k.add('gloss', G.torus(0.05, 0.011, Math.PI, 8, 20), BLIRIK, { x: -0.088, y: 0.086, rz: Math.PI / 2 });
  return v3(0.175, 0.17, 0);
}

/** The teapot a size up from life, like the plates, so it reads from the camera. */
const POT_SCALE = 1.1;
/** Glasses of tea, scaled the same way. */
const GLASS_SCALE = 1.25;
const TEA_FILL = 0.082;

/**
 * Teh nasgitel for a table: a teko blirik and a glass of tea for each seat on a round enamel tray,
 * cream with the periwinkle rim the plates have. `r` is the tray's radius in metres; the set
 * stands on the table top at its origin, the teapot toward the back (-X, -Z) with its spout turned
 * to the camera's right and the glasses on an arc in front. Returns where steam leaves the spout.
 */
export function buildTeaSet(seats: number, r: number): { object: THREE.Group; steam: THREE.Vector3 } {
  const k = new Kit();
  const tray = G.vessel([[0, 0], [r - 0.024, 0], [r - 0.008, 0.006], [r, 0.02]], 0.006, 28);
  k.addPainted('gloss', paintRadial(tray, PAL.porcelain, PAL.periwinkle, r - 0.026));
  k.add('gloss', G.torus(r - 0.05, 0.0025, Math.PI * 2, 4, 28), PAL.periwinkle, { y: 0.008, rx: Math.PI / 2 });

  // Glasses of tea on an arc in front of the pot, toward the camera. The tea is satin, so it
  // keeps its amber instead of turning into a reflection of the sky.
  const arc = seats > 2 ? r * 0.7 : r * 0.68;
  const from = seats > 2 ? -0.26 : 0.17;
  const to = seats > 2 ? 2.09 : 1.4;
  const s = GLASS_SCALE;
  const surface = 0.034 * s;
  for (let i = 0; i < seats; i++) {
    const a = from + ((to - from) * i) / Math.max(1, seats - 1);
    const x = Math.cos(a) * arc;
    const z = Math.sin(a) * arc;
    k.addPainted('satin', glassGeometry(TEA, TEA_FILL, 16), { x, y: 0.006, z, s });
    k.add('satin', G.cyl(surface, surface, 0.003, 14), TEA_TOP, { x, y: 0.006 + TEA_FILL * s, z });
  }

  const pot = new Kit();
  const tip = tekoBlirik(pot).multiplyScalar(POT_SCALE);
  const teko = pot.build();
  teko.scale.setScalar(POT_SCALE);
  const potAt = v3(-0.24 * r, 0.006, -0.24 * r);
  const turn = Math.PI / 4;
  teko.position.copy(potAt);
  teko.rotation.y = turn;
  const group = new THREE.Group();
  group.add(k.build(), teko);
  const steam = tip.applyAxisAngle(v3(0, 1, 0), turn).add(potAt).add(v3(0, 0.03, 0));
  return { object: group, steam };
}

/** Boiled peanut pods: pale tan, two shades so a heap doesn't read as one lump. */
const POD = ['#ecd2a2', '#dbb983'];
/** Empty shells are darker and wetter than the pods, so they stand out on the pale table. */
const SHELL = ['#c99f6d', '#b78d5e'];

/** One pod: two plump kernels' worth of shell, along X, about 6 cm long. */
function podGeometry(): THREE.BufferGeometry {
  return mergeGeometries([xformBall(-0.012), xformBall(0.012)])!;
}

function xformBall(x: number): THREE.BufferGeometry {
  const g = G.ball(0.0158, 6, 5);
  g.translate(x, 0, 0);
  g.deleteAttribute('uv');
  return g;
}

/**
 * Kacang rebus for a table: a rattan basket heaped over the rim with boiled peanuts. `r` is the
 * basket's radius in metres; it stands on its own origin.
 */
export function buildPeanutBasket(r: number): THREE.Group {
  const k = new Kit();
  const h = 0.066;
  k.add('toy', G.vessel([[0, 0], [r - 0.035, 0], [r - 0.012, 0.02], [r - 0.002, 0.05], [r, h]], 0.008, 24), PAL.bambooDark);
  // The weave: ribs up the side and two bands round it, a shade darker, and a thick rim.
  const ribs = 16;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    k.add('toy', G.between(v3(c * (r - 0.03), 0.006, sn * (r - 0.03)), v3(c * (r + 0.002), h - 0.004, sn * (r + 0.002)), 0.003, 5), PAL.woodMid);
  }
  for (const [y, rr] of [[0.022, r - 0.01], [0.045, r - 0.003]]) k.add('toy', G.torus(rr, 0.0035, Math.PI * 2, 4, 24), PAL.woodMid, { y, rx: Math.PI / 2 });
  k.add('toy', G.torus(r, 0.008, Math.PI * 2, 6, 24), PAL.woodDark, { y: h, rx: Math.PI / 2 });
  // The heap: pods spiral out from a peak above the middle and settle toward the rim.
  const rand = seeded(11);
  const n = Math.round(150 * r * r * 10);
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996;
    const d = t * (r - 0.028);
    const y = h - 0.012 + (1 - t * t) * 0.036 + rand() * 0.006;
    k.add('toy', podGeometry(), POD[i % 2], { x: Math.cos(a) * d, y, z: Math.sin(a) * d, ry: rand() * Math.PI, rz: (rand() - 0.5) * 0.6 });
  }
  return k.build();
}

/** How many shells a table's dish holds when full. */
export const SHELLS = 12;

/**
 * A little enamel saucer for the empty shells, and the shells piling up on it: split half pods,
 * open side up or tipped over, every which way. The pile is one mesh; `show(n)` draws its first
 * `n` shells, so it grows as guests eat. The saucer stands on its own origin and never changes,
 * so it can go in a static batch while the pile stays out.
 */
export function buildShellDish(): { saucer: THREE.Group; pile: THREE.Mesh; show(n: number): void } {
  const saucer = new Kit();
  saucer.addPainted('gloss', plateGeometry(0.42));
  const k = new Kit();
  const rand = seeded(5);
  const floor = 0.008;
  for (let i = 0; i < SHELLS; i++) {
    const shell = G.vessel([[0, 0], [0.011, 0.002], [0.0158, 0.011]], 0.0022, 10);
    const a = i * 2.39996;
    const d = Math.sqrt((i + 0.5) / SHELLS) * 0.034;
    const tipped = rand() < 0.4;
    k.add('toy', shell, SHELL[i % 2], { x: Math.cos(a) * d, y: floor + (i > 6 ? 0.007 : 0), z: Math.sin(a) * d, sx: 1.7, rx: tipped ? 1.2 : (rand() - 0.5) * 0.4, ry: rand() * Math.PI });
  }
  const pile = k.build().children[0] as THREE.Mesh;
  const per = pile.geometry.index!.count / SHELLS;
  pile.geometry.setDrawRange(0, 0);
  return { saucer: saucer.build(), pile, show: (n) => pile.geometry.setDrawRange(0, Math.min(SHELLS, n) * per) };
}

// ---------------------------------------------------------------------------
// On the cart: the fan, the bell and the trays
// ---------------------------------------------------------------------------

/** A retro mint fan, so it stands apart from the cart's wood and the steel kettles. */
const FAN = PAL.sage;
const FAN_DEEP = PAL.sageDark;
/** The fan's cage, from the hub to the outer ring. */
const CAGE_R = 0.165;
/** The fan is modelled at desk size and shown 1.3 times bigger, to read from across the room. */
const FAN_SCALE = 1.3;

/**
 * A desk fan (kipas angin meja), the kind every warung has blowing on the charcoal: a sage base
 * with a row of piano keys, a short neck, and a head with a steel cage and ribbons tied to the
 * grille. The head faces +Z, tipped down a little, and sways from side to side. `update(dt, hard)`
 * spins the blades, hard while anything is cooking, and the ribbons stream out the faster it goes.
 */
export function buildDeskFan(): { object: THREE.Group; update(dt: number, now: number, hard: boolean): void } {
  const k = new Kit();
  k.add('satin', G.box(0.2, 0.05, 0.17, 0.022), FAN, { y: 0.025 });
  k.add('satin', G.box(0.17, 0.012, 0.14, 0.006), FAN_DEEP, { y: 0.054 });
  // The speed keys along the front, the second one down.
  for (let i = 0; i < 4; i++) {
    const down = i === 1;
    k.add('gloss', G.box(0.03, 0.016, 0.034, 0.005), down ? PAL.coral : PAL.porcelain, { x: -0.051 + i * 0.034, y: down ? 0.052 : 0.06, z: 0.06 });
  }
  k.add('satin', G.cyl(0.022, 0.03, 0.03, 16), FAN_DEEP, { y: 0.07, z: -0.035 });
  k.add('satin', G.cyl(0.018, 0.018, 0.16, 12), PAL.porcelain, { y: 0.165, z: -0.035 });
  k.add('satin', G.cyl(0.024, 0.024, 0.026, 14), FAN_DEEP, { y: 0.255, z: -0.035 });

  // The head pivots on top of the neck: a yoke under the motor, the cage in front of both.
  const h = new Kit();
  h.add('satin', G.cyl(0.024, 0.024, 0.06, 12), FAN_DEEP, { y: 0.03, z: -0.1 });
  h.add('satin', G.capsule(0.058, 0.05, 16), FAN, { y: 0.1, z: -0.07, rx: Math.PI / 2 });
  h.add('satin', G.cyl(0.03, 0.03, 0.012, 16), FAN_DEEP, { y: 0.1, z: -0.135, rx: Math.PI / 2 });
  const hub = 0.1;
  for (const z of [-0.022, 0.036]) h.add('metal', G.torus(CAGE_R, 0.0055, Math.PI * 2, 5, 36), PAL.steel, { y: hub, z });
  for (const r of [0.062, 0.115]) h.add('metal', G.torus(r, 0.0035, Math.PI * 2, 4, 28), PAL.steel, { y: hub, z: 0.042 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const c = Math.cos(a) * CAGE_R;
    const s = Math.sin(a) * CAGE_R;
    h.add('metal', G.between(v3(c, hub + s, -0.022), v3(c, hub + s, 0.036), 0.003, 4), PAL.steel);
    h.add('metal', G.between(v3(c * 0.2, hub + s * 0.2, 0.046), v3(c, hub + s, 0.036), 0.0024, 4), PAL.steel);
    if (i % 2 === 0) h.add('metal', G.between(v3(c * 0.3, hub + s * 0.3, -0.05), v3(c, hub + s, -0.022), 0.0022, 4), PAL.steel);
  }
  h.add('gloss', G.cyl(0.034, 0.034, 0.012, 16), PAL.coral, { y: hub, z: 0.05, rx: Math.PI / 2 });
  h.add('gloss', G.cyl(0.016, 0.016, 0.014, 16), PAL.butter, { y: hub, z: 0.052, rx: Math.PI / 2 });

  // Three wide blades round a hub, each pitched into the wind.
  const b = new Kit();
  b.add('gloss', G.ball(0.026, 16, 12), PAL.periwinkle, { sz: 0.7 });
  for (let i = 0; i < 3; i++) {
    const blade = G.ball(1, 18, 12);
    blade.scale(0.06, 0.085, 0.007).rotateY(0.38).translate(0, 0.072, 0).rotateZ((i / 3) * Math.PI * 2);
    b.add('gloss', blade, PAL.periwinkle);
  }
  const blades = b.build();
  blades.position.set(0, hub, 0.006);

  // Ribbons tied round the grille, flat to the wind, streaming forward.
  const ribbons: THREE.Object3D[] = [];
  const colors = [PAL.coral, PAL.butter, PAL.coral, PAL.butter];
  const tie = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i / 4) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * CAGE_R, hub + Math.sin(a) * CAGE_R, 0.036);
    pivot.rotation.z = a - Math.PI / 2;
    const r = new Kit();
    r.add('cloth', G.box(0.026, 0.003, 0.17, 0.001), colors[i], { z: 0.085 });
    r.add('cloth', G.box(0.03, 0.008, 0.012, 0.003), colors[i], {});
    const strip = r.build();
    pivot.add(strip);
    tie.add(pivot);
    ribbons.push(strip);
  }

  const face = new THREE.Group();
  face.add(h.build(), blades, tie);
  face.position.z = 0.1;
  const head = new THREE.Group();
  head.add(face);
  head.position.set(0, 0.268, -0.035);
  const object = new THREE.Group();
  object.add(k.build(), head);
  object.scale.setScalar(FAN_SCALE);
  let speed = 9;
  return {
    object,
    update(dt, now, hard) {
      speed += ((hard ? 30 : 9) - speed) * Math.min(1, dt * 1.5);
      const t = now / 1000;
      blades.rotation.z = (blades.rotation.z - dt * speed) % (Math.PI * 2);
      // It sways slowly from side to side, tipped down at what it's blowing on.
      head.rotation.set(0.22, Math.sin(t * 0.7) * 0.32, 0, 'YXZ');
      const wind = Math.min(1, speed / 30);
      ribbons.forEach((s, i) => {
        s.rotation.x = -0.25 - (1 - wind) * 0.35 + Math.sin(t * (8 + wind * 10) + i * 1.9) * (0.1 + wind * 0.16);
        s.scale.z = 0.7 + wind * 0.3;
      });
    },
  };
}

/** Brass, a shade warmer than honey, so the bell reads as metal and not as wood. */
const BRASS = '#e7b65a';

/**
 * A brass service bell on a turned wooden base, like the perk's icon, sized up so it reads from
 * across the room. `ring()` presses the knob and sets the dome shivering; `update(dt)` plays it
 * out.
 */
export function buildDeskBell(): { object: THREE.Group; ring(): void; update(dt: number): void } {
  const k = new Kit();
  k.add('toy', G.cyl(0.104, 0.11, 0.03, 28), PAL.woodDark, { y: 0.015 });
  k.add('toy', G.cyl(0.094, 0.102, 0.014, 28), PAL.woodMid, { y: 0.037 });
  const base = 0.044;
  const d = new Kit();
  d.add('metal', G.lathe([[0.088, 0], [0.087, 0.015], [0.08, 0.042], [0.062, 0.064], [0.034, 0.078], [0.001, 0.082]], 28), BRASS);
  d.add('metal', G.torus(0.087, 0.0055, Math.PI * 2, 6, 32), PAL.honey, { y: 0.003, rx: Math.PI / 2 });
  const dome = d.build();
  dome.position.y = base;
  const n = new Kit();
  n.add('metal', G.cyl(0.0075, 0.0075, 0.03, 8), PAL.steel, { y: 0.015 });
  n.add('metal', G.ball(0.021, 16, 12), BRASS, { y: 0.036, sy: 0.72 });
  const knob = n.build();
  knob.position.y = base + 0.077;
  const object = new THREE.Group();
  object.add(k.build(), dome, knob);
  let t = 1;
  return {
    object,
    ring() {
      t = 0;
    },
    update(dt) {
      if (t >= 1) return;
      t = Math.min(1, t + dt / 0.7);
      const shiver = Math.sin(t * Math.PI * 9) * (1 - t) ** 2;
      dome.scale.set(1 + shiver * 0.07, 1 - shiver * 0.09, 1 + shiver * 0.07);
      dome.rotation.z = shiver * 0.1;
      knob.position.y = base + 0.077 - Math.max(0, 1 - t * 6) * 0.014 + shiver * 0.005;
    },
  };
}

/**
 * A round woven bamboo tray (nampan) with a honey rim, face up on its origin: pale weave, rings
 * and spokes a shade darker. `r` is its radius; the carrying surface is 0.016 up.
 */
export function buildWovenTray(r: number): THREE.Group {
  const k = new Kit();
  k.add('toy', G.cyl(r - 0.008, r - 0.02, 0.012, 32), PAL.bamboo, { y: 0.006 });
  for (let i = 1; i <= 4; i++) k.add('toy', G.torus((r - 0.014) * (i / 5), 0.0028, Math.PI * 2, 4, 28), PAL.bambooDark, { y: 0.0125, rx: Math.PI / 2 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.add('toy', G.box(r - 0.03, 0.0025, 0.006), PAL.bambooDark, { x: (Math.cos(a) * r) / 2, y: 0.0125, z: (Math.sin(a) * r) / 2, ry: -a });
  }
  k.add('toy', G.torus(r - 0.008, 0.013, Math.PI * 2, 6, 36), PAL.honeyDeep, { y: 0.016, rx: Math.PI / 2 });
  return k.build();
}

// ---------------------------------------------------------------------------
// The line's stools
// ---------------------------------------------------------------------------

/** Top of a stool's seat, in metres: lower than a bench, so the line sits lower than the diners. */
export const STOOL_TOP = 0.36;
/** The seat's red, the red of the perk's icon softened to the palette, and its darker edge. */
const STOOL_RED = '#e2695d';
const STOOL_EDGE = '#bf5249';

/**
 * A warung stool, as on the Queue Stools icon: a round seat painted red, its edge a shade darker,
 * on four splayed wooden legs braced by a rung between each pair. The rungs on two sides sit a
 * little higher than on the other two, as they do where they're jointed into the same leg.
 */
export function buildStool(): THREE.Group {
  const k = new Kit();
  const top = STOOL_TOP;
  const r = 0.2;
  const t = 0.044;
  const lip = 0.015;
  // The seat: a flat face with a rolled edge, over a band that tapers in underneath.
  k.add('satin', G.cyl(r - lip, r - lip, 0.004, 32), STOOL_RED, { y: top - 0.002 });
  k.add('satin', G.torus(r - lip, lip, Math.PI * 2, 6, 32), STOOL_RED, { y: top - lip, rx: Math.PI / 2 });
  k.add('satin', G.cyl(r, r - 0.013, t - lip, 32), STOOL_EDGE, { y: top - lip - (t - lip) / 2 });
  // Legs on the diagonals, splayed out from under the seat.
  const under = top - t;
  const legAt = (a: number, y: number) => {
    const d = 0.13 + (0.06 * (under - y)) / under;
    return v3(Math.cos(a) * d, y, Math.sin(a) * d);
  };
  const legs = [0, 1, 2, 3].map((i) => Math.PI / 4 + (i * Math.PI) / 2);
  for (const a of legs) k.add('toy', G.between(legAt(a, under + 0.005), legAt(a, 0.007), 0.021, 8), PAL.woodDark);
  legs.forEach((a, i) => {
    const y = i % 2 ? 0.12 : 0.15;
    k.add('toy', G.between(legAt(a, y), legAt(legs[(i + 1) % 4], y), 0.012, 6), PAL.woodDark);
  });
  return k.build();
}

// ---------------------------------------------------------------------------
// The tip box
// ---------------------------------------------------------------------------

/** The top of the tip box's lid above the deck, in metres: under the guests' heads as they pass. */
export const TIP_LID = 0.55;

export interface TipBox {
  object: THREE.Group;
  /** The coin slot in the lid, in the box's own space. */
  slot: THREE.Vector3;
  /** How full of coins the box looks, 0 to 1. */
  fill(k: number): void;
  /** A coin dropped in: the box gives a little jump and the rooster rocks. */
  clink(): void;
  update(dt: number): void;
}

/**
 * The Tip Box: a wooden money box painted sage, with a glass front and a padlock, on a low crate,
 * so the coins guests drop in pile up where everyone can see them. A coin stands in the slot in
 * its lid. `rooster` (tier II) sets a clay celengan ayam on the lid beside the slot. The front
 * faces +Z.
 */
export function buildTipBox(rooster: boolean): TipBox {
  const object = new THREE.Group();
  // The crate it stands on: slats over a dark inside, posts at the corners.
  const crate = new Kit();
  const top = 0.12;
  const cw = 0.48;
  const cd = 0.24;
  crate.add('matte', G.box(cw - 0.02, top, cd - 0.02), PAL.woodDark, { y: top / 2 });
  for (const y of [0.03, 0.088]) {
    for (const s of [-1, 1]) {
      crate.add('toy', G.box(cw - 0.03, 0.042, 0.014, 0.005), PAL.wood, { y, z: s * (cd / 2 - 0.007) });
      crate.add('toy', G.box(0.014, 0.042, cd - 0.03, 0.005), PAL.wood, { x: s * (cw / 2 - 0.007), y });
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) crate.add('toy', G.box(0.03, top, 0.03, 0.006), PAL.woodMid, { x: sx * (cw / 2 - 0.015), y: top / 2, z: sz * (cd / 2 - 0.015) });
  }
  object.add(crate.build());

  // The box jumps on its own when a coin goes in, so it sits apart from the crate.
  const body = new THREE.Group();
  body.position.y = top;
  object.add(body);
  const W = 0.46;
  const H = TIP_LID - top - 0.034;
  const D = 0.22;
  const t = 0.02;
  const paint = PAL.sage;
  const box = new Kit();
  box.add('toy', G.box(W, H, t), paint, { y: H / 2, z: -D / 2 + t / 2 });
  for (const s of [-1, 1]) box.add('toy', G.box(t, H, D), paint, { x: s * (W / 2 - t / 2), y: H / 2 });
  box.add('toy', G.box(W, t, D), paint, { y: t / 2 });
  // Bare wood inside, dark enough for the coins to show against it.
  box.add('matte', G.box(W - 2 * t, H - 2 * t, 0.004), PAL.woodDeep, { y: H / 2, z: -D / 2 + t + 0.002 });
  // A thin frame round the glass, so most of the front shows the coins, and wooden corners.
  const bar = { top: 0.05, bottom: 0.03, side: 0.035 };
  box.add('toy', G.box(W, bar.top, t), paint, { y: H - bar.top / 2, z: D / 2 - t / 2 });
  box.add('toy', G.box(W, bar.bottom, t), paint, { y: bar.bottom / 2, z: D / 2 - t / 2 });
  for (const s of [-1, 1]) {
    box.add('toy', G.box(bar.side, H, t), paint, { x: s * (W / 2 - bar.side / 2), y: H / 2, z: D / 2 - t / 2 });
    for (const z of [-1, 1]) box.add('toy', G.box(0.026, H + 0.004, 0.026, 0.006), PAL.woodDark, { x: s * (W / 2 - 0.005), y: H / 2, z: z * (D / 2 - 0.005) });
  }
  box.add('toy', G.box(W + 0.02, 0.034, D + 0.02, 0.01), PAL.woodMid, { y: H + 0.017 });
  // A padlock on a hasp at the front of the lid: this box is for money.
  // Steel, not brass, so it stands out against the coins behind the glass.
  box.add('metal', G.box(0.03, 0.05, 0.004, 0.002), PAL.woodDark, { y: H - 0.012, z: D / 2 + 0.004 });
  box.add('metal', G.torus(0.016, 0.0048, Math.PI, 8, 16), PAL.alu, { y: H - 0.04, z: D / 2 + 0.014 });
  box.add('gloss', G.box(0.056, 0.05, 0.02, 0.009), PAL.alu, { y: H - 0.065, z: D / 2 + 0.014 });
  box.add('matte', G.ball(0.0065, 10, 8), PAL.inkDeep, { y: H - 0.058, z: D / 2 + 0.024, sz: 0.4 });
  box.add('matte', G.box(0.0045, 0.014, 0.002), PAL.inkDeep, { y: H - 0.068, z: D / 2 + 0.024 });
  // The slot, a brass plate with a coin standing half in it, on the lid's right.
  const slot = v3(0.1, TIP_LID, 0);
  box.add('metal', G.box(0.15, 0.006, 0.05, 0.002), PAL.honeyDeep, { x: slot.x, y: H + 0.037, z: slot.z });
  box.add('matte', G.box(0.116, 0.004, 0.014), PAL.inkDeep, { x: slot.x, y: H + 0.039, z: slot.z });
  box.add('glow', G.cyl(0.05, 0.05, 0.01, 20), PAL.honey, { x: slot.x, y: H + 0.04, z: slot.z, rx: Math.PI / 2 }, 0.9);
  box.add('metal', G.torus(0.05, 0.005, Math.PI * 2, 6, 20), PAL.honeyDeep, { x: slot.x, y: H + 0.04, z: slot.z });
  // The glass is clear enough to leave out: two streaks of light on it say it's there.
  box.add('glow', G.box(0.016, 0.2, 0.002), '#ffffff', { x: -0.14, y: H * 0.5, z: D / 2 - 0.006, rz: -0.35 }, 0.55);
  box.add('glow', G.box(0.008, 0.12, 0.002), '#ffffff', { x: -0.105, y: H * 0.55, z: D / 2 - 0.006, rz: -0.35 }, 0.45);
  // A coin painted on the side that faces the room.
  box.add('toy', G.cyl(0.075, 0.075, 0.004, 20), PAL.honeyDeep, { x: W / 2 + 0.002, y: H * 0.5, rz: Math.PI / 2 });
  box.add('toy', G.cyl(0.062, 0.062, 0.004, 20), PAL.honey, { x: W / 2 + 0.004, y: H * 0.5, rz: Math.PI / 2 });
  box.add('toy', G.box(0.004, 0.028, 0.028, 0.004), PAL.honeyDeep, { x: W / 2 + 0.006, y: H * 0.5 });
  body.add(box.build());

  // Coins heap up inside a layer at a time, each a scatter of tilted coins, the first one already
  // above the frame's bottom bar.
  const layers: THREE.Object3D[] = [];
  const rnd = seeded(23);
  for (let l = 0; l < 7; l++) {
    const k = new Kit();
    for (let i = 0; i < 18; i++) {
      const x = (rnd() - 0.5) * (W - 2 * t - 0.06);
      const z = (rnd() - 0.5) * (D - 2 * t - 0.06);
      const y = bar.bottom + 0.012 + l * 0.04 + rnd() * 0.012;
      // Lit by the lamps above whichever way they lie, so the heap shines through the night.
      const turn = { x, y, z, rx: (rnd() - 0.5) * 1.2, rz: (rnd() - 0.5) * 1.2 };
      if (i % 3) k.add('glow', G.cyl(0.032, 0.032, 0.008, 12), PAL.honey, turn, 0.82);
      else k.add('gloss', G.cyl(0.032, 0.032, 0.008, 12), PAL.honeyDeep, turn);
    }
    // The bottom of the heap, so no gap shows under the first coins.
    if (l === 0) k.add('satin', G.box(W - 2 * t, bar.bottom, D - 2 * t), PAL.honeyDeep, { y: t + (bar.bottom - t) / 2 + 0.004 });
    const layer = k.build();
    layer.visible = false;
    layers.push(layer);
    body.add(layer);
  }

  let bird: THREE.Group | null = null;
  if (rooster) {
    bird = buildRoosterBank();
    bird.scale.setScalar(1.25);
    bird.position.set(-0.12, H + 0.034, 0.05);
    // Side on to the room, beak toward the diners walking out, so its comb, beak and tail all show.
    bird.rotation.y = Math.PI / 2 - 0.3;
    body.add(bird);
  }

  let jump = 1;
  return {
    object,
    slot,
    fill(k) {
      const n = k > 0 ? Math.max(2, Math.round(Math.min(1, k) * layers.length)) : 0;
      layers.forEach((layer, i) => (layer.visible = i < n));
    },
    clink() {
      jump = 0;
    },
    update(dt) {
      if (jump >= 1) return;
      jump = Math.min(1, jump + dt / 0.4);
      const k = Math.sin(jump * Math.PI * 3) * (1 - jump);
      body.scale.set(1 - k * 0.03, 1 + k * 0.06, 1 - k * 0.03);
      if (bird) bird.rotation.z = k * 0.3;
    },
  };
}

/**
 * A clay rooster money box (celengan ayam), about 25 cm tall and painted like the ones sold at
 * every pasar: apricot clay, a tall coral comb, flowers on its wings, a tail of painted feathers
 * curling up behind, and a slot in its back.
 */
export function buildRoosterBank(): THREE.Group {
  const k = new Kit();
  const clay = PAL.apricot;
  k.add('toy', G.cyl(0.046, 0.052, 0.02, 20), PAL.terracottaDark, { y: 0.01 });
  k.add('toy', G.ball(1, 24, 16), clay, { y: 0.08, z: -0.008, sx: 0.064, sy: 0.06, sz: 0.085 });
  k.add('toy', G.ball(0.05, 20, 14), clay, { y: 0.112, z: 0.04 });
  const head = v3(0, 0.168, 0.062);
  k.add('toy', G.ball(0.043, 20, 14), clay, { x: head.x, y: head.y, z: head.z });
  k.add('toy', G.cone(0.015, 0.036, 12), PAL.honeyDeep, { y: 0.162, z: 0.118, rx: Math.PI / 2 });
  for (const [z, y, r] of [[0.08, 0.214, 0.017], [0.06, 0.226, 0.021], [0.039, 0.218, 0.018]]) k.add('toy', G.ball(r, 12, 10), PAL.coral, { y, z, sx: 0.65, sy: 1.25 });
  k.add('toy', G.ball(1, 12, 10), PAL.coral, { y: 0.137, z: 0.103, sx: 0.011, sy: 0.019, sz: 0.011 });
  propEyes(k, head, 0.043, 0.24, 0.6, 0.16);
  // Wings with a row of painted flowers.
  for (const s of [-1, 1]) {
    k.add('toy', G.ball(1, 16, 12), PAL.butter, { x: s * 0.06, y: 0.084, z: -0.01, sx: 0.013, sy: 0.036, sz: 0.055 });
    [PAL.rose, PAL.sage, PAL.rose].forEach((c, i) => k.add('toy', G.ball(0.009, 8, 6), c, { x: s * 0.072, y: 0.088 - i * 0.006, z: 0.022 - i * 0.024, sx: 0.4 }));
  }
  // Tail feathers fanned out, curving up and back from the rump.
  [PAL.sage, PAL.butter, PAL.rose, PAL.coralDark].forEach((c, i) => {
    const fan = (i - 1.5) * 0.3;
    const lean = 0.85 - Math.abs(i - 1.5) * 0.12;
    const axis = v3(Math.sin(fan) * Math.sin(lean), Math.cos(lean), -Math.cos(fan) * Math.sin(lean));
    const base = v3(0, 0.11, -0.072);
    const tip = base.clone().addScaledVector(axis, 0.1);
    k.add('toy', G.between(base, tip, 0.013, 10), c);
    k.add('toy', G.ball(0.013, 10, 8), c, { x: tip.x, y: tip.y, z: tip.z });
  });
  k.add('matte', G.box(0.034, 0.004, 0.008), PAL.inkDeep, { y: 0.14, z: -0.018 });
  return k.build();
}

// ---------------------------------------------------------------------------
// The radio corner
// ---------------------------------------------------------------------------

export interface RadioCorner {
  object: THREE.Group;
  /** Where music notes rise from, in the corner's own space: the radio, then the speaker if any. */
  notesFrom: THREE.Vector3[];
  update(now: number): void;
}

/** The cabinet's top, where the doily and the radio sit. */
const CABINET_TOP = 0.45;
/** The old songs on the radio go at 96 beats a minute. */
const BEAT_HZ = 1.6;

/**
 * Old Radio: a corner of somebody's front room set out on the deck. A low cabinet on splayed
 * legs with a lace doily on top, and on it a big valve radio in rose bakelite, its dial lit amber
 * and its aerial pulled out. `speaker` (tier II) stands a tall wooden speaker on the floor to its
 * right, wired to it, with a doily of its own. The radio bobs to the beat, the aerial nods and
 * the speaker's cones push in and out. Faces +Z, with the speaker `SPEAKER_OFF` along +X.
 */
export function buildRadioCorner(speaker: boolean): RadioCorner {
  const object = new THREE.Group();
  const k = new Kit();
  // The cabinet: two doors with brass knobs over short splayed legs.
  const cw = 0.64;
  const cd = 0.36;
  const legH = 0.09;
  const top = CABINET_TOP;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.add('toy', G.between(v3(sx * (cw / 2 - 0.06), legH + 0.01, sz * (cd / 2 - 0.06)), v3(sx * (cw / 2 - 0.035), 0, sz * (cd / 2 - 0.035)), 0.017, 8), PAL.woodDark);
    }
  }
  k.add('toy', G.box(cw, top - legH - 0.03, cd, 0.02), PAL.woodMid, { y: (top + legH - 0.03) / 2 });
  k.add('toy', G.box(cw + 0.03, 0.03, cd + 0.03, 0.01), PAL.woodDark, { y: top - 0.015 });
  const doorH = top - legH - 0.1;
  for (const s of [-1, 1]) {
    k.add('toy', G.box(cw / 2 - 0.045, doorH, 0.012, 0.012), PAL.woodLight, { x: s * (cw / 4 - 0.006), y: legH + 0.035 + doorH / 2, z: cd / 2 + 0.004 });
    k.add('metal', G.ball(0.017, 12, 10), PAL.honeyDeep, { x: s * 0.034, y: legH + 0.05 + doorH / 2, z: cd / 2 + 0.016 });
  }
  // The doily: a white lace oval with a scalloped edge, and its point hanging over the front.
  lace(k, 0.3, 0.165, top + 0.002);
  const point = new THREE.CylinderGeometry(0.075, 0.075, 0.004, 24, 1, false, Math.PI / 2, Math.PI);
  k.add('cloth', point, PAL.porcelain, { y: top - 0.003, z: cd / 2 + 0.017, rx: Math.PI / 2 });
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    k.add('cloth', G.ball(0.014, 8, 6), PAL.porcelain, { x: Math.cos(a) * 0.075, y: top - 0.003 - Math.sin(a) * 0.075, z: cd / 2 + 0.017, sz: 0.3 });
  }

  // The radio, on its own so it can bob: a rounded rose case with a cream face, the speaker cloth
  // behind brass bars on the left and the lit dial over two knobs on the right.
  const rw = 0.56;
  const rh = 0.34;
  const rd = 0.24;
  const r = new Kit();
  for (const s of [-1, 1]) r.add('toy', G.box(0.08, 0.026, 0.16, 0.01), PAL.woodDeep, { x: s * 0.19, y: 0.013 });
  const y0 = 0.024;
  const mid = y0 + rh / 2;
  r.add('gloss', G.box(rw, rh, rd, 0.075), PAL.rose, { y: mid });
  r.add('satin', G.box(rw - 0.07, rh - 0.08, 0.014, 0.03), PAL.cream, { y: mid, z: rd / 2 - 0.002 });
  r.add('cloth', G.box(0.25, 0.2, 0.01, 0.022), PAL.lilac, { x: -0.1, y: mid, z: rd / 2 + 0.006 });
  for (const dy of [-0.06, -0.02, 0.02, 0.06]) r.add('metal', G.box(0.245, 0.009, 0.008, 0.003), PAL.honeyDeep, { x: -0.1, y: mid + dy, z: rd / 2 + 0.013 });
  r.add('satin', G.box(0.17, 0.085, 0.008, 0.016), PAL.woodDeep, { x: 0.13, y: mid + 0.045, z: rd / 2 + 0.005 });
  for (let i = 0; i < 7; i++) r.add('matte', G.box(0.003, i % 2 ? 0.012 : 0.02, 0.002), PAL.inkDeep, { x: 0.075 + i * 0.019, y: mid + 0.055, z: rd / 2 + 0.013 });
  r.add('gloss', G.box(0.005, 0.058, 0.003), PAL.coralDark, { x: 0.115, y: mid + 0.045, z: rd / 2 + 0.015 });
  for (const kx of [0.085, 0.175]) {
    r.add('toy', G.cyl(0.028, 0.031, 0.026, 20), PAL.woodDeep, { x: kx, y: mid - 0.06, z: rd / 2 + 0.013, rx: Math.PI / 2 });
    r.add('gloss', G.cyl(0.016, 0.016, 0.006, 16), PAL.cream, { x: kx, y: mid - 0.06, z: rd / 2 + 0.028, rx: Math.PI / 2 });
  }
  const dial = new Kit();
  dial.add('glow', G.box(0.155, 0.07, 0.004, 0.012), '#ffdc9c', { x: 0.13, y: mid + 0.045, z: rd / 2 + 0.01 }, 1.2);
  const lamp = dial.build();
  const glow = lamp.children[0] as THREE.Mesh;
  const glowMat = (glow.material as THREE.MeshBasicMaterial).clone();
  glow.material = glowMat;
  // The aerial, pulled out at a slant from the back corner, nodding on a pivot at its foot.
  const a = new Kit();
  const rod = [v3(0, 0, 0), v3(-0.05, 0.13, -0.04), v3(-0.1, 0.26, -0.08), v3(-0.14, 0.36, -0.11)];
  [0.0065, 0.005, 0.0036].forEach((rr, i) => a.add('metal', G.between(rod[i], rod[i + 1], rr, 6), PAL.alu));
  a.add('metal', G.ball(0.011, 10, 8), PAL.alu, { x: rod[3].x, y: rod[3].y, z: rod[3].z });
  a.add('metal', G.cyl(0.014, 0.014, 0.02, 10), PAL.alu, {});
  const aerial = a.build();
  aerial.position.set(0.21, y0 + rh - 0.005, -0.06);
  const radio = new THREE.Group();
  radio.add(r.build(), lamp, aerial);
  radio.position.y = top + 0.004;
  object.add(k.build(), radio);
  const notesFrom = [v3(-0.12, top + rh + 0.12, 0.04)];

  const cones: THREE.Object3D[] = [];
  if (speaker) {
    // A tall wooden speaker box on the floor, its cones behind lilac cloth, a doily on top.
    const s = new Kit();
    const x = SPEAKER_OFF / 100;
    const sw = 0.34;
    const sh = 0.74;
    const sd = 0.3;
    s.add('toy', G.box(sw, sh, sd, 0.025), PAL.woodMid, { x, y: sh / 2 });
    s.add('cloth', G.box(sw - 0.05, sh - 0.07, 0.01, 0.02), PAL.lilac, { x, y: sh / 2 + 0.005, z: sd / 2 + 0.002 });
    s.add('toy', G.box(sw + 0.012, 0.03, sd + 0.012, 0.01), PAL.woodDark, { x, y: 0.015 });
    lace(s, 0.13, 0.11, sh + 0.002, x);
    // The cable from the back of the radio, drooping down to the speaker.
    const cable = new THREE.CatmullRomCurve3([v3(0.27, top + 0.1, -0.06), v3(0.35, top - 0.12, -0.08), v3(0.4, sh - 0.2, -0.07), v3(x - sw / 2 + 0.01, sh - 0.12, -0.05)]);
    s.add('satin', new THREE.TubeGeometry(cable, 20, 0.006, 5), PAL.ink);
    object.add(s.build());
    for (const [cy, cr] of [[0.25, 0.105], [0.55, 0.05]] as const) {
      const c = new Kit();
      c.add('toy', G.torus(cr, cr * 0.16, Math.PI * 2, 6, 24), PAL.charcoal, {});
      c.add('toy', G.cone(cr * 0.9, cr * 0.45, 20), PAL.soot, { z: -cr * 0.18, rx: -Math.PI / 2 });
      c.add('metal', G.ball(cr * 0.3, 14, 10), PAL.honeyDeep, { z: cr * 0.05, sz: 0.5 });
      const cone = c.build();
      cone.position.set(x, cy, sd / 2 + 0.012);
      object.add(cone);
      cones.push(cone);
    }
    notesFrom.push(v3(x, sh + 0.12, 0.02));
  }

  return {
    object,
    notesFrom,
    update(now) {
      const t = now / 1000;
      // A sharp pulse on each beat, easing off before the next.
      const beat = Math.pow(0.5 + 0.5 * Math.cos(t * BEAT_HZ * Math.PI * 2), 4);
      radio.scale.set(1 - beat * 0.012, 1 + beat * 0.03, 1 - beat * 0.012);
      aerial.rotation.z = Math.sin(t * BEAT_HZ * Math.PI) * 0.06;
      glowMat.color.setScalar(0.88 + beat * 0.2);
      for (const c of cones) c.scale.set(1 + beat * 0.06, 1 + beat * 0.06, 1 + beat * 0.5);
    },
  };
}

/** A lace doily on a surface at height `y`: a white oval `rx` by `rz` with a scalloped edge. */
function lace(k: Kit, rx: number, rz: number, y: number, x = 0) {
  k.add('cloth', G.cyl(1, 1, 0.004, 28), PAL.porcelain, { x, y: y + 0.002, sx: rx, sz: rz });
  const n = Math.round((rx + rz) * 60);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.add('cloth', G.ball(0.013, 8, 6), PAL.porcelain, { x: x + Math.cos(a) * rx, y: y + 0.002, z: Math.sin(a) * rz, sy: 0.3 });
  }
}

// ---------------------------------------------------------------------------
// The busker
// ---------------------------------------------------------------------------

/** The busker: a butter shirt and a coral scarf, and a kentrung across the chest. No hat, for the horns. */
export const BUSKER_OUTFIT: OutfitSpec = { top: PAL.butter, legs: '#6f6888', shoes: '#a88a78', extra: 'scarf', trim: PAL.coral };

/**
 * A kentrung, the little four-string guitar Javanese buskers strum: a flat figure-of-eight body
 * with a dark rim, a cream rosette round the sound hole, a slim neck and a headstock with four
 * pegs. Its face looks along +Z and its neck runs along +X from the body's centre.
 */
function kentrung(): THREE.Group {
  const k = new Kit();
  const face = '#ebc38d';
  const rim = PAL.woodDark;
  const d = 0.05;
  const disc = (r: number, x: number, c: string, depth: number, z: number) => k.add('toy', G.cyl(r, r, depth, 24), c, { x, z, rx: Math.PI / 2 });
  // Sides and back in dark wood, the top a little smaller and lighter, so a rim shows round it.
  disc(0.1, 0, rim, d, 0);
  disc(0.078, 0.11, rim, d, 0);
  disc(0.091, 0, face, 0.004, d / 2);
  disc(0.069, 0.11, face, 0.004, d / 2);
  // The sound hole in the upper bout, the rosette round it, both flush with the top.
  disc(0.036, 0.1, PAL.cream, 0.002, d / 2 + 0.002);
  disc(0.027, 0.1, PAL.inkDeep, 0.002, d / 2 + 0.003);
  // A low bridge on the lower bout, where the strings end.
  k.add('toy', G.box(0.012, 0.056, 0.004, 0.002), PAL.woodDeep, { x: -0.045, z: d / 2 + 0.003 });
  // Neck and fretboard, then the headstock with two pegs a side.
  k.add('toy', G.box(0.25, 0.034, 0.026, 0.008), rim, { x: 0.29, z: d / 2 - 0.012 });
  k.add('toy', G.box(0.25, 0.028, 0.005, 0.002), PAL.woodDeep, { x: 0.29, z: d / 2 + 0.003 });
  k.add('toy', G.box(0.08, 0.052, 0.02, 0.009), rim, { x: 0.45, z: d / 2 - 0.012 });
  for (const px of [0.43, 0.47]) for (const s of [-1, 1]) k.add('satin', G.cyl(0.008, 0.008, 0.03, 8), PAL.porcelain, { x: px, y: s * 0.034, z: d / 2 - 0.012 });
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * 0.006;
    k.add('satin', G.between(v3(-0.045, y, d / 2 + 0.006), v3(0.415, y * 0.8, d / 2 + 0.006), 0.0012, 3), PAL.porcelain);
  }
  return k.build();
}

export interface Busker {
  character: Character;
  object: THREE.Group;
  /** Where music notes rise from, in the busker's own space. */
  notesFrom: THREE.Vector3;
  /** A happy guest at the tables: a little hop and a flourish. */
  cheer(): void;
  update(dt: number, now: number): void;
}

/** A character with a guitar across the chest, strumming and swaying: a small kentrung, or a full guitar at a larger `size`. Its root is `y` metres up, and it faces +Z. */
export function buildMusician(character: Character, y = 0, size = 1.15): Busker {
  const guitar = kentrung();
  guitar.scale.setScalar(size);
  guitar.position.set(-0.1, 0.37, 0.25);
  guitar.rotation.set(-0.3, 0, 0.42);
  character.body.add(guitar);
  character.strumming = true;
  character.root.position.y = y;
  const object = new THREE.Group();
  object.add(character.root);
  let hop = 1;
  return {
    character,
    object,
    notesFrom: v3(0.1, y + 1.45, 0.1),
    cheer() {
      hop = 0;
    },
    update(dt, now) {
      character.update(dt, now);
      if (hop < 1) {
        hop = Math.min(1, hop + dt / 0.45);
        character.root.position.y = y + Math.sin(hop * Math.PI) * 0.1;
      }
    },
  };
}

/** The Street Musician, with an open tin for coins at its feet. */
export function buildBusker(species: Species): Busker {
  const busker = buildMusician(new Character({ species, outfit: BUSKER_OUTFIT }));
  const k = new Kit();
  k.addPainted('satin', paintSplit(G.vessel([[0, 0], [0.055, 0], [0.055, 0.075]], 0.004, 20), PAL.alu, PAL.periwinkle, 0.05), { x: 0.3, z: 0.22 });
  for (let i = 0; i < 4; i++) k.add('metal', G.cyl(0.014, 0.014, 0.004, 12), PAL.honey, { x: 0.3 + Math.cos(i * 2) * 0.022, y: 0.012 + i * 0.003, z: 0.22 + Math.sin(i * 2) * 0.022 });
  busker.object.add(k.build());
  return busker;
}

// ---------------------------------------------------------------------------
// The stall cat
// ---------------------------------------------------------------------------

/** The stall cat's coat: ginger, with cream on its muzzle, chest, paws and tail tip. */
const GINGER = '#f4bb86';
const GINGER_DEEP = '#e39a63';
const CAT_CREAM = '#fff4e6';
const CAT_HEAD: HeadSpec = {
  fur: GINGER,
  shape: [1.06, 0.9, 0.95],
  ears: { type: 'pointy', color: GINGER_DEEP, size: 0.95 },
  muzzle: { color: CAT_CREAM, size: [0.13, 0.08, 0.09], el: -0.3 },
  nose: '#ee8a9e',
  whiskers: '#b98f80',
};
/** The cat's head is the cast's, at half a character's size. */
const CAT_HEAD_S = 0.5;
/** The crate under the bed, and the bed's rattan basket, in metres. */
const CAT_CRATE = 0.1;
const BASKET_R = 0.33;
const BASKET_H = 0.15;
/** Top of the cushion in the basket, where the cat lies. */
const CUSHION_TOP = CAT_CRATE + 0.085;

/** Stripes across the back of the cat's body: bands round the X axis on its upper half. */
function paintTabby(g: THREE.BufferGeometry, period: number, above: number): THREE.BufferGeometry {
  const base = new THREE.Color(GINGER);
  const stripe = new THREE.Color(GINGER_DEEP);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const band = Math.cos((pos.getX(i) / period) * Math.PI * 2) > 0.3 && pos.getY(i) > above;
    (band ? stripe : base).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export interface StallCat {
  object: THREE.Group;
  /** Over its head, where the zzz and the hearts rise from, local to `object`. */
  head: THREE.Vector3;
  /** Curled up with its eyes shut: watching no one, and not purring. */
  readonly asleep: boolean;
  /** `look` is a point in the world to wake up and watch, or null to doze off again. */
  update(dt: number, now: number, look: THREE.Vector3 | null): void;
  /** Purr for a moment: eyes shut happily and the coat puffs up. */
  purr(): void;
}

/**
 * The stall cat: a ginger cat curled up in a rattan bed on a low crate, its overstuffed cushion
 * periwinkle so the coat stands out. Asleep it rests its chin on its paws; awake it lifts its head
 * and turns it toward what woke it. Faces +Z.
 */
export function buildStallCat(): StallCat {
  const k = new Kit();
  // A low crate of slats, so the bed has a place of its own, its corners under the basket's rim.
  k.add('toy', G.box(0.48, CAT_CRATE - 0.024, 0.48, 0.012), PAL.woodDark, { y: (CAT_CRATE - 0.024) / 2 });
  for (const z of [-0.16, 0, 0.16]) k.add('toy', G.box(0.5, 0.024, 0.145, 0.008), PAL.wood, { y: CAT_CRATE - 0.012, z });
  // The bed: a low basket, the weave's ribs and bands a shade darker, a thick rolled rim.
  const R = BASKET_R;
  const H = BASKET_H;
  const b0 = CAT_CRATE;
  k.add('toy', G.vessel([[0, 0], [R - 0.06, 0], [R - 0.02, 0.03], [R - 0.004, 0.09], [R, H]], 0.022, 36), PAL.woodMid, { y: b0 });
  const ribs = 30;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    const p = (r: number, y: number) => v3(Math.cos(a) * r, b0 + y, Math.sin(a) * r);
    k.add('toy', G.between(p(R - 0.045, 0.006), p(R - 0.016, 0.032), 0.0055, 5), PAL.woodDark);
    k.add('toy', G.between(p(R - 0.016, 0.032), p(R + 0.001, 0.09), 0.0055, 5), PAL.woodDark);
    k.add('toy', G.between(p(R + 0.001, 0.09), p(R + 0.004, H - 0.012), 0.0055, 5), PAL.woodDark);
  }
  for (const [y, r] of [[0.05, R - 0.011], [0.1, R - 0.0005]]) k.add('toy', G.torus(r, 0.0045, Math.PI * 2, 4, 36), PAL.woodDark, { y: b0 + y, rx: Math.PI / 2 });
  k.add('toy', G.torus(R, 0.02, Math.PI * 2, 8, 40), PAL.woodDark, { y: b0 + H, rx: Math.PI / 2 });
  // The cushion: a flat middle and a fat ring puffing up over the rim, the cat sunk in between.
  k.add('cloth', G.cyl(R - 0.03, R - 0.03, 0.05, 32), PAL.periwinkle, { y: CUSHION_TOP - 0.025 });
  k.add('cloth', G.torus(R - 0.05, 0.045, Math.PI * 2, 12, 40), PAL.periwinkle, { y: b0 + H - 0.004, rx: Math.PI / 2 });
  k.add('cloth', G.torus(R - 0.05, 0.007, Math.PI * 2, 5, 40), PAL.cream, { y: b0 + H + 0.04, rx: Math.PI / 2 });

  // The cat lies with its spine along X, its head at the +X end on its front paws.
  const body = new Kit();
  body.addPainted('fur', paintTabby(xform(G.ball(1, 64, 40), { sx: 0.19, sy: 0.11, sz: 0.145 }), 0.07, 0.035), { x: -0.03, y: 0.09, z: -0.01 });
  body.add('fur', G.ball(0.075, 24, 16), CAT_CREAM, { x: 0.11, y: 0.075, z: 0.065, sz: 0.85 });
  for (const [x, z, ry] of [[0.08, 0.13, 0.25], [0.17, 0.1, 0.5]] as const) body.add('fur', G.capsule(0.03, 0.05, 10), CAT_CREAM, { x, y: 0.028, z, rx: Math.PI / 2, ry });
  // The tail wraps round the front of the body, banded, its cream tip by the paws.
  const tailPts = [v3(-0.2, 0.07, -0.03), v3(-0.19, 0.04, 0.09), v3(-0.09, 0.03, 0.16), v3(0.02, 0.03, 0.175)];
  const tail = taperedTube(tailPts, 0.038, 0.027, 16, 10);
  const tailCol = new Float32Array(tail.attributes.position.count * 3);
  for (let i = 0; i < tail.attributes.position.count; i++) {
    const ring = Math.floor(i / 11);
    new THREE.Color(ring > 13 ? CAT_CREAM : ring % 5 < 2 ? GINGER_DEEP : GINGER).toArray(tailCol, i * 3);
  }
  tail.setAttribute('color', new THREE.BufferAttribute(tailCol, 3));
  body.addPainted('fur', tail);
  body.add('fur', G.ball(0.027, 12, 10), CAT_CREAM, { x: 0.02, y: 0.03, z: 0.175 });
  const bodyMesh = body.build();

  // The head on its own pivot at the neck, with a mark of tabby stripes on the brow.
  const headKit = new Kit();
  const eyes = { open: new Kit(), asleep: new Kit(), happy: new Kit() };
  const surface = petHead(headKit, CAT_HEAD, eyes);
  for (const az of [-0.17, 0, 0.17]) headKit.add('fur', surface.on(xform(G.capsule(0.02, az ? 0.05 : 0.075, 8), { sz: 0.35 }), az, az ? 0.62 : 0.66, -0.004), GINGER_DEEP);
  const [open, asleepEyes, happy] = [eyes.open.build(), eyes.asleep.build(), eyes.happy.build()];
  const head = new THREE.Group();
  head.add(headKit.build(), open, asleepEyes, happy);
  head.scale.setScalar(CAT_HEAD_S);
  head.position.set(0.05, 0.06, 0.04);
  const pivot = new THREE.Group();
  const rest = v3(0.1, 0.1, 0.02);
  pivot.position.copy(rest);
  pivot.add(head);
  const cat = new THREE.Group();
  cat.position.y = CUSHION_TOP;
  cat.add(bodyMesh, pivot);
  const object = new THREE.Group();
  object.add(k.build(), cat);

  const lerp = THREE.MathUtils.lerp;
  const local = new THREE.Vector3();
  let lift = 0;
  let yaw = 0;
  let purring = 0;
  let clock = Math.random() * 10;
  return {
    object,
    head: v3(0.2, CUSHION_TOP + 0.4, 0.08),
    get asleep() {
      return lift < 0.5 && purring <= 0;
    },
    update(dt, _now, look) {
      clock += dt;
      purring = Math.max(0, purring - dt);
      lift += ((look ? 1 : 0) - lift) * Math.min(1, dt * 4);
      // Awake, the head turns toward what woke the cat, as far as a neck goes.
      let aim = 0;
      if (look) {
        cat.worldToLocal(local.copy(look));
        aim = THREE.MathUtils.clamp(Math.atan2(local.x - rest.x, local.z - rest.z), -0.9, 0.9);
      }
      yaw += (aim - yaw) * Math.min(1, dt * 5);
      const glad = Math.min(1, purring * 2);
      const up = Math.max(lift, glad);
      pivot.position.set(rest.x, rest.y - 0.015 + up * 0.065, rest.z);
      pivot.rotation.set(lerp(0.04, -0.06, up), lerp(0, yaw, lift), lerp(0.22, Math.sin(clock * 0.9) * 0.05, lift) - glad * 0.2);
      asleepEyes.visible = lift < 0.5 && purring <= 0;
      open.visible = lift >= 0.5 && purring <= 0;
      happy.visible = purring > 0;
      // Breathing, slow in sleep; a purr shivers through the coat.
      const breathe = Math.sin(clock * (look ? 2.4 : 1.5)) * 0.03;
      const shiver = purring > 0 ? Math.sin(clock * 42) * 0.014 * glad : 0;
      bodyMesh.scale.set(1 + shiver, 1 + breathe + shiver, 1 + shiver);
    },
    purr() {
      purring = 1.6;
    },
  };
}

// ---------------------------------------------------------------------------
// The helper's corner
// ---------------------------------------------------------------------------

/** The helper: a lurik shirt in sage, a towel on the shoulder, a bamboo fan in hand. */
export const HELPER_OUTFIT: OutfitSpec = { top: PAL.sage, motif: { kind: 'lurik', color: '#f1e6d2', period: 0.065 }, legs: '#6a6280', shoes: PAL.charcoal, extra: 'towel', trim: PAL.peach };

export interface HelperCorner {
  object: THREE.Group;
  /** Where the stove's smoke rises from, local to `object`. */
  smokeFrom: THREE.Vector3;
  update(dt: number, now: number, busy: boolean): void;
}

/**
 * Burner II: a helper at a clay anglo on an upturned crate, cooking the dish the cart has no room
 * for. The helper stands on the origin facing +Z with the stove in front, its draught hole toward
 * the camera once the corner is turned by `turn`. They fan slowly to keep the coals alive, and
 * hard while a dish cooks there, when the coals flare.
 */
export function buildHelperCorner(species: Species, turn: number): HelperCorner {
  const k = new Kit();
  const embers = new Kit();
  const z = STOVE_OFF / 100;
  // The crate, upturned, its slats along X.
  const ch = 0.3;
  k.add('toy', G.box(0.44, ch, 0.4, 0.015), PAL.wood, { y: ch / 2, z });
  for (const y of [0.075, 0.165, 0.255]) k.add('toy', G.box(0.455, 0.026, 0.415, 0.008), PAL.woodDark, { y, z });
  // The anglo: a clay pot, narrower at the foot, under the brazier.
  const sh = 0.2;
  const pot = G.lathe([[0.0005, 0], [0.13, 0], [0.15, 0.04], [0.17, sh - 0.02], [0.18, sh]], 32);
  k.addPainted('toy', paintGradient(pot, '#b98476', PAL.terracotta, 0, sh), { y: ch, z });
  const hole = Math.PI / 4 - turn;
  const out = (r: number) => ({ x: Math.sin(hole) * r, z: z + Math.cos(hole) * r, ry: hole });
  k.add('matte', G.box(0.1, 0.075, 0.03, 0.02), PAL.soot, { ...out(0.155), y: ch + 0.07 });
  embers.add('glow', G.box(0.075, 0.05, 0.02, 0.015), PAL.ember, { ...out(0.162), y: ch + 0.07 }, 1.4);
  const smokeFrom = charcoalGrill(k, embers, ch + sh - 0.04, 0, z);
  const emberMesh = embers.build();
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  emberMesh.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = glow;
  });
  const helper = new Character({ species, outfit: HELPER_OUTFIT });
  // A big fan, so its flapping reads from across the stall.
  const fan = bambooFan();
  fan.scale.setScalar(1.5);
  helper.grip(fan);
  helper.fanning = true;
  const object = new THREE.Group();
  object.add(k.build(), emberMesh, helper.root);
  let heat = 0;
  return {
    object,
    smokeFrom,
    update(dt, now, busy) {
      heat += ((busy ? 1 : 0) - heat) * Math.min(1, dt * 3);
      helper.fanRate = 0.3 + heat * 0.7;
      helper.update(dt, now);
      const t = now / 1000;
      glow.color.setScalar(0.62 + heat * 0.34 + 0.1 * Math.sin(t * 2.6) + 0.05 * Math.sin(t * 6.1 + 1));
    },
  };
}
