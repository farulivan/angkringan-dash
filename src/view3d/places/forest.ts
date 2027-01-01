import * as THREE from 'three';
import type { Block, Vec } from '../../sim/layout';
import { FIRE, PERK_ROOM, RAILING, SPRING_AT, onScreen } from '../../sim/places/forestLayout';
import { radial, seeded } from '../../view/art';
import { M } from '../camera';
import { buildCampfire, buildWoodpile } from '../env/campfire';
import { lightPool } from '../env/ground';
import { buildWashStation } from '../env/props';
import { petromax } from '../env/stall';
import { G, Kit } from '../geom';
import { nightRig, warmLight } from '../lighting';
import { PAL, canvas, needlesTexture } from '../materials';
import { gameView } from '../plan';
import { at, buildCart, buildHelper, buildTables, hangTrays, put, type Site, type Things } from '../site';

/** The middle of the clearing, in world metres. */
const CENTER = at(60, -90);

/**
 * Where the ground ends, in floor cm: from the forest behind the cart, along the ridge past the
 * spring and the photo spot, to the way out. Everything left of it is the valley.
 */
const RIDGE: Vec[] = [
  { x: 40, y: -2400 },
  { x: -120, y: -1500 },
  { x: -320, y: -920 },
  { x: -452, y: -670 },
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

/**
 * The Pine Forest: a clearing on a ridge, the cart at its back edge, the campfire in the middle
 * and the town's lights in the valley below. The trees, the trail and the railing are stand-ins
 * that mark where each thing goes.
 */
export function buildForest(site: Site): Things {
  lightTheNight(site);
  buildValley(site);
  buildGround(site);
  buildTrees(site);
  const cart = buildCart(site);
  const wash = buildSpring(site);
  const things: Things = { cart, wash, tables: [], teaSteam: [], shells: new Map(), radioNotes: [] };
  things.tables = buildTables(site, () => {}, () => {});
  buildFire(site, things);
  buildTrail(site);
  if (site.opts.build.perks.burner > 1) {
    const [helper, stove] = [middle(PERK_ROOM.helper), middle(PERK_ROOM.stove)];
    buildHelper(site, things, helper, Math.atan2(stove.x - helper.x, stove.y - helper.y));
  }
  hangTrays(site, cart);
  return things;
}

const middle = (b: Block): Vec => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });

/** A cool, clear night up on the ridge; the fire and the cart's lamp bring the warmth. */
function lightTheNight({ scene, stage, opts }: Site) {
  const { hemi, moon } = nightRig(scene, stage.renderer, CENTER, stage.quality);
  hemi.color.set('#bcc0f0');
  hemi.intensity *= 0.92;
  moon.color.set('#dde4ff');
  if (opts.moon) moon.intensity *= 1.45;
}

// ---------------------------------------------------------------------------
// The valley
// ---------------------------------------------------------------------------

/** How far below the ridge the valley is built, in metres: within the camera's reach, deep enough that nothing touches it. */
const VALLEY_Y = -18;

/**
 * The point of the valley that shows where floor point `p` would, seen past the ridge's edge.
 * The camera never moves, so the valley can be laid out as it looks on the plan.
 */
function beyond(p: Vec, out = new THREE.Vector3()): THREE.Vector3 {
  const { yaw, pitch, distance, target } = gameView();
  const [turn, down] = [THREE.MathUtils.degToRad(yaw), THREE.MathUtils.degToRad(pitch)];
  const eye = Math.sin(down) * distance;
  const away = Math.cos(down) * distance;
  const foot = { x: target.x * M + Math.sin(turn) * away, z: target.y * M + Math.cos(turn) * away };
  const k = (eye - VALLEY_Y) / eye;
  return out.set(foot.x + (p.x * M - foot.x) * k, VALLEY_Y, foot.z + (p.y * M - foot.z) * k);
}

/** The corner of the town the clearing looks down on, in `onScreen` terms: in the open between the HUD and the ridge. */
const TOWN = { right: -390, down: -430 };

/** A soft round spot, fading out from the middle. */
function spotTexture(): THREE.CanvasTexture {
  const c = canvas(64, 64);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = radial(ctx, 32, 32, 32, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.8)'], [0.5, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** The valley floor, hazier the further it is, and the town's lights along its roads. */
function buildValley({ scene }: Site) {
  // A square of land, from its far corner at the top of the picture to its near one under the ridge.
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const rand = seeded(29);
  const haze = ctx.createLinearGradient(S * 0.2, S * 0.2, S * 0.8, S * 0.8);
  haze.addColorStop(0, '#7d749c');
  haze.addColorStop(0.5, '#625c80');
  haze.addColorStop(1, '#524e69');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) {
    const [x, y, r] = [rand() * S, rand() * S, 16 + rand() * 40];
    ctx.fillStyle = radial(ctx, x, y, r, [[0, i % 3 ? 'rgba(74,72,104,0.4)' : 'rgba(134,126,166,0.3)'], [1, 'rgba(98,92,128,0)']]);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // The town's glow on the haze over it.
  const [x0, x1] = [-1500, 700];
  const t = onScreen(TOWN.right, TOWN.down);
  const [tx, ty] = [((t.x - x0) / (x1 - x0)) * S, ((t.y - x0) / (x1 - x0)) * S];
  ctx.fillStyle = radial(ctx, tx, ty, 74, [[0, 'rgba(255,204,164,0.42)'], [0.45, 'rgba(255,196,160,0.18)'], [1, 'rgba(255,190,160,0)']]);
  ctx.fillRect(tx - 74, ty - 74, 148, 148);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const [far, near] = [beyond({ x: x0, y: x0 }), beyond({ x: x1, y: x1 })];
  const land = new THREE.Mesh(new THREE.PlaneGeometry(near.x - far.x, near.z - far.z), new THREE.MeshBasicMaterial({ map, fog: false }));
  land.rotation.x = -Math.PI / 2;
  land.position.set((far.x + near.x) / 2, VALLEY_Y, (far.z + near.z) / 2);
  scene.add(land);

  const spot = spotTexture();
  const tones = ['#ffd9a0', '#ffc98a', '#fff0cc', '#ffb98a', '#dfe6ff'];
  const color = new THREE.Color();
  const p = new THREE.Vector3();
  /** Lights at these points, drawn `size` large. */
  const lights = (size: number, points: { right: number; down: number; bright: number }[]) => {
    const pos: number[] = [];
    const col: number[] = [];
    for (const { right, down, bright } of points) {
      beyond(onScreen(right, down), p);
      pos.push(p.x, p.y + 0.05, p.z);
      color.set(tones[Math.floor(rand() * tones.length)]).multiplyScalar(bright);
      col.push(color.r, color.g, color.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size, map: spot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  };
  const many = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
  const { right, down } = TOWN;
  /** Somewhere within `r` of the middle of town, thicker toward it. */
  const around = (r: number) => {
    const [a, d] = [rand() * Math.PI * 2, Math.pow(rand(), 0.8) * r];
    return { right: right + Math.cos(a) * d * 1.4, down: down + Math.sin(a) * d };
  };
  // Two roads of street lamps, the windows, and farms out in the fields.
  lights(0.95, [
    ...many(44, (i) => ({ right: right - 460 + i * 21, down: down + 74 - i * 3.6 + Math.sin(i / 5) * 24, bright: 1.1 })),
    ...many(26, (i) => ({ right: right + 96 - i * 7 + Math.sin(i / 4) * 16, down: down + 190 - i * 24, bright: 1.1 })),
  ]);
  lights(0.7, many(120, () => ({ ...around(170), bright: 0.5 + rand() * 0.7 })));
  lights(0.6, many(60, () => ({ right: -900 + rand() * 1000, down: -900 + rand() * 1000, bright: 0.35 + rand() * 0.35 })));
}

// ---------------------------------------------------------------------------
// The ridge
// ---------------------------------------------------------------------------

/** A flat piece of ground with this outline (floor cm), `h` metres up. */
function floorShape(outline: readonly Vec[], material: THREE.Material, h = 0): THREE.Mesh {
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x * M, -p.y * M)));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  m.rotation.x = -Math.PI / 2;
  m.position.y = h;
  m.receiveShadow = true;
  return m;
}

const smooth = (points: readonly Vec[], n: number): Vec[] =>
  new THREE.SplineCurve(points.map((p) => new THREE.Vector2(p.x, p.y))).getPoints(n).map((p) => ({ x: p.x, y: p.y }));

function buildGround({ scene, statics }: Site) {
  const map = needlesTexture();
  map.repeat.set(1 / 3, 1 / 3);
  const edge = smooth(RIDGE, 120);
  const [first, last] = [edge[0], edge[edge.length - 1]];
  scene.add(floorShape([...edge, { x: last.x, y: 3200 }, { x: 3200, y: 3200 }, { x: 3200, y: first.y }], new THREE.MeshStandardMaterial({ map, roughness: 0.95 })));

  // Stones along the edge, so the ground ends on something.
  const k = new Kit();
  const rand = seeded(13);
  const greys = ['#8f89a3', '#9f99b2', '#7f7993'];
  edge.forEach((p, i) => {
    if (i < 12 || i > 108) return;
    const s = 0.1 + rand() * 0.14;
    k.add('matte', G.ball(s, 9, 7), greys[i % 3], { x: p.x * M + (rand() - 0.6) * 0.12, y: s * 0.2, z: p.y * M, sx: 1.2, sy: 0.7, ry: rand() * 3 });
  });
  // The railing: three posts and two rails along the end of the ridge.
  const { x, y0, y1 } = RAILING;
  for (const y of [y0, (y0 + y1) / 2, y1]) k.add('toy', G.cyl(0.045, 0.05, 1.0, 10), PAL.woodDark, { x: x * M, y: 0.5, z: y * M });
  for (const h of [0.5, 0.9]) k.add('toy', G.cyl(0.032, 0.032, (y1 - y0 + 30) * M, 10), PAL.woodMid, { x: x * M, y: h, z: ((y0 + y1) / 2) * M, rx: Math.PI / 2 });
  statics.add(k.build());
}

/** Pines behind the cart and past the trail. Only their trunks are in the picture, so that's all there is of them. */
function buildTrees({ statics }: Site) {
  const k = new Kit();
  const rand = seeded(71);
  const tree = (p: Vec) => {
    const r = 0.13 + rand() * 0.09;
    const h = 6.4 + rand() * 1.8;
    k.add('matte', G.cyl(r * 0.7, r, h, 10), ['#9a8280', '#a58d88', '#8f7879'][Math.floor(rand() * 3)], { x: p.x * M, y: h / 2, z: p.y * M });
    // Ferns at its foot.
    for (let i = 0; i < 3; i++) {
      const a = rand() * Math.PI * 2;
      const s = 0.16 + rand() * 0.16;
      k.add('matte', G.ball(s, 9, 7), ['#6f9f86', '#83ae92', '#5f8f80'][i], { x: p.x * M + Math.cos(a) * 0.34, y: s * 0.5, z: p.y * M + Math.sin(a) * 0.34, sy: 0.75 });
    }
  };
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 9; i++) {
      const right = 60 + i * 118 + (row % 2) * 60 + (rand() - 0.5) * 50;
      const down = -760 - row * 105 + (rand() - 0.5) * 50;
      tree(onScreen(right, down));
    }
  }
  for (const [right, down] of [[500, -520], [640, -600], [770, -480], [905, -380], [890, -190], [930, 20], [900, 230], [960, 420]]) tree(onScreen(right, down));
  statics.add(k.build());
}

/** The bamboo spring's corner: the same wash station as in town, its rack toward the cart. */
function buildSpring({ scene }: Site): THREE.Object3D {
  const wash = put(buildWashStation(), SPRING_AT.x, SPRING_AT.y);
  wash.scale.z = -1;
  scene.add(wash);
  return wash;
}

/** The campfire in the middle of the tables, and the woodpile Rabbit takes logs from. */
function buildFire({ scene, ticks }: Site, things: Things) {
  const fire = buildCampfire(FIRE.r * M);
  scene.add(put(fire.object, FIRE.x, FIRE.y));
  fire.object.updateMatrixWorld(true);
  ticks.push((dt, now) => fire.update(dt, now));
  things.fire = fire;
  const pile = put(buildWoodpile(), FIRE.wood.x, FIRE.wood.y);
  pile.rotation.y = FIRE.wood.face;
  scene.add(pile);
}

/** Where the trail runs, in `onScreen` terms, and how wide it is trodden. */
const TRAIL = { right0: 340, right1: 940, down0: -420, down1: 1080, wide: 250 };

/** Bare earth worn into the needles, its edges soft. */
function trailTexture(): THREE.CanvasTexture {
  const { right0, right1, down0, down1, wide } = TRAIL;
  const k = 1024 / (down1 - down0);
  const c = canvas(Math.round((right1 - right0) * k), 1024);
  const ctx = c.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#b8998a';
  ctx.globalAlpha = 0.13;
  // The same line drawn again and again, thinner each time, adds up to a soft edge.
  for (let w = wide * 1.25; w > wide * 0.72; w -= 9) {
    ctx.lineWidth = w * k;
    ctx.beginPath();
    ctx.moveTo((632 - right0) * k, (-150 - down0) * k);
    ctx.bezierCurveTo((640 - right0) * k, (40 - down0) * k, (606 - right0) * k, (150 - down0) * k, (616 - right0) * k, (400 - down0) * k);
    ctx.lineTo((640 - right0) * k, (down1 + 200 - down0) * k);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The trail the guests climb, and a lamp on a pole at its head, over the front of the line. */
function buildTrail({ scene, statics }: Site) {
  const { right0, right1, down0, down1 } = TRAIL;
  const earth = new THREE.Mesh(
    new THREE.PlaneGeometry((right1 - right0) * M, (down1 - down0) * M).rotateX(-Math.PI / 2).rotateY(Math.PI / 4),
    new THREE.MeshStandardMaterial({ map: trailTexture(), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  earth.receiveShadow = true;
  const centre = onScreen((right0 + right1) / 2, (down0 + down1) / 2);
  scene.add(put(earth, centre.x, centre.y));
  const k = new Kit();
  const glow = new Kit();
  const foot = onScreen(676, -262);
  const arm = onScreen(620, -240);
  const v = (p: Vec, h: number) => at(p.x, p.y, h);
  k.add('toy', G.between(v(foot, 0), v(foot, 232), 0.045), PAL.bamboo);
  k.add('toy', G.between(v(foot, 222), v(arm, 226), 0.03), PAL.bambooDark);
  const lamp = v(arm, 186);
  petromax(k, glow, lamp, 2.26);
  statics.add(k.build());
  scene.add(glow.build());
  warmLight(scene, lamp.clone().add(new THREE.Vector3(0.15, -0.1, 0.15)), '#ffe2bf', 6, 6.5);
  const below = onScreen(600, -120);
  scene.add(put(lightPool('#ffd6b0', 2.2, 0.16), below.x, below.y, 1.4));
}
