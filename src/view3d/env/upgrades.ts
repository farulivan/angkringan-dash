import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../../view/art';
import { G, Kit, paintGradient, paintRadial } from '../geom';
import { PAL } from '../materials';
import { glassGeometry } from './props';
import { plateGeometry } from './ware';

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
  k.add('gloss', G.lathe([[0.001, 0], [0.068, 0], [0.074, 0.01], [0.074, 0.045], [0.066, 0.058], [0.03, 0.064], [0.001, 0.064]], 28), PAL.periwinkle, { y: y0 });
  k.add('metal', G.torus(0.071, 0.005, Math.PI * 2, 6, 28), PAL.steel, { y: y0 + 0.052, rx: Math.PI / 2 });
  k.add('metal', G.cyl(0.012, 0.012, 0.028, 10), PAL.honeyDeep, { x: 0.058, y: y0 + 0.074, rz: Math.PI / 2 });
  // The globe, brightest where the flame burns.
  const globe = G.lathe([[0.026, 0], [0.046, 0.022], [0.058, 0.07], [0.05, 0.112], [0.03, 0.132], [0.026, 0.14]], 28);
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
  k.add('gloss', G.lathe([[0.062, 0], [0.058, 0.018], [0.036, 0.04], [0.018, 0.048], [0.001, 0.05]], 28), PAL.periwinkle, { y: capY });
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
  k.add('gloss', G.lathe(TEKO, 36), BLIRIK);
  // Speckles: little cream flecks lying on the belly, scattered but even.
  const rand = seeded(7);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996 + rand() * 0.4;
    const y = 0.022 + rand() * 0.12;
    const r = tekoR(y) + 0.0008;
    const size = 0.006 + rand() * 0.006;
    k.add('gloss', G.cyl(size, size, 0.002, 8), PAL.cream, { x: Math.cos(a) * r, y, z: Math.sin(a) * r, rz: -Math.PI / 2, ry: -a });
  }
  k.add('gloss', G.torus(0.056, 0.006, Math.PI * 2, 8, 32), BLIRIK_RIM, { y: 0.163, rx: Math.PI / 2 });
  k.add('gloss', G.lathe([[0.058, 0], [0.056, 0.01], [0.045, 0.028], [0.022, 0.04], [0.001, 0.043]], 32), BLIRIK, { y: 0.164 });
  k.add('gloss', G.ball(0.017, 14, 10), BLIRIK_RIM, { y: 0.214, sy: 0.8 });
  // The spout climbs out of the belly in three tapering lengths; the handle curls on the far side.
  const pts = [v3(0.078, 0.05, 0), v3(0.122, 0.084, 0), v3(0.152, 0.124, 0), v3(0.17, 0.158, 0)];
  const radii = [0.021, 0.017, 0.014];
  for (let i = 0; i < 3; i++) {
    k.add('gloss', G.between(pts[i], pts[i + 1], radii[i], 14), BLIRIK);
    if (i) k.add('gloss', G.ball(radii[i], 12, 8), BLIRIK, { x: pts[i].x, y: pts[i].y, z: pts[i].z });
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
  const tray = G.vessel([[0, 0], [r - 0.024, 0], [r - 0.008, 0.006], [r, 0.02]], 0.006, 48);
  k.addPainted('gloss', paintRadial(tray, PAL.porcelain, PAL.periwinkle, r - 0.026));
  k.add('gloss', G.torus(r - 0.05, 0.0025, Math.PI * 2, 4, 48), PAL.periwinkle, { y: 0.008, rx: Math.PI / 2 });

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
    k.addPainted('satin', glassGeometry(TEA, TEA_FILL), { x, y: 0.006, z, s });
    k.add('satin', G.cyl(surface, surface, 0.003, 20), TEA_TOP, { x, y: 0.006 + TEA_FILL * s, z });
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
  const g = G.ball(0.0158, 8, 6);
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
  k.add('toy', G.vessel([[0, 0], [r - 0.035, 0], [r - 0.012, 0.02], [r - 0.002, 0.05], [r, h]], 0.008, 40), PAL.bambooDark);
  // The weave: ribs up the side and two bands round it, a shade darker, and a thick rim.
  const ribs = 16;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    k.add('toy', G.between(v3(c * (r - 0.03), 0.006, sn * (r - 0.03)), v3(c * (r + 0.002), h - 0.004, sn * (r + 0.002)), 0.003, 5), PAL.woodMid);
  }
  for (const [y, rr] of [[0.022, r - 0.01], [0.045, r - 0.003]]) k.add('toy', G.torus(rr, 0.0035, Math.PI * 2, 5, 40), PAL.woodMid, { y, rx: Math.PI / 2 });
  k.add('toy', G.torus(r, 0.008, Math.PI * 2, 6, 40), PAL.woodDark, { y: h, rx: Math.PI / 2 });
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
