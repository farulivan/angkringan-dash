import * as THREE from 'three';
import { clusterOffsets, seats, tableSpot, type Block, type Vec } from '../../sim/layout';
import { DECOR_ROOM, FIRE, FOREST_LAYOUT, KITCHEN_SPOT, PERK_ROOM, PHOTO, RAILING, SCENERY, SPRING_AT, TORCHES, TUB_SPOT, WALKWAYS, onScreen } from '../../sim/places/forestLayout';
import { seeded } from '../../view/art';
import type { Character } from '../actors/character';
import { M } from '../camera';
import { buildMist } from '../env/air';
import { TENTS, buildBackpack, buildBoots, buildRailing, buildSpringPipe, buildTent, buildTrunkLamp, flagstone, trailStep } from '../env/camp';
import { buildCampfire, buildChoppingBlock, buildLogRack, buildWoodpile } from '../env/campfire';
import { Mugs, SARONG_COUNT, buildDrum, buildFireKettle, buildSarong, buildSinger, buildTrailLantern, type CampThings } from '../env/campPerks';
import { ColdBreath, frostOver } from '../env/cold';
import { buildFireflies, buildGlowMushrooms, buildHydrangeas, buildSignpost, buildWindChimes } from '../env/forestDecor';
import { buildPines, crown, fern, flowers, grass, pineCone, stone, treeFern, type Pine } from '../env/forest';
import { FloorPaint, buildForestFloor, lightPool } from '../env/ground';
import { LampLight } from '../env/headlamps';
import { buildJeep } from '../env/jeep';
import { buildWashStation } from '../env/props';
import { buildPhotoSpot, buildSnackStand } from '../env/stops';
import { buildTentLights } from '../env/tentLights';
import { buildTorches } from '../env/torches';
import { buildValley } from '../env/valley';
import { Kit, frost, wind } from '../geom';
import { nightRig, warmLight } from '../lighting';
import { GroundMist } from '../mist';
import { gameView, plan } from '../plan';
import { at, buildCart, buildHelper, buildTables, hangTrays, poolGlow, put, type Site, type Things } from '../site';

/** The middle of the clearing, in world metres. */
const CENTER = at(60, -90);

/**
 * Where the ground ends, in floor cm: from the forest behind the cart, along the ridge past the
 * spring and the photo spot, to the way out. Everything left of it is the valley.
 */
const RIDGE: Vec[] = [
  { x: -380, y: -2600 },
  { x: -440, y: -1500 },
  { x: -470, y: -1000 },
  { x: -480, y: -720 },
  { x: -515, y: -430 },
  { x: -530, y: -210 },
  { x: -518, y: -100 },
  { x: -484, y: -20 },
  { x: -488, y: 60 },
  { x: -470, y: 140 },
  { x: -436, y: 210 },
  { x: -432, y: 330 },
  { x: -490, y: 405 },
  { x: -680, y: 400 },
  { x: -2400, y: 260 },
];

/** Where things stand by how they show on screen (see `onScreen`), in world metres. */
const spot = (right: number, down: number): [x: number, z: number] => {
  const p = onScreen(right, down);
  return [p.x * M, p.y * M];
};

const middle = (b: Block): Vec => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });

/** Whether `p` lies inside `outline`, by how many of its sides are to the right of it. */
function inside(outline: readonly Vec[], p: Vec): boolean {
  let odd = false;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y)) odd = !odd;
  });
  return odd;
}

/** What a builder of the scenery works with. */
interface Clearing extends Site {
  /** Everything that never moves, by finish. */
  k: Kit;
  /** Leaves and litter too small to throw a shadow. */
  low: Kit;
  /** What grows where the photo spot goes, there until it's built. */
  wild: { k: Kit; low: Kit };
  /** The floor's earth, moss and shade. */
  paint: FloorPaint;
  /** Whether something that reaches `r` cm round `p` is out of everyone's way. */
  clear(p: Vec, r?: number): boolean;
  /** The same, and on solid ground: what stands right on the edge hangs over the valley. */
  free(p: Vec, r?: number): boolean;
  rand: () => number;
}

/** A character's half-width at the hips (`TORSO` in character.ts), in cm. */
const BODY = 21;

/** Every stretch of floor somebody walks: Rabbit's rounds, the ways out for diners, and the ways into and out of the line. */
function lanes(): [Vec, Vec][] {
  const { tables, line, tableExit, exitBy, photo } = FOREST_LAYOUT;
  const { nodes, nodePos, route } = WALKWAYS;
  const paths: Vec[][] = [];
  nodes.forEach((_, a) => nodes.forEach((__, b) => {
    if (a < b && route(a, b).length === 1) paths.push([nodePos(a), nodePos(b)]);
  }));
  for (const t of tables) {
    for (const s of seats(t)) paths.push([s, ...tableExit(s)], [s, ...exitBy!(s, { snacks: true }).flat()], [s, ...exitBy!(s, { photo: true, snacks: true }).flat()]);
  }
  for (const size of [1, 2, 3, 4]) {
    for (const p of photo!.places(size)) paths.push([photo!.way, p]);
    for (const { x, y } of line.spots) {
      clusterOffsets(size).forEach((o, i) => {
        const place = { x: x + o.x, y: y + o.y };
        const [from, { look, away }] = [line.arrival(i, size), line.turnBack(i, size)];
        paths.push([from, ...line.entry(place)], [place, ...line.exit(place)], [from, look, ...away]);
      });
    }
  }
  return paths.flatMap((p) => p.slice(1).map((b, i): [Vec, Vec] => [p[i], b]));
}

/** How far `p` is from the line between `a` and `b`. */
function apart(p: Vec, a: Vec, b: Vec): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = THREE.MathUtils.clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

/**
 * The Pine Forest: a clearing on a ridge, the cart at its back edge, the campfire in the middle
 * and the town's lights in the valley below. Guests come up the log steps on the right, past the
 * hikers' tents.
 */
export function buildForest(site: Site): Things {
  const { scene, statics, ticks } = site;
  lightTheNight(site);
  const valley = buildValley(scene, site.opts.event === 'mist' ? 1.5 : 0);
  const paint = new FloorPaint({ x0: -800, y0: -1600, x1: 1200, y1: 800 });
  const edge = smooth(RIDGE, 480);
  const [first, last] = [edge[0], edge[edge.length - 1]];
  const outline = [...edge, { x: last.x, y: 3200 }, { x: 3200, y: 3200 }, { x: 3200, y: first.y }];
  const ways = lanes();
  const clear = (p: Vec, r = 0) => ways.every(([a, b]) => apart(p, a, b) > BODY + r);
  const free = (p: Vec, r = 0) => inside(outline, { x: p.x - 30, y: p.y - 12 }) && clear(p, r);
  const [k, low] = [new Kit(), new Kit()];
  const wild = { k: new Kit(), low: new Kit() };
  // A seed for each part, so a change to one leaves the others where they are.
  const clearing = (seed: number): Clearing => ({ ...site, k, low, wild, paint, clear, free, rand: seeded(seed) });
  wearTheFloor(clearing(71));
  lineTheRidge(clearing(72), edge);
  growTheForest(clearing(73));
  litter(clearing(74));
  const trailLamp = buildTrail(clearing(75));
  pitchTheTents(clearing(76));
  layFlagstones(clearing(77));
  paint.weather(seeded(78));
  const cold = site.opts.event === 'coldSnap';
  scene.add(buildForestFloor(outline, paint, cold));
  const still = k.build();
  if (cold) frostOver(still, 3);
  statics.add(still);
  // On its own: what's batched with the rest throws a shadow.
  scene.add(low.build({ castShadow: false }));
  setUpPhotoSpot(site, [wild.k.build(), wild.low.build({ castShadow: false })]);

  const cart = buildCart(site);
  // The post beside the lamp stands against the dark valley here, so its light moves off toward the tables.
  cart.lamp.position.add(new THREE.Vector3(0.1, -0.2, 0.86));
  const wash = buildSpring(site);
  const things: Things = { cart, wash, tables: [], teaSteam: [], shells: new Map(), radioNotes: [] };
  things.tables = buildTables(site, () => {}, () => {});
  buildFire(site, things);
  things.camp = setUpCamp(site, cart.cook);
  buildDecor(site);
  if (site.opts.build.perks.burner > 1) {
    const [helper, stove] = [middle(PERK_ROOM.helper), middle(PERK_ROOM.stove)];
    buildHelper(site, things, helper, Math.atan2(stove.x - helper.x, stove.y - helper.y));
  }
  hangTrays(site, cart);
  if (site.opts.event === 'mist') things.mist = rollInTheMist(site, things, trailLamp);
  if (cold) letItFreeze(site, things);
  if (site.opts.event === 'campfireNight') lightTheTorches(site);
  if (site.opts.event === 'hikers') scene.add((things.lamps = new LampLight()).object);
  ticks.push((_, now) => {
    wind.value = now / 1000;
    valley.update(now / 1000);
  });
  return things;
}

/** A cool, clear night up on the ridge, misty among the trees; the fire and the lamps bring the warmth. */
function lightTheNight({ scene, stage, opts, ticks }: Site) {
  const { hemi, moon } = nightRig(scene, stage.renderer, CENTER, stage.quality);
  hemi.color.set('#bcc0f0');
  hemi.intensity *= 0.92;
  moon.color.set('#dde4ff');
  if (opts.event === 'moon') moon.intensity *= 1.45;
  if (opts.event === 'coldSnap') {
    hemi.color.set('#acc2f4');
    moon.color.set('#cfe2ff');
    moon.intensity *= 1.2;
  }
  // On a misty night the trees go pale sooner.
  scene.fog = opts.event === 'mist' ? new THREE.Fog('#8d88b8', 32.6, 43) : new THREE.Fog('#7d79ab', 34, 43);
  const bank = (right: number, down: number, wide: number, tall: number, thick: number) => {
    const p = onScreen(right, down);
    return { at: at(p.x, p.y), wide, tall, thick };
  };
  const banks = [bank(760, -1010, 15, 3.4, 0.55), bank(640, -860, 12, 2.4, 0.42), bank(880, -650, 8, 1.5, 0.26)];
  const mist = buildMist(banks, '#a9a4d2', THREE.MathUtils.degToRad(gameView().yaw));
  scene.add(mist.object);
  ticks.push((_, now) => mist.update(now / 1000));
}

/** A misty night: it lies knee-deep over the clearing and glows round the fire and every lamp. */
function rollInTheMist({ ticks }: Site, { fire, cart, camp }: Things, trailLamp: THREE.Vector3): GroundMist {
  const mist = new GroundMist(
    [
      { at: at(FIRE.x, FIRE.y, 45), color: '#ff9a5c', reach: 2.5, bright: 0.55, lit: () => fire!.glow() },
      { at: cart.lamp.position, color: '#ffd9a8', reach: 1.7, bright: 0.4 },
      { at: trailLamp, color: '#ffdcae', reach: 1.9, bright: 0.5 },
      ...(camp?.lanterns?.flames ?? []).map((flame) => ({ at: flame, color: LANTERN_LIGHT.color, reach: 1.1, bright: 0.5, lit: camp!.lanterns!.lit })),
    ],
    '#a7a2cf',
  );
  ticks.push((_, now) => mist.drift(now / 1000));
  return mist;
}

/** How far the fire keeps the frost off, in metres: past the four warm tables, and past all six with the hearth. */
const THAW = { ring: 2.75, hearth: 3.9, out: 0.5 };

/** A freezing night: frost lies wherever the fire's warmth doesn't reach, and creeps in on it once it's out. */
function letItFreeze({ scene, opts, ticks }: Site, things: Things) {
  const { fire } = things;
  things.breath = new ColdBreath();
  scene.add(things.breath.object);
  const warm = opts.build.perks.hearth ? THAW.hearth : THAW.ring;
  frost.value.set(1, warm);
  ticks.push((dt) => {
    const lit = fire!.alight();
    frost.value.y += ((lit ? warm : THAW.out) - frost.value.y) * (1 - Math.exp(-dt * (lit ? 1.6 : 0.5)));
  });
}

/** A Campfire Night: torches round the clearing. */
function lightTheTorches({ scene, statics, ticks }: Site) {
  const torches = buildTorches(TORCHES.map(({ x, y }, i) => ({ x: x * M, z: y * M, tied: i === 0 })));
  statics.add(torches.poles);
  scene.add(torches.fire);
  // The one at the foot of the trail shines on guests as they climb past it.
  const foot = onScreen(470, 300);
  warmLight(scene, at(foot.x, foot.y, 190), '#ffc083', 3.4, 3.6);
  ticks.push((_, now) => torches.update(now / 1000));
}

// ---------------------------------------------------------------------------
// The ground
// ---------------------------------------------------------------------------

/** A smooth line through `points`, as `n` steps of the same length. */
const smooth = (points: readonly Vec[], n: number): Vec[] =>
  new THREE.SplineCurve(points.map((p) => new THREE.Vector2(p.x, p.y))).getSpacedPoints(n).map((p) => ({ x: p.x, y: p.y }));

/** Bare earth where feet go: Rabbit's rounds, the way out, the trail and the ring round the fire. */
function wearTheFloor({ paint, opts, rand }: Clearing) {
  const { tables, tableExit, exitBy } = plan();
  // The more ways share a stretch, the more it's worn: bare down the middle, thin at the sides.
  for (const t of tables) {
    const [round, out] = [WALKWAYS.walkway(KITCHEN_SPOT, tableSpot(t)), tableExit(seats(t)[0])];
    for (const [w, s] of [[116, 0.07], [60, 0.11]]) {
      paint.path('earth', round, w, s);
      paint.path('earth', out, w, s * 0.8);
    }
  }
  paint.path('earth', WALKWAYS.walkway(TUB_SPOT, KITCHEN_SPOT), 80, 0.36);
  // Swept clear of needles round the fire, as anyone would.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand();
    paint.patch('earth', { x: FIRE.x + Math.cos(a) * 66, y: FIRE.y + Math.sin(a) * 66 }, 82 + rand() * 46, 0.26);
  }
  paint.patch('earth', FIRE, 120, 0.4);
  // Scorched right beside it.
  paint.patch('shade', FIRE, 92, 0.85);
  paint.patch('earth', { x: KITCHEN_SPOT.x + 30, y: KITCHEN_SPOT.y - 6 }, 190, 0.5, 0.42);
  // The trail: from below the picture up to the front of the line, wandering a little, then into the forest.
  const climb = Array.from({ length: 16 }, (_, i) => onScreen(596 + (rand() - 0.5) * 44, 1000 - i * 82));
  paint.path('earth', [...climb, onScreen(720, -390), onScreen(960, -420)], 215, 0.8);
  for (let i = 0; i < 26; i++) paint.patch('earth', onScreen(596 + (rand() - 0.5) * 270, -260 + i * 34), 46 + rand() * 50, 0.24 + rand() * 0.2);
  // Shade under what stands on it, for the devices that draw no shadows.
  const shade = (p: Vec, r: number, strength: number, squash = 1, turn = 0) => paint.patch('shade', p, r, strength, squash, turn);
  for (const t of tables) if (opts.build.tables.includes(t.id)) shade(t, t.size * 1.25, 0.34);
  shade({ x: plan().cart.x + 10, y: plan().cart.y + 14 }, 230, 0.5, 0.46);
  shade(SPRING_AT, 130, 0.42, 0.42, Math.PI / 2);
  shade(FIRE.wood, 52, 0.45);
  const { perks, decor } = opts.build;
  if (decor.includes('mushrooms')) shade(middle(DECOR_ROOM.mushrooms), 46, 0.5);
  if (decor.includes('signpost')) shade(middle(DECOR_ROOM.signpost), 32, 0.5);
  if (decor.includes('hydrangeas')) shade(middle(DECOR_ROOM.hydrangeas), 50, 0.5);
  if (decor.includes('jeep')) shade(SCENERY.jeep, 128, 0.72, 0.6, Math.PI / 2 - SCENERY.jeep.face);
  if (perks.firewood > 1) shade(middle(PERK_ROOM.block), 34, 0.5);
  if (perks.photo) shade(PHOTO, 128, 0.5);
  if (perks.snack) {
    // From the far side of the fire, behind the stand and up to it.
    const [toStand] = exitBy!(seats(tables[3])[0], { snacks: true });
    for (const [w, s] of [[96, 0.12], [50, 0.16]]) paint.path('earth', toStand.slice(-3), w, s);
    shade(middle(PERK_ROOM.snacks), 66, 0.45, 0.7);
  }
}

/** A stone `w` across in `kit`, flatter the larger it is, and the shade that beds it into the ground. */
function layStone({ paint, rand }: Clearing, kit: Kit, x: number, z: number, w: number, moss: number) {
  stone(kit, rand, x, z, w, w * (0.6 - w * 0.36 + rand() * 0.16), moss);
  paint.patch('shade', { x: x / M, y: z / M }, (w / M) * 0.85, 0.55);
}

/** Flat river stones between the cart and the spring, so the kitchen has a floor of its own. */
function layFlagstones({ k, rand }: Clearing) {
  const laid: { x: number; y: number; w: number }[] = [];
  // The way between the two, and the length of the counter.
  const line = [{ x: -396, y: -160 }, { x: -388, y: -240 }, { x: -340, y: -318 }, { x: -250, y: -338 }, { x: -110, y: -338 }];
  for (let i = 0; i < 2600 && laid.length < 74; i++) {
    const s = Math.floor(rand() * (line.length - 1));
    const t = rand();
    const [a, b] = [line[s], line[s + 1]];
    // The large ones first, then smaller and smaller ones in what's left between them.
    const w = THREE.MathUtils.lerp(54, 15, Math.min(1, i / 1500)) * (0.86 + rand() * 0.28);
    const p = { x: a.x + (b.x - a.x) * t + (rand() - 0.5) * 92, y: a.y + (b.y - a.y) * t + (rand() - 0.5) * 84, w };
    if (p.y < -374 || p.x < -424) continue;
    if (laid.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < (o.w + w) * 0.47)) continue;
    laid.push(p);
    flagstone(k, rand, p.x * M, p.y * M, w * M);
  }
}

// ---------------------------------------------------------------------------
// The ridge
// ---------------------------------------------------------------------------

/** Mossy stones, ferns and grass along the drop, the railing over it, and the tops of the pines that grow below. */
function lineTheRidge(clearing: Clearing, edge: readonly Vec[]) {
  const { paint, clear, free, rand, statics } = clearing;
  // Along the edge by distance, so the stones come evenly however the outline bends.
  let left = 0;
  const kits = (p: Vec, r: number) => (Math.hypot(p.x - PHOTO.x, p.y - PHOTO.y) < PHOTO.r + r ? clearing.wild : clearing);
  const mossy = (p: Vec) => paint.patch('moss', { x: p.x + (rand() - 0.5) * 60, y: p.y + (rand() - 0.5) * 60 }, 34 + rand() * 62, 0.3 + rand() * 0.45);
  for (let i = 1; i < edge.length; i++) {
    const [a, b] = [edge[i - 1], edge[i]];
    const step = Math.hypot(b.x - a.x, b.y - a.y);
    // Out of the picture at both ends.
    if (a.y < -1150 || a.x < -1500) continue;
    const [ox, oy] = [(b.y - a.y) / step, -(b.x - a.x) / step];
    if (rand() < 0.62) mossy(a);
    for (left -= step; left <= 0; ) {
      const w = 20 + Math.pow(rand(), 1.8) * 48;
      const off = (rand() - 0.62) * 16;
      const p = { x: b.x + ox * off, y: b.y + oy * off };
      const kind = rand();
      const { k, low } = kits(p, kind < 0.74 ? w * 0.6 : 20);
      if (!clear(p, kind < 0.74 ? w * 0.6 : 34)) {
        // Guests leave past here, so nothing but moss.
        mossy(p);
      } else if (kind < 0.74) {
        layStone(clearing, k, p.x * M, p.y * M, w * M, 0.35 + rand() * 0.6);
        if (rand() < 0.5) grass(low, rand, (p.x - ox * w * 0.5) * M, (p.y - oy * w * 0.5) * M, 0.13 + rand() * 0.1);
      } else if (kind < 0.88) fern(k, rand, p.x * M, p.y * M, 0.3 + rand() * 0.2);
      else for (let j = 0; j < 3; j++) grass(low, rand, (p.x + (rand() - 0.5) * 26) * M, (p.y + (rand() - 0.5) * 26) * M, 0.18 + rand() * 0.12);
      left += w * 0.74 + rand() * 7;
      // Grass and wild flowers behind them, on the strip nobody walks.
      const back = 24 + rand() * 44;
      const q = { x: b.x - ox * back + (rand() - 0.5) * 20, y: b.y - oy * back + (rand() - 0.5) * 20 };
      if (!free(q, 16)) continue;
      const behind = kits(q, 14).low;
      if (rand() < 0.55) grass(behind, rand, q.x * M, q.y * M, 0.1 + rand() * 0.09);
      if (rand() < 0.3) flowers(behind, rand, (q.x + 8) * M, (q.y + 8) * M);
    }
  }
  const { k, low } = clearing;
  const { x, y0, y1 } = RAILING;
  statics.add(put(buildRailing((y1 - y0) * M), x, (y0 + y1) / 2));
  for (const y of [y0, (y0 + y1) / 2, y1]) {
    layStone(clearing, k, (x - 13) * M, (y + 9) * M, 0.2, 0.5);
    grass(low, rand, (x + 9) * M, (y - 7) * M, 0.16);
  }
  // Treetops from the slope below, close enough to show their boughs.
  for (const [right, down, top, r, h] of [
    [-592, -250, 0.1, 1, 2.8],
    [-476, -318, -0.15, 0.95, 2.7],
    [-226, -648, 0.1, 0.95, 2.7],
    [-132, -748, 0.25, 1.05, 3],
    [-20, -838, 0.1, 1, 3],
    [86, -930, 0.2, 1.1, 3],
    [-760, -360, 0, 1.2, 3.2],
  ]) {
    const [cx, cz] = spot(right, down);
    crown(k, rand, cx, top, cz, r, h);
  }
}

// ---------------------------------------------------------------------------
// The forest
// ---------------------------------------------------------------------------

/** Pines close to the camera besides the one with the lamp, by where they show: how far right, how far down, and how thick in cm. */
const NEAR: [right: number, down: number, r: number][] = [
  [424, -690, 19],
  [540, -745, 23],
  [780, -700, 20],
  [905, -560, 24],
  [1010, -200, 22],
  [930, 110, 25],
  [872, 420, 22],
];

/** Pines, tree ferns and what grows between them, thinning out toward the tables. */
function growTheForest(clearing: Clearing) {
  const { k, low, paint, free, rand, scene } = clearing;
  const { pine } = SCENERY;
  const pines: Pine[] = [{ x: pine.x * M, z: pine.y * M, r: pine.r * M, h: 7, near: true, tapped: true }];
  for (const [right, down, r] of NEAR) {
    const [x, z] = spot(right, down);
    pines.push({ x, z, r: r * M, h: 7, near: true });
  }
  for (let row = 0; row < 6; row++) {
    for (let i = 0; i < 9; i++) {
      const p = onScreen(330 + i * 122 + (row % 2) * 60 + (rand() - 0.5) * 54, -812 - row * 108 + (rand() - 0.5) * 56);
      const r = 0.13 + rand() * 0.08;
      if (free(p)) pines.push({ x: p.x * M, z: p.y * M, r, h: 6 });
    }
  }
  scene.add(buildPines(k, rand, pines));
  for (const { x, z, r, near } of pines) {
    const p = { x: x / M, y: z / M };
    paint.patch('shade', p, (r * 3.4) / M, 0.5);
    paint.patch('moss', { x: p.x + 8, y: p.y + 8 }, near ? 88 : 60, near ? 0.62 : 0.5);
    const n = near ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const d = r * 1.9 + 0.12 + rand() * 0.36;
      const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      const kind = rand();
      if (!free({ x: px / M, y: pz / M }, kind < 0.55 ? 46 : 20)) continue;
      if (kind < 0.55) fern(k, rand, px, pz, 0.3 + rand() * 0.24, !near);
      else if (kind < 0.8) layStone(clearing, k, px, pz, 0.16 + rand() * 0.22, 0.8);
      else grass(low, rand, px, pz, 0.18 + rand() * 0.12);
    }
    if (near) {
      for (let i = 0; i < 3; i++) {
        const [px, pz] = [x + (rand() - 0.5) * 1.3, z + 0.3 + rand() * 0.6];
        if (free({ x: px / M, y: pz / M }, 5)) pineCone(low, rand, px, pz);
      }
    }
  }
  for (const [right, down, h, size] of [
    [372, -606, 0.95, 0.82],
    [812, -300, 0.7, 0.8],
    [-262, -470, 0.6, 0.7],
  ]) {
    const [x, z] = spot(right, down);
    treeFern(k, rand, x, z, h, size);
    paint.patch('shade', { x: x / M, y: z / M }, size * 78, 0.42);
  }
  // Undergrowth between the trunks, denser the further from the tables.
  for (let i = 0; i < 150; i++) {
    const [right, down] = [320 + rand() * 900, -560 - rand() * 720];
    const [x, z] = spot(right, down);
    if (pines.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.3)) continue;
    // Room for the tents, and the way between them and the trees.
    if ((right < 800 && down > -640) || !free(onScreen(right, down))) continue;
    if (rand() < 0.62) fern(k, rand, x, z, 0.28 + rand() * 0.26, true);
    else grass(low, rand, x, z, 0.2 + rand() * 0.14);
  }
  // A few at the bottom of the picture, in front of everything.
  for (let i = 0; i < 9; i++) {
    const [right, down] = [-420 + i * 98 + (rand() - 0.5) * 50, 352 + rand() * 60];
    const [x, z] = spot(right, down);
    if (rand() < 0.75) fern(k, rand, x, z, 0.3 + rand() * 0.18);
    else layStone(clearing, k, x, z, 0.24 + rand() * 0.2, 0.8);
    grass(low, rand, x + (rand() - 0.5) * 0.7, z + (rand() - 0.5) * 0.5, 0.16);
    paint.patch('moss', { x: x / M, y: z / M }, 70, 0.55);
  }
}

/**
 * Tufts, cones and pebbles about the clearing, clear of whatever stands there or comes later. A
 * table still to come has them on its spot: they're cleared when it's set up.
 */
function litter(clearing: Clearing) {
  const { low, free, rand, opts } = clearing;
  const standing = FOREST_LAYOUT.tables.filter((t) => opts.build.tables.includes(t.id));
  const rooms = [...Object.values(PERK_ROOM), ...Object.values(DECOR_ROOM)].map(middle);
  const open = (p: Vec) =>
    free(p, 18) &&
    standing.every((t) => Math.max(Math.abs(p.x - t.x), Math.abs(p.y - t.y)) > t.size / 2 + 62) &&
    rooms.every((r) => Math.hypot(p.x - r.x, p.y - r.y) > 44) &&
    Math.hypot(p.x - FIRE.x, p.y - FIRE.y) > 100 &&
    Math.hypot(p.x - FIRE.wood.x, p.y - FIRE.wood.y) > 50;
  for (let i = 0; i < 230; i++) {
    const p = onScreen(-460 + rand() * 900, -330 + rand() * 760);
    // A seed each, so a new table clears its own spot and nothing else moves.
    const own = seeded(1 + Math.floor(rand() * 1e9));
    if (!open(p)) continue;
    const kind = own();
    if (kind < 0.58) for (let j = 0; j < 1 + own() * 2; j++) grass(low, own, p.x * M + (own() - 0.5) * 0.2, p.y * M + (own() - 0.5) * 0.2, 0.1 + own() * 0.09);
    else if (kind < 0.8) pineCone(low, own, p.x * M, p.y * M);
    else layStone({ ...clearing, rand: own }, low, p.x * M, p.y * M, 0.08 + own() * 0.1, 0.4);
  }
}

// ---------------------------------------------------------------------------
// The trail and the camp
// ---------------------------------------------------------------------------

/** Log steps up the trail, and a lamp at its head over the front of the line. Returns where the lamp is, in world metres. */
function buildTrail(clearing: Clearing): THREE.Vector3 {
  const { k, low, paint, free, rand, scene, statics } = clearing;
  const { tables } = FOREST_LAYOUT;
  // One log behind each row of the line, where nobody stands on it, and on down out of the picture.
  for (const [i, down] of [-200, -94, 10, 114, 218, 322, 426, 530].entries()) {
    const mid = 594 + [-26, 6, 12, -10, -4, 6, 0, 4][i];
    const [x, z] = spot(mid, down);
    // The first stops short of the pine's roots.
    const len = i ? 2.7 + rand() * 0.24 : 2.36;
    trailStep(k, rand, len, x, z, Math.PI / 4 + (rand() - 0.5) * 0.05);
    const reach = (len / M) * 0.47;
    paint.path('shade', [onScreen(mid - reach, down + 13), onScreen(mid + reach, down + 13)], 17, 0.5);
    // Past both ends of it, what no foot reaches: grass, a stone or two, and ferns on the forest's side.
    for (const s of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        const p = onScreen(594 + s * (150 + rand() * 80), down + (rand() - 0.5) * 90);
        const kind = rand();
        if (!free(p, 18) || tables.some((t) => Math.max(Math.abs(p.x - t.x), Math.abs(p.y - t.y)) < t.size / 2 + 50)) continue;
        paint.patch('moss', p, 40, 0.34);
        if (kind < 0.7) grass(low, rand, p.x * M, p.y * M, 0.13 + rand() * 0.1);
        else layStone(clearing, k, p.x * M, p.y * M, 0.16 + rand() * 0.16, 0.7);
      }
    }
    const p = onScreen(826 + rand() * 40, down + 40 + rand() * 30);
    fern(k, rand, p.x * M, p.y * M, 0.3 + rand() * 0.18);
  }
  const { pine } = SCENERY;
  const { group, light } = buildTrunkLamp(pine.r * M * 0.99);
  put(group, pine.x, pine.y);
  group.rotation.y = 1.16;
  group.updateMatrixWorld(true);
  statics.add(group);
  const lamp = light.applyMatrix4(group.matrixWorld);
  // Set off up and to the left: right at the glass it would burn out the lamp itself and the bark.
  warmLight(scene, lamp.clone().add(new THREE.Vector3(-0.5, 0.36, 0.5)), '#ffe2bf', 6, 6.5);
  const below = onScreen(604, -130);
  scene.add(put(lightPool('#ffd6b0', 2.2, 0.16), below.x, below.y, 1.4));
  return lamp;
}

/** Hikers staying the night, asleep by now unless the stars have brought lights: two tents, a pack and a pair of boots outside. */
function pitchTheTents({ paint, statics, opts }: Clearing) {
  const { tents } = SCENERY;
  tents.forEach((p, i) => {
    const tent = put(buildTent(TENTS[i]), p.x, p.y);
    tent.rotation.y = p.face;
    if (opts.event === 'coldSnap') frostOver(tent);
    statics.add(tent);
    paint.patch('shade', p, 118, 0.62);
    paint.patch('earth', { x: p.x + 60, y: p.y + 55 }, 74, 0.6, 0.7, Math.PI / 4);
  });
  const leave = (o: THREE.Object3D, p: Vec, face: number, r: number) => {
    put(o, p.x, p.y).rotation.y = face;
    statics.add(o);
    paint.patch('shade', p, r, 0.6);
  };
  leave(buildBackpack(), onScreen(556, -572), Math.PI / 4 - 0.35, 34);
  const { x, y, face } = tents[0];
  leave(buildBoots(), { x: x + Math.sin(face) * 82 + 26, y: y + Math.cos(face) * 82 - 14 }, face + 0.3, 16);
}

/** The bamboo spring's corner: the same bench of basins as in town, its rack toward the cart, filled from the ridge. */
function buildSpring({ scene, ticks }: Site): THREE.Object3D {
  const wash = put(buildWashStation({ can: false }), SPRING_AT.x, SPRING_AT.y);
  wash.scale.z = -1;
  const rinse = at(SPRING_AT.x + 2, SPRING_AT.y - 38, 52);
  const pipe = buildSpringPipe([at(-470, -640, 150), at(-505, -470, 128), at(-492, -330, 108), at(-470, -264, 98)], rinse);
  scene.add(wash, pipe.object);
  ticks.push((_, now) => pipe.update(now / 1000));
  return wash;
}

/** The photo spot at the edge, in place of the stones and ferns that grow there. */
function setUpPhotoSpot({ scene, statics, opts, reveals }: Site, wild: [tall: THREE.Group, low: THREE.Group]) {
  const built = opts.build.perks.photo > 0;
  if (!built || reveals.isNew('photo')) {
    // The low growth throws no shadow, so it stays out of the batch.
    if (built) scene.add(wild[0]);
    else statics.add(wild[0]);
    scene.add(wild[1]);
  }
  if (!built) return;
  const deck = put(buildPhotoSpot(), PHOTO.x, PHOTO.y);
  deck.rotation.y = Math.PI / 4;
  reveals.keep('photo', deck, statics, { replaces: wild });
  // What the bulbs on the heart throw onto the deck.
  const glow = lightPool('#ffdca8', 0.95, 0.3);
  put(glow, PHOTO.x, PHOTO.y, PHOTO.h + 0.8);
  scene.add(glow);
  reveals.warm('photo', (k) => poolGlow(glow, '#ffdca8', 0.3 * k));
}

/** What the perks put round the clearing, and what the scene needs to use it. */
function setUpCamp({ scene, statics, opts, reveals, ticks }: Site, cook: Character): CampThings {
  const { perks } = opts.build;
  const camp: CampThings = {};
  if (perks.ginger) {
    const kettle = (camp.kettle = buildFireKettle());
    // Turned so the spout points right on screen.
    put(kettle.object, FIRE.x, FIRE.y).rotation.y = FIRE.wood.face;
    scene.add(kettle.object);
    reveals.piece('ginger', kettle.object);
    ticks.push((dt, now) => kettle.update(dt, now));
    camp.mugs = new Mugs();
    scene.add(camp.mugs.object);
  }
  if (perks.sarong) {
    const { y0, y1 } = PERK_ROOM.sarongs;
    camp.closet = new THREE.Group();
    scene.add(camp.closet);
    camp.sarongs = Array.from({ length: SARONG_COUNT }, (_, i) => {
      // On the top rail, which is tied to the posts' near side.
      const s = buildSarong(i, at(RAILING.x + 5.5, y0 + ((y1 - y0) * (i + 0.5)) / SARONG_COUNT, 88));
      scene.add(s.hung);
      camp.closet!.add(s.worn);
      reveals.piece('sarong', s.hung);
      return s;
    });
  }
  if (perks.kentongan) {
    const drum = (camp.drum = buildDrum(cook));
    scene.add(drum.object, drum.cord);
    reveals.piece('kentongan', drum.object, { with: [drum.cord] });
    ticks.push((dt) => drum.update(dt));
  }
  if (perks.songs) {
    const singer = (camp.singer = buildSinger());
    const spot = middle(PERK_ROOM.singer);
    // Side on to the fire, the face and the guitar toward the camera.
    put(singer.object, spot.x, spot.y).rotation.y = 0.4;
    scene.add(singer.object);
    reveals.piece('songs', singer.object);
    singer.object.updateMatrixWorld(true);
    camp.songFrom = singer.notesFrom.clone().applyMatrix4(singer.object.matrixWorld);
    ticks.push((dt, now) => singer.update(dt, now));
  }
  if (perks.lanterns) camp.lanterns = hangLanterns({ scene, reveals, ticks });
  if (perks.snack) {
    const stand = (camp.snacks = buildSnackStand());
    const { object, spare, more, bank } = stand;
    const spot = middle(PERK_ROOM.snacks);
    for (const o of [object, spare, more]) put(o, spot.x, spot.y);
    const fresh = reveals.isNew('snack');
    if (perks.snack > 1) statics.add(object);
    else reveals.keep('snack', object, statics, { with: [spare] });
    if (perks.snack < 2 || fresh) (fresh ? scene : statics).add(spare);
    if (perks.snack > 1) reveals.keep('snack', more, statics, { replaces: [spare] });
    // On its own, to rock when it's paid.
    object.updateMatrixWorld(true);
    if (!fresh || perks.snack > 1) scene.attach(bank);
  }
  return camp;
}

/**
 * Where the fireflies keep to, in `onScreen` cm: round the edges of the clearing, where it's dark and
 * they're in nobody's way, and a few over the tables. Each is a middle, how far they spread either
 * way, how high they fly and how many.
 */
const FIREFLIES: { at: Vec; spread: Vec; up: [low: number, high: number]; n: number }[] = [
  // The drop by the photo spot, and the tree fern by the spring.
  { at: onScreen(-430, -40), spread: { x: 70, y: 130 }, up: [40, 150], n: 8 },
  { at: onScreen(-260, -420), spread: { x: 90, y: 60 }, up: [70, 190], n: 7 },
  // The way out, past the mushrooms and along the bottom of the picture.
  { at: onScreen(-330, 275), spread: { x: 110, y: 50 }, up: [20, 90], n: 8 },
  { at: onScreen(150, 292), spread: { x: 260, y: 26 }, up: [14, 60], n: 8 },
  // Among the trunks behind the tents, and round the pine with the lamp.
  { at: onScreen(610, -740), spread: { x: 250, y: 90 }, up: [40, 190], n: 13 },
  { at: onScreen(735, -330), spread: { x: 75, y: 80 }, up: [30, 150], n: 7 },
  // Over the tables.
  { at: onScreen(0, -40), spread: { x: 330, y: 200 }, up: [150, 215], n: 5 },
];

/** Decor the run's stars have earned. */
function buildDecor({ scene, statics, opts, reveals, ticks }: Site) {
  const decor = new Set(opts.build.decor);
  // Past the front table, where the ground is darkest.
  if (decor.has('mushrooms')) {
    const { object, halos } = buildGlowMushrooms();
    const { x, y } = middle(DECOR_ROOM.mushrooms);
    for (const o of [object, halos.object]) put(o, x, y).rotation.y = Math.PI / 4;
    scene.add(halos.object);
    reveals.keep('mushrooms', object, statics, { with: [halos.object] });
    ticks.push((_, now) => halos.update(now / 1000));
    const [color, strength] = ['#6fe8cc', 0.24];
    const glow = put(lightPool(color, 0.8, strength), x, y, 1);
    scene.add(glow);
    reveals.warm('mushrooms', (k) => poolGlow(glow, color, strength * k));
  }
  const stand = (id: 'signpost' | 'hydrangeas', o: THREE.Object3D) => {
    const { x, y } = middle(DECOR_ROOM[id]);
    put(o, x, y).rotation.y = Math.PI / 4;
    reveals.keep(id, o, statics);
  };
  if (decor.has('signpost')) stand('signpost', buildSignpost());
  if (decor.has('hydrangeas')) stand('hydrangeas', buildHydrangeas());
  if (decor.has('jeep')) {
    const { x, y, face } = SCENERY.jeep;
    const jeep = put(buildJeep(), x, y);
    jeep.rotation.y = face;
    reveals.keep('jeep', jeep, statics);
  }
  if (decor.has('chimes')) {
    const chimes = buildWindChimes();
    const { x, y } = middle(DECOR_ROOM.chimes);
    scene.add(put(chimes.object, x, y, DECOR_ROOM.chimes.h1));
    reveals.piece('chimes', chimes.object);
    ticks.push((dt, now) => chimes.update(dt, now / 1000));
  }
  if (decor.has('tentLights')) {
    const lights = buildTentLights(SCENERY.tents.map(({ x, y, face }, i) => ({ x: x * M, z: y * M, face, tent: i })));
    scene.add(lights.group);
    reveals.bulbs('tentLights', lights);
    ticks.push((_, now) => lights.update(now / 1000));
    const [color, strength] = ['#ffd09a', 0.32];
    // What comes out at each door.
    const pools = SCENERY.tents.map(({ x, y, face }) => put(lightPool(color, 1.2, strength), x + Math.sin(face) * 94, y + Math.cos(face) * 94, 1.2));
    scene.add(...pools);
    reveals.warm('tentLights', (k) => {
      lights.glow(k);
      for (const pool of pools) poolGlow(pool, color, strength * k);
    });
  }
  if (decor.has('fireflies')) {
    const rand = seeded(79);
    // `spread` is across and down the screen, so each patch is turned with it.
    const spots = FIREFLIES.flatMap(({ at: mid, spread, up, n }) =>
      Array.from({ length: n }, () => {
        const off = onScreen((rand() * 2 - 1) * spread.x, (rand() * 2 - 1) * spread.y);
        return at(mid.x + off.x, mid.y + off.y, up[0] + rand() * (up[1] - up[0]));
      }),
    );
    // They come out from left to right.
    const fireflies = buildFireflies(spots.sort((a, b) => a.x - a.z - b.x + b.z));
    scene.add(fireflies.group);
    reveals.bulbs('fireflies', fireflies);
    ticks.push((_, now) => fireflies.update(now / 1000));
  }
}

/** Each trail lantern's glow on the ground, and the one light that stands for all three. */
const LANTERN_LIGHT = { color: '#ffd09a', pool: 0.36, r: 1.3, intensity: 3.8, range: 4.6 };

/** Three lanterns up the open side of the line. One light does for them all, over everyone's heads so it bleaches nobody's. */
function hangLanterns({ scene, reveals, ticks }: Pick<Site, 'scene' | 'reveals' | 'ticks'>): CampThings['lanterns'] {
  const { color, pool, r, intensity, range } = LANTERN_LIGHT;
  const posts = [PERK_ROOM.lantern1, PERK_ROOM.lantern2, PERK_ROOM.lantern3].map((room, i) => {
    const lantern = buildTrailLantern(i);
    const p = middle(room);
    // Bent over toward the line, to the right on screen.
    put(lantern.object, p.x, p.y).rotation.y = Math.PI / 4;
    lantern.object.updateMatrixWorld(true);
    const flame = lantern.object.localToWorld(lantern.flame.clone());
    const lit = lightPool(color, r, pool);
    lit.position.set(flame.x, lit.position.y, flame.z);
    scene.add(lantern.object, lit);
    reveals.piece('lanterns', lantern.object);
    ticks.push((_, now) => lantern.update(now));
    return { flame, lit };
  });
  const over = onScreen(445, 30);
  const light = warmLight(scene, at(over.x, over.y, 225), color, intensity, range);
  reveals.warm('lanterns', (k) => {
    light.intensity = intensity * k;
    for (const { lit } of posts) poolGlow(lit, color, pool * k);
  });
  return { flames: posts.map((p) => p.flame), lit: () => light.intensity / intensity };
}

/** The campfire in the middle of the tables, and the firewood Rabbit takes logs from. */
function buildFire({ scene, statics, opts, reveals, ticks }: Site, things: Things) {
  const { firewood, hearth, ginger } = opts.build.perks;
  const fire = buildCampfire(FIRE.r * M, { hearth: hearth > 0, grand: opts.event === 'campfireNight', kettle: ginger > 0 });
  scene.add(put(fire.object, FIRE.x, FIRE.y));
  fire.object.updateMatrixWorld(true);
  ticks.push((dt, now) => fire.update(dt, now));
  things.fire = fire;
  if (fire.hearth) {
    if (!reveals.isNew('hearth')) fire.ring.removeFromParent();
    reveals.piece('hearth', fire.hearth, { replaces: [fire.ring] });
    reveals.warm('hearth', fire.spread);
  }

  const { x, y, face } = FIRE.wood;
  const beside = (o: THREE.Object3D, p: Vec) => {
    put(o, p.x, p.y).rotation.y = face;
    return o;
  };
  const pile = beside(buildWoodpile(), FIRE.wood);
  if (!firewood) scene.add(pile);
  else if (firewood > 1) statics.add(beside(buildLogRack(), FIRE.wood));
  else {
    // The rack takes the pile's place as it pops in.
    if (reveals.isNew('firewood')) scene.add(pile);
    reveals.keep('firewood', beside(buildLogRack(), FIRE.wood), statics, { replaces: [pile] });
  }
  if (firewood > 1) reveals.keep('firewood', beside(buildChoppingBlock(), middle(PERK_ROOM.block)), statics);
  // Off the top, from Rabbit's side.
  things.logs = at(x - 4, y - 8, firewood ? 42 : 24);
}
