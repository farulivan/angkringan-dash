import * as THREE from 'three';
import type { DecorId, EventId, PerkId } from '../sim/content';
import { benches, type TableDef, type Vec } from '../sim/layout';
import type { Place } from '../sim/places';
import type { StallBuild } from '../sim/stall';
import { Character, seatOffset } from './actors/character';
import { OUTFITS } from './actors/outfits';
import { M } from './camera';
import type { CampfireModel } from './env/campfire';
import type { ColdBreath } from './env/cold';
import type { CampThings } from './env/campPerks';
import type { LampLight } from './env/headlamps';
import { STREET_Y, lightPool } from './env/ground';
import { MAT_TOP, buildBench, buildTable } from './env/props';
import { STALL, bambooFan, buildStall } from './env/stall';
import { STOOL_TOP, buildHelperCorner, buildWovenTray, type Busker, type StallCat, type TipBox } from './env/upgrades';
import { G, Kit, batchStatic } from './geom';
import { warmLight } from './lighting';
import { PAL, poolTexture, ringTexture } from './materials';
import type { GroundMist } from './mist';
import { PLAN_H, SEAT_TOP_Y, plan } from './plan';
import type { Reveals } from './reveal';
import type { Stage } from './stage';

/**
 * What building a place takes: the helpers that set things down on its floor plan, and the steps
 * every place shares (the cart, the tables). `places/town.ts` builds Town Park from these.
 */

/** Heights in centimetres, for setting things down and anchoring UI. */
export const HEIGHT = {
  ...PLAN_H,
  /** A seated guest's root, so the torso rests on the bench. */
  seated: seatOffset(SEAT_TOP_Y) * 100,
  /** The same on a stool in line, on the mat a step down on the street. */
  onStool: seatOffset(STREET_Y + MAT_TOP + STOOL_TOP) * 100,
  street: STREET_Y * 100,
  /** Top of a standing character's head. */
  head: 128,
};

/** The floor's height under a point, in cm. */
export function groundAt(x: number, y: number): number {
  return plan().ground(x, y);
}

/** A floor point at a height, in world metres. */
export function at(x: number, y: number, h = 0, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(x * M, h * M, y * M);
}

/** Set something down on a floor point, at a height. */
export function put<T extends THREE.Object3D>(o: T, x: number, y: number, h = 0): T {
  o.position.set(x * M, h * M, y * M);
  return o;
}

/** Set how strongly a pool of light glows on the floor. */
export function poolGlow(pool: THREE.Mesh, color: THREE.ColorRepresentation, strength: number) {
  (pool.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(strength);
}

/** A picture lying on the floor, `size` metres across, invisible until its opacity is raised. */
export function floorDecal(size: number, map: THREE.Texture): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}

// ---------------------------------------------------------------------------
// A place being built
// ---------------------------------------------------------------------------

export interface WorldOptions {
  /** Where the stall stands. */
  place: Place;
  /** The cart banner's second line. */
  name: string;
  /** What the stall has built: which tables stand, the perks' things, the decor. */
  build: StallBuild;
  /** Tonight's event, for the look some of them give the night. */
  event?: EventId;
  /** A perk on its first night: what it put in the stall stays hidden until `reveal`. */
  reveal?: PerkId;
  /** Decor on its first night, the stars having brought it last night: hidden the same way. */
  newDecor?: DecorId[];
}

/** What goes on in the stall, for the things that answer to it. */
export interface Live {
  /** Something is on the grill. */
  readonly cooking: boolean;
  /** A dish cooks on the helper's clay stove. */
  readonly helperBusy: boolean;
  /** Where Rabbit is. */
  readonly hero: Vec;
}

/** A place being built: what its builder works with, and where it leaves what the world animates. */
export interface Site {
  scene: THREE.Scene;
  stage: Stage;
  opts: WorldOptions;
  /** Scenery that never moves, batched into a few meshes once everything stands. */
  statics: THREE.Group;
  /** Tonight's new perk and decor, which pop in later. */
  reveals: Reveals;
  /** What moves on its own, frame by frame: the cook, the fan's blades, the bird in its cage. */
  ticks: ((dt: number, now: number, live: Live) => void)[];
}

export interface TableHandle {
  id: number;
  /** Built: a slot without its table is bare floor. */
  open: boolean;
  /** Table and benches, for the hover outline. */
  object: THREE.Object3D;
  /** A ring on the floor round the table, lit while it can take the group being placed. */
  ring: THREE.Mesh;
  /** A mood glow on the floor under the table. */
  aura: THREE.Mesh;
}

/** The angkringan cart, with Panda behind it. */
export interface Cart {
  group: THREE.Group;
  cook: Character;
  /** The light of the petromax under its front beam. */
  lamp: THREE.PointLight;
  /** Kettle spouts and the grill, where steam and smoke rise, in world metres. */
  steam: THREE.Vector3[];
  smoke: THREE.Vector3[];
}

/** What a builder hands back once its place stands. The perks' things are there if the stall has them. */
export interface Things {
  cart: Cart;
  tables: TableHandle[];
  /** Where the washing-up is done, for the hover outline. */
  wash: THREE.Object3D;
  /** Where steam rises off each table's teapot, once the stall serves teh nasgitel. */
  teaSteam: THREE.Vector3[];
  /** Each table's pile of peanut shells, by table, and how many shells it shows. */
  shells: Map<number, { show(n: number): void; n: number }>;
  /** Where music notes rise from the radio corner, in world metres. */
  radioNotes: THREE.Vector3[];
  busker?: Busker;
  /** Where notes rise from the busker, in world metres. */
  buskerNotes?: THREE.Vector3;
  /** Where smoke rises off the helper's clay stove. */
  angloSmoke?: THREE.Vector3;
  tipBox?: TipBox;
  /** The tip box's slot, in floor cm (h above the floor). */
  tipSlot?: Vec & { h: number };
  cat?: StallCat;
  /** The service bell on the cart, and where its dome is in the world. */
  bell?: { ring(): void; at: THREE.Vector3 };
  /** The campfire Rabbit feeds, in a place that has one. */
  fire?: CampfireModel;
  /** Where Rabbit takes its next log from, in world metres. */
  logs?: THREE.Vector3;
  /** What the Pine Forest's perks put up. */
  camp?: CampThings;
  /** Mist over the whole place, on a misty night. */
  mist?: GroundMist;
  /** On a freezing night, the breath of whoever is cold. */
  breath?: ColdBreath;
  /** What the headlamps light up, on a night with hikers. */
  lamps?: LampLight;
}

// ---------------------------------------------------------------------------
// Steps every place shares
// ---------------------------------------------------------------------------

/**
 * The angkringan cart with its lamp and its coals lit, and Panda at the grill. The cart is built
 * facing +X with its counter along +Z. Where a plan's counter runs the other way round, it stands
 * as its mirror image, so its dressed end faces the camera in every place.
 */
export function buildCart(site: Site): Cart {
  const { scene, opts, reveals } = site;
  const { cart, onCart } = plan();
  const { perks } = opts.build;
  const step = (to: Vec): Vec => ({ x: to.x - cart.x, y: to.y - cart.y });
  const out = step(onCart(1, 0));
  const along = step(onCart(0, 1));
  const mirrored = out.x * along.y - out.y * along.x < 0;
  const stall = buildStall('Angkringan', opts.name, { sateGrill: perks.burner > 0, mirrored });
  const group = put(stall.group, cart.x, cart.y);
  group.rotation.y = -Math.atan2(out.y, out.x);
  if (mirrored) group.scale.z = -1;
  scene.add(group);
  // The first burner's satay grill grows up out of the cart top.
  if (stall.sate && perks.burner === 1) reveals.piece('burner', stall.sate.object, { from: stall.sate.base });
  group.updateMatrixWorld(true);
  const inWorld = (p: THREE.Vector3) => p.clone().applyMatrix4(group.matrixWorld);

  const [petromaxAt, coalsAt] = stall.lamps.map(inWorld);
  const lamp = warmLight(scene, petromaxAt.add(new THREE.Vector3(out.x * 0.3, -0.3, out.y * 0.3)), '#ffe6c4', 5, 6.5);
  const coals = warmLight(scene, coalsAt, '#ffc49c', 1.3, 4);
  const coalBase = coals.intensity;
  const lit = onCart(120, 20);
  scene.add(put(lightPool('#ffd0a8', 2.4, 0.28), lit.x, lit.y));

  // The vendor: Panda in a lurik shirt behind the grill, fanning the charcoal, facing the guests.
  const cook = new Character({ species: 'panda', outfit: OUTFITS.cook });
  cook.root.position.copy(inWorld(stall.cookSpot));
  cook.root.rotation.y = Math.atan2(out.x, out.y);
  cook.grip(bambooFan());
  scene.add(cook.root);

  // The Desk Fan blows on the charcoal, so it glows hotter while anything cooks.
  const fanned = perks.fan > 0;
  site.ticks.push((dt, now, { cooking }) => {
    stall.update(now, cooking && fanned);
    // Panda works the grill harder while anything is cooking.
    cook.fanning = cooking;
    cook.update(dt, now);
    if (cooking) cook.body.position.y += Math.abs(Math.sin(now / 420)) * 0.012;
    if (opts.event === 'dampCharcoal') {
      // Damp charcoal sputters: the coal light dips now and then.
      const t = now / 1000;
      const dip = Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 7.1 + 1.3)) * 0.85;
      coals.intensity = coalBase * (1 - dip) * (0.9 + Math.random() * 0.1);
    } else {
      coals.intensity = coalBase * (cooking ? (fanned ? 1.6 : 1.25) : 1);
    }
  });
  return { group, cook, lamp, steam: stall.steam.map(inWorld), smoke: stall.smoke.map(inWorld) };
}

/** Bamboo Tray: spare trays hung by a loop of string on the cart's near front post, face to the guests. */
export function hangTrays({ opts, reveals }: Site, { group }: Cart) {
  const { tray: level } = opts.build.perks;
  const post = new THREE.Vector3(STALL.frontX - 0.04, 0, STALL.length / 2 - 0.08);
  const out = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
  const hang = (r: number, y: number) => {
    const tray = buildWovenTray(r);
    tray.position.copy(post).addScaledVector(out, 0.064).setY(y);
    tray.rotation.set(Math.PI / 2, Math.PI / 4, 0, 'YXZ');
    tray.name = 'perk:tray';
    const k = new Kit();
    const nail = post.clone().addScaledVector(out, 0.045).setY(y + r + 0.07);
    k.add('satin', G.between(nail, tray.position.clone().add(new THREE.Vector3(0, r - 0.01, 0)), 0.0035, 4), PAL.ink);
    k.add('satin', G.ball(0.009, 8, 6), PAL.steel, { x: nail.x, y: nail.y, z: nail.z });
    const string = k.build();
    group.add(tray, string);
    reveals.piece('tray', tray, { with: [string] });
  };
  if (level > 0) hang(0.2, 1.28);
  if (level > 1) hang(0.16, 1.72);
}

/** Burner II: the helper stands at `spot` with a clay stove in front of them, turned `turn` radians from facing +y. */
export function buildHelper({ scene, reveals, ticks }: Site, things: Things, spot: Vec, turn: number) {
  const corner = buildHelperCorner('kancil', turn);
  put(corner.object, spot.x, spot.y);
  corner.object.rotation.y = turn;
  corner.object.name = 'perk:burner';
  scene.add(corner.object);
  reveals.piece('burner', corner.object);
  corner.object.updateMatrixWorld(true);
  things.angloSmoke = corner.smokeFrom.clone().applyMatrix4(corner.object.matrixWorld);
  ticks.push((dt, now, { helperBusy }) => corner.update(dt, now, helperBusy));
}

/**
 * The tables built so far, each batched on its own so the one under the pointer can be outlined.
 * A slot not built yet is bare floor. `dress` sets on a table what this place serves there, before
 * it's batched, and `light` lights it.
 */
export function buildTables(site: Site, dress: (def: TableDef, table: THREE.Group) => void, light: (def: TableDef) => void): TableHandle[] {
  const { scene, reveals } = site;
  const { build, place } = site.opts;
  return plan().tables.map((def) => {
    const open = build.tables.includes(def.id);
    const table = new THREE.Group();
    if (open) {
      table.add(put(buildTable(def.size * M), def.x, def.y));
      for (const b of benches(def)) {
        const bench = put(buildBench(def.seats / 2), b.x, b.y);
        bench.rotation.y = b.alongX ? 0 : Math.PI / 2;
        table.add(bench);
      }
      dress(def, table);
    }
    const object = batchStatic(table);
    const ring = put(floorDecal((def.size + 150) * M, ringTexture()), def.x - 20, def.y - 20, 0.6);
    const aura = put(floorDecal((def.size + 190) * M, poolTexture()), def.x - 20, def.y - 20, 0.4);
    scene.add(object, ring, aura);
    if (open) {
      // New Table: the newest one grows up out of the floor, its benches and all.
      if (def.id === place.tableOrder[build.perks.table - 1]) reveals.piece('table', object, { from: at(def.x, def.y) });
      light(def);
    }
    return { id: def.id, open, object, ring, aura };
  });
}
