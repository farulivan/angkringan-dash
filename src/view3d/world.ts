import type Phaser from 'phaser';
import * as THREE from 'three';
import { IsoCamera, M, type ScreenPoint } from './camera';
import { frameFor, gameView, passPoint, plan, setPlace } from './plan';
import { Stage } from './stage';
import { buildLog, type CampfireModel } from './env/campfire';
import { buildBackBasket, type BackBasket, type CampThings } from './env/campPerks';
import { buildDish, type Food } from './env/dishes';
import { SHELLS, buildWovenTray } from './env/upgrades';
import { Character } from './actors/character';
import { OUTFITS, guestOutfit } from './actors/outfits';
import { paces } from './actors/spacing';
import { batchStatic, disposeGeometry, frost } from './geom';
import { ringTexture } from './materials';
import { buildForest } from './places/forest';
import { buildTown } from './places/town';
import { Reveals, type NewThing, type RevealBeat } from './reveal';
import { HEIGHT, at, floorDecal, groundAt, put, type Site, type Things, type WorldOptions } from './site';
import type { Animal, EventId, OutfitId } from '../sim/content';
import type { Seat, Vec } from '../sim/layout';
import type { PlaceId } from '../sim/places';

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
  /** On a way shared with other guests: it keeps behind whoever is in front, at `pace` of its speed. */
  inFile = false;
  pace = 1;
  /** Out of the fire's warmth on a freezing night, so its breath shows. */
  cold = false;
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

  /** The point it's walking to, while it walks. */
  get next(): Vec | undefined {
    return this.path[0];
  }

  /** Once the hop under way lands, do `done` in place of whatever it was to lead to. */
  onLand(done: () => void) {
    if (this.hop) this.hop.done = done;
  }

  /** Walk through the points at `speed` cm/s, `inFile` with whoever goes the same way. Standing up first if seated. */
  walk(points: Vec[], speed: number, onArrive?: () => void, inFile = false) {
    this.inFile = inFile;
    this.pace = 1;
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
      let budget = this.speed * this.pace * dt;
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
    // that is on its way somewhere but hasn't moved this frame keeps its heading.
    const dx = this.x - this.lastX;
    const dy = this.y - this.lastY;
    this.lastX = this.x;
    this.lastY = this.y;
    const held = this.hop?.face ?? null;
    const moved = Math.hypot(dx, dy) > 0.05;
    const target = held ?? (moved ? Math.atan2(dx, dy) : this.walking || this.path.length ? null : this.seat ? this.seat.face : this.rest);
    if (target !== null) this.face = turn(this.face, target, Math.min(1, dt * 14));

    const c = this.char;
    c.pose = this.seat && !this.hop ? 'sit' : (this.walking ?? (this.path.length > 0 && this.pace > 0.1)) ? 'walk' : 'stand';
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

/** What puts up each place's scenery, its cart and its tables. */
const BUILDERS: Record<PlaceId, (site: Site) => Things> = { town: buildTown, forest: buildForest };

/** How much of the picture's height is sharp on High. The forest's stall reaches closer to both edges. */
const SHARP: Record<PlaceId, number> = { town: 0.76, forest: 0.88 };

/** The perks Rabbit wears, and how high up, in cm. */
const WORN: Partial<Record<NewThing, number>> = { sandals: 10, basket: 45 };

/** What has a ring on the floor round it that lights up under the pointer. */
type Spot = 'kitchen' | 'tub' | 'fire';

/**
 * The 3D stall the game is played in: the place it stands in, and the people. The shift scene
 * drives it from the sim; this only builds things and animates them.
 */
export class World3D {
  readonly scene = new THREE.Scene();
  readonly iso: IsoCamera;
  readonly stage: Stage;
  readonly hero: Actor;
  /** On Rabbit's back, if the stall has the Back Basket. */
  readonly basket?: BackBasket;
  /** Panda works the grill harder while anything is cooking. */
  cooking = false;
  /** The helper fans hard while a dish cooks on the clay stove. */
  helperBusy = false;
  /** Runs at the end of each 3D frame, after the characters have moved. */
  onFrame?: (dt: number, now: number) => void;
  /** What the place's builder put up. */
  private readonly things: Things;
  private readonly reveals: Reveals;
  private readonly ticks: Site['ticks'] = [];
  private readonly actors = new Set<Actor>();
  private readonly heroRing: THREE.Mesh;
  private readonly baseTarget: { x: number; y: number };
  private shakeLeft = 0;
  private shakeAmp = 0;
  /** Honey rings on the floor round the cart, the wash station and the campfire, lit while one is hovered. */
  private readonly spots: Partial<Record<Spot, THREE.Mesh>>;
  private lit: Spot | null = null;
  /** Tonight's event, which some guests dress for. */
  readonly event?: EventId;

  constructor(game: Phaser.Game, opts: WorldOptions) {
    this.event = opts.event;
    // Everything below asks the plan for its points, so it has to know the place first.
    setPlace(opts.place);
    frost.value.set(0, 0);
    this.stage = Stage.get(game);
    this.iso = new IsoCamera(gameView());
    this.iso.frame = frameFor;
    this.baseTarget = gameView().target;
    const scene = this.scene;
    this.reveals = new Reveals(scene, [...(opts.newDecor ?? []), ...(opts.reveal ? [opts.reveal] : [])]);
    const statics = new THREE.Group();
    this.things = BUILDERS[opts.place.id]({ scene, stage: this.stage, opts, statics, reveals: this.reveals, ticks: this.ticks });

    // The cart's footprint is too big to outline cleanly, so hovering it lights a ring on the
    // floor instead; the wash station gets one too, to match, and so does the campfire, whose
    // flames have no outline to draw.
    const { onCart, wash, fire } = plan();
    const cart = onCart(30, 10);
    this.spots = { kitchen: put(floorDecal(3.4, ringTexture()), cart.x, cart.y, 0.7), tub: put(floorDecal(2.6, ringTexture()), wash.x + 25, wash.y, 0.7) };
    if (fire) this.spots.fire = put(floorDecal(1.75, ringTexture()), fire.x, fire.y, 1.4);
    for (const m of Object.values(this.spots)) {
      (m.material as THREE.MeshBasicMaterial).color.set('#ffd27a');
      m.visible = false;
      scene.add(m);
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
    if (opts.build.perks.basket) {
      this.basket = buildBackBasket();
      rabbit.body.add(this.basket.object);
      this.reveals.piece('basket', this.basket.object);
    }
    scene.add(rabbit.root);
    this.hero = new Actor(rabbit, 0, 0);

    scene.add(batchStatic(statics));
    this.reveals.hide();
    this.stage.show({ scene, camera: this.iso.camera, sharp: SHARP[opts.place.id], air: this.things.mist, update: (dt, now) => this.update(dt, now) });
  }

  /**
   * Bring in what a new perk or piece of decor put in the stall, and return a beat for each piece.
   * What Rabbit wears gets one beat wherever Rabbit is.
   */
  reveal(id: NewThing): RevealBeat[] {
    const worn = this.reveals.isNew(id) ? WORN[id] : undefined;
    const beats = this.reveals.start(id);
    if (worn === undefined) return beats;
    // The box is all of Rabbit, so the label clears their head.
    return [{ at: at(this.hero.x, this.hero.y, worn), box: new THREE.Box3().setFromObject(this.hero.char.root), delay: 0 }];
  }

  get cook(): Character {
    return this.things.cart.cook;
  }

  get tables() {
    return this.things.tables;
  }

  get wash(): THREE.Object3D {
    return this.things.wash;
  }

  /** Kettle spouts and the grill, where steam and smoke rise, in world metres. */
  get steamFrom(): THREE.Vector3[] {
    return this.things.cart.steam;
  }

  get smokeFrom(): THREE.Vector3[] {
    return this.things.cart.smoke;
  }

  /** Where steam rises off each table's teapot, once the stall serves teh nasgitel. */
  get teaSteam(): THREE.Vector3[] {
    return this.things.teaSteam;
  }

  /** Where music notes rise from the radio corner, in world metres. */
  get radioNotes(): THREE.Vector3[] {
    return this.things.radioNotes;
  }

  /** Where they rise from the busker, if the stall has one. */
  get buskerNotes(): THREE.Vector3 | null {
    return this.things.buskerNotes ?? null;
  }

  /** Where smoke rises off the helper's clay stove, if the stall has Burner II. */
  get angloSmoke(): THREE.Vector3 | null {
    return this.things.angloSmoke ?? null;
  }

  /** Where the tip box's slot is, in floor cm (h above the deck), if the stall has one. */
  get tipSlot(): { x: number; y: number; h: number } | null {
    return this.things.tipSlot ?? null;
  }

  /** Where the cat's zzz and hearts rise from, in world metres, if the stall has a cat. */
  get catHead(): THREE.Vector3 | null {
    const { cat } = this.things;
    return cat ? cat.head.clone().applyMatrix4(cat.object.matrixWorld) : null;
  }

  /** The cat is curled up asleep. */
  get catAsleep(): boolean {
    return !!this.things.cat?.asleep;
  }

  /** The streak grows: the cat purrs. */
  catPurr() {
    this.things.cat?.purr();
  }

  /** A grumpy guest won over: the busker hops and plays a flourish. */
  buskerCheer() {
    this.things.busker?.cheer();
  }

  /** A tip dropped into the box: it jumps, and the coins inside heap up to `full` (0 to 1). */
  tipIn(full: number) {
    this.things.tipBox?.clink();
    this.things.tipBox?.fill(full);
  }

  /** The campfire, in a place that has one. */
  get fire(): CampfireModel | null {
    return this.things.fire ?? null;
  }

  /** What the Pine Forest's perks put up, in that place. */
  get camp(): CampThings | null {
    return this.things.camp ?? null;
  }

  /** Where the service bell's dome is in the world, if the stall has one. */
  get bellAt(): THREE.Vector3 | null {
    return this.things.bell?.at ?? null;
  }

  /** Ring the service bell: the knob goes down and the dome shivers. */
  ringBell() {
    this.things.bell?.ring();
  }

  /** Where a ready plate waits on the pass, in floor cm (h is the counter top). */
  passPoint(i: number): { x: number; y: number; h: number } {
    return passPoint(i);
  }

  /** A guest, standing at a floor point. */
  addGuest(animal: Animal, outfit: OutfitId, x: number, y: number): Actor {
    const c = new Character({ species: animal, outfit: guestOutfit(animal, outfit, this.event) });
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

  /** The next log for the campfire, where it lies among the others. */
  log(): THREE.Group {
    const g = buildLog();
    if (this.things.logs) g.position.copy(this.things.logs);
    this.scene.add(g);
    return g;
  }

  /** A guest at this table eats a peanut: one more shell on its pile. */
  nibble(tableId: number) {
    const pile = this.things.shells.get(tableId);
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

  /** Light the floor ring round the cart, the wash station or the campfire; null puts them all out. */
  highlight(which: Spot | null) {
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
    this.reveals.update(dt);
    for (const tick of this.ticks) tick(dt, now, this);
    const file = [...this.actors].filter((a) => a.inFile);
    paces(file).forEach((pace, i) => (file[i].pace = pace));
    for (const a of this.actors) a.update(dt, now);
    this.hero.update(dt, now);
    (this.heroRing.material as THREE.MeshBasicMaterial).opacity = 0.62 + Math.sin(now / 420) * 0.12;
    for (const [key, m] of Object.entries(this.spots)) {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity += ((this.lit === key ? 0.75 : 0) - mat.opacity) * Math.min(1, dt * 14);
      m.visible = mat.opacity > 0.01;
    }
    if (this.shakeLeft > 0) {
      this.shakeLeft -= dt;
      const a = this.shakeLeft > 0 ? this.shakeAmp : 0;
      this.iso.set({ target: { x: this.baseTarget.x + (Math.random() - 0.5) * a, y: this.baseTarget.y + (Math.random() - 0.5) * a } });
    }
    this.onFrame?.(dt, now);
    this.things.camp?.mugs?.update();
    this.things.breath?.update(now / 1000, this.actors);
    this.things.lamps?.update(dt, this.actors);
  }

  /** Stop drawing and free the GPU memory this world used. */
  dispose() {
    this.stage.clear();
    disposeTree(this.scene);
  }
}

/**
 * Free everything under a node, except the materials every world shares (marked
 * `userData.shared`), which stay compiled for the next screen's world.
 */
function disposeTree(root: THREE.Object3D) {
  disposeGeometry(root);
  root.traverse((o) => {
    // What an object holds itself: a light's shadow map, an instanced mesh's matrices.
    o.dispose();
    const m = o as THREE.Mesh;
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      if (mat.userData.shared) continue;
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}
