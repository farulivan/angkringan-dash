import Phaser from 'phaser';
import * as THREE from 'three';
import { World3D, type Actor } from '../view3d/world';
import { HEIGHT, at } from '../view3d/site';
import { gameView, passPoint } from '../view3d/plan';
import type { IsoView, Zoom } from '../view3d/camera';
import type { Food } from '../view3d/env/dishes';
import type { Animal, OutfitId } from '../sim/content';
import { clusterOffsets, seats, tableSpot, tabletop, type Layout, type Vec } from '../sim/layout';
import { PLACES, type Place, type PlaceId } from '../sim/places';
import { DEPTH } from './theme';
import { fullStall, type StallBuild } from '../sim/stall';
import { shownStall } from './devStall';
import { visible, type Screen } from './size';
import { t } from './i18n';

/**
 * A quiet evening at the stall, for the screens around the nights (title, language, perks, run
 * end). No sim runs it: guests eat at three tables, a group waits on the mat, Panda fans the
 * grill, and Rabbit works one table in a loop that makes sense step by step: take a plate off the
 * pass, serve it, come back for the leftovers once they've eaten, wash up, and start again.
 */

/** A closer view than the game's: the cart, the line and the front tables, left of the title's menu. */
export const TITLE_VIEW: IsoView = { yaw: 45, pitch: 33, fov: 16, target: { x: 370, y: 690 }, distance: 23.5 };

/** Some guests, each a species and an outfit, and what they eat at which table. */
interface Party {
  table: number;
  guests: [Animal, OutfitId][];
  food: Food;
}

/** Who is out for the evening in each place: the diners, the table Rabbit serves, whose guests sit waiting, and the line. */
const CAST: Record<PlaceId, { diners: Party[]; served: Party; line: Party['guests'][] }> = {
  town: {
    diners: [
      { table: 1, guests: [['bear', 'sweater'], ['cat', 'stripes'], ['chick', 'overalls']], food: 'sate' },
      { table: 3, guests: [['kancil', 'dress'], ['sheep', 'cardigan']], food: 'bakmiGodhog' },
      { table: 4, guests: [['owl', 'vest']], food: 'kopiJoss' },
    ],
    served: { table: 0, guests: [['penguin', 'hoodie'], ['duck', 'scarf']], food: 'nasiKucing' },
    line: [
      [['giraffe', 'jacket'], ['monkey', 'tee']],
      [['frog', 'hoodie']],
    ],
  },
  forest: {
    diners: [
      { table: 3, guests: [['deer', 'downJacket'], ['luwak', 'flannel'], ['squirrel', 'fleece']], food: 'jadahTempe' },
      { table: 1, guests: [['leopard', 'halfZip'], ['loris', 'puffer']], food: 'miOngklok' },
      { table: 4, guests: [['owl', 'jumper']], food: 'wedangUwuh' },
    ],
    served: { table: 0, guests: [['porcupine', 'anorak'], ['duck', 'windbreaker']], food: 'nasiKucing' },
    line: [
      [['peafowl', 'gilet'], ['boar', 'flannelBlue']],
      [['flyingFox', 'halfZip']],
    ],
  },
};

const WALK_SPEED = 230;

type Step = { walk: Vec; from: Vec } | { act: 'take' | 'give' | 'wait' | 'bus' | 'wash'; secs: number; face: number };

interface Flight {
  obj: THREE.Object3D;
  from: THREE.Vector3;
  to: (out: THREE.Vector3) => THREE.Vector3;
  t: number;
  dur: number;
  done?: () => void;
}

export class Diorama {
  readonly world: World3D;
  private readonly plan: Layout;
  private readonly servedParty: Party;
  private readonly view: IsoView;
  private readonly drift: boolean;
  private readonly served: Actor[] = [];
  private readonly round: Step[];
  private step = 0;
  private stepT = 0;
  private walking = false;
  private plate: THREE.Object3D | null = null;
  private flights: Flight[] = [];
  private clock = 0;
  private readonly particles: { emitter: Phaser.GameObjects.Particles.ParticleEmitter; from: THREE.Vector3 }[] = [];
  private readonly bubbles: Phaser.GameObjects.Particles.ParticleEmitter;

  /**
   * `place` is where the stall stands (Town Park by default) and `build` what it has built (every
   * perk and piece of decor by default). `view` is the camera, the game's own unless given. A view
   * of its own is composed for a 16:9 screen; `frame` says how other screens show it, or else they
   * show it at design size.
   * `diners` names the tables where guests eat (all three by default), so a screen can keep the
   * one under its buttons empty.
   */
  constructor(
    scene: Phaser.Scene,
    opts: { place?: Place; build?: StallBuild; view?: IsoView; frame?: (s: Screen) => Zoom; drift?: boolean; diners?: number[] } = {},
  ) {
    const place = opts.place ?? PLACES.town;
    const { tables, line, kitchen, tub } = (this.plan = place.layout);
    const cast = CAST[place.id];
    const serving = (this.servedParty = cast.served);
    this.drift = opts.drift ?? true;
    const build = shownStall(place, opts.build ?? fullStall(place));
    this.world = new World3D(scene.game, { place, name: t().brand.stall, build });
    this.view = opts.view ?? gameView();
    if (opts.view || opts.frame) this.world.iso.frame = opts.frame;
    this.world.iso.set(this.view);
    this.world.cooking = true;

    // Guests at their tables, eating.
    for (const d of cast.diners) {
      if ((opts.diners && !opts.diners.includes(d.table)) || !build.tables.includes(d.table)) continue;
      const ss = seats(tables[d.table]);
      d.guests.forEach(([animal, outfit], i) => {
        const a = this.world.addGuest(animal, outfit, ss[i].x, ss[i].y);
        a.seat = ss[i];
        a.face = ss[i].face;
        a.char.eating = true;
      });
      this.setMeal(d.table, d.food);
    }
    // The table Rabbit serves, waiting for its food.
    const ss = seats(tables[serving.table]);
    serving.guests.forEach(([animal, outfit], i) => {
      const a = this.world.addGuest(animal, outfit, ss[i].x, ss[i].y);
      a.seat = ss[i];
      a.face = ss[i].face;
      this.served.push(a);
    });
    // A group waiting on the mat, and one more joining, on the stools once the stall has them.
    const stools = build.perks.stools ? line.stools : undefined;
    cast.line.forEach((group, gi) => {
      const spot = line.spots[gi];
      const offs = stools?.offsets(group.length, gi) ?? clusterOffsets(group.length);
      group.forEach(([animal, outfit], i) => {
        const x = spot.x + offs[i].x;
        const y = spot.y + offs[i].y;
        const a = this.world.addGuest(animal, outfit, x, y);
        a.rest = a.face = line.face;
        if (stools) a.seat = { x, y, face: line.face, h: HEIGHT.onStool };
      });
    });

    const hero = this.world.hero;
    hero.place(kitchen.x, kitchen.y);
    hero.face = hero.rest = kitchen.face;
    const spot = tableSpot(tables[serving.table]);
    this.round = [
      { act: 'take', secs: 0.8, face: kitchen.face },
      { walk: spot, from: kitchen },
      { act: 'give', secs: 0.8, face: spot.face },
      { walk: kitchen, from: spot },
      { act: 'wait', secs: 5.5, face: kitchen.face },
      { walk: spot, from: kitchen },
      { act: 'bus', secs: 0.7, face: spot.face },
      { walk: tub, from: spot },
      { act: 'wash', secs: 1.1, face: tub.face },
      { walk: kitchen, from: tub },
    ];

    // Steam off the kettles and smoke off the grill, kept on their spots as the camera drifts.
    for (const p of this.world.steamFrom) {
      const emitter = scene.add
        .particles(0, 0, 'puff', {
          x: { min: -6, max: 6 },
          speedY: { min: -46, max: -26 },
          speedX: { min: -8, max: 10 },
          lifespan: 1700,
          scale: { start: 0.22, end: 0.75 },
          alpha: { start: 0.55, end: 0 },
          frequency: 260,
        })
        .setDepth(DEPTH.groupUi - 20);
      this.particles.push({ emitter, from: p.clone().add(new THREE.Vector3(0, 0.06, 0)) });
    }
    for (const p of this.world.smokeFrom) {
      const emitter = scene.add
        .particles(0, 0, 'puff', {
          x: { min: -10, max: 10 },
          speedY: { min: -30, max: -18 },
          speedX: { min: -6, max: 8 },
          lifespan: 1200,
          scale: { start: 0.25, end: 0.7 },
          alpha: { start: 0.55, end: 0 },
          tint: 0x9d93b3,
          frequency: 200,
        })
        .setDepth(DEPTH.groupUi - 20);
      this.particles.push({ emitter, from: p.clone() });
    }
    this.bubbles = scene.add
      .particles(0, 0, 'puff', {
        x: { min: -40, max: 40 },
        speedY: { min: -90, max: -30 },
        speedX: { min: -30, max: 30 },
        lifespan: 900,
        scale: { start: 0.18, end: 0.42 },
        alpha: { start: 0.85, end: 0 },
        tint: [0xe6f4ff, 0xffffff, 0xd8ecff],
        emitting: false,
      })
      .setDepth(DEPTH.fx);
    const v = visible();
    scene.add
      .particles(0, 0, 'spark', {
        x: { min: v.left, max: v.right },
        y: { min: v.top + 140, max: v.bottom },
        lifespan: { min: 4000, max: 7000 },
        speedY: { min: -18, max: -6 },
        speedX: { min: -8, max: 8 },
        scale: { start: 0.4, end: 0 },
        alpha: { start: 0.7, end: 0 },
        tint: [0xfff1b8, 0xffd9b8, 0xd8fff0],
        frequency: 360,
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(DEPTH.fx - 10);

    this.world.onFrame = (dt) => this.update(dt);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.world.dispose());
  }

  private mealPoint(table: number): THREE.Vector3 {
    const d = this.plan.tables[table];
    const meal = tabletop(d.size).meal;
    return at(d.x + meal.x, d.y + meal.y, HEIGHT.tableTop);
  }

  private setMeal(table: number, food: Food) {
    const dish = this.world.dish(food);
    dish.position.copy(this.mealPoint(table));
    dish.rotation.y = 0.5;
    return dish;
  }

  private fly(obj: THREE.Object3D, to: Flight['to'], dur: number, done?: () => void) {
    const from = obj.getWorldPosition(new THREE.Vector3());
    if (obj.parent !== this.world.scene) this.world.scene.attach(obj);
    this.flights.push({ obj, from, to, t: 0, dur, done });
  }

  private holdPlate() {
    if (this.plate) this.world.hero.char.hold([this.plate]);
  }

  private next() {
    this.step = (this.step + 1) % this.round.length;
    this.stepT = 0;
    this.walking = false;
  }

  private update(dt: number) {
    this.clock += dt;
    const hero = this.world.hero;
    const s = this.round[this.step];
    if ('walk' in s) {
      if (!this.walking) {
        this.walking = true;
        hero.walk(this.plan.walkways.walkway(s.from, s.walk), WALK_SPEED, () => this.next());
      }
    } else {
      hero.rest = s.face;
      const first = this.stepT === 0;
      this.stepT += dt;
      const k = Math.min(1, this.stepT / s.secs);
      if (s.act === 'take' || s.act === 'give' || s.act === 'bus' || s.act === 'wash') hero.char.reach = Math.sin(Math.PI * k);
      if (first) this.startAct(s.act);
      if (k >= 1) {
        hero.char.reach = 0;
        this.next();
      }
    }

    // Plates moving between the pass, the hands, the table and the sink.
    const dest = new THREE.Vector3();
    for (const f of [...this.flights]) {
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = THREE.MathUtils.smoothstep(f.t, 0, 1);
      f.to(dest);
      f.obj.position.lerpVectors(f.from, dest, e);
      f.obj.position.y += Math.sin(Math.PI * f.t) * 0.08;
      if (f.t >= 1) {
        this.flights.splice(this.flights.indexOf(f), 1);
        f.done?.();
      }
    }

    // A slow drift, so the screen never sits completely still.
    if (this.drift) {
      const v = this.view;
      const c = this.clock;
      this.world.iso.set({
        yaw: v.yaw + Math.sin(c * 0.11) * 2.2,
        target: { x: v.target.x + Math.sin(c * 0.07) * 16, y: v.target.y + Math.cos(c * 0.053) * 12 },
      });
    }
    for (const p of this.particles) {
      const s2 = this.world.iso.projectWorld(p.from);
      p.emitter.setPosition(s2.x, s2.y);
    }
  }

  private startAct(act: 'take' | 'give' | 'wait' | 'bus' | 'wash') {
    const hero = this.world.hero;
    const hands = (out: THREE.Vector3) => hero.char.handsPoint(out);
    if (act === 'take') {
      // The order comes up on the pass, and Rabbit lifts it off.
      const p = passPoint(0);
      this.plate = this.world.dish(this.servedParty.food);
      this.plate.position.copy(at(p.x, p.y, p.h));
      this.fly(this.plate, hands, 0.35, () => this.holdPlate());
    } else if (act === 'give' && this.plate) {
      // Set down between the guests, who start eating.
      const plate = this.plate;
      this.plate = null;
      hero.char.hold([]);
      this.fly(plate, (out) => out.copy(this.mealPoint(this.servedParty.table)), 0.3, () => {
        this.plate = null;
        for (const a of this.served) a.char.eating = true;
        this.servedMeal = plate;
      });
    } else if (act === 'bus') {
      // They've finished: what's left of the meal goes into Rabbit's hands.
      for (const a of this.served) a.char.eating = false;
      if (this.servedMeal) this.world.drop(this.servedMeal);
      this.servedMeal = null;
      const mess = this.world.dish('dirty');
      mess.position.copy(this.mealPoint(this.servedParty.table));
      this.plate = mess;
      this.fly(mess, hands, 0.3, () => this.holdPlate());
    } else if (act === 'wash' && this.plate) {
      const plate = this.plate;
      this.plate = null;
      hero.char.hold([]);
      const { wash } = this.plan;
      const basin = at(wash.x + 10, wash.y, 60);
      this.fly(plate, (out) => out.copy(basin), 0.3, () => {
        this.world.drop(plate);
        const b = this.world.iso.projectWorld(basin);
        this.bubbles.explode(18, b.x, b.y);
      });
    }
  }

  private servedMeal: THREE.Object3D | null = null;
}
