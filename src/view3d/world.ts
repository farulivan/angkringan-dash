import type Phaser from 'phaser';
import * as THREE from 'three';
import { IsoCamera, M, type ScreenPoint } from './camera';
import { PLAN_H, frameFor, gameView, passPoint, plan, setPlace } from './plan';
import { Stage } from './stage';
import { STALL, bambooFan, buildStall, type StallParts } from './env/stall';
import {
  BulbString,
  MAT_TOP,
  SEAT_TOP_Y,
  buildBananaPlant,
  buildBecak,
  buildBench,
  buildCrates,
  buildDish,
  buildFalloff,
  buildLampPost,
  buildMenuBoard,
  buildPlant,
  buildPole,
  buildQueueRunner,
  buildShopOpen,
  buildShopShut,
  buildShopfront,
  buildTable,
  buildWashStation,
  buildWaterJugs,
  type Food,
} from './env/props';
import { STREET_Y, buildDeck, buildStreet, buildTileFloor, lightPool } from './env/ground';
import { nightRig, warmLight } from './lighting';
import { Character, OUTFITS, SPECIES, seatOffset, type OutfitSpec } from './actors/character';
import { G, Kit, batchStatic } from './geom';
import { PAL, poolTexture, ringTexture } from './materials';
import { benches, tabletop, type Seat, type Vec } from '../sim/layout';
import { BOH, DECOR, HELPER_TURN, PERK_SPOTS, POLES, QUEUE_MAT, QUEUE_ROPE, QUEUE_SPOTS, ROOM, STALL_AT, STOOL_ACROSS, STREET_DROP, TIP_BOX, WASH_AT, stoolSpot, stoolTurn } from '../sim/places/townLayout';
import type { Place } from '../sim/places';
import type { DecorId, PerkId } from '../sim/content';
import type { StallBuild } from '../sim/stall';
import {
  SHELLS,
  STOOL_TOP,
  buildBareBulb,
  buildBusker,
  buildDeskBell,
  buildDeskFan,
  buildHelperCorner,
  buildPeanutBasket,
  buildPostLamp,
  buildRadioCorner,
  buildShellDish,
  buildStallCat,
  buildStool,
  buildTeaSet,
  buildTipBox,
  buildWovenTray,
  type Busker,
  type StallCat,
  type TipBox,
} from './env/upgrades';
import { buildBirdcage, buildDecorationFlags, buildFlowerPots } from './env/decor';

/** Heights in centimetres, for setting things down and anchoring UI. */
export const HEIGHT = {
  ...PLAN_H,
  /** A seated guest's root, so the torso rests on the bench. */
  seated: seatOffset(SEAT_TOP_Y) * 100,
  /** The same on a stool in line, on the mat a step down on the street. */
  onStool: seatOffset(STREET_Y + MAT_TOP + STOOL_TOP) * 100,
  /** The top of the line's mat, where the stools stand. */
  mat: (STREET_Y + MAT_TOP) * 100,
  street: -STREET_DROP,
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

/** How close Rabbit comes, in cm, before the stall cat wakes up and watches. */
const CAT_WAKES = 150;
/** The cat's bed is built life size; in the stall it stands larger, to be found at a glance. */
const CAT_SCALE = 1.2;

const put = <T extends THREE.Object3D>(o: T, x: number, y: number, h = 0): T => {
  o.position.set(x * M, h * M, y * M);
  return o;
};

// ---------------------------------------------------------------------------
// Guests' clothes
// ---------------------------------------------------------------------------

/**
 * The sim names ten outfits; this is what each one looks like. Two are batik shirts, the way an
 * evening crowd at a Yogyakarta angkringan dresses.
 */
const GUEST_OUTFITS: Record<string, OutfitSpec> = {
  hoodie: OUTFITS.hoodie,
  stripes: OUTFITS.stripes,
  overalls: OUTFITS.overalls,
  sweater: OUTFITS.batik,
  scarf: OUTFITS.scarf,
  dress: OUTFITS.batikSogan,
  vest: { top: PAL.periwinkle, legs: '#6f6888', shoes: '#a88a78', extra: 'collar', trim: PAL.cream },
  jacket: { top: '#a4b6d4', legs: '#6a6280', shoes: PAL.charcoal, extra: 'collar', trim: '#eef2f8' },
  tee: { top: PAL.rose, legs: '#7a7392', shoes: '#a88a78' },
  cardigan: OUTFITS.cardigan,
};

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

/** A guest's look. A shirt the same colour as the fur would read as one blob, so it swaps. */
export function guestOutfit(animal: string, outfit: string): OutfitSpec {
  const fur = (SPECIES[animal] ?? SPECIES.bear).fur;
  const pick = GUEST_OUTFITS[outfit] ?? OUTFITS.hoodie;
  tmpA.set(fur);
  tmpB.set(pick.top);
  const close = Math.abs(tmpA.r - tmpB.r) + Math.abs(tmpA.g - tmpB.g) + Math.abs(tmpA.b - tmpB.b) < 0.32;
  if (!close) return pick;
  return pick === OUTFITS.batik ? OUTFITS.stripes : OUTFITS.batik;
}

// ---------------------------------------------------------------------------
// Actors
// ---------------------------------------------------------------------------

interface Hop {
  from: Vec;
  to: Vec;
  /** Root heights at the start and end, absolute, in cm. */
  h0: number;
  h1: number;
  arc: number;
  t: number;
  dur: number;
  seat: Seat | null;
  /** Facing kept through the hop, for sitting back onto a seat; otherwise it faces the way it goes. */
  face: number | null;
  done?: () => void;
}

const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** A character on the floor plan, moved in centimetres: walking a path, hopping, or seated. */
export class Actor {
  readonly char: Character;
  x: number;
  y: number;
  /** Extra height over the ground while carried by the pointer. */
  lift = 0;
  face = 0;
  /** Where to face when standing still. */
  rest: number | null = null;
  seat: Seat | null = null;
  /** Height of the root this frame, absolute, in cm. */
  z = 0;
  paused = false;
  /** Overrides the pose for an actor whose position is set from outside, like the hero's. */
  walking: boolean | null = null;
  private lastX: number;
  private lastY: number;
  private path: Vec[] = [];
  private speed = 0;
  private arrive?: () => void;
  private hop: Hop | null = null;
  private ring: THREE.Mesh | null = null;

  constructor(char: Character, x: number, y: number) {
    this.char = char;
    this.x = this.lastX = x;
    this.y = this.lastY = y;
  }

  /** Put it somewhere without walking there. */
  place(x: number, y: number) {
    this.x = this.lastX = x;
    this.y = this.lastY = y;
  }

  get root() {
    return this.char.root;
  }

  get moving() {
    return this.path.length > 0 || this.hop !== null;
  }

  get hopping() {
    return this.hop !== null;
  }

  /** Once the hop under way lands, do `done` in place of whatever it was to lead to. */
  onLand(done: () => void) {
    if (this.hop) this.hop.done = done;
  }

  /** Walk through the points at `speed` cm/s. Standing up first if seated. */
  walk(points: Vec[], speed: number, onArrive?: () => void) {
    this.seat = null;
    this.hop = null;
    this.path = points.map((p) => ({ x: p.x, y: p.y }));
    this.speed = speed;
    this.arrive = onArrive;
    this.char.cadence = THREE.MathUtils.clamp(speed / 150, 1, 3);
  }

  /** Jump to a floor point (or onto a seat) in a short arc, facing `face` if given. */
  hopTo(to: Vec, opts: { dur: number; arc: number; seat?: Seat; face?: number }, done?: () => void) {
    this.path = [];
    this.arrive = undefined;
    const seat = opts.seat ?? null;
    this.hop = {
      from: { x: this.x, y: this.y },
      to: { x: to.x, y: to.y },
      h0: this.z,
      h1: seat ? (seat.h ?? HEIGHT.seated) : groundAt(to.x, to.y),
      arc: opts.arc,
      t: 0,
      dur: opts.dur,
      seat,
      face: opts.face ?? null,
      done,
    };
    this.seat = null;
    this.lift = 0;
  }

  /** Stop where it is and stand. */
  halt() {
    this.path = [];
    this.hop = null;
    this.arrive = undefined;
    this.seat = null;
  }

  /** A soft ring on the floor round the feet: selected, or being carried. */
  setRing(color: THREE.ColorRepresentation | null) {
    if (color === null) {
      if (this.ring) this.ring.visible = false;
      return;
    }
    if (!this.ring) {
      this.ring = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.9),
        new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
      );
      this.ring.rotation.x = -Math.PI / 2;
      this.ring.renderOrder = 2;
      this.char.root.add(this.ring);
    }
    this.ring.visible = true;
    (this.ring.material as THREE.MeshBasicMaterial).color.set(color);
  }

  update(dt: number, now: number) {
    if (!this.paused && this.hop) {
      const h = this.hop;
      h.t = Math.min(1, h.t + dt / h.dur);
      const k = THREE.MathUtils.smootherstep(h.t, 0, 1);
      this.x = h.from.x + (h.to.x - h.from.x) * k;
      this.y = h.from.y + (h.to.y - h.from.y) * k;
      this.z = h.h0 + (h.h1 - h.h0) * k + Math.sin(Math.PI * h.t) * h.arc;
      if (h.t >= 1) {
        this.hop = null;
        this.seat = h.seat;
        h.done?.();
      }
    } else if (!this.paused && this.path.length) {
      let budget = this.speed * dt;
      while (budget > 0 && this.path.length) {
        const p = this.path[0];
        const ex = p.x - this.x;
        const ey = p.y - this.y;
        const d = Math.hypot(ex, ey);
        if (d <= budget) {
          this.x = p.x;
          this.y = p.y;
          this.path.shift();
          budget -= d;
        } else {
          this.x += (ex / d) * budget;
          this.y += (ey / d) * budget;
          budget = 0;
        }
      }
      if (!this.path.length) {
        const cb = this.arrive;
        this.arrive = undefined;
        cb?.();
      }
    }
    if (!this.hop) this.z = this.seat ? (this.seat.h ?? HEIGHT.seated) : groundAt(this.x, this.y) + this.lift;

    // Face where it's going; at rest, face the seat's way or whatever it's attending to. An actor
    // moved from outside that is walking but hasn't moved this frame keeps its heading.
    const dx = this.x - this.lastX;
    const dy = this.y - this.lastY;
    this.lastX = this.x;
    this.lastY = this.y;
    const held = this.hop?.face ?? null;
    const moved = Math.hypot(dx, dy) > 0.05;
    const target = held ?? (moved ? Math.atan2(dx, dy) : this.walking ? null : this.seat ? this.seat.face : this.rest);
    if (target !== null) this.face = turn(this.face, target, Math.min(1, dt * 14));

    const c = this.char;
    c.pose = this.seat && !this.hop ? 'sit' : (this.walking ?? this.path.length > 0) ? 'walk' : 'stand';
    put(c.root, this.x, this.y, this.z);
    c.root.rotation.y = this.face;
    // The shadow stays on the ground under a hop or a carried guest, and shrinks with height.
    const above = this.z - groundAt(this.x, this.y);
    c.shadow.position.y = 0.005 - Math.max(0, above) * M;
    c.shadow.scale.setScalar(1 - Math.min(0.4, Math.max(0, above) / 150));
    if (this.ring) this.ring.position.y = 0.008 - Math.max(0, above) * M;
    c.update(dt, now);
  }
}

// ---------------------------------------------------------------------------
// The world
// ---------------------------------------------------------------------------

export interface WorldOptions {
  /** Where the stall stands. */
  place: Place;
  /** The cart banner's second line. */
  name: string;
  /** What the stall has built: which tables stand, the perks' things, the decor. */
  build: StallBuild;
  /** Drizzle: a cooler, damper night. */
  rain?: boolean;
  /** Full moon: a brighter key light. */
  moon?: boolean;
  /** Damp charcoal: the coals sputter. */
  flicker?: boolean;
  /** A perk on its first night: what it put in the stall stays hidden until `reveal`. */
  reveal?: PerkId;
  /** Decor on its first night, the stars having brought it last night: hidden the same way. */
  newDecor?: DecorId[];
}

/** Something in the stall for the first time tonight: a perk picked, or decor the stars brought. */
export type NewThing = PerkId | DecorId;

export interface TableHandle {
  id: number;
  /** Built: a slot without its table is bare deck. */
  open: boolean;
  /** Table and benches, for the hover outline. */
  object: THREE.Object3D;
  /** A ring on the floor round the table, lit while it can take the group being placed. */
  ring: THREE.Mesh;
  /** A mood glow on the floor under the table. */
  aura: THREE.Mesh;
}

/** A thing a perk or the stars put in the stall, popped in on its first night. */
interface PerkPiece {
  object: THREE.Object3D;
  /** Its scale standing in full. */
  scale: number;
  /**
   * For a piece built where it stands rather than round its own origin, the point it grows from,
   * in its parent's space.
   */
  from?: THREE.Vector3;
  /** What hangs off it and simply appears as it pops, like a tray's string. */
  with?: THREE.Object3D[];
  /** What it takes the place of, gone as it pops, like a shop's shutters as its window lights. */
  replaces?: THREE.Object3D[];
  /** The space it takes standing in full, in world metres. */
  box: THREE.Box3;
}

/** One piece of a new perk or decor coming in, for the scene to answer with a sparkle and a sound. */
export interface RevealBeat {
  /** Over the piece, in world metres. */
  at: THREE.Vector3;
  /** The space the piece takes; a bulb has none. */
  box?: THREE.Box3;
  /** Seconds after the reveal starts. */
  delay: number;
}

/** How long a piece takes to grow in, past full size and back, in seconds. */
export const POP_S = 0.45;
/** Seconds between the bulbs of a new string coming on. */
const BULB_STEP = 0.11;

/** A back ease that goes about an eighth past full size before it settles. */
function popEase(k: number): number {
  const c = 1.9;
  const u = k - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

/** Set how strongly a pool of light glows on the floor. */
function poolGlow(pool: THREE.Mesh, color: THREE.ColorRepresentation, strength: number) {
  (pool.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(strength);
}

const lerp = THREE.MathUtils.lerp;

function floorDecal(size: number, map: THREE.Texture, blending: THREE.Blending = THREE.NormalBlending): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}

/**
 * The 3D stall the game is played in: the cart, the dining area, the line on the street, and the
 * people. The shift scene drives it from the sim; this only builds things and animates them.
 */
export class World3D {
  readonly scene = new THREE.Scene();
  readonly iso: IsoCamera;
  readonly stage: Stage;
  readonly stall: StallParts;
  readonly cook: Character;
  readonly hero: Actor;
  readonly tables: TableHandle[] = [];
  readonly wash: THREE.Object3D;
  /** Kettle spouts and the grill, where steam and smoke rise, in world metres. */
  readonly steamFrom: THREE.Vector3[];
  readonly smokeFrom: THREE.Vector3[];
  /** Where steam rises off each table's teapot, once the stall serves teh nasgitel. */
  readonly teaSteam: THREE.Vector3[] = [];
  /** Where music notes rise from the radio corner, in world metres. */
  readonly radioNotes: THREE.Vector3[] = [];
  /** Where they rise from the busker, if the stall has one. */
  buskerNotes: THREE.Vector3 | null = null;
  /** Where smoke rises off the helper's clay stove, if the stall has Burner II. */
  angloSmoke: THREE.Vector3 | null = null;
  /** Panda works the grill harder while anything is cooking. */
  cooking = false;
  /** The helper fans hard while a dish cooks on the clay stove. */
  helperBusy = false;
  /** Runs at the end of each 3D frame, after the characters have moved. */
  onFrame?: (dt: number, now: number) => void;
  private readonly actors = new Set<Actor>();
  private readonly strings: BulbString[] = [];
  /** Each table's pile of peanut shells, and how many shells it shows. */
  private readonly shellPiles = new Map<number, { show(n: number): void; n: number }>();
  /**
   * What the perks and the decor added that moves on its own: the fan's blades, the bell's
   * shiver, the tip box's jump, the bird in its cage.
   */
  private readonly perkUpdates: ((dt: number, now: number) => void)[] = [];
  /** The Tip Box at the front edge of the deck. */
  private tipBox: TipBox | null = null;
  private busker: Busker | null = null;
  private cat: StallCat | null = null;
  /** Tonight's new perk and decor, each until it has been revealed. */
  private readonly revealing: Set<NewThing>;
  /** What each of them put in the stall, for the reveal on its first night. */
  private readonly pieces = new Map<NewThing, PerkPiece[]>();
  /** Pieces growing in, each with the time since it started (negative while it waits its turn). */
  private readonly pops: { piece: PerkPiece; t: number }[] = [];
  /** A new string of lights, dark until the reveal lights it bulb by bulb. */
  private newString: { string: BulbString; t: number | null } | null = null;
  /** What new lights add to the night, turned up from none to all as their bulbs come on. */
  private readonly warmUp: ((k: number) => void)[] = [];
  /** The service bell on the cart, and where its dome is in the world. */
  private bell: { ring(): void; at: THREE.Vector3 } | null = null;
  /** A fan blows on the charcoal, so it glows hotter while anything cooks. */
  private fanned = false;
  private readonly heroRing: THREE.Mesh;
  private readonly coals: THREE.PointLight;
  private readonly coalBase: number;
  private readonly flicker: boolean;
  private readonly baseTarget: { x: number; y: number };
  private shakeLeft = 0;
  private shakeAmp = 0;
  /** Honey rings on the floor round the cart and the wash station, lit while one is hovered. */
  private readonly spots: Record<'kitchen' | 'tub', THREE.Mesh>;
  private lit: 'kitchen' | 'tub' | null = null;

  constructor(game: Phaser.Game, opts: WorldOptions) {
    // Everything below asks the plan for its points, so it has to know the place first.
    setPlace(opts.place);
    this.stage = Stage.get(game);
    this.iso = new IsoCamera(gameView());
    this.revealing = new Set([...(opts.newDecor ?? []), ...(opts.reveal ? [opts.reveal] : [])]);
    const scene = this.scene;
    // A perk's things, and the decor's, are batched with the scenery, except on their first
    // night, when they stand on their own so they can pop in.
    const keep = (id: NewThing, o: THREE.Object3D, batch: THREE.Object3D) => {
      if (!this.revealing.has(id)) {
        batch.add(o);
        return;
      }
      scene.add(o);
      this.piece(id, o);
    };
    const center = new THREE.Vector3((ROOM.w / 2) * M, 0, (ROOM.d / 2) * M);
    const rig = nightRig(scene, this.stage.renderer, center, this.stage.quality);
    // The night grows brighter as the stall earns its lights. Night 1 stays light enough to read
    // every guest and bubble; the warm pools under the bulbs do the rest.
    const dims = [0.8, 0.92, 1];
    const dim = dims[opts.build.perks.lights] ?? 1;
    rig.hemi.intensity *= dim;
    rig.moon.intensity *= 0.5 + dim / 2;
    if (opts.rain) {
      rig.hemi.color.set('#b4b8ea');
      rig.hemi.intensity *= 0.92;
      scene.fog = new THREE.Fog('#454a6e', 30, 58);
    }
    if (opts.moon) rig.moon.intensity *= 1.45;
    // On the lights' first night the stall opens as dim as the night before, and warms up as the
    // new bulbs come on.
    const glow = (set: (k: number) => void) => {
      if (this.revealing.has('lights')) this.warmUp.push(set);
    };
    {
      const was = dims[opts.build.perks.lights - 1] ?? dim;
      const hemi = rig.hemi.intensity;
      const moon = rig.moon.intensity;
      glow((k) => {
        rig.hemi.intensity = hemi * lerp(was / dim, 1, k);
        rig.moon.intensity = moon * lerp((0.5 + was / 2) / (0.5 + dim / 2), 1, k);
      });
    }
    this.baseTarget = gameView().target;
    this.iso.frame = frameFor;
    const statics = new THREE.Group();

    const falloff = buildFalloff(15);
    falloff.position.set(center.x, STREET_Y + 0.01, center.z);
    scene.add(buildStreet(), falloff, buildDeck(ROOM.w * M, ROOM.d * M));
    statics.add(buildTileFloor(BOH.w * M, ROOM.d * M));

    // Kampung shops across the street behind both back edges fill the top of the frame. They
    // stay shut until the stall is known well enough to keep the street up late, and on that
    // first night each window and door lights up in turn.
    const lightsUp = this.revealing.has('shopLights');
    const open = opts.build.decor.includes('shopLights') && !lightsUp;
    const shops: [number, number, number, string, string, boolean][] = [
      [1.6, -1.1, 3.3, '#6f8590', PAL.rose, false],
      [4.6, -1.1, 3.8, '#86728d', PAL.sage, false],
      [7.5, -1.1, 3.1, '#6e7a9a', PAL.butter, false],
      [-1.1, 1.4, 3.6, '#7a7a96', PAL.peach, true],
      [-1.1, 4.2, 3.2, '#6c8288', PAL.lilac, true],
    ];
    shops.forEach(([x, z, h, wall, trim, side], i) => {
      const w = side ? 2.6 : 2.7;
      const place = (o: THREE.Object3D) => {
        o.position.set(x, STREET_Y, z);
        if (side) o.rotation.y = Math.PI / 2;
        return o;
      };
      statics.add(place(buildShopfront(w, h, wall)));
      if (!open && !lightsUp) {
        statics.add(place(buildShopShut(w, h, trim)));
        return;
      }
      const lit = buildShopOpen(w, h, trim, i);
      const frame = place(new THREE.Group());
      frame.add(lit.window, lit.door);
      scene.add(place(lit.spill));
      if (open) {
        statics.add(frame);
        return;
      }
      // On the night they light up, the shutters stand by themselves, to go as the window lights.
      const shut = place(buildShopShut(w, h, trim));
      scene.add(shut, frame);
      this.piece('shopLights', lit.window, lit.windowAt, undefined, [shut]);
      this.piece('shopLights', lit.door, lit.doorAt, [lit.spill]);
    });

    // The angkringan cart on the back-left wall, its counter facing the dining area.
    this.stall = buildStall('Angkringan', opts.name, { sateGrill: opts.build.perks.burner > 0 });
    put(this.stall.group, STALL_AT.x, STALL_AT.y);
    scene.add(this.stall.group);
    // The first burner's satay grill grows up out of the cart top.
    const sate = this.stall.sate;
    if (sate && opts.build.perks.burner === 1) this.piece('burner', sate.object, sate.base);
    const [petromaxAt, coalsAt] = this.stall.lamps.map((p) => p.clone().add(this.stall.group.position));
    warmLight(rig, scene, petromaxAt.clone().add(new THREE.Vector3(0.3, -0.3, 0)), '#ffe6c4', 5, 6.5);
    this.coals = warmLight(rig, scene, coalsAt, '#ffc49c', 1.3, 4);
    this.coalBase = this.coals.intensity;
    this.flicker = !!opts.flicker;
    const counterPool = lightPool('#ffd0a8', 2.4, 0.28);
    put(counterPool, STALL_AT.x + 120, STALL_AT.y + 20);
    scene.add(counterPool);
    // The vendor: Panda in a lurik shirt behind the grill, fanning the charcoal.
    this.cook = new Character({ species: 'panda', outfit: OUTFITS.cook });
    this.cook.root.position.copy(this.stall.cookSpot).add(this.stall.group.position);
    this.cook.root.rotation.y = Math.PI / 2;
    this.cook.grip(bambooFan());
    scene.add(this.cook.root);

    // The cart's footprint is too big to outline cleanly, so hovering it lights a ring on the
    // floor instead; the wash station gets one too, to match.
    this.spots = { kitchen: floorDecal(3.4, ringTexture()), tub: floorDecal(2.6, ringTexture()) };
    put(this.spots.kitchen, STALL_AT.x + 30, STALL_AT.y + 10, 0.7);
    put(this.spots.tub, WASH_AT.x + 25, WASH_AT.y, 0.7);
    for (const m of Object.values(this.spots)) {
      (m.material as THREE.MeshBasicMaterial).color.set('#ffd27a');
      m.visible = false;
      scene.add(m);
    }

    // The washing-up corner by the cart's back end, on the staff tiles. Storage fills the corner.
    this.wash = put(buildWashStation(), WASH_AT.x, WASH_AT.y);
    scene.add(this.wash);
    warmLight(rig, scene, at(WASH_AT.x + 85, WASH_AT.y + 20, 190), '#e6ecff', 2.2, 3.5);
    const crates = put(buildCrates(), 50, 70);
    crates.rotation.y = 0.25;
    const crates2 = put(buildCrates(), 55, 215);
    crates2.rotation.y = -0.15;
    const jugs = put(buildWaterJugs(), 175, 34);
    jugs.rotation.y = Math.PI / 2;
    statics.add(crates, crates2, jugs);

    // Decor the run's stars have earned. A regular's becak parks on the street past the
    // front-right edge, where nothing is ever clicked.
    const build = opts.build;
    const decor = new Set(build.decor);
    if (decor.has('becak')) {
      const becak = put(buildBecak(), ROOM.w + 195, 590, STREET_Y * 100);
      becak.rotation.y = 0.15;
      keep('becak', becak, statics);
    }
    if (decor.has('banana')) {
      const banana = put(buildBananaPlant(1), DECOR.banana.x, DECOR.banana.y);
      banana.rotation.y = 0.4;
      keep('banana', banana, statics);
    }
    if (decor.has('snakePlant')) keep('snakePlant', put(buildPlant(1.05), DECOR.snakePlant.x, DECOR.snakePlant.y), statics);
    // Potted flowers on the street past the right edge, turned to show the camera all three.
    if (decor.has('flowers')) {
      const flowers = buildFlowerPots();
      put(flowers.object, DECOR.flowers.x, DECOR.flowers.y, groundAt(DECOR.flowers.x, DECOR.flowers.y));
      flowers.object.rotation.y = Math.PI / 4;
      flowers.object.name = 'decor:flowers';
      scene.add(flowers.object);
      this.piece('flowers', flowers.object);
      this.perkUpdates.push((dt, now) => flowers.update(dt, now / 1000));
    }
    // The perkutut on the back strip, its cage hanging to the left of the stand as the camera
    // sees it, the bird facing the room.
    if (decor.has('birdcage')) {
      const bird = buildBirdcage();
      put(bird.object, DECOR.birdcage.x, DECOR.birdcage.y);
      bird.object.rotation.y = Math.PI / 4;
      bird.object.name = 'decor:birdcage';
      scene.add(bird.object);
      this.piece('birdcage', bird.object);
      this.perkUpdates.push((dt, now) => bird.update(dt, now / 1000));
    }

    // The tables built so far, each batched on its own so the one under the pointer can be
    // outlined. A slot not built yet is bare deck. Tea and peanuts, once the stall offers them,
    // stand on every table, the ones built later too. The strings of lights, once there are any,
    // put a warm pool over each table; before them, the lone bulb lights the first two.
    const lights = build.perks.lights;
    const onTable = HEIGHT.tableTop;
    for (const def of plan().tables) {
      const open = build.tables.includes(def.id);
      const group = new THREE.Group();
      if (open) {
        group.add(put(buildTable(def.size * M), def.x, def.y));
        for (const b of benches(def)) {
          const bench = put(buildBench(def.seats / 2), b.x, b.y);
          bench.rotation.y = b.alongX ? 0 : Math.PI / 2;
          group.add(bench);
        }
        const top = tabletop(def.size);
        if (build.perks.tea) {
          const tea = buildTeaSet(def.seats, top.tea.r * M);
          keep('tea', put(tea.object, def.x + top.tea.x, def.y + top.tea.y, onTable), group);
          this.teaSteam.push(tea.steam.add(at(def.x + top.tea.x, def.y + top.tea.y, onTable)));
        }
        if (build.perks.peanuts) {
          keep('peanuts', put(buildPeanutBasket(top.peanuts.r * M), def.x + top.peanuts.x, def.y + top.peanuts.y, onTable), group);
          // The shells pile up through the night, so the pile stays out of the table's batch.
          const shells = buildShellDish();
          keep('peanuts', put(shells.saucer, def.x + top.shells.x, def.y + top.shells.y, onTable), group);
          scene.add(put(shells.pile, def.x + top.shells.x, def.y + top.shells.y, onTable));
          this.shellPiles.set(def.id, { show: shells.show, n: 0 });
        }
      }
      const object = batchStatic(group);
      scene.add(object);
      const ring = floorDecal((def.size + 150) * M, ringTexture());
      put(ring, def.x - 20, def.y - 20, 0.6);
      const aura = floorDecal((def.size + 190) * M, poolTexture());
      put(aura, def.x - 20, def.y - 20, 0.4);
      scene.add(ring, aura);
      this.tables.push({ id: def.id, open, object, ring, aura });
      if (!open) continue;
      // New Table: the newest one grows up out of the deck, its benches and all.
      if (this.revealing.has('table') && def.id === opts.place.tableOrder[build.perks.table - 1]) this.piece('table', object, at(def.x, def.y));
      const bright = [0, 1.6, 1.9];
      if (lights) {
        const bulb = warmLight(rig, scene, at(def.x, def.y, 230), '#ffd6b0', bright[lights], 4);
        glow((k) => (bulb.intensity = lerp(bright[lights - 1], bright[lights], k)));
      }
      const strength = [0.06, 0.14, 0.17];
      const pool = put(lightPool('#ffd6b0', 1.3, strength[lights]), def.x, def.y, 1.2);
      scene.add(pool);
      glow((k) => poolGlow(pool, '#ffd6b0', lerp(strength[lights - 1], strength[lights], k)));
    }

    // The line: a woven mat on the street outside the front-left edge, the menu board at its end.
    const runner = buildQueueRunner(QUEUE_MAT.length * M, QUEUE_MAT.width * M, (QUEUE_ROPE.y - QUEUE_MAT.y) * M, QUEUE_ROPE.posts.map((x) => (x - QUEUE_MAT.x) * M));
    statics.add(put(runner, QUEUE_MAT.x, QUEUE_MAT.y, STREET_Y * 100));
    const board = put(buildMenuBoard(), DECOR.board.x, DECOR.board.y, STREET_Y * 100);
    board.rotation.y = Math.PI / 4;
    statics.add(board);
    // Decoration flags along the rope, one string between each pair of posts, each popping in on
    // its own.
    if (decor.has('flags')) {
      const flags = buildDecorationFlags(QUEUE_ROPE.posts.map((x) => (x - QUEUE_MAT.x) * M), (QUEUE_ROPE.y - QUEUE_MAT.y) * M);
      put(flags.object, QUEUE_MAT.x, QUEUE_MAT.y, STREET_Y * 100);
      flags.object.name = 'decor:flags';
      scene.add(flags.object);
      for (const s of flags.strings) this.piece('flags', s);
      this.perkUpdates.push((dt, now) => flags.update(dt, now / 1000));
    }
    // Queue Stools: a row of stools ready at each place in line, each set down by hand.
    if (build.perks.stools) {
      QUEUE_SPOTS.forEach((_, row) => {
        STOOL_ACROSS.forEach((__, i) => {
          const at = stoolSpot(row, i);
          const stool = put(buildStool(), at.x, at.y, HEIGHT.mat);
          stool.rotation.y = stoolTurn(row, i);
          keep('stools', stool, statics);
        });
      });
    }
    // Tip Box: at the front edge of the deck, where every diner walks out.
    if (build.perks.tipjar) {
      const box = buildTipBox(build.perks.tipjar > 1);
      put(box.object, TIP_BOX.x, TIP_BOX.y);
      box.object.name = 'perk:tipjar';
      scene.add(box.object);
      this.piece('tipjar', box.object);
      this.tipBox = box;
      this.perkUpdates.push((dt) => box.update(dt));
    }
    // Old Radio: a corner on the back strip, turned to face the camera.
    if (build.perks.radio) {
      const corner = buildRadioCorner(build.perks.radio > 1);
      const spot = PERK_SPOTS.radio;
      put(corner.object, spot.x, spot.y);
      corner.object.rotation.y = Math.PI / 4;
      corner.object.name = 'perk:radio';
      scene.add(corner.object);
      this.piece('radio', corner.object);
      corner.object.updateMatrixWorld(true);
      for (const p of corner.notesFrom) this.radioNotes.push(p.clone().applyMatrix4(corner.object.matrixWorld));
      this.perkUpdates.push((_, now) => corner.update(now));
    }
    // Street Musician: on the street past the right edge, playing to the camera and a little
    // toward the tables.
    if (build.perks.busker) {
      const b = buildBusker('goat');
      const spot = PERK_SPOTS.busker;
      put(b.object, spot.x, spot.y, groundAt(spot.x, spot.y));
      b.object.rotation.y = Math.PI / 4 - 0.3;
      b.object.name = 'perk:busker';
      scene.add(b.object);
      this.piece('busker', b.object);
      b.object.updateMatrixWorld(true);
      this.buskerNotes = b.notesFrom.clone().applyMatrix4(b.object.matrixWorld);
      this.busker = b;
      this.perkUpdates.push((dt, now) => b.update(dt, now));
    }
    // The stall cat: asleep in its bed past the cart's far end, until Rabbit comes close.
    if (build.perks.cat) {
      const cat = buildStallCat();
      const spot = PERK_SPOTS.cat;
      put(cat.object, spot.x, spot.y);
      cat.object.rotation.y = Math.PI / 4;
      cat.object.scale.setScalar(CAT_SCALE);
      cat.object.name = 'perk:cat';
      scene.add(cat.object);
      this.piece('cat', cat.object);
      this.cat = cat;
      const look = new THREE.Vector3();
      this.perkUpdates.push((dt, now) => {
        const near = Math.hypot(this.hero.x - spot.x, this.hero.y - spot.y) < CAT_WAKES;
        cat.update(dt, now, near ? at(this.hero.x, this.hero.y, 95, look) : null);
      });
    }
    // Burner II: the helper at a clay stove on the staff tiles, facing the cart.
    if (build.perks.burner > 1) {
      const corner = buildHelperCorner('kancil');
      put(corner.object, PERK_SPOTS.helper.x, PERK_SPOTS.helper.y);
      corner.object.rotation.y = HELPER_TURN;
      corner.object.name = 'perk:burner';
      scene.add(corner.object);
      this.piece('burner', corner.object);
      corner.object.updateMatrixWorld(true);
      this.angloSmoke = corner.smokeFrom.clone().applyMatrix4(corner.object.matrixWorld);
      this.perkUpdates.push((dt, now) => corner.update(dt, now, this.helperBusy));
    }

    // A petromax on a bamboo pole by the entrance. Strings of bulbs come with the String Lights
    // perk: the first across the dining area, the second along the back. None runs along the
    // back-left wall: it would hang in front of the cart's banner.
    const lamp = buildLampPost();
    put(lamp.group, DECOR.lamp.x, DECOR.lamp.y, STREET_Y * 100);
    lamp.group.rotation.y = -Math.PI / 4;
    lamp.group.updateMatrixWorld(true);
    statics.add(lamp.group);
    warmLight(rig, scene, lamp.group.localToWorld(lamp.light.clone()).add(new THREE.Vector3(0, 0.1, 0)), '#ffe2bf', 6, 7);
    const poleH = 4.3;
    const top = (p: Vec) => new THREE.Vector3(p.x * M, poleH - 0.1, p.y * M);
    const [back, right, left] = POLES;
    if (lights >= 1) {
      const fresh = lights > 1 ? [back] : [right, left];
      for (const p of lights > 1 ? POLES : [right, left]) {
        const pole = put(buildPole(poleH), p.x, p.y);
        if (fresh.includes(p)) keep('lights', pole, statics);
        else statics.add(pole);
      }
      this.strings.push(new BulbString(top(left), top(right), 0.75, 0.62, 3));
      if (lights > 1) {
        // The second string runs along the back, above most frames. What the player sees of it is
        // a hurricane lamp on each of the line's rope posts, and the warm light they throw on the
        // mat. A point light of their own would cost every lit surface another light on a full
        // night, so the mat takes a pool, and the lamps' glow and the lamp post at the mat's end
        // do the rest.
        this.strings.push(new BulbString(top(back), top(right), 0.4, 0.6, 0));
        for (const x of QUEUE_ROPE.posts) keep('lights', put(buildPostLamp().object, QUEUE_MAT.x + x, QUEUE_ROPE.y, STREET_Y * 100), statics);
        const pool = put(lightPool('#ffd6b0', 2.4, 0.2), QUEUE_MAT.x + 330, QUEUE_MAT.y - 10, STREET_Y * 100 + 3.2);
        scene.add(pool);
        glow((k) => poolGlow(pool, '#ffd6b0', 0.2 * k));
      }
      for (const s of this.strings) scene.add(s.group);
      if (this.revealing.has('lights')) {
        // Its wire goes up once the new poles stand, and the bulbs come on after.
        const string = this.strings[lights > 1 ? 1 : 0];
        string.light(0);
        string.group.visible = false;
        this.newString = { string, t: null };
      }
    } else {
      // Night 1's light: one bare bulb on a pole lashed out from the cart's front beam, over the
      // two first tables.
      const y = 650;
      const lone = buildBareBulb(at(STALL_AT.x + 92, y, 276), at(445, y, 262), at(STALL_AT.x - 12, y, 324));
      statics.add(lone.object);
      warmLight(rig, scene, lone.bulb, '#ffd9a8', 4.2, 5.5);
      scene.add(put(lightPool('#ffd6b0', 2.3, 0.2), 455, y, 1.2));
    }

    // Rabbit, the player, with a soft ring underfoot so the eye finds them first.
    const sandals = opts.build.perks.sandals;
    const rabbit = new Character({ species: 'rabbit', outfit: OUTFITS.hero, hat: 'headband', feet: sandals > 1 ? 'bouncy' : sandals ? 'sandals' : undefined });
    this.heroRing = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({ map: ringTexture(), color: '#fff0e6', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    );
    this.heroRing.rotation.x = -Math.PI / 2;
    this.heroRing.position.y = 0.006;
    this.heroRing.renderOrder = 2;
    rabbit.root.add(this.heroRing);
    scene.add(rabbit.root);
    this.hero = new Actor(rabbit, 0, 0);

    this.buildCartPerks(opts.build);
    scene.add(batchStatic(statics));
    // Tonight's new perk and decor keep out of sight behind the night's card until `reveal`.
    for (const id of this.revealing) {
      for (const p of this.pieces.get(id) ?? []) {
        p.object.visible = false;
        for (const o of p.with ?? []) o.visible = false;
      }
    }
    for (const set of this.warmUp) set(0);
    this.steamFrom = this.stall.steam.map((p) => p.clone().add(this.stall.group.position));
    this.smokeFrom = this.stall.smoke.map((p) => p.clone().add(this.stall.group.position));

    this.stage.show({ scene, camera: this.iso.camera, update: (dt, now) => this.update(dt, now) });
  }

  /**
   * What the perks add to the cart, in the cart's own metres (+X toward the guests, Z along it).
   * Panda's head, the banner and the tarp hide most of the back of the cart from the camera, so
   * each thing stands where it shows: the fan behind the stove, facing the room across the coals,
   * the bell on the front edge where Rabbit hands in orders, the spare trays on the near post.
   */
  private buildCartPerks(build: StallBuild) {
    const perk = build.perks;
    const cart = this.stall.group;
    if (perk.fan) {
      // Behind the charcoal stove on a wooden box, so its head clears the kettles: it blows across
      // the coals toward the room, and the camera sees its face.
      const box = new Kit();
      box.add('toy', G.box(0.24, 0.16, 0.3, 0.014), PAL.woodMid, { y: 0.08 });
      for (const y of [0.035, 0.125]) box.add('toy', G.box(0.246, 0.024, 0.306, 0.006), PAL.woodDark, { y });
      const riser = box.build();
      riser.position.set(-0.2, STALL.counterY, 0.86);
      riser.name = 'perk:fan';
      const fan = buildDeskFan();
      fan.object.position.set(-0.2, STALL.counterY + 0.16, 0.86);
      fan.object.rotation.y = Math.PI / 2 - 0.25;
      fan.object.name = 'perk:fan';
      cart.add(riser, fan.object);
      this.piece('fan', riser);
      this.piece('fan', fan.object);
      this.fanned = true;
      this.perkUpdates.push((dt, now) => fan.update(dt, now, this.cooking));
    }
    if (perk.bell) {
      // On the front edge between the first two plates of the pass, in reach of Rabbit at the cart
      // and clear of Rabbit's ears from the camera.
      const bell = buildDeskBell();
      bell.object.position.set(0.68, STALL.counterY, -0.08);
      bell.object.name = 'perk:bell';
      cart.add(bell.object);
      this.piece('bell', bell.object);
      this.bell = { ring: bell.ring, at: new THREE.Vector3(0.68, STALL.counterY + 0.12, -0.08).add(cart.position) };
      this.perkUpdates.push((dt) => bell.update(dt));
    }
    if (perk.tray) {
      // Spare trays hung by a loop of string on the near front post, face to the room.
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
        cart.add(tray, string);
        this.piece('tray', tray, undefined, [string]);
      };
      hang(0.2, 1.28);
      if (perk.tray > 1) hang(0.16, 1.72);
    }
  }

  /** Note a thing tonight's new perk or decor put in the stall, to pop it in. */
  private piece(id: NewThing, object: THREE.Object3D, from?: THREE.Vector3, also?: THREE.Object3D[], replaces?: THREE.Object3D[]) {
    if (!this.revealing.has(id)) return;
    // A skinned character measures its box through its bind inverse, which only updateMatrixWorld
    // refreshes. Left as it was built at the origin, the box would land twice as far out.
    object.updateWorldMatrix(true, false);
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    const list = this.pieces.get(id) ?? [];
    list.push({ object, scale: object.scale.x, from, with: also, replaces, box });
    this.pieces.set(id, list);
  }

  /**
   * Bring in what a new perk or piece of decor put in the stall: each piece grows in after the one
   * before, and a new string of lights comes on bulb by bulb. Returns a beat for each, for the
   * scene's sparkles and sounds. The sandals, with nothing of their own to pop, get one beat at
   * Rabbit's feet.
   */
  reveal(id: NewThing): RevealBeat[] {
    if (!this.revealing.delete(id)) return [];
    // A perk with pieces all over the stall sweeps in across the screen, left to right; the parts
    // of one thing, like the fan and its stand, come in the order they were built.
    const across = (b: THREE.Box3) => Math.round((b.min.x + b.max.x - b.min.z - b.max.z) / 0.6);
    const pieces = [...(this.pieces.get(id) ?? [])].sort((a, b) => across(a.box) - across(b.box));
    const gap = pieces.length > 8 ? 0.06 : pieces.length > 1 ? 0.14 : 0;
    const beats: RevealBeat[] = pieces.map((piece, i) => {
      this.pops.push({ piece, t: -i * gap });
      const { box } = piece;
      return { at: box.getCenter(new THREE.Vector3()).setY(box.max.y), box: box.clone(), delay: i * gap };
    });
    const lit = id === 'lights' ? this.newString : null;
    if (lit) {
      const after = pieces.length * gap;
      lit.t = -after;
      for (let i = 0; i < lit.string.length; i++) beats.push({ at: lit.string.bulbAt(i), delay: after + (i + 1) * BULB_STEP });
    }
    // The box is all of Rabbit, so the label clears their head.
    if (!beats.length && id === 'sandals') beats.push({ at: at(this.hero.x, this.hero.y, 10), box: new THREE.Box3().setFromObject(this.hero.char.root), delay: 0 });
    return beats;
  }

  /** Where the tip box's slot is, in floor cm (h above the deck), if the stall has one. */
  get tipSlot(): { x: number; y: number; h: number } | null {
    const box = this.tipBox;
    if (!box) return null;
    return { x: TIP_BOX.x + box.slot.x * 100, y: TIP_BOX.y + box.slot.z * 100, h: box.slot.y * 100 };
  }

  /** Where the cat's zzz and hearts rise from, in world metres, if the stall has a cat. */
  get catHead(): THREE.Vector3 | null {
    return this.cat ? this.cat.head.clone().applyMatrix4(this.cat.object.matrixWorld) : null;
  }

  /** The cat is curled up asleep. */
  get catAsleep(): boolean {
    return !!this.cat?.asleep;
  }

  /** The streak grows: the cat purrs. */
  catPurr() {
    this.cat?.purr();
  }

  /** A grumpy guest won over: the busker hops and plays a flourish. */
  buskerCheer() {
    this.busker?.cheer();
  }

  /** A tip dropped into the box: it jumps, and the coins inside heap up to `full` (0 to 1). */
  tipIn(full: number) {
    this.tipBox?.clink();
    this.tipBox?.fill(full);
  }

  /** Where the service bell's dome is in the world, if the stall has one. */
  get bellAt(): THREE.Vector3 | null {
    return this.bell?.at ?? null;
  }

  /** Ring the service bell: the knob goes down and the dome shivers. */
  ringBell() {
    this.bell?.ring();
  }

  /** Where a ready plate waits on the pass, in floor cm (h is the counter top). */
  passPoint(i: number): { x: number; y: number; h: number } {
    return passPoint(i);
  }

  /** A guest, standing at a floor point. */
  addGuest(animal: string, outfit: string, x: number, y: number): Actor {
    const c = new Character({ species: SPECIES[animal] ? animal : 'bear', outfit: guestOutfit(animal, outfit) });
    const a = new Actor(c, x, y);
    this.scene.add(c.root);
    this.actors.add(a);
    a.update(0, performance.now());
    return a;
  }

  removeActor(a: Actor) {
    this.actors.delete(a);
    a.root.removeFromParent();
    disposeGeometry(a.root);
  }

  /** A dish or leftovers, added to the scene at the origin. */
  dish(food: Food): THREE.Group {
    const d = buildDish(food);
    this.scene.add(d);
    return d;
  }

  /** The Bamboo Tray, for carrying more than two plates at once. */
  tray(): THREE.Group {
    const g = buildWovenTray(0.22);
    this.scene.add(g);
    return g;
  }

  /** A guest at this table eats a peanut: one more shell on its pile. */
  nibble(tableId: number) {
    const pile = this.shellPiles.get(tableId);
    if (!pile || pile.n >= SHELLS) return;
    pile.show(++pile.n);
  }

  /** Take something out of the world for good. */
  drop(o: THREE.Object3D) {
    o.removeFromParent();
    disposeGeometry(o);
  }

  project(x: number, y: number, h = 0, out?: ScreenPoint): ScreenPoint {
    return this.iso.project(x, y, h, out);
  }

  /** Outline these objects (the hover highlight). An empty list clears it. */
  outline(objects: THREE.Object3D[]) {
    const fx = this.stage.postFx;
    if (!fx) return;
    const meshes: THREE.Object3D[] = [];
    for (const o of objects) o.traverse((m) => (m as THREE.Mesh).isMesh && m.visible && meshes.push(m));
    fx.outline.selection.set(meshes);
  }

  /** Light the floor ring round the cart or the wash station; null puts both out. */
  highlight(which: 'kitchen' | 'tub' | null) {
    this.lit = which;
  }

  shake(ms: number, intensity: number) {
    this.shakeLeft = ms / 1000;
    this.shakeAmp = intensity * 900;
  }

  setPaused(p: boolean) {
    for (const a of this.actors) a.paused = p;
    this.hero.paused = p;
  }

  private update(dt: number, now: number) {
    // After a resize the camera widens or heightens to the new screen before this frame draws.
    this.iso.sync();
    for (const s of this.strings) s.update(now);
    this.updateReveal(dt);
    this.stall.update(now, this.cooking && this.fanned);
    for (const u of this.perkUpdates) u(dt, now);
    this.cook.fanning = this.cooking;
    this.cook.update(dt, now);
    if (this.cooking) this.cook.body.position.y += Math.abs(Math.sin(now / 420)) * 0.012;
    for (const a of this.actors) a.update(dt, now);
    this.hero.update(dt, now);
    (this.heroRing.material as THREE.MeshBasicMaterial).opacity = 0.62 + Math.sin(now / 420) * 0.12;
    for (const [key, m] of Object.entries(this.spots)) {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity += ((this.lit === key ? 0.75 : 0) - mat.opacity) * Math.min(1, dt * 14);
      m.visible = mat.opacity > 0.01;
    }

    // Damp charcoal sputters: the coal light dips now and then.
    if (this.flicker) {
      const t = now / 1000;
      const dip = Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 7.1 + 1.3)) * 0.85;
      this.coals.intensity = this.coalBase * (1 - dip) * (0.9 + Math.random() * 0.1);
    } else {
      this.coals.intensity = this.coalBase * (this.cooking ? (this.fanned ? 1.6 : 1.25) : 1);
    }

    if (this.shakeLeft > 0) {
      this.shakeLeft -= dt;
      const a = this.shakeLeft > 0 ? this.shakeAmp : 0;
      this.iso.set({ target: { x: this.baseTarget.x + (Math.random() - 0.5) * a, y: this.baseTarget.y + (Math.random() - 0.5) * a } });
    }
    this.onFrame?.(dt, now);
  }

  /** Grow in the pieces of a new perk or decor, and light a new string. */
  private updateReveal(dt: number) {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i];
      pop.t += dt;
      if (pop.t < 0) continue;
      const { object, scale, from } = pop.piece;
      if (!object.visible) {
        object.visible = true;
        for (const o of pop.piece.with ?? []) o.visible = true;
        for (const o of pop.piece.replaces ?? []) o.visible = false;
      }
      const k = Math.min(1, pop.t / POP_S);
      const s = Math.max(0.001, popEase(k));
      object.scale.setScalar(scale * s);
      // A piece built where it stands grows from its own base, not its parent's origin.
      if (from) object.position.copy(from).multiplyScalar(1 - s);
      if (k >= 1) this.pops.splice(i, 1);
    }
    const lit = this.newString;
    if (lit && lit.t !== null) {
      lit.t += dt;
      if (lit.t < 0) return;
      lit.string.group.visible = true;
      lit.string.light(lit.t / BULB_STEP);
      const k = THREE.MathUtils.clamp(lit.t / (BULB_STEP * lit.string.length), 0, 1);
      for (const set of this.warmUp) set(THREE.MathUtils.smoothstep(k, 0, 1));
      if (k >= 1) {
        this.newString = null;
        this.warmUp.length = 0;
      }
    }
  }

  /** Stop drawing and free the GPU memory this world used. */
  dispose() {
    this.stage.clear();
    disposeTree(this.scene);
    this.scene.environment?.dispose();
  }
}

/**
 * Free the geometry under a node. Materials are left alone: characters and dishes share them,
 * and freeing one in use would make the renderer recompile its shader mid-shift.
 */
function disposeGeometry(root: THREE.Object3D) {
  root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
}

/**
 * Free the geometries, materials and textures under a node, except the materials every world
 * shares (marked `userData.shared`), which stay compiled for the next screen's world.
 */
function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      if (mat.userData.shared) continue;
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}
