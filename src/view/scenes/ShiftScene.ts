import Phaser from 'phaser';
import * as THREE from 'three';
import { ShiftSim, FIXED_DT, lineBackedUp, type Group, type GroupState, type Member, type SimEvent, type Target } from '../../sim/shift';
import type { Run } from '../../sim/run';
import { DISHES, TRAITS, TUNING, UPGRADES, nightDef, type DecorId, type DishId, type Mood, type PerkId, type Trait } from '../../sim/content';
import { clusterOffsets, seats, tableSpot, tabletop, type Layout, type Seat, type Stand, type StoolLine, type Vec } from '../../sim/layout';
import { nextDecor, type StallBuild } from '../../sim/stall';
import { World3D, type Actor } from '../../view3d/world';
import { HEIGHT, groundAt, type TableHandle } from '../../view3d/site';
import { POP_S, type NewThing, type RevealBeat } from '../../view3d/reveal';
import { rayPick, snapPick, type Rect } from '../../view3d/picking';
import { GROUP_UI, MARK, colliders, hitKey, hudLayout, inHud, markScale, pickRules, type HitTarget, type PickState } from '../../view3d/plan';
import { addFireworks, addRain } from '../weather';
import { DEPTH, H, W, label, PAL, SHAPE, TXT, FX, title, FLOAT } from '../theme';
import { Bubble, badge, button, card, chip, dimmer, fitImage, frame, goTo, iconWell, pinKey, pinOrigin, plate, row, tag, tipCard, type Badge, type Chip } from '../ui';
import { audioContext, sfx } from '../audio';
import { BUBBLE_RES } from '../art';
import { music } from '../music';
import { Hud, HintBanner } from '../hud';
import { newNightLog, showReport, type NightLog, type ReportAction, type ReportOpts } from '../report';
import { Fx } from '../fx';
import { FireView, type Fly } from '../campfire';
import { CampPerks } from '../campPerks';
import { CampSound } from '../campSound';
import { NEXT_OUT, WayOut } from '../wayOut';
import { fitPanel, fitScene, onResize } from '../screen';
import { safe, screen, visible } from '../size';
import { Reviews } from '../review';
import { howToTab, settingsTab } from '../menuTabs';
import { MENU, MenuSheet, type MenuTab } from '../menu';
import { settings } from '../settings';
import { clearRun, markSeen, recordRun, saveRun } from '../save';
import { playShown, rollEvent, shownDecor, shownReveal, shownStall } from '../devStall';
import { decorTexture, headTexture } from '../../view3d/portraits';
import { num, t, t as tr } from '../i18n';

interface GroupView {
  id: number;
  members: Actor[];
  ui: Phaser.GameObjects.Container;
  hearts: Phaser.GameObjects.Image[];
  heartsRow: Phaser.GameObjects.Container;
  moodIcon: Phaser.GameObjects.Image;
  traitIcon: Phaser.GameObjects.Image | null;
  influenceIcon: Phaser.GameObjects.Image;
  bubble: Phaser.GameObjects.Container;
  bubbleBg: Phaser.GameObjects.Image;
  bubbleIcon: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Graphics;
  state: GroupState | 'new';
  mood: Mood;
  queueIndex: number;
  placement: 'entering' | 'queue' | 'table' | 'drag' | 'leaving';
  /** The table they sat at, kept after the sim lets go of it so they can walk out from there. */
  tableId: number | null;
  /** Where the UI is drawn, smoothed toward its anchor, in game pixels. */
  uiAt: Vec;
  uiShown: boolean;
  fidget: number;
  /** Seconds until someone at the table reaches for the peanuts or the tea. */
  habit: number;
  /** Last values drawn, so hearts and the prompt ring only redraw when they change. */
  drawnPatience: number;
  drawnRing: number;
}

interface TableView {
  id: number;
  open: boolean;
  handle: TableHandle;
  /** The plate on the table while the guests eat. */
  meal: THREE.Object3D | null;
  mealFor: number | null;
  /** Leftovers, from the moment the guests finish until the table is cleared. */
  mess: THREE.Object3D | null;
  /** Over a table the group being placed can take: a tick, and the campfire beside it where it's warm. */
  check: Phaser.GameObjects.Container;
}

interface PassPlate {
  dishId: number;
  groupId: number;
  dish: DishId;
  obj: THREE.Object3D;
  slot: number;
  tag: Phaser.GameObjects.Container;
}

interface Held {
  obj: THREE.Object3D;
  kind: 'dish' | 'dirty';
  groupId: number;
  tableId: number;
  /** In the basket on Rabbit's back instead of the hands. */
  stowed: boolean;
  landed: boolean;
}

interface Flight {
  obj: THREE.Object3D;
  from: THREE.Vector3;
  to: (out: THREE.Vector3) => THREE.Vector3;
  t: number;
  dur: number;
  /** Height of the arc at its middle, in metres. */
  arc: number;
  /** How far it swings out to the side at its middle, for going round someone. */
  round?: THREE.Vector3;
  done?: () => void;
}

const sameHit = (a: HitTarget | null, b: HitTarget | null) => (a === null || b === null ? a === b : hitKey(a) === hitKey(b));

/** Walking speeds, in cm/s. */
const WALK = { arrive: 170, shuffle: 150, leave: 150, storm: 240 };
/** Carried guests look at the camera. */
const CARRIED_FACE = Math.PI / 4;
/** How often a puff of smoke leaves the helper's stove, in ms: idle, and with a dish on it. */
const ANGLO_IDLE = 950;
const ANGLO_BUSY = 240;
/** Floor colours for the rings round tables and guests. */
const MINT = FX.floorMint;
const HONEY = FX.floorHoney;

const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export class ShiftScene extends Phaser.Scene {
  private run!: Run;
  private sim!: ShiftSim;
  private world!: World3D;
  /** The stall tonight's world was built from: which perks have something to use. */
  private build!: StallBuild;
  /** The perk kept before tonight, shown off once the night opens; only on its first try. */
  private reveal?: PerkId;
  /** The decor last night's stars brought, shown off just before the perk. */
  private newDecor: DecorId[] = [];
  /** That perk until its things have popped in; what they give off waits until then. */
  private unseen?: PerkId;
  private waiting: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private acc = 0;
  /** Where Rabbit stood before the sim's last step, and where Rabbit is drawn this frame. */
  private readonly heroWas: Vec = { x: 0, y: 0 };
  private readonly heroDrawn: Vec = { x: 0, y: 0 };
  private started = false;
  private paused = false;
  private ended = false;

  private groupViews = new Map<number, GroupView>();
  private tableViews: TableView[] = [];
  private passPlates = new Map<number, PassPlate>();
  private held = new Map<string, Held>();
  private tray: THREE.Group | null = null;
  private flights: Flight[] = [];
  private ticketViews: Phaser.GameObjects.Container[] = [];
  private markers = new Map<number, Badge>();
  /** Things drawn once over a fixed point of the world, placed again whenever the screen changes. */
  private pinned: { obj: { setPosition(x: number, y: number): unknown; setScale?(k: number): unknown }; at: () => Vec; grows: boolean }[] = [];
  private ticketBadge!: Chip;
  private ticketCount = -1;
  /** The way Rabbit faces standing still, set by the last of these they stopped at: the pass, the sink, a table. */
  private heroRest = 0;
  private stands: Stand[] = [];
  private hud!: Hud;
  private hints!: HintBanner;
  /** The side of the screen the guests line up on. */
  private lineSide: 'left' | 'right' = 'left';
  private fx!: Fx;
  /** The campfire, in a place that has one. */
  private fire?: FireView;
  /** The Pine Forest's perks at work. */
  private camp?: CampPerks;
  private wayOut?: WayOut;
  /** What the camp sounds like tonight. */
  private campSound?: CampSound;
  private reviews!: Reviews;
  private washBubbles!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Dust kicked up by Rabbit's sandals, once the stall has bought them. */
  private dust?: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Smoke off the helper's clay stove, thicker while a dish cooks there. */
  private angloSmoke?: Phaser.GameObjects.Particles.ParticleEmitter;
  private overlay?: Phaser.GameObjects.Container;
  private arrow!: Phaser.GameObjects.Container;
  private arrowLabel!: Bubble;

  private drag: { groupId: number; startX: number; startY: number; moved: boolean } | null = null;
  /** What the pointer went down on; a click acts on release, if it's still on the same thing. */
  private press: HitTarget | null = null;
  private selected: number | null = null;
  private hover: HitTarget | null = null;
  private outlined = '';
  private cursor = 'default';
  private preview!: Bubble;
  private tasksQueued = 0;
  private idleFor = 0;
  private musicTimer = 0;
  private coaching = false;
  /** Tonight's event wears on everyone away from the campfire. */
  private freezing = false;
  private seenTraits = new Set<Trait>();
  private offBlur?: () => void;
  /** What the night report needs: coins over time, storm-offs, dishes sold. */
  private log: NightLog = newNightLog();
  /** With the Tip Box, each paying group's tip and streak bonus, held until they drop it in. */
  private tips = new Map<number, { tip: number; streak: number }>();
  /** Coins dropped in the tip box tonight, for how full it looks. */
  private tipsIn = 0;
  private readonly tmp = new THREE.Vector3();

  constructor() {
    super('Shift');
  }

  init(data: { run: Run }) {
    this.run = data.run;
    this.acc = 0;
    this.started = false;
    this.paused = false;
    this.ended = false;
    this.groupViews = new Map();
    this.tableViews = [];
    this.passPlates = new Map();
    this.held = new Map();
    this.tray = null;
    this.flights = [];
    this.fire = undefined;
    this.camp = undefined;
    this.wayOut = undefined;
    this.campSound = undefined;
    this.ticketViews = [];
    this.markers = new Map();
    this.pinned = [];
    this.drag = null;
    this.press = null;
    this.selected = null;
    this.hover = null;
    this.outlined = '';
    this.overlay = undefined;
    this.tasksQueued = 0;
    this.idleFor = 0;
    this.seenTraits = new Set();
    this.log = newNightLog();
    this.tips = new Map();
    this.tipsIn = 0;
    this.ticketCount = -1;
  }

  create() {
    rollEvent(this.run);
    saveRun(this.run);
    const { place } = this.run;
    const build = shownStall(place, this.run.stall());
    this.build = build;
    playShown(this.run, build);
    const cfg = { ...this.run.shiftConfig(), tables: build.tables };
    const firstTry = !this.run.results[this.run.night];
    this.reveal = shownReveal(firstTry ? (this.run.perks.at(-1) as PerkId | undefined) : undefined);
    this.newDecor = shownDecor(place, firstTry ? this.run.decorFrom(this.run.night - 1) : []);
    this.unseen = this.reveal;
    this.waiting = [];
    this.sim = new ShiftSim(cfg);
    fitScene(this);
    this.cameras.main.fadeIn(350, 18, 10, 30);
    this.input.enabled = true;
    this.input.mouse?.disableContextMenu();
    // The tutorial always coaches, whatever the hints setting: it's the point of the night.
    this.coaching = this.run.isTutorial;

    const mod = this.run.modifier;
    this.freezing = (mod.chill ?? 1) > 1;
    this.world = new World3D(this.game, {
      place,
      name: t().brand.stall,
      build,
      event: mod.id,
      reveal: this.reveal,
      newDecor: this.newDecor,
    });
    this.world.onFrame = (dt) => this.updateFlights(dt);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.world.dispose());
    // Whatever tonight's stars do, the night report pictures the first piece of decor past the
    // stars so far. Its picture is drawn now, while the night loads, so the report opens smoothly.
    const coming = nextDecor(place, this.run.totalStars);
    if (coming && !this.run.isTutorial) decorTexture(this, coming.id);

    this.fx = new Fx(this, () => markScale());
    this.buildTables();
    this.buildHero();
    this.buildAmbience();
    onResize(this, () => this.placePinned());
    if (mod.rain) addRain(this);
    if (mod.fireworks) addFireworks(this);

    const fly: Fly = (...flight) => this.fly(...flight);
    if (this.world.fire) this.fire = new FireView(this, this.sim, this.world, this.fx, fly, (mod.burnMult ?? 1) < 1);
    if (this.world.camp) this.camp = new CampPerks(this, this.sim, this.world, this.fx, fly, (id) => this.unseen !== id);
    const ctx = audioContext(this);
    if (this.world.fire && ctx) this.campSound = new CampSound(this, ctx, mod.id, build.decor.includes('chimes'));
    this.reviews = new Reviews(this);
    this.hud = new Hud(this, this.run, this.sim, () => this.togglePause());
    if (this.world.camp) this.wayOut = new WayOut(this, this.world, this.fx, this.hud, fly, build.perks);
    const front = this.plan.line.spots[0];
    this.lineSide = this.sp(front.x, front.y).x < W / 2 ? 'left' : 'right';
    this.hints = new HintBanner(this, this.lineSide === 'right' ? () => this.overCart(0, 155, 0).x : undefined);
    this.buildPreview();
    this.buildArrow();
    this.events.on('hud-star', (n: number, x: number, y: number) => {
      sfx(this, 'cheer', { rate: 0.9 + n * 0.12, volume: 0.6 });
      this.fx.burst(x, y + 10, 18);
      if (n === 1) this.fx.floatText(W / 2, 330, t().float.goalReached, FLOAT.mint, 46);
    });

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('gameout', () => this.onPointerLeave());
    this.input.keyboard?.on('keydown-ESC', () => (this.selected !== null ? this.clearSelection() : this.togglePause()));
    this.input.keyboard?.on('keydown-P', () => this.togglePause());

    // Pause when the player tabs away or clicks outside the game.
    const onBlur = () => {
      if (this.started && !this.paused && !this.ended) this.togglePause();
    };
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.game.events.on(Phaser.Core.Events.HIDDEN, onBlur);
    this.offBlur = () => {
      this.game.events.off(Phaser.Core.Events.BLUR, onBlur);
      this.game.events.off(Phaser.Core.Events.HIDDEN, onBlur);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.offBlur?.());
    if (import.meta.env.DEV) {
      const w = window as unknown as { pickAt?: (x: number, y: number) => HitTarget | null };
      w.pickAt = (x, y) => this.pick(x, y);
    }

    const m = music(this);
    m?.play(place.id);
    m?.setIntensity(0.2);

    this.showIntro();
  }

  /** The floor plan of the place this run is played in. */
  private get plan(): Layout {
    return this.run.place.layout;
  }

  /** The line's stools, once the stall has them out. */
  private get stools(): StoolLine | undefined {
    return this.build.perks.stools ? this.plan.line.stools : undefined;
  }

  /** A floor point at a height, on screen. */
  private sp(x: number, y: number, h = 0): Vec {
    return this.world.project(x, y, h);
  }

  /** A point over the cart, `out` toward the guests and `along` the counter (`Layout.onCart`), on screen. */
  private overCart(out: number, along: number, h: number): Vec {
    const p = this.plan.onCart(out, along);
    return this.sp(p.x, p.y, h);
  }

  /** Keep `obj` over a point of the world; `grows` marks it as a mark, drawn `markScale` larger. */
  private pin<T extends { setPosition(x: number, y: number): unknown }>(obj: T, at: () => Vec, grows = false): T {
    this.pinned.push({ obj, at, grows });
    const p = at();
    obj.setPosition(p.x, p.y);
    if (grows) (obj as { setScale?(k: number): unknown }).setScale?.(markScale());
    return obj;
  }

  private placePinned() {
    const w = markScale();
    for (const { obj, at, grows } of this.pinned) {
      const p = at();
      obj.setPosition(p.x, p.y);
      if (grows) obj.setScale?.(w);
    }
  }

  // ---------------------------------------------------------------------------
  // Building the stall
  // ---------------------------------------------------------------------------

  private buildTables() {
    for (const def of this.plan.tables) {
      const handle = this.world.tables[def.id];
      const open = handle.open;
      const tick = fitImage(this.add.image(0, 0, 'ui_check').setTint(PAL.mintDeep), 46);
      const warm = fitImage(this.add.image(24, 0, 'campfire'), 42);
      const check = this.add.container(0, 0, [tick, warm]).setDepth(DEPTH.groupUi - 5).setVisible(false);
      this.pin(check, () => this.sp(def.x - 10, def.y - 10, 120));
      this.tableViews.push({ id: def.id, open, handle, meal: null, mealFor: null, mess: null, check });
    }
  }

  private buildHero() {
    const h = this.sim.hero;
    const { kitchen, tub, tables, fire } = this.plan;
    this.stands = [kitchen, tub, ...tables.map(tableSpot), ...(fire ? [fire.spot] : [])];
    this.heroRest = kitchen.face;
    this.world.hero.place(h.x, h.y);
    this.heroWas.x = this.heroDrawn.x = h.x;
    this.heroWas.y = this.heroDrawn.y = h.y;
    this.world.hero.rest = this.heroRest;
    this.world.hero.face = this.heroRest;
    // Order slips in hand: a paper chip over Rabbit's head with how many.
    this.ticketBadge = chip(this, 0, 0, '0', { icon: 'ticket', tone: 'paper', world: true, size: 22, weight: '700' }).setDepth(DEPTH.groupUi + 5).setVisible(false);
  }

  /** Steam off the kettles, smoke off the grill, bubbles at the wash station and fireflies. */
  private buildAmbience() {
    for (const p of this.world.steamFrom) {
      const from = p.clone().add(new THREE.Vector3(0, 0.06, 0));
      const steam = this.add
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
      this.pin(steam, () => this.world.iso.projectWorld(from));
    }
    // Curls of steam off the teapots on the tables, one rising as the last fades.
    for (const p of this.world.teaSteam) {
      const steam = this.add
        .particles(0, 0, 'curl', {
          x: { min: -2, max: 2 },
          speedY: { min: -22, max: -16 },
          speedX: { min: -3, max: 4 },
          lifespan: 1900,
          scale: { start: 0.5, end: 0.74 },
          alpha: { values: [0, 0.95, 0.8, 0] },
          rotate: { min: -10, max: 10 },
          frequency: 760,
        })
        .setDepth(DEPTH.groupUi - 20);
      this.pin(this.hold('tea', steam), () => this.world.iso.projectWorld(p));
    }
    this.world.smokeFrom.forEach((p, i) => {
      const smoke = this.add
        .particles(0, 0, 'puff', {
          x: { min: -10, max: 10 },
          speedY: { min: -30, max: -18 },
          speedX: { min: -6, max: 8 },
          lifespan: 1200,
          scale: { start: 0.25, end: 0.7 },
          alpha: { start: 0.55, end: 0 },
          tint: FX.smoke,
          frequency: 200,
        })
        .setDepth(DEPTH.groupUi - 20);
      // The second is the burner's satay grill.
      this.pin(i ? this.hold('burner', smoke) : smoke, () => this.world.iso.projectWorld(p));
    });
    // Notes drift up off the radio corner and the busker.
    const notes = (id: PerkId, p: THREE.Vector3, every: number) => this.pin(this.hold(id, this.fx.notes(every)), () => this.world.iso.projectWorld(p));
    for (const p of this.world.radioNotes) notes('radio', p, 1100);
    if (this.world.buskerNotes) notes('busker', this.world.buskerNotes, 900);
    // A wisp off the helper's stove while the coals are kept alive, more while a dish cooks. The
    // stove stands on pale tiles, where a soft puff would vanish, so its smoke curls like steam,
    // off the near side of the grill and drifting away from the helper's face.
    const anglo = this.world.angloSmoke;
    this.angloSmoke = undefined;
    if (anglo) {
      this.angloSmoke = this.add
        .particles(0, 0, 'curl', {
          x: { min: -22, max: -4 },
          speedY: { min: -30, max: -20 },
          speedX: { min: -11, max: 0 },
          lifespan: 1600,
          scale: { start: 0.6, end: 0.95 },
          alpha: { values: [0, 0.95, 0.75, 0] },
          rotate: { min: -14, max: 14 },
          tint: FX.stoveSmoke,
          frequency: ANGLO_IDLE,
        })
        .setDepth(DEPTH.groupUi - 20);
      this.pin(this.hold('burner', this.angloSmoke), () => this.world.iso.projectWorld(anglo));
    }
    // Sandals kick up a little dust as Rabbit hurries about; the bouncy pair, more of it.
    const sandals = this.build.perks.sandals;
    this.dust = undefined;
    if (sandals) {
      this.dust = this.add
        .particles(0, 0, 'puff', {
          x: { min: -10, max: 10 },
          speedY: { min: -24, max: -8 },
          speedX: { min: -26, max: 26 },
          lifespan: 480,
          scale: { start: 0.14, end: sandals > 1 ? 0.4 : 0.3 },
          alpha: { start: 0.6, end: 0 },
          tint: FX.dust,
          frequency: sandals > 1 ? 85 : 130,
          emitting: false,
        })
        .setDepth(DEPTH.groupUi - 30);
    }
    // Now and then the lamplight catches the tip box's glass.
    const slot = this.world.tipSlot;
    if (slot) {
      this.time.addEvent({
        delay: 6400,
        loop: true,
        callback: () => {
          if (!this.started || this.paused || this.ended || this.unseen === 'tipjar') return;
          const p = this.sp(slot.x - 22, slot.y + 11, slot.h - 20);
          this.fx.glint(p.x, p.y, 30);
        },
      });
    }
    // The stall cat breathes out a zzz now and then while it sleeps.
    if (this.world.catHead) {
      this.time.addEvent({
        delay: 2600,
        loop: true,
        callback: () => {
          if (this.started && !this.paused && !this.ended && this.unseen !== 'cat' && this.world.catAsleep) this.catZzz();
        },
      });
    }
    // Now and then the lamplight catches the service bell.
    const bell = this.world.bellAt;
    if (bell) {
      this.time.addEvent({
        delay: 5200,
        loop: true,
        callback: () => {
          if (!this.started || this.paused || this.ended || this.unseen === 'bell') return;
          const p = this.world.iso.projectWorld(bell);
          this.fx.glint(p.x, p.y, 34);
        },
      });
    }
    this.washBubbles = this.add
      .particles(0, 0, 'puff', {
        x: { min: -40, max: 40 },
        speedY: { min: -90, max: -30 },
        speedX: { min: -30, max: 30 },
        lifespan: 900,
        scale: { start: 0.18, end: 0.42 },
        alpha: { start: 0.85, end: 0 },
        tint: FX.washBubbles,
        emitting: false,
      })
      .setDepth(DEPTH.fx);
    const { wash } = this.plan;
    this.pin(this.washBubbles, () => this.sp(wash.x + 10, wash.y, 70));
    const v = visible();
    this.add
      .particles(0, 0, 'spark', {
        x: { min: v.left, max: v.right },
        y: { min: v.top + 140, max: v.bottom },
        lifespan: { min: 4000, max: 7000 },
        speedY: { min: -18, max: -6 },
        speedX: { min: -8, max: 8 },
        scale: { start: 0.4, end: 0 },
        alpha: { start: 0.7, end: 0 },
        tint: FX.fireflies,
        frequency: 360,
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(DEPTH.fx - 10);
  }

  private buildPreview() {
    this.preview = new Bubble(this, { size: 23 });
    this.preview.container.setDepth(DEPTH.fx + 10).setVisible(false);
  }

  private buildArrow() {
    this.arrow = this.add.container(0, 0).setDepth(DEPTH.coach).setVisible(false);
    const img = fitImage(this.add.image(0, -40, 'arrow'), 70);
    this.arrowLabel = new Bubble(this, { size: 24 });
    this.arrowLabel.container.setY(-84);
    this.arrow.add([img, this.arrowLabel.container]);
    this.tweens.add({ targets: img, y: -54, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---------------------------------------------------------------------------
  // Overlays
  // ---------------------------------------------------------------------------

  private showIntro() {
    const run = this.run;
    const cfg = this.sim.cfg;
    const { nights } = run.place;
    const def = nightDef(nights, run.night);
    const prev = run.night > 0 ? nightDef(nights, run.night - 1) : null;
    const newDishes = def.menu.filter((d) => !prev || !prev.menu.includes(d));
    const newTraits = (Object.keys(def.traits) as Trait[]).filter((tr) => !prev || !(tr in prev.traits));
    const first = run.isTutorial;
    const FW = 1120;
    const inner = 960;

    // Content first, laid out from y = 0, so the frame can be sized round it.
    const body = this.add.container(0, 0);
    let y = 0;
    const ev = t().event[run.modifier.id];
    const lead = first
      ? tipCard(this, W / 2, 0, 'arrow', t().intro.tutorialDesc, { width: inner, size: 24, mark: false })
      : tipCard(this, W / 2, 0, run.modifier.icon, ev.desc, { width: inner, size: 24, heading: ev.name, mark: false });
    lead.y = y + lead.cardH / 2;
    body.add(lead);
    y += lead.cardH + 30;

    // The star goals, each in a well: its stars over its coins.
    body.add(label(this, W / 2 - inner / 2, y, t().intro.goals, 22, { color: TXT.soft, align: 'left' }));
    body.add(label(this, W / 2 + inner / 2, y, t().intro.summary(cfg.groups, cfg.tables.length), 20, { color: TXT.faint, weight: '500', align: 'right' }));
    y += 26;
    const goalW = (inner - 2 * 20) / 3;
    cfg.stars.forEach((goal, i) => {
      const x = W / 2 + (i - 1) * (goalW + 20);
      body.add(card(this, x, y + 44, goalW, 88, 'well'));
      for (let k = 0; k <= i; k++) body.add(fitImage(this.add.image(x + (k - i / 2) * 26, y + 24, 'star'), 24));
      const coins = title(this, 0, y + 62, num(goal), 30, { align: 'left' });
      const coin = fitImage(this.add.image(0, y + 62, 'coin'), 28);
      const rowW = 28 + 10 + coins.width;
      coin.x = x - rowW / 2 + 14;
      coins.x = coin.x + 14 + 10;
      body.add([coin, coins]);
    });
    y += 88 + 34;

    // Tonight's menu, each dish in a well; new ones carry a mint tag.
    body.add(label(this, W / 2 - inner / 2, y, t().intro.menu, 22, { color: TXT.soft, align: 'left' }));
    y += 26;
    const d = 84;
    const stepX = Math.min(124, inner / def.menu.length);
    def.menu.forEach((id, i) => {
      const x = W / 2 + (i - (def.menu.length - 1) / 2) * stepX;
      body.add(iconWell(this, x, y + d / 2 + 4, DISHES[id].icon, d, { fill: 0.82 }));
      body.add(label(this, x, y + d + 26, t().dish[id], 20, { color: TXT.soft, weight: '600', wrap: stepX - 8 }));
      if (newDishes.includes(id) && run.night > 0) body.add(chip(this, x + 30, y + 6, t().intro.newTag, { tone: 'mint', size: 20, weight: '700' }));
    });
    y += d + 56;

    // New kinds of guests, as tips.
    for (const id of newTraits) {
      const tr = t().trait[id];
      const tip = tipCard(this, W / 2, 0, TRAITS[id].icon, tr.desc, { width: inner, size: 22, heading: t().intro.newGuests(tr.name) });
      y += 8;
      tip.y = y + tip.cardH / 2;
      body.add(tip);
      y += tip.cardH + 10;
    }
    if (first) {
      const tip = tipCard(this, W / 2, 0, 'ui_guests', t().intro.firstNight, { width: inner, size: 22 });
      y += 8;
      tip.y = y + tip.cardH / 2;
      body.add(tip);
      y += tip.cardH + 10;
    }

    const top0 = 128;
    const h = top0 + y + 70;
    const c = this.add.container(0, 0).setDepth(DEPTH.overlay);
    c.add(dimmer(this, 0.5));
    const heading = first ? t().intro.tutorial : run.mode === 'endless' ? t().intro.nightEndless(run.night) : t().intro.night(run.night);
    const f = frame(this, W / 2, Math.min(H / 2 + 10, 40 + h / 2), FW, h, { title: heading, awning: true, garland: true });
    c.add(f.container);
    fitPanel(this, c, f);
    body.y = f.body + 40;
    c.add(body);

    const open = () => {
      music(this)?.sting('open');
      this.tweens.add({ targets: c, alpha: 0, duration: 250, onComplete: () => c.destroy() });
      this.overlay = undefined;
      this.started = true;
      this.hud.show();
      this.fire?.show();
      music(this)?.setIntensity(0.3);
      if (this.coaching) this.hints.show('welcome', () => t().hints.welcome, 6000, true);
      this.time.delayedCall(320, () => this.showReveal());
    };
    if (first) {
      c.add(button(this, W / 2 - 230, f.bottom, t().intro.startTutorial, open, { w: 420, icon: 'ui_play' }));
      c.add(button(this, W / 2 + 230, f.bottom, t().intro.skipTutorial, () => this.leaveTutorial(), { w: 420, variant: 'secondary' }));
    } else {
      c.add(button(this, W / 2, f.bottom, t().intro.open, open, { w: 440, icon: 'ui_play' }));
    }
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 300 });
    this.overlay = c;
    this.hud.hide(true);
  }

  private togglePause() {
    if (!this.started || this.ended) return;
    this.paused = !this.paused;
    this.world.setPaused(this.paused);
    if (this.paused) {
      this.cancelDrag();
      this.press = null;
      music(this)?.setIntensity(0.1);
      this.hints.hide();
      // The same tabbed panel as the title's menu, so settings and the rules are a tab away.
      // Esc is the scene's own pause key, so the panel doesn't bind it a second time.
      const c = this.add.container(0, 0).setDepth(DEPTH.overlay);
      c.add(dimmer(this, 0.4));
      const menu = new MenuSheet(this, {
        tabs: [this.pauseTab(), howToTab(this), settingsTab(this)],
        depth: DEPTH.overlay,
        main: { text: () => t().pause.resume, icon: 'ui_play', w: 260, onClick: () => this.togglePause() },
      });
      c.once('destroy', () => menu.destroy());
      c.setAlpha(0);
      this.tweens.add({ targets: c, alpha: 1, duration: 160 });
      this.overlay = c;
      this.hud.fadeRight(true);
    } else {
      this.overlay?.destroy();
      this.overlay = undefined;
      this.hud.fadeRight(false);
      music(this)?.setIntensity(0.3);
    }
  }

  /** The pause's own tab: where the night stands and what's left to reach, then starting over or leaving. */
  private pauseTab(): MenuTab {
    const coins = this.sim.coins;
    return {
      id: 'pause',
      icon: 'ui_pause',
      head: () => t().pause.title,
      build: (b) => {
        const x = MENU.w / 2;
        const status = tag(this, x, b.top + 30, t().pause.status(this.run.isTutorial ? t().hud.tutorial : t().hud.night(this.run.night), num(coins)), { icon: 'coin', size: 26 });
        b.c.add(status);
        // The star goals, as on the night's card; the ones already reached turn mint.
        let y = b.top + 86;
        b.c.add(label(this, b.left, y, t().intro.goals, 22, { color: TXT.soft, align: 'left' }));
        y += 26;
        const gap = 14;
        const goalW = (b.w - 2 * gap) / 3;
        const goalH = 80;
        this.sim.cfg.stars.forEach((goal, i) => {
          const gx = b.left + goalW / 2 + i * (goalW + gap);
          const reached = coins >= goal;
          b.c.add(reached ? plate(this, gx, y + goalH / 2, goalW, goalH, { face: PAL.mintSoft, r: SHAPE.md }) : card(this, gx, y + goalH / 2, goalW, goalH, 'well'));
          for (let k = 0; k <= i; k++) b.c.add(fitImage(this.add.image(gx + (k - i / 2) * 24, y + 22, reached ? 'star' : 'star_empty'), 22));
          const amount = title(this, 0, y + 56, num(goal), 26, { align: 'left' });
          const coin = fitImage(this.add.image(0, y + 56, 'coin'), 24);
          const w = 24 + 8 + amount.width;
          coin.x = gx - w / 2 + 12;
          amount.x = coin.x + 12 + 8;
          b.c.add([coin, amount]);
        });
        const rowH = 72;
        y += goalH + 28 + rowH / 2;
        const rows: [() => string, string, () => void][] = [
          [() => t().pause.restart, 'ui_retry', () => goTo(this, 'Shift', { run: this.run })],
          [() => t().pause.quit, 'ui_home', () => goTo(this, 'Title')],
        ];
        for (const [text, icon, onClick] of rows) {
          b.c.add(row(this, x, y, text, { w: b.w, h: rowH, icon, size: 26, chevron: true, onClick }));
          y += rowH + 12;
        }
        const note = label(this, x, 0, () => t().pause.saved, 21, { color: TXT.soft, weight: '500', wrap: b.w - 40, lineSpacing: 2 });
        note.setY(y + 14 + note.height / 2);
        b.c.add(note);
      },
    };
  }

  private showResults() {
    const r = this.sim.result();
    const run = this.run;
    run.record(r);
    const tutorial = run.isTutorial;
    // Save the outcome right away, so closing the tab here doesn't replay a won night
    // or retry a lost endless one. A finished tutorial moves the run straight on to night 1.
    let record = false;
    if (tutorial) {
      if (r.passed) {
        markSeen('tutorial');
        run.advance();
        saveRun(run);
      }
    } else if (r.passed && !run.isLastNight) {
      saveRun(run);
    } else if (r.passed || run.mode === 'endless') {
      clearRun();
      record = recordRun(run, r.passed).best;
    }
    this.hints.hide();
    this.hud.hide();
    this.fire?.hide();
    this.arrow.setVisible(false);
    this.preview.container.setVisible(false);
    this.world.outline([]);
    music(this)?.setIntensity(0.15);
    if (r.passed) music(this)?.sting('win');
    else sfx(this, 'jingle_lose');

    const endless = run.mode === 'endless';
    const s = t().results;
    const heading = tutorial && r.passed ? s.tutorialDone : r.passed ? (r.stars === 3 ? s.perfect : s.complete) : endless ? s.quiet : s.short;
    const actions: ReportAction[] = [];
    let tip: ReportOpts['tip'];
    if (tutorial) {
      if (r.passed) {
        actions.push({ text: s.startNight(run.night), icon: 'ui_play', onClick: () => goTo(this, 'Shift', { run }) });
      } else {
        actions.push({ text: s.tryAgain, icon: 'ui_retry', onClick: () => goTo(this, 'Shift', { run }) });
        actions.push({ text: t().intro.skipTutorial, onClick: () => this.leaveTutorial() });
      }
    } else if (r.passed && !run.isLastNight) {
      actions.push({ text: s.choosePerk, icon: 'ui_next', onClick: () => goTo(this, 'Upgrade', { run }) });
      // Every offer has New Table while one is left to build.
      if (lineBackedUp(r) && run.canTake('table')) tip = { icon: 'ui_table', text: () => t().report.longLine };
    } else if (r.passed) {
      actions.push({ text: s.finish, icon: 'ui_check', onClick: () => goTo(this, 'RunEnd', { run, won: true, record }) });
    } else if (endless) {
      actions.push({ text: s.seeRun, onClick: () => goTo(this, 'RunEnd', { run, won: false, record }) });
    } else {
      actions.push({ text: s.tryAgain, icon: 'ui_retry', onClick: () => goTo(this, 'Shift', { run }) });
      actions.push({ text: s.endRun, onClick: () => this.finishRun(false) });
    }
    this.log.trace.push({ t: this.sim.t, coins: this.sim.coins });
    this.overlay = showReport(this, {
      run,
      result: r,
      log: this.log,
      heading,
      road: !tutorial,
      thresholds: this.sim.cfg.stars,
      actions,
      tip,
    });
  }

  /** Skip the rest of the tutorial and start night 1. */
  private leaveTutorial() {
    markSeen('tutorial');
    this.run.advance();
    saveRun(this.run);
    goTo(this, 'Shift', { run: this.run });
  }

  private finishRun(won: boolean) {
    clearRun();
    const records = recordRun(this.run, won);
    goTo(this, 'RunEnd', { run: this.run, won, record: records.best });
  }

  // ---------------------------------------------------------------------------
  // Loop
  // ---------------------------------------------------------------------------

  update() {
    // The night runs on the real frame time. Phaser's own delta is capped at 1/60 s while it
    // thinks the page is out of focus, and for a couple of seconds after the page comes back,
    // so on a device drawing fewer frames than that it would slow the whole night down.
    const dt = Math.min(this.game.loop.rawDelta / 1000, 0.1);
    const live = this.started && !this.paused && !this.ended;
    if (live) {
      this.acc += dt;
      while (this.acc >= FIXED_DT) {
        this.heroWas.x = this.sim.hero.x;
        this.heroWas.y = this.sim.hero.y;
        this.sim.step(FIXED_DT);
        this.acc -= FIXED_DT;
      }
      for (const e of this.sim.drainEvents()) this.onSimEvent(e);
    }
    this.syncGroups(dt);
    this.syncTables(dt);
    this.syncKitchen();
    this.syncHero();
    this.syncMarkers();
    this.syncHover();
    this.fire?.update(dt);
    this.camp?.update(dt, live);
    this.campSound?.update(dt, this.world.fire!.glow(), this.paused ? 0.3 : this.ended ? 0.5 : this.started ? 1 : 0.7);
    this.hud.update(this.sim, dt);
    if (live) {
      this.updateCoach(dt);
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) {
        this.musicTimer = 0.5;
        let busy = 0;
        for (const g of this.sim.groups.values()) if (g.state !== 'leaving') busy++;
        music(this)?.setIntensity(Math.min(1, 0.28 + busy * 0.09));
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Sim events → feedback
  // ---------------------------------------------------------------------------

  /** The point over a table where its floating text and coins come from. */
  private overTable(tableId: number, h = 210): Vec {
    const d = this.plan.tables[tableId];
    return this.sp(d.x - 20, d.y - 20, h);
  }

  private overHero(h = 175): Vec {
    return this.sp(this.heroDrawn.x, this.heroDrawn.y, h);
  }

  private onSimEvent(e: SimEvent) {
    switch (e.type) {
      case 'groupArrived': {
        sfx(this, 'pop', { rate: 0.9, volume: 0.6 });
        const g = this.sim.groups.get(e.groupId);
        if (!g) break;
        if (this.run.night === 0) this.hints.show('arrive', () => t().hints.arrive(g.size === 1));
        // Where to seat them is the first thing to know by a campfire. The rest can wait a group.
        if (this.fire && this.hints.show('warm', () => t().hints.warm, 9000)) break;
        if (g.mood === 'grumpy') this.hints.show('grumpy', () => t().hints.grumpy, 9000);
        else if (g.mood === 'sunny' && g.trait === 'none') this.hints.show('sunny', () => t().hints.sunny, 8000);
        if (g.trait !== 'none' && !this.seenTraits.has(g.trait)) {
          const trait = g.trait;
          this.seenTraits.add(trait);
          this.hints.show(`trait-${trait}`, () => t().hints.trait(t().trait[trait].name, t().trait[trait].desc), 9000);
        }
        break;
      }
      case 'seated':
        sfx(this, 'seat');
        break;
      case 'readyToOrder':
        sfx(this, 'pop', { rate: 1.25, volume: 0.7 });
        if (this.run.night === 0) this.hints.show('order', () => t().hints.order);
        break;
      case 'orderTaken':
        sfx(this, 'order');
        if (this.run.night === 0) this.hints.show('ticket', () => t().hints.ticket);
        break;
      case 'ticketsDropped': {
        sfx(this, 'order', { rate: 0.85 });
        const p = this.overHero(150);
        this.fx.puff(p.x, p.y, 3, PAL.paper);
        this.callOrder();
        break;
      }
      case 'dishReady': {
        sfx(this, 'ding');
        this.camp?.dishReady();
        const v = this.groupViews.get(e.groupId);
        if (v && e.hearts > 0) this.fx.emote(v.uiAt.x, v.uiAt.y - 16, 'emote_hearts', 58);
        if (this.run.night === 0) this.hints.show('ready', () => t().hints.ready);
        break;
      }
      case 'pickedUp':
        sfx(this, 'pickup');
        break;
      case 'served': {
        sfx(this, 'serve');
        const v = this.groupViews.get(e.groupId);
        if (v) this.fx.emote(v.uiAt.x, v.uiAt.y - 16, 'emote_hearts', 58);
        break;
      }
      case 'readyToPay':
        sfx(this, 'pop', { rate: 1.4, volume: 0.7 });
        if (this.run.night === 0) this.hints.show('pay', () => t().hints.pay);
        break;
      case 'paid': {
        sfx(this, 'coins');
        this.log.trace.push({ t: this.sim.t, coins: this.sim.coins });
        const payer = this.sim.groups.get(e.groupId);
        if (payer) {
          const sale = this.log.sales.get(payer.dish) ?? { count: 0, coins: 0 };
          sale.count += payer.size;
          sale.coins += e.amount;
          this.log.sales.set(payer.dish, sale);
        }
        const p = this.overTable(e.tableId);
        // With the Tip Box, the meal is paid at the table and the tip goes in the box on the way out.
        const boxed = this.world.tipSlot !== null && e.tip + e.streakBonus > 0;
        if (boxed) {
          this.tips.set(e.groupId, { tip: e.tip, streak: e.streakBonus });
          this.hud.hold(e.tip + e.streakBonus);
        }
        this.wayOut?.paid(e.groupId, e);
        const total = boxed ? e.amount : e.amount + e.tip + e.streakBonus;
        this.fx.flyCoins(p.x, p.y + 40, Math.min(9, 2 + Math.floor(total / 8)), this.hud.coinAt(), () => this.hud.bump());
        // The guests' review carries the coins; when one is already up, the coins float on their own.
        const reviewed = payer ? this.reviews.paid(p.x, p.y + 40, payer.patience, payer.dish, total, payer.size) : false;
        if (!reviewed) {
          this.fx.floatText(p.x, p.y, `+${num(total)}`, FLOAT.honey, 50);
          if (!boxed && (e.tip > 0 || e.streakBonus > 0)) this.fx.floatText(p.x, p.y + 48, tr().float.includes(e.tip, e.streakBonus), FLOAT.paper, 24, 120);
        }
        break;
      }
      case 'bussed':
        sfx(this, 'clear');
        this.camp?.bussed(e.tableId);
        if (this.run.night === 0) this.hints.show('bus', () => t().hints.bus);
        break;
      case 'washed':
        sfx(this, 'wash');
        this.washBubbles.explode(22);
        break;
      case 'walkedBy':
        this.turnBack(e.members);
        break;
      case 'stormedOff': {
        sfx(this, 'storm');
        this.log.storms.push(this.sim.t);
        const v = this.groupViews.get(e.groupId);
        if (v) {
          this.fx.emote(v.uiAt.x, v.uiAt.y, 'emote_anger', 70);
          if (this.reviews.busy) this.fx.floatText(v.uiAt.x, v.uiAt.y - 40, t().float.stormedOff, FLOAT.coral, 36);
          else this.reviews.stormed(v.uiAt.x, v.uiAt.y - 30, v.members.length);
        }
        this.shake(200, 0.005);
        this.hints.show('storm', () => t().hints.storm);
        break;
      }
      case 'upset': {
        const v = this.groupViews.get(e.groupId);
        if (v) this.fx.emote(v.uiAt.x + 30, v.uiAt.y - 10, 'emote_angry', 48);
        break;
      }
      case 'wrapped': {
        const v = this.groupViews.get(e.groupId);
        if (!v) break;
        this.camp?.wrapped(v.members);
        this.fx.emote(v.uiAt.x, v.uiAt.y - 16, 'emote_hearts', 58);
        break;
      }
      case 'cheered': {
        sfx(this, 'cheer');
        this.log.trace.push({ t: this.sim.t, coins: this.sim.coins });
        const p = this.overTable(e.tableId);
        this.fx.burst(p.x, p.y, 26);
        this.fx.floatText(p.x, p.y - 56, tr().float.cheeredUp(e.bonus), FLOAT.honey, 34);
        const v = this.groupViews.get(e.groupId);
        if (v) this.fx.emote(v.uiAt.x, v.uiAt.y - 10, 'emote_sparkle', 60);
        this.hud.bump();
        // The busker plays the guests round: a hop and a flourish of notes.
        const busker = this.world.buskerNotes;
        if (busker) {
          this.world.buskerCheer();
          const at = this.world.iso.projectWorld(busker);
          this.fx.noteFlourish(at.x, at.y);
        }
        this.camp?.cheered();
        break;
      }
      case 'dishDiscarded': {
        const pass = this.passPlates.get(e.dishId);
        if (pass) {
          const p = this.sp(...this.platePos(pass.slot));
          this.fx.puff(p.x, p.y);
          pass.tag.destroy();
          this.world.drop(pass.obj);
          this.passPlates.delete(e.dishId);
        }
        break;
      }
      case 'handsFull': {
        sfx(this, 'error', { volume: 0.7 });
        const p = this.overHero(200);
        this.fx.floatText(p.x, p.y, t().float.handsFull, FLOAT.coral, 30);
        this.hints.show('hands', () => t().hints.hands);
        break;
      }
      case 'nothingToDo': {
        const p = this.overHero(170);
        this.fx.emote(p.x + 34, p.y, 'emote_dots', 44);
        break;
      }
      case 'streak': {
        const v = this.groupViews.get(e.groupId);
        sfx(this, 'pickup', { rate: 1.1 + Math.min(e.streak, 10) * 0.05, volume: 0.5 });
        if (v && e.streak >= 2) this.fx.floatText(v.uiAt.x + 90, v.uiAt.y + 10, t().float.prompt(num(this.sim.streakMult, 1)), FLOAT.honey, 24, 0, 50);
        if (e.streak === 3) this.hints.show('streak', () => t().hints.streak, 8000);
        // The stall cat keeps the streak going, and purrs as it grows.
        const cat = this.world.catHead;
        if (cat) {
          this.world.catPurr();
          const p = this.world.iso.projectWorld(cat);
          this.fx.emote(p.x, p.y, 'emote_hearts', 46);
        }
        break;
      }
      case 'streakLost':
        if (e.streak >= 3) {
          sfx(this, 'error', { volume: 0.4, rate: 0.8 });
          this.fx.floatText(1600, 160, t().float.streakLost(e.streak), FLOAT.coral, 26, 0, 30);
        }
        break;
      case 'fireLow':
        this.fire?.low();
        this.hints.show('fireLow', () => t().hints.fireLow, 9000);
        break;
      case 'fireOut':
        this.fire?.out();
        this.hints.show('fireOut', () => t().hints.fireOut, 9000);
        break;
      case 'fireFed':
        this.fire?.fed(e.relit);
        this.hints.settle('fireLow', 'fireOut');
        break;
      case 'taskDone':
      case 'taskCancelled':
        this.removeMarker(e.taskId);
        break;
      case 'shiftEnd':
        this.ended = true;
        this.cancelDrag();
        // Tips still on their way to the box go in now, before the night's card.
        for (const tip of this.tips.values()) this.tipLands(tip);
        this.tips.clear();
        this.wayOut?.close();
        this.time.delayedCall(900, () => this.showResults());
        break;
      default:
        break;
    }
  }

  private shake(ms: number, intensity: number) {
    this.fx.shake(ms, intensity);
    if (settings().shake) this.world.shake(ms, intensity);
  }

  // ---------------------------------------------------------------------------
  // Groups
  // ---------------------------------------------------------------------------

  private createGroupView(g: Group): GroupView {
    const { line } = this.plan;
    const members = g.members.map((m, i) => {
      const from = line.arrival(i, g.size);
      const a = this.world.addGuest(m.animal, m.outfit, from.x, from.y);
      a.rest = line.face;
      return a;
    });
    // A celebrity stands in a golden ring.
    if (g.trait === 'star') members[0].setRing(FX.starRing);

    const ui = this.add.container(0, 0).setDepth(DEPTH.groupUi);
    const H = GROUP_UI.hearts;
    const heartsRow = this.add.container(0, 0);
    heartsRow.add(card(this, 0, -1, H.w, H.h, 'world', { r: H.h / 2 }));
    const hearts: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < TUNING.maxPatience; i++) {
      const x = (i - (TUNING.maxPatience - 1) / 2) * H.step;
      heartsRow.add(this.add.image(x, -1, 'heartEmpty').setScale(H.scale));
      const full = this.add.image(x, -1, 'heart').setScale(H.scale);
      hearts.push(full);
      heartsRow.add(full);
    }
    const moodIcon = this.add.image(H.mood, -2, 'mood_sunny').setVisible(false);
    const traitIcon = g.trait !== 'none' ? fitImage(this.add.image(H.trait, -2, TRAITS[g.trait].icon), 34) : null;
    const influenceIcon = fitImage(this.add.image(traitIcon ? H.next : H.trait, -4, 'emote_anger'), 30).setVisible(false);
    const B = GROUP_UI.bubble;
    const bubble = this.add.container(B.x, B.y).setVisible(false);
    const bubbleBg = this.add.image(0, 0, 'bubbleL').setScale(B.scale / BUBBLE_RES);
    const bubbleIcon = this.add.image(0, 0, 'menuIcon');
    const ring = this.add.graphics();
    bubble.add([ring, bubbleBg, bubbleIcon]);
    ui.add([heartsRow, moodIcon, influenceIcon, bubble]);
    if (traitIcon) ui.add(traitIcon);
    ui.setAlpha(0);
    const view: GroupView = {
      id: g.id,
      members,
      ui,
      hearts,
      heartsRow,
      moodIcon,
      traitIcon,
      influenceIcon,
      bubble,
      bubbleBg,
      bubbleIcon,
      ring,
      state: 'new',
      mood: g.mood,
      queueIndex: -1,
      placement: 'entering',
      tableId: null,
      uiAt: { x: -200, y: 0 },
      uiShown: false,
      fidget: 2 + Math.random() * 3,
      habit: 1.5 + Math.random() * 3,
      drawnPatience: -1,
      drawnRing: -1,
    };
    this.applyMood(view, g.mood);
    return view;
  }

  private applyMood(v: GroupView, mood: Mood) {
    v.mood = mood;
    v.moodIcon.setVisible(mood !== 'plain');
    this.tweens.killTweensOf(v.moodIcon);
    v.moodIcon.setAngle(0).setY(-2);
    if (mood === 'sunny') {
      fitImage(v.moodIcon.setTexture('mood_sunny'), 38);
      this.tweens.add({ targets: v.moodIcon, angle: 360, duration: 7000, repeat: -1 });
    } else if (mood === 'grumpy') {
      fitImage(v.moodIcon.setTexture('mood_grumpy'), 40);
      this.tweens.add({ targets: v.moodIcon, y: { from: -2, to: -8 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  /** Where a waiting group's members stand, or sit with the stools out. */
  private queueSpots(g: Group, idx: number): Vec[] {
    const row = this.lineRow(idx);
    const spot = this.plan.line.spots[row];
    const offs = this.stools?.offsets(g.size, row) ?? clusterOffsets(g.size);
    return offs.map((o) => ({ x: spot.x + o.x, y: spot.y + o.y }));
  }

  private lineRow(idx: number): number {
    return Math.max(0, Math.min(idx, this.plan.line.spots.length - 1));
  }

  /** The stool at a place in line, as a seat. */
  private stoolSeat(at: Vec): Seat {
    return { x: at.x, y: at.y, face: this.plan.line.face, h: HEIGHT.onStool };
  }

  /**
   * A guest with the stools out heads for their stool at the group's place in line, a leg at a
   * time: in from the street through the gap in front of the row, up a row from the stool they sit
   * on, or on from the gap they're walking along. Each leg ends on a stool, and from there they
   * look again, so a group the line moves on twice while it walks in still ends up in its place.
   */
  private toStool(stools: StoolLine, m: Actor, v: GroupView, member: number) {
    const g = this.sim.groups.get(v.id);
    if (!g || g.state !== 'queue' || v.placement !== 'queue') return;
    // In mid-hop: wherever it lands leads on to a stool, and they look again from there.
    if (m.hopping) return;
    const row = this.lineRow(this.sim.queue.indexOf(g.id));
    const i = stools.taken(g.size, member);
    const sit = (on: number) => this.sitOnStool(m, stools.spot(on, i), () => this.toStool(stools, m, v, member));
    const under = m.seat ? stools.under(m) : null;
    if (under) {
      if (under.row <= row) return;
      const way = stools.up(under.row, i);
      m.hopTo(way[0], { dur: 0.28, arc: 14 }, () => m.walk(way.slice(1), WALK.shuffle, () => sit(under.row - 1)));
      return;
    }
    const { way, on } = stools.way(m, row, i);
    m.walk(way, WALK.arrive, () => sit(on));
  }

  /** Onto a stool from where they stand: sitting back onto it from in front, still facing the front of the line. */
  private sitOnStool(m: Actor, to: Vec, done: () => void) {
    const reach = Math.hypot(to.x - m.x, to.y - m.y);
    const back = m.x > to.x;
    m.hopTo(to, { dur: 0.32 * Math.max(1, reach / 50), arc: 16, seat: this.stoolSeat(to), face: back ? this.plan.line.face : undefined }, done);
  }

  /** The point the hearts float over: above a table's back corner, or over the middle of a group. */
  private uiAnchor(v: GroupView): { x: number; y: number; h: number } {
    if (v.placement === 'table' && v.tableId !== null) {
      const d = this.plan.tables[v.tableId];
      return { x: d.x - 35, y: d.y - 35, h: GROUP_UI.seated };
    }
    let x = 0;
    let y = 0;
    for (const m of v.members) {
      x += m.x;
      y += m.y;
    }
    x /= v.members.length;
    y /= v.members.length;
    const lift = v.members[0].lift;
    // On the stools their heads sit a little higher than standing.
    const sitting = v.members[0].seat ? HEIGHT.onStool - HEIGHT.street : 0;
    return { x, y, h: groundAt(x, y) + lift + sitting + GROUP_UI.queue };
  }

  /** Into the seats, in a little hop each, from wherever they are now. */
  private seatMembers(v: GroupView, tableId: number) {
    const ss = seats(this.plan.tables[tableId]);
    v.members.forEach((m, i) => {
      m.setRing(null);
      m.lift = 0;
      const s = ss[i];
      const d = Math.hypot(s.x - m.x, s.y - m.y);
      this.time.delayedCall(i * 70, () => m.hopTo(s, { dur: 0.3 + Math.min(0.5, d / 900), arc: 22 + Math.min(80, d * 0.12), seat: s }));
    });
  }

  private syncGroups(dt: number) {
    const now = this.time.now;
    for (const g of this.sim.groups.values()) {
      let v = this.groupViews.get(g.id);
      if (!v) {
        v = this.createGroupView(g);
        this.groupViews.set(g.id, v);
      }
      const carried = v.placement === 'drag' && g.state !== 'queue';
      if (carried) {
        // They gave up while carried. Let go of them; they stay up until they hop down.
        if (this.drag?.groupId === g.id) this.drag = null;
        v.members.forEach((m) => m.setRing(null));
        v.placement = 'queue';
      }
      if (v.placement === 'drag') {
        // The pointer moves them.
      } else if (g.state === 'queue') {
        const idx = this.sim.queue.indexOf(g.id);
        if (v.placement !== 'queue' || v.queueIndex !== idx) {
          const spots = this.queueSpots(g, idx);
          const { line } = this.plan;
          const { stools } = this;
          v.placement = 'queue';
          v.queueIndex = idx;
          v.members.forEach((m, i) => {
            m.lift = 0;
            m.rest = line.face;
            if (stools) return this.toStool(stools, m, v, i);
            // Anyone still outside comes in by the line's open end; the rest step along.
            if (line.outside(m)) m.walk(line.entry(spots[i]), WALK.arrive);
            else m.walk(line.up(m, spots[i]), WALK.shuffle);
          });
        }
      } else if (g.state === 'leaving') {
        if (v.placement !== 'leaving') this.startLeaving(g, v, carried);
      } else if (g.tableId !== null && v.placement !== 'table') {
        v.tableId = g.tableId;
        this.seatMembers(v, g.tableId);
        this.camp?.seated(v.members, g.tableId);
        v.placement = 'table';
      }

      if (v.mood !== g.mood) this.applyMood(v, g.mood);
      if (v.state !== g.state) this.onGroupStateChange(g, v);
      // Whoever the fire doesn't warm loses patience faster on a freezing night, and their breath shows it.
      const cold = this.freezing && g.state !== 'eating' && g.state !== 'leaving' && !(g.tableId !== null && this.sim.isWarm(g.tableId));
      for (const m of v.members) {
        m.char.eating = g.state === 'eating';
        m.cold = cold;
      }

      // The UI follows its anchor smoothly. Over a table, the hearts and the bubble together sit
      // over the middle of it.
      const a = this.uiAnchor(v);
      const p = this.sp(a.x, a.y, a.h);
      const w = markScale();
      if (v.placement === 'table') p.x += GROUP_UI.seatedShift * w;
      v.ui.setScale(w);
      if (!v.uiShown) {
        v.uiAt = { x: p.x, y: p.y };
        if (this.inSight(p)) {
          v.uiShown = true;
          this.tweens.add({ targets: v.ui, alpha: 1, duration: 300 });
          // A group that found the line full earlier says so as it comes back into sight.
          if (g.back) this.lineWords(p, t().float.backAgain, true);
          else if (g.sawPhoto) {
            this.lineWords(p, t().float.sawPhoto, true);
            this.fx.emote(p.x, p.y - 40 * w, 'perk_photo', 62);
          }
        }
      }
      const k = v.placement === 'drag' ? 1 : Math.min(1, dt * 12);
      v.uiAt.x += (p.x - v.uiAt.x) * k;
      v.uiAt.y += (p.y - v.uiAt.y) * k;
      v.ui.setPosition(v.uiAt.x, v.uiAt.y);

      // Hearts (partial hearts are cropped).
      if (Math.abs(g.patience - v.drawnPatience) > 0.01) {
        v.drawnPatience = g.patience;
        v.hearts.forEach((h, i) => {
          const fill = Phaser.Math.Clamp(g.patience - i, 0, 1);
          h.setVisible(fill > 0);
          h.setCrop(0, 0, h.width * fill, h.height);
        });
      }
      const draining = this.sim.isDraining(g);
      const urgent = draining && g.patience < 1.6;
      v.heartsRow.x = urgent ? Math.sin(now / 40) * 2.5 : 0;

      // Neighbor influence badge.
      if (g.influence > 0.05 && g.state !== 'leaving') {
        fitImage(v.influenceIcon.setTexture('emote_angry'), 28).setVisible(true);
      } else if (g.influence < -0.05 && g.state !== 'leaving') {
        fitImage(v.influenceIcon.setTexture('emote_music'), 30).setVisible(true);
      } else {
        v.influenceIcon.setVisible(false);
      }

      // Prompt ring around the request bubble: honey while answering it still counts for the streak.
      const prompt = this.sim.promptLeft(g);
      const ringLeft = v.bubble.visible && prompt !== null && this.started ? Math.round(prompt * 120) / 120 : 0;
      if (ringLeft !== v.drawnRing) {
        v.drawnRing = ringLeft;
        v.ring.clear();
        if (ringLeft > 0) {
          const R = GROUP_UI.bubble.ring;
          const end = -Math.PI / 2 + Math.PI * 2 * ringLeft;
          v.ring.lineStyle(R.w, PAL.honey, 1);
          v.ring.beginPath();
          v.ring.arc(R.x, R.y, R.r, -Math.PI / 2, end, false);
          v.ring.strokePath();
          // Round ends, so the ring reads as one soft band as it runs down.
          v.ring.fillStyle(PAL.honey, 1);
          v.ring.fillCircle(R.x, R.y - R.r, R.w / 2);
          v.ring.fillCircle(R.x + Math.cos(end) * R.r, R.y + Math.sin(end) * R.r, R.w / 2);
        }
      }
      v.bubble.setAngle(urgent ? Math.sin(now / 70) * 8 : 0);

      // Little life: fidgets, chatter, sweat when it's getting tense.
      if (this.started && !this.paused && g.state !== 'leaving' && v.placement !== 'drag') {
        v.fidget -= dt;
        if (v.fidget <= 0) {
          v.fidget = 3 + Math.random() * 4;
          const m = v.members[Math.floor(Math.random() * v.members.length)];
          const head = this.sp(m.x, m.y, m.z + 120);
          if (urgent) this.fx.emote(head.x + 26, head.y, 'emote_sweat', 30);
          else if (g.trait === 'chatty' && (g.state === 'browsing' || g.state === 'eating')) this.fx.emote(head.x + 30, head.y - 4, 'emote_dots', 32);
          else if (g.trait === 'star') this.fx.emote(head.x + 30, head.y - 4, 'emote_sparkle', 34);
        }
      }

      // What the perks put on the table gets used: guests waiting for their food pick at the
      // peanuts, and anyone with tea poured takes a sip now and then.
      if (this.started && !this.paused && v.placement === 'table' && v.tableId !== null && !v.members.some((m) => m.moving)) {
        v.habit -= dt;
        if (v.habit <= 0) {
          v.habit = 2.5 + Math.random() * 3;
          const perks = this.build.perks;
          const nibble = perks.peanuts > 0 && (g.state === 'browsing' || g.state === 'ordering' || g.state === 'waitingFood');
          const sip = perks.tea > 0 && (g.state === 'waitingFood' || g.state === 'eating');
          if (nibble || sip) {
            const m = v.members[Math.floor(Math.random() * v.members.length)];
            this.tweens.add({ targets: m.char, reach: 0.55, duration: 260, yoyo: true, hold: 320, ease: 'Sine.easeInOut' });
            const table = v.tableId;
            if (nibble && (!sip || Math.random() < 0.6)) this.time.delayedCall(450, () => this.world.nibble(table));
          }
        }
      }
    }

    for (const [id, v] of this.groupViews) {
      if (!this.sim.groups.has(id) && v.placement !== 'leaving') this.removeGroupView(v);
    }
  }

  /** Far enough into the picture for a group's marks to come up. */
  private inSight(p: Vec): boolean {
    const v = visible();
    return p.x > v.left + 40 && p.x < v.right - 40 && p.y < v.bottom - 40;
  }

  private removeGroupView(v: GroupView) {
    v.ui.destroy();
    this.camp?.gone(v.members);
    this.wayOut?.gone(v.members);
    for (const m of v.members) this.world.removeActor(m);
    this.groupViews.delete(v.id);
  }

  private onGroupStateChange(g: Group, v: GroupView) {
    v.state = g.state;
    v.drawnRing = -1;
    // The picture sits in the middle of the bubble's face, with room round it.
    const B = GROUP_UI.bubble;
    const show = (icon: string, bg = true) => {
      v.bubble.setVisible(true);
      v.bubbleBg.setVisible(bg);
      const img = v.bubbleIcon.setTexture(icon);
      const k = bg ? Math.min(B.icon.w / img.width, B.icon.h / img.height) : 46 / Math.max(img.width, img.height);
      img.setScale(k).setPosition(bg ? B.ring.x - 3 : 0, bg ? B.ring.y - 2 : 0);
      this.tweens.add({ targets: v.bubble, scale: { from: 0.4, to: 1 }, duration: 280, ease: 'Back.easeOut' });
    };
    switch (g.state) {
      case 'browsing':
        show('emote_dots', false);
        break;
      case 'ordering':
        show('menuIcon');
        break;
      case 'waitingFood':
        show(DISHES[g.dish].icon);
        v.bubbleIcon.setAlpha(0.9);
        break;
      case 'paying':
        v.bubbleIcon.setAlpha(1);
        show('coin');
        break;
      default:
        v.bubble.setVisible(false);
        v.bubbleIcon.setAlpha(1);
    }
  }

  /**
   * A group that came by while the line was full. The sim keeps the group away for now, so these
   * are only actors: they walk up behind the line, wait there until the whole group has seen it's
   * full, and walk back the way they came. The group itself comes back once the line has room.
   */
  private turnBack(members: Member[]) {
    const { line } = this.plan;
    const size = members.length;
    const actors = members.map((m, i) => {
      const from = line.arrival(i, size);
      const a = this.world.addGuest(m.animal, m.outfit, from.x, from.y);
      a.rest = line.face;
      return a;
    });
    let waiting = size;
    const looked = () => {
      if (--waiting > 0) return;
      const lead = actors[size - 1];
      const p = this.sp(lead.x, lead.y, groundAt(lead.x, lead.y) + lead.lift + GROUP_UI.queue);
      this.fx.emote(p.x + 24, p.y + (this.lineSide === 'right' ? 42 * markScale() : 0), 'emote_sweat', 40);
      this.lineWords(p, t().float.lineFull);
      this.hints.show('walkedBy', () => t().hints.walkedBy, 9000);
      this.time.delayedCall(700, () => {
        actors.forEach((a, i) => a.walk(line.turnBack(i, size).away, WALK.leave, () => this.world.removeActor(a)));
      });
    };
    actors.forEach((a, i) => a.walk([line.turnBack(i, size).look], WALK.arrive, looked));
  }

  /**
   * Words over a group at the back of the line, kept whole inside the frame, which can end right
   * beside it. `p` is where the group's marks float. A line on the right climbs the screen, so the
   * next row's hearts are just above: there the words hardly rise, and a group that is `marked`
   * walks up past them, so they go on the stall's side of its marks.
   */
  private lineWords(p: Vec, text: string, marked = false) {
    const climbs = this.lineSide === 'right';
    const f = climbs ? this.fx.floatText(p.x, p.y, text, FLOAT.paper, 30, 0, 25) : this.fx.floatText(p.x, p.y - 30, text, FLOAT.paper, 30);
    if (climbs && marked) f.x += (GROUP_UI.hearts.mood - 28) * markScale() - f.width / 2;
    const e = safe();
    const half = f.width / 2 + 16;
    f.x = Phaser.Math.Clamp(f.x, e.left + half, e.right - half);
  }

  /**
   * Off they go. Diners leave their seats one behind the other, along the aisles and off past the
   * front corner. A group that gives up in line steps out of it onto the street and walks back
   * the way it came. A group that gives up while carried hops down onto the nearest aisle and
   * leaves the way diners do.
   */
  private startLeaving(g: Group, v: GroupView, carried: boolean) {
    if (this.drag?.groupId === g.id) this.drag = null;
    if (this.selected === g.id) this.clearSelection();
    const fromLine = v.placement !== 'table';
    v.placement = 'leaving';
    v.bubble.setVisible(false);
    this.tweens.add({ targets: v.ui, alpha: 0, duration: 300 });
    if (g.happyLeave) this.fx.emote(v.uiAt.x, v.uiAt.y, 'emote_happy', 56);
    const speed = g.happyLeave ? WALK.leave : WALK.storm;
    const { tables, line, tableExit, dropExit } = this.plan;
    const { stools } = this;
    const ss = v.tableId !== null ? seats(tables[v.tableId]) : [];
    this.camp?.leaving(v.members);
    const drop = carried ? dropExit(this.uiAnchor(v)) : [];
    let left = v.members.length;
    const gone = () => {
      if (--left === 0) this.removeGroupView(v);
    };
    for (const m of v.members) {
      m.char.eating = false;
      this.tweens.killTweensOf(m.char);
      m.char.reach = 0;
      m.setRing(null);
    }
    if (!fromLine && this.wayOut) return this.wayOut.leave(g, v.members, ss, speed, gone);
    v.members.forEach((m, i) => {
      const tipping = i === v.members.length - 1 && this.tips.has(g.id);
      if (!fromLine && ss[i] && tipping) {
        this.time.delayedCall(i * NEXT_OUT, () => this.tipOnTheWay(m, ss[i], g.id, speed, gone));
      } else if (!fromLine && ss[i]) {
        this.time.delayedCall(i * NEXT_OUT, () => m.walk(tableExit(ss[i]), speed, gone));
      } else if (carried) {
        // One after another, so they land apart and walk off in file.
        const away = () => m.walk(drop.slice(1), speed, gone);
        this.time.delayedCall(i * NEXT_OUT, () => m.hopTo(drop[0], { dur: 0.38, arc: 36 }, away));
      } else {
        m.lift = 0;
        // All at once: in the gap they file out one behind the other. Off a stool, they hop down
        // into the gap first. Anyone in mid-hop lands before they go.
        const leave = () => {
          const out = stools ? stools.leave(m) : line.exit(m);
          if (m.seat) m.hopTo(out[0], { dur: 0.3, arc: 14 }, () => m.walk(out.slice(1), speed, gone));
          else m.walk(out, speed, gone);
        };
        if (m.hopping) m.onLand(leave);
        else leave();
      }
    });
  }

  /**
   * The last of a group out stops at the tip box: they turn to it and reach, a coin arcs from
   * their hand into the slot, and the tip flies from the box to the coins on the HUD.
   */
  private tipOnTheWay(m: Actor, s: Seat, groupId: number, speed: number, gone: () => void) {
    const { toBox, away } = this.plan.tipExit!(s);
    m.walk(toBox, speed, () => {
      m.rest = 0;
      this.tweens.add({ targets: m.char, reach: 0.8, duration: 170, yoyo: true, hold: 120, ease: 'Sine.easeOut' });
      this.time.delayedCall(170, () => this.dropTip(m, groupId));
      this.time.delayedCall(520, () => m.walk(away, speed, gone));
    });
  }

  private dropTip(m: Actor, groupId: number) {
    const tip = this.tips.get(groupId);
    const slot = this.world.tipSlot;
    if (!tip || !slot) return;
    this.tips.delete(groupId);
    this.fx.tossCoin(this.sp(m.x, m.y + 20, 62), this.sp(slot.x, slot.y, slot.h + 2), () => this.tipLands(tip));
  }

  /**
   * What's new tonight comes into the stall, the decor the stars brought first and the perk after
   * it, each once the one before has had its moment.
   */
  private showReveal() {
    const queue: NewThing[] = [...this.newDecor, ...(this.reveal ? [this.reveal] : [])];
    this.newDecor = [];
    this.reveal = undefined;
    const next = () => {
      const id = queue.shift();
      if (!id) return;
      const took = this.revealThing(id);
      if (queue.length) this.time.delayedCall(took > 0 ? (took + 2.2) * 1000 : 0, next);
    };
    next();
  }

  /**
   * One new thing comes into the stall: each piece pops in with a sparkle and a pop, and a paper
   * label names it beside the piece nearest the middle of them all. Returns how long its pieces
   * take to come in, in seconds.
   */
  private revealThing(id: NewThing): number {
    const beats = this.world.reveal(id);
    const shown = () => {
      if (this.unseen !== id) return;
      this.unseen = undefined;
      for (const e of this.waiting) e.start();
      this.waiting = [];
    };
    if (!beats.length) {
      shown();
      return 0;
    }
    const took = Math.max(...beats.map((b) => b.delay)) + POP_S;
    this.time.delayedCall(took * 1000, shown);
    sfx(this, 'ding', { rate: 1.5, volume: 0.6 });
    // Only what's in sight sparkles and pops: the back string of bulbs runs above the screen.
    const e = safe();
    const seen = beats
      .map((b) => ({ b, p: this.world.iso.projectWorld(b.at) }))
      .filter(({ p }) => p.x > e.left && p.x < e.right && p.y > e.top && p.y < e.bottom);
    const many = seen.length > 4;
    seen.forEach(({ b }, i) => {
      this.time.delayedCall(b.delay * 1000, () => {
        const p = this.world.iso.projectWorld(b.at);
        this.fx.burst(p.x, p.y, many ? 8 : 24);
        sfx(this, 'pop', { rate: 1 + Math.min(i, 12) * 0.035, volume: many ? 0.45 : 0.8 });
      });
    });
    // The label goes by the thing nearest the middle of those in sight, or by a bulb if that's all.
    const things = seen.filter(({ b }) => b.box);
    const pick = things.length ? things : seen;
    if (!pick.length) return took;
    const mx = pick.reduce((a, { p }) => a + p.x, 0) / pick.length;
    const my = pick.reduce((a, { p }) => a + p.y, 0) / pick.length;
    const off = ({ p }: (typeof pick)[number]) => Math.hypot(p.x - mx, p.y - my);
    this.revealLabel(id, pick.reduce((best, c) => (off(c) < off(best) ? c : best)).b);
    return took;
  }

  /** Hold back what a perk's thing gives off while the thing waits to pop in. */
  private hold(id: PerkId, e: Phaser.GameObjects.Particles.ParticleEmitter) {
    if (this.unseen === id) {
      e.stop();
      this.waiting.push(e);
    }
    return e;
  }

  /**
   * A paper label beside one of a new thing's pieces, for a couple of seconds: a perk's icon and
   * name, or a star and the name of the decor the stars brought. Over the piece when there's
   * room, else to one side or under it, on screen and never over the HUD or the piece it names.
   */
  private revealLabel(id: NewThing, beat: RevealBeat) {
    const k = markScale();
    const perk = id in UPGRADES ? UPGRADES[id as PerkId] : undefined;
    const n = perk ? this.build.perks[perk.id] : 0;
    const name = () => (perk ? (n > 1 ? `${t().perk[perk.id].name} ×${n}` : t().perk[perk.id].name) : t().decor[id as DecorId].name);
    const icon = perk?.icon ?? 'star';
    const tag = chip(this, 0, 0, name, { icon, tone: 'paper', size: 22, world: true, weight: '700' }).setDepth(DEPTH.fx + 4);
    const w = (tag.chipW * k) / 2;
    const h = (tag.chipH * k) / 2;
    const box = this.screenBox(beat.box ?? new THREE.Box3(beat.at, beat.at));
    const e = safe();
    const hud = hudLayout().rects;
    const gap = 16 * k;
    const cx = Phaser.Math.Clamp((box.x0 + box.x1) / 2, e.left + w, e.right - w);
    const cy = Phaser.Math.Clamp((box.y0 + box.y1) / 2, e.top + h, e.bottom - h);
    const spots = [
      { x: cx, y: box.y0 - gap - h },
      { x: box.x0 - gap - w, y: cy },
      { x: box.x1 + gap + w, y: cy },
      { x: cx, y: box.y1 + gap + h },
    ];
    const hits = (s: { x: number; y: number }, r: Rect) => s.x + w > r.x0 && s.x - w < r.x1 && s.y + h > r.y0 && s.y - h < r.y1;
    const fits = (s: { x: number; y: number }) =>
      s.x - w >= e.left && s.x + w <= e.right && s.y - h >= e.top && s.y + h <= e.bottom && !hits(s, box) && !hud.some((r) => hits(s, r));
    // With no room anywhere, over it all the same, but under the HUD card it would have gone behind.
    const over = Math.max(spots[0].y, ...hud.filter((r) => hits(spots[0], r)).map((r) => r.y1 + h));
    const { x, y } = spots.find(fits) ?? { x: cx, y: Phaser.Math.Clamp(over, e.top + h, e.bottom - h) };
    tag.setPosition(x, y + 14 * k).setScale(0);
    this.tweens.add({ targets: tag, scale: k, y, duration: 320, ease: 'Back.easeOut' });
    this.tweens.add({ targets: tag, alpha: 0, duration: 300, delay: 2400, onComplete: () => tag.destroy() });
  }

  /** The screen box round a box in the world. */
  private screenBox(b: THREE.Box3): Rect {
    const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      const p = this.world.iso.projectWorld(v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
      r.x0 = Math.min(r.x0, p.x);
      r.x1 = Math.max(r.x1, p.x);
      r.y0 = Math.min(r.y0, p.y);
      r.y1 = Math.max(r.y1, p.y);
    }
    return r;
  }

  /** A sleepy zzz drifting up off the stall cat, growing as it goes, away from the helper. */
  private catZzz() {
    const head = this.world.catHead;
    if (!head) return;
    const p = this.world.iso.projectWorld(head);
    const k = markScale();
    const z = this.add.image(p.x, p.y, 'emote_zzz').setDepth(DEPTH.groupUi - 20).setAlpha(0).setScale(0.32 * k);
    this.tweens.add({ targets: z, alpha: 1, duration: 400 });
    this.tweens.add({ targets: z, x: p.x - 24 * k, y: p.y - 54 * k, scale: 0.72 * k, duration: 2200, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: z, alpha: 0, duration: 500, delay: 1700, onComplete: () => z.destroy() });
  }

  /** A tip in the box: a clink, the box jumps and fills, and the coins fly up to the HUD. */
  private tipLands({ tip, streak }: { tip: number; streak: number }) {
    const slot = this.world.tipSlot;
    if (!slot) return;
    const n = tip + streak;
    this.tipsIn += n;
    this.world.tipIn(1 - Math.exp(-this.tipsIn / 90));
    sfx(this, 'ding', { rate: 2.2, volume: 0.4 });
    sfx(this, 'coins', { rate: 1.15 });
    const p = this.sp(slot.x, slot.y, slot.h);
    let first = true;
    this.fx.flyCoins(p.x, p.y, Math.min(7, 1 + Math.ceil(n / 6)), this.hud.coinAt(), () => {
      if (first) this.hud.release(n);
      first = false;
      this.hud.bump();
    });
    // The coins fan out over the box on their way to the counter, so the lines rise beside it.
    const k = markScale();
    const x = p.x + 128 * k;
    this.fx.floatText(x, p.y - 40 * k, tr().float.tipped(n), FLOAT.honey, 36);
    if (streak > 0) this.fx.floatText(x, p.y - 4 * k, tr().float.includes(tip, streak), FLOAT.paper, 22, 120);
  }

  // ---------------------------------------------------------------------------
  // Tables
  // ---------------------------------------------------------------------------

  /**
   * With the Service Bell, Rabbit calls the order in the way a waiter does: a tap on the bell at
   * the pass as the slips go down, and the ding comes as the hand lands.
   */
  private callOrder() {
    const at = this.world.bellAt;
    if (!at) return;
    // The ding keeps its own time, since a plate picked up on the same visit takes over the arms.
    this.tweens.add({ targets: this.world.hero.char, reach: 0.7, duration: 140, yoyo: true, hold: 90, ease: 'Sine.easeOut' });
    this.time.delayedCall(140, () => {
      this.world.ringBell();
      sfx(this, 'ding', { rate: 1.12 });
      const p = this.world.iso.projectWorld(at);
      this.fx.ripple(p.x, p.y, FX.ripple);
    });
  }

  private mealPoint(tableId: number): [number, number, number] {
    const d = this.plan.tables[tableId];
    const meal = tabletop(d.size).meal;
    return [d.x + meal.x, d.y + meal.y, HEIGHT.tableTop];
  }

  private syncTables(dt: number) {
    const k = Math.min(1, dt * 6);
    const placing = this.placing();
    const now = this.time.now;
    for (const tv of this.tableViews) {
      const t = this.sim.tables[tv.id];
      const g = this.sim.groupAtTable(tv.id);
      const handle = tv.handle;

      // Mood glow on the floor.
      let auraAlpha = 0;
      const aura = handle.aura.material as THREE.MeshBasicMaterial;
      if (g && this.sim.isSeated(g)) {
        if (g.mood === 'sunny') {
          aura.color.set(FX.auraSunny);
          aura.blending = THREE.AdditiveBlending;
          auraAlpha = 0.55;
        } else if (g.mood === 'grumpy') {
          aura.color.set(FX.auraGrumpy);
          aura.blending = THREE.NormalBlending;
          auraAlpha = 0.45;
        }
      }
      aura.opacity += (auraAlpha - aura.opacity) * k;
      // A decal at zero opacity still costs a draw call.
      handle.aura.visible = aura.opacity > 0.01;

      // The plate stays while they eat; once they finish, it's leftovers until the table is cleared.
      const eating = g && g.state === 'eating';
      if (tv.meal && (!eating || tv.mealFor !== g?.id)) {
        if (g && tv.mealFor === g.id && (g.state === 'paying' || g.state === 'leaving')) this.toMess(tv);
        else if (!t.dirty) this.clearMeal(tv);
        else this.toMess(tv);
      }
      if (t.dirty && !tv.mess && !this.isHeldDirty(tv.id)) this.toMess(tv);
      if (!t.dirty && tv.mess && !g) {
        this.world.drop(tv.mess);
        tv.mess = null;
      }

      // Rings: tables that can take the group being placed glow mint, with a tick over them.
      const ring = handle.ring.material as THREE.MeshBasicMaterial;
      let ringAlpha = 0;
      let ok = false;
      if (placing !== null && t.open) {
        if (this.sim.canSeat(placing, tv.id)) {
          ok = true;
          ring.color.set(MINT);
          const over = this.hover?.kind === 'table' && this.hover.tableId === tv.id;
          ringAlpha = over ? 1 : 0.6 + Math.sin(now / 180) * 0.2;
        }
      } else if (this.hover?.kind === 'table' && this.hover.tableId === tv.id && t.open) {
        ring.color.set(HONEY);
        ringAlpha = 0.55;
      }
      ring.opacity += (ringAlpha - ring.opacity) * Math.min(1, dt * 14);
      handle.ring.visible = ring.opacity > 0.01;
      tv.check.setVisible(ok);
      if (ok) {
        const [tick, warm] = tv.check.list as Phaser.GameObjects.Image[];
        warm.setVisible(this.sim.isWarm(tv.id));
        tick.setX(warm.visible ? -24 : 0);
        tv.check.setScale(markScale() * (1 + Math.sin(now / 180) * 0.06));
      }
    }
  }

  private isHeldDirty(tableId: number) {
    return this.held.has(`x${tableId}`);
  }

  private clearMeal(tv: TableView) {
    if (tv.meal) this.world.drop(tv.meal);
    tv.meal = null;
    tv.mealFor = null;
  }

  /** Swap the plate on a table for its leftovers. */
  private toMess(tv: TableView) {
    this.clearMeal(tv);
    if (tv.mess) return;
    const [x, y, h] = this.mealPoint(tv.id);
    tv.mess = this.world.dish('dirty');
    tv.mess.position.set(x / 100, h / 100, y / 100);
    tv.mess.rotation.y = 0.6;
  }

  // ---------------------------------------------------------------------------
  // Kitchen
  // ---------------------------------------------------------------------------

  /** A pass slot as a floor point and height. */
  private platePos(slot: number): [number, number, number] {
    const p = this.world.passPoint(slot);
    return [p.x, p.y, p.h];
  }

  private syncKitchen() {
    const sim = this.sim;
    // Ready plates on the pass, each with a tag showing whose order it is.
    for (const d of sim.ready) {
      if (this.passPlates.has(d.id)) continue;
      const used = new Set([...this.passPlates.values()].map((p) => p.slot));
      let slot = 0;
      while (used.has(slot)) slot++;
      const obj = this.world.dish(d.dish);
      const [x, y, h] = this.platePos(slot);
      obj.position.set(x / 100, h / 100, y / 100);
      obj.rotation.y = -0.3;
      obj.scale.setScalar(0.01);
      this.tweens.add({ targets: obj.scale, x: 1, y: 1, z: 1, duration: 260, ease: 'Back.easeOut' });
      const tag = this.add.container(0, 0).setDepth(DEPTH.groupUi + 2);
      const g = sim.groups.get(d.groupId);
      tag.add(this.add.image(0, 0, pinKey(this)).setOrigin(0.5, pinOrigin));
      if (g) tag.add(this.add.image(0, 2, headTexture(this, g.members[0], this.world.event)).setScale(46 / 128));
      tag.setScale(0);
      this.tweens.add({ targets: tag, scale: markScale(), duration: 260, ease: 'Back.easeOut', onComplete: () => tag.setData('shown', true) });
      this.passPlates.set(d.id, { dishId: d.id, groupId: d.groupId, dish: d.dish, obj, slot, tag });
    }
    // Tags sit in a row over the pass, spread so none hides another.
    const w = markScale();
    const tags = [...this.passPlates.values()].map((p) => ({ p, at: this.sp(...this.platePos(p.slot)) }));
    tags.sort((a, b) => a.at.x - b.at.x);
    const gap = (coarse ? MARK.tag.gapTouch : MARK.tag.gap) * w;
    const mid = tags.reduce((s, t) => s + t.at.x, 0) / Math.max(1, tags.length);
    const top = Math.min(...tags.map((t) => t.at.y)) - MARK.tag.lift * w;
    tags.forEach((t, i) => {
      const x = mid + (i - (tags.length - 1) / 2) * gap;
      const hovered = this.hover?.kind === 'dish' && this.hover.dishId === t.p.dishId;
      t.p.tag.setPosition(x, top - (hovered ? 6 : 0));
      if (t.p.tag.getData('shown')) t.p.tag.setScale(w);
    });

    // Order slips over the cart: cooking ones first, with progress, then the ones waiting.
    const tickets = [
      ...sim.cooking.map((c) => ({ dish: c.dish as DishId, progress: 1 - c.remaining / c.total })),
      ...sim.kitchenWaiting.map((tk) => ({ dish: tk.dish as DishId, progress: -1 })),
    ];
    while (this.ticketViews.length < tickets.length) {
      // A paper slip, the dish on it, and how far along the cooking is.
      const c = this.add.container(0, 0).setDepth(DEPTH.groupUi - 8);
      const k = MARK.slip.scale / 0.66;
      const paper = this.add.image(0, 28 * k, 'ticket').setScale(MARK.slip.scale);
      const icon = this.add.image(0, 26 * k, 'dish_sate').setScale(0.24 * k);
      const barBg = this.add.rectangle(0, 50 * k, 34 * k, 6 * k, PAL.lilac).setOrigin(0.5);
      const bar = this.add.rectangle(-17 * k, 50 * k, 34 * k, 6 * k, PAL.mint).setOrigin(0, 0.5);
      c.setData('barW', 34 * k);
      c.add([paper, icon, barBg, bar]);
      c.setData({ icon, bar, barBg });
      this.ticketViews.push(c);
    }
    // They hang in a row along the awning, toward the room and away from the HUD.
    const { slips } = this.plan;
    const rail = this.sp(slips.x, slips.y, MARK.slip.h);
    this.ticketViews.forEach((c, i) => {
      const tk = tickets[i];
      c.setVisible(!!tk);
      if (!tk) return;
      c.setPosition(rail.x + i * MARK.slip.step.x * w, rail.y + i * MARK.slip.step.y * w).setScale(w);
      const icon = c.getData('icon') as Phaser.GameObjects.Image;
      if (icon.texture.key !== DISHES[tk.dish].icon) icon.setTexture(DISHES[tk.dish].icon);
      const bar = c.getData('bar') as Phaser.GameObjects.Rectangle;
      const barBg = c.getData('barBg') as Phaser.GameObjects.Rectangle;
      bar.setVisible(tk.progress >= 0);
      barBg.setVisible(tk.progress >= 0);
      bar.width = (c.getData('barW') as number) * Math.max(0, tk.progress);
      c.angle = tk.progress >= 0 ? Math.sin(this.time.now / 120 + i) * 3 : 0;
    });
    this.world.cooking = sim.cooking.length > 0;
    // The clay stove is the last burner: the helper works it once the ones on the cart are full.
    // (Setting an emitter's frequency restarts its count, so only when it changes.)
    const busy = sim.cooking.length === sim.stats.burners;
    if (busy !== this.world.helperBusy) this.angloSmoke?.setFrequency(busy ? ANGLO_BUSY : ANGLO_IDLE);
    this.world.helperBusy = busy;
  }

  // ---------------------------------------------------------------------------
  // Rabbit
  // ---------------------------------------------------------------------------

  private syncHero() {
    const h = this.sim.hero;
    const hero = this.world.hero;
    // The sim moves Rabbit a step of FIXED_DT at a time, and a frame takes none, one or two of
    // them: on a 120 Hz screen, one every other frame. Drawn where the sim has Rabbit, Rabbit
    // would stop and jump. Drawn between the last two steps, as far as the clock is into the
    // next one, Rabbit walks smoothly, a step behind.
    const k = Math.min(1, this.acc / FIXED_DT);
    const at = this.heroDrawn;
    at.x = this.heroWas.x + (h.x - this.heroWas.x) * k;
    at.y = this.heroWas.y + (h.y - this.heroWas.y) * k;
    hero.x = at.x;
    hero.y = at.y;
    hero.walking = h.moving;
    if (this.dust) {
      const feet = this.sp(at.x, at.y, 3);
      this.dust.setPosition(feet.x, feet.y);
      this.dust.emitting = h.moving && this.started && !this.paused;
    }
    hero.char.cadence = THREE.MathUtils.clamp(this.sim.stats.heroSpeed / 150, 1, 3.4);
    // Turn to face what's being done: the cart, the sink, a table, the fire or its woodpile.
    if (!h.moving) {
      const stand = this.stands.find((s) => Math.hypot(s.x - h.x, s.y - h.y) < 4);
      if (stand) this.heroRest = stand.face;
      hero.rest = this.fire?.turned ?? this.heroRest;
    }
    this.syncHands();

    const badge = this.sp(at.x, at.y, MARK.badge.h);
    const w = markScale();
    this.ticketBadge
      .setVisible(h.tickets.length > 0)
      .setPosition(badge.x + MARK.badge.x * w, badge.y)
      .setScale(w);
    if (h.tickets.length !== this.ticketCount) {
      this.ticketCount = h.tickets.length;
      this.ticketBadge.setText(`${h.tickets.length}`);
    }
  }

  private handKey(it: ShiftSim['hero']['hands'][number]): string {
    return it.kind === 'dish' ? `d${it.dishId}` : `x${it.tableId}`;
  }

  /**
   * Keep what Rabbit carries in step with the sim. A plate comes off the pass (or a table) into
   * the hands; when it leaves the hands it goes onto the guests' table, or into the wash. A dirty
   * one goes in the Back Basket while there's room in it.
   */
  private syncHands() {
    const hands = this.sim.hero.hands;
    const { hero } = this.world;
    const want = new Set(hands.map((it) => this.handKey(it)));
    let changed = false;
    for (const it of hands) {
      const key = this.handKey(it);
      if (this.held.has(key)) continue;
      let obj: THREE.Object3D;
      if (it.kind === 'dish') {
        const pass = this.passPlates.get(it.dishId);
        if (pass) {
          obj = pass.obj;
          this.tweens.killTweensOf(obj.scale);
          obj.scale.setScalar(1);
          pass.tag.destroy();
          this.passPlates.delete(it.dishId);
        } else {
          obj = this.world.dish(it.dish);
        }
      } else {
        const tv = this.tableViews[it.tableId];
        if (tv.mess) {
          obj = tv.mess;
          tv.mess = null;
        } else {
          obj = this.world.dish('dirty');
          const [x, y, hh] = this.mealPoint(it.tableId);
          obj.position.set(x / 100, hh / 100, y / 100);
        }
      }
      const stowed = it.kind === 'dirty' && [...this.held.values()].filter((e) => e.stowed).length < this.sim.stats.basket;
      const entry: Held = { obj, kind: it.kind, groupId: it.kind === 'dish' ? it.groupId : -1, tableId: it.tableId, stowed, landed: false };
      this.held.set(key, entry);
      this.tweens.killTweensOf(hero.char);
      hero.char.reach = 1;
      const land = () => {
        entry.landed = true;
        hero.char.reach = 0;
        this.holdLanded();
      };
      if (stowed) this.camp!.stow(obj, land);
      else this.fly(obj, (out) => hero.char.handsPoint(out), 0.24, 0.1, land);
    }
    let tossed = 0;
    for (const [key, e] of this.held) {
      if (want.has(key)) continue;
      this.held.delete(key);
      changed = true;
      if (e.stowed) this.camp!.unstow(e.obj, tossed++, this.basin, () => this.world.drop(e.obj));
      else this.releaseHeld(e);
    }
    if (changed) this.holdLanded();
  }

  /** Something leaves the hands: onto a table, into the wash, or nowhere if the guests left. */
  private releaseHeld(e: Held) {
    const o = e.obj;
    o.getWorldPosition(this.tmp);
    this.world.scene.attach(o);
    if (e.kind === 'dish') {
      const g = this.sim.groups.get(e.groupId);
      const tv = this.tableViews[e.tableId];
      if (g && g.tableId === e.tableId && g.state === 'eating') {
        const [x, y, h] = this.mealPoint(e.tableId);
        const dest = new THREE.Vector3(x / 100, h / 100, y / 100);
        this.clearMeal(tv);
        tv.meal = o;
        tv.mealFor = g.id;
        this.fly(o, (out) => out.copy(dest), 0.28, 0.08);
        return;
      }
      const p = this.world.iso.projectWorld(o.position);
      this.fx.puff(p.x, p.y);
      this.world.drop(o);
      return;
    }
    this.fly(o, (out) => out.copy(this.basin), 0.3, 0.15, () => this.world.drop(o));
  }

  /** Over the water the dishes go into, in world metres. */
  private get basin(): THREE.Vector3 {
    const { wash } = this.plan;
    return new THREE.Vector3((wash.x + 10) / 100, 0.6, wash.y / 100);
  }

  /** Put what's landed where it's carried: in the basket, one or two plates in the hands, more on a tray. */
  private holdLanded() {
    const landed = [...this.held.values()].filter((e) => e.landed);
    this.world.basket?.stow(landed.filter((e) => e.stowed).map((e) => e.obj));
    const items = landed.filter((e) => !e.stowed).map((e) => e.obj);
    const char = this.world.hero.char;
    if (items.length <= 2) {
      if (this.tray) {
        for (const o of items) if (o.parent === this.tray) this.world.scene.attach(o);
        this.world.drop(this.tray);
        this.tray = null;
      }
      char.hold(items);
      return;
    }
    if (!this.tray) this.tray = this.world.tray();
    char.hold([this.tray]);
    const spots = [[-0.075, -0.06], [0.075, -0.06], [-0.075, 0.07], [0.075, 0.07]];
    items.forEach((o, i) => {
      this.tray!.add(o);
      const [x, z] = spots[i % spots.length];
      o.position.set(x, 0.018 + Math.floor(i / 4) * 0.03, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(0.62);
    });
  }

  private fly(obj: THREE.Object3D, to: Flight['to'], dur: number, arc: number, done?: () => void, round?: THREE.Vector3) {
    const from = obj.getWorldPosition(new THREE.Vector3());
    if (obj.parent !== this.world.scene) this.world.scene.attach(obj);
    obj.scale.setScalar(1);
    this.flights = this.flights.filter((f) => f.obj !== obj);
    this.flights.push({ obj, from, to, t: 0, dur, arc, round, done });
  }

  private updateFlights(dt: number) {
    if (!this.flights.length) return;
    const dest = new THREE.Vector3();
    for (const f of [...this.flights]) {
      f.t = Math.min(1, f.t + dt / f.dur);
      const k = THREE.MathUtils.smoothstep(f.t, 0, 1);
      f.to(dest);
      f.obj.position.lerpVectors(f.from, dest, k);
      const out = Math.sin(Math.PI * f.t);
      f.obj.position.y += out * f.arc;
      if (f.round) f.obj.position.addScaledVector(f.round, out);
      if (f.t >= 1) {
        this.flights.splice(this.flights.indexOf(f), 1);
        f.done?.();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Task markers
  // ---------------------------------------------------------------------------

  private markerSpot(target: Target): Vec {
    const { tables, tub, kitchen, fire } = this.plan;
    switch (target.kind) {
      case 'table':
        return tableSpot(tables[target.tableId]);
      case 'tub':
        return tub;
      case 'fire':
        return fire!.spot;
      default:
        return kitchen;
    }
  }

  private addMarker(taskId: number) {
    const c = badge(this, 0, 0, '1', { tone: 'coral', r: 25 }).setDepth(DEPTH.markers);
    c.setScale(0);
    this.tweens.add({ targets: c, scale: markScale(), duration: 220, ease: 'Back.easeOut', onComplete: () => c.setData('shown', true) });
    this.markers.set(taskId, c);
  }

  private removeMarker(taskId: number) {
    const m = this.markers.get(taskId);
    if (!m) return;
    this.markers.delete(taskId);
    this.tweens.add({ targets: m, scale: 0, alpha: 0, duration: 160, onComplete: () => m.destroy() });
  }

  private syncMarkers() {
    const h = this.sim.hero;
    const tasks = this.sim.pendingTasks();
    const perSpot = new Map<string, number>();
    const w = markScale();
    tasks.forEach((task, i) => {
      const m = this.markers.get(task.id);
      if (!m) return;
      const spot = this.markerSpot(task.target);
      const key = `${spot.x},${spot.y}`;
      const n = perSpot.get(key) ?? 0;
      perSpot.set(key, n + 1);
      const p = this.sp(spot.x, spot.y, 0);
      m.setPosition(p.x + n * MARK.marker.step * w, p.y + 6);
      if (m.getData('shown')) m.setScale(w);
      m.setText(`${i + 1}`);
      const current = i === 0 && h.task?.id === task.id;
      m.setAlpha(current ? 0.55 + Math.sin(this.time.now / 120) * 0.25 : 1);
      m.setData('current', current);
      const hovered = this.hover?.kind === 'marker' && this.hover.taskId === task.id && !current;
      (m.list[0] as Phaser.GameObjects.Image).setAlpha(hovered ? 0.6 : 1);
    });
  }

  // ---------------------------------------------------------------------------
  // Picking
  // ---------------------------------------------------------------------------

  private readonly rules = pickRules(coarse);

  /** What can be clicked in the world right now, for the picking rules in `view3d/plan`. */
  private pickState(): PickState {
    const seated: { tableId: number; members: Actor[] }[] = [];
    const queue: { groupId: number; spot: Vec; members: Actor[] }[] = [];
    for (const v of this.groupViews.values()) {
      if (v.placement === 'table' && v.tableId !== null) seated.push({ tableId: v.tableId, members: v.members });
    }
    const { spots } = this.plan.line;
    this.sim.queue.forEach((gid, i) => {
      const v = this.groupViews.get(gid);
      if (v && v.placement === 'queue') queue.push({ groupId: gid, spot: spots[i] ?? spots[0], members: v.members });
    });
    return {
      open: this.tableViews.filter((tv) => tv.open).map((tv) => tv.id),
      seated,
      queue,
      plates: [...this.passPlates.values()].map((p) => ({ dishId: p.dishId, slot: p.slot })),
    };
  }

  /** Phaser's own layer first: task markers, the tags over ready plates, the order bubbles, the campfire's gauge. */
  private uiPick(x: number, y: number): HitTarget | null {
    const w = markScale();
    const r = (coarse ? MARK.marker.hitTouch : MARK.marker.hit) * w;
    for (const [taskId, m] of this.markers) {
      if (!m.getData('current') && Math.hypot(x - m.x, y - m.y) < r) return { kind: 'marker', taskId };
    }
    const tagR = (coarse ? MARK.tag.hitTouch : MARK.tag.hit) * w;
    for (const p of this.passPlates.values()) {
      if (Math.hypot(x - p.tag.x, y - p.tag.y) < tagR) return { kind: 'dish', dishId: p.dishId };
    }
    for (const v of this.groupViews.values()) {
      if (v.placement !== 'table' || v.tableId === null || !v.bubble.visible) continue;
      const bx = v.ui.x + (v.bubble.x + 6) * v.ui.scaleX;
      const by = v.ui.y + (v.bubble.y - 4) * v.ui.scaleY;
      if (Math.hypot(x - bx, y - by) < MARK.bubbleHit * v.ui.scaleX) return { kind: 'table', tableId: v.tableId };
    }
    if (this.fire?.pressed(x, y, coarse ? MARK.fire.hitTouch : MARK.fire.hit)) return { kind: 'fire' };
    return null;
  }

  /** What a click at this game-frame pixel would act on. */
  private pick(x: number, y: number): HitTarget | null {
    // A press on a HUD card belongs to the HUD, never to whatever is drawn under it.
    if (inHud(x, y, hudLayout())) return null;
    const ui = this.uiPick(x, y);
    if (ui) return ui;
    const { parts, anchors } = colliders(this.pickState());
    return rayPick(this.world.iso, x, y, parts, this.rules) ?? snapPick(this.world.iso, x, y, anchors, this.rules);
  }

  /** The table a carried group would land at: the one under the pointer, or the nearest that fits. */
  private dropTable(x: number, y: number, groupId: number): number | null {
    const { parts, anchors } = colliders(this.pickState(), { tablesOnly: true });
    const direct = rayPick(this.world.iso, x, y, parts, this.rules);
    if (direct?.kind === 'table') return direct.tableId;
    const fits = anchors.filter((a) => a.target.kind === 'table' && this.sim.canSeat(groupId, a.target.tableId));
    const near = snapPick(this.world.iso, x, y, fits, { ...this.rules, snapRadius: coarse ? 190 : 160, snapRatio: 1 });
    return near?.kind === 'table' ? near.tableId : null;
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  private placing(): number | null {
    return this.drag?.moved ? this.drag.groupId : this.selected;
  }

  /** A pointer's position in the design frame, where picking and the 3D camera work. */
  private framePoint(p: Phaser.Input.Pointer): { x: number; y: number; isDown: boolean } {
    return { x: p.x - screen.ox, y: p.y - screen.oy, isDown: p.isDown };
  }

  private onPointerDown(ptr: Phaser.Input.Pointer) {
    if (!this.started || this.paused || this.ended) return;
    const p = this.framePoint(ptr);
    if (ptr.rightButtonDown()) {
      this.clearSelection();
      return;
    }
    const hit = this.pick(p.x, p.y);
    if (hit?.kind === 'queueGroup') {
      this.drag = { groupId: hit.groupId, startX: p.x, startY: p.y, moved: false };
      return;
    }
    this.press = hit;
    if (!hit && this.selected !== null) this.clearSelection();
  }

  private onPointerMove(ptr: Phaser.Input.Pointer) {
    if (!this.drag) return;
    const p = this.framePoint(ptr);
    const dx = p.x - this.drag.startX;
    const dy = p.y - this.drag.startY;
    if (!this.drag.moved && Math.hypot(dx, dy) > 12) {
      this.drag.moved = true;
      this.clearSelection();
      const v = this.groupViews.get(this.drag.groupId);
      if (v) {
        v.placement = 'drag';
        v.members.forEach((m) => {
          m.halt();
          m.setRing(MINT);
        });
      }
    }
    if (!this.drag.moved) return;
    const g = this.sim.groups.get(this.drag.groupId);
    const v = this.groupViews.get(this.drag.groupId);
    if (!g || !v || g.state !== 'queue') {
      this.drag = null;
      return;
    }
    // Held by the middle of the body, lifted a little off the floor.
    const floor = this.world.iso.unproject(p.x, p.y + 40, 60);
    if (!floor) return;
    const offs = clusterOffsets(g.size);
    v.members.forEach((m, i) => {
      m.place(m.x + (floor.x + offs[i].x - m.x) * 0.55, m.y + (floor.y + offs[i].y - m.y) * 0.55);
      m.lift = 28;
      m.rest = CARRIED_FACE;
    });
  }

  private onPointerUp(ptr: Phaser.Input.Pointer) {
    const p = this.framePoint(ptr);
    if (this.drag) {
      const { groupId, moved } = this.drag;
      this.drag = null;
      const v = this.groupViews.get(groupId);
      if (moved) {
        const table = this.dropTable(p.x, p.y, groupId);
        let seated = false;
        if (table !== null) seated = this.trySeat(groupId, table);
        if (!seated && v) this.returnToLine(v);
      } else if (this.selected === groupId) {
        this.clearSelection();
      } else {
        this.select(groupId);
      }
      return;
    }
    const press = this.press;
    this.press = null;
    if (!press || !this.started || this.paused || this.ended) return;
    // A click lands on release, and only on what it started on: sliding off cancels it.
    const hit = this.pick(p.x, p.y);
    if (!sameHit(hit, press)) return;
    if (hit?.kind === 'marker') {
      if (this.sim.cancelTask(hit.taskId)) sfx(this, 'click', { rate: 0.8 });
      return;
    }
    if (this.selected !== null) {
      if (hit?.kind === 'table') this.trySeat(this.selected, hit.tableId);
      else this.clearSelection();
      return;
    }
    if (hit) this.queueTask(hit, p.x, p.y);
  }

  private onPointerLeave() {
    this.press = null;
    if (this.drag?.moved) {
      const v = this.groupViews.get(this.drag.groupId);
      if (v) this.returnToLine(v);
    }
    this.drag = null;
  }

  /** A carried group that wasn't seated is set back down in its place in line. */
  private returnToLine(v: GroupView) {
    const g = this.sim.groups.get(v.id);
    v.placement = 'queue';
    if (!g || g.state !== 'queue') return;
    const idx = this.sim.queue.indexOf(g.id);
    v.queueIndex = idx;
    const spots = this.queueSpots(g, idx);
    const { stools } = this;
    v.members.forEach((m, i) => {
      m.setRing(null);
      m.lift = 0;
      m.rest = this.plan.line.face;
      // On a stool they look again once down, in case the line has moved on meanwhile.
      m.hopTo(spots[i], { dur: 0.38, arc: 36, seat: stools ? this.stoolSeat(spots[i]) : undefined }, stools ? () => this.toStool(stools, m, v, i) : undefined);
    });
  }

  private cancelDrag() {
    if (this.drag) this.onPointerLeave();
  }

  private select(groupId: number) {
    this.clearSelection();
    this.selected = groupId;
    this.groupViews.get(groupId)?.members.forEach((m) => {
      m.setRing(MINT);
      if (!m.moving) m.hopTo({ x: m.x, y: m.y }, { dur: 0.26, arc: 14, seat: m.seat ?? undefined });
    });
    sfx(this, 'click', { rate: 1.2 });
  }

  private clearSelection() {
    if (this.selected !== null) this.groupViews.get(this.selected)?.members.forEach((m) => m.setRing(null));
    this.selected = null;
  }

  private trySeat(groupId: number, tableId: number): boolean {
    const ok = this.sim.seat(groupId, tableId);
    if (!ok) {
      sfx(this, 'error', { volume: 0.7 });
      const g = this.sim.groups.get(groupId);
      const tb = this.sim.tables[tableId];
      const def = this.plan.tables[tableId];
      let why = tr().float.tableBusy;
      if (tb.dirty) why = tr().float.clearFirst;
      else if (g && def.seats < g.size) why = tr().float.needsSeats(g.size);
      const p = this.overTable(tableId, 170);
      this.fx.floatText(p.x, p.y, why, FLOAT.coral, 30);
    }
    this.clearSelection();
    return ok;
  }

  private queueTask(hit: HitTarget, px: number, py: number) {
    let target: Target;
    if (hit.kind === 'table') target = { kind: 'table', tableId: hit.tableId };
    else if (hit.kind === 'dish') target = { kind: 'dish', dishId: hit.dishId };
    else if (hit.kind === 'tub') target = { kind: 'tub' };
    else if (hit.kind === 'kitchen') target = { kind: 'kitchen' };
    else if (hit.kind === 'fire') target = { kind: 'fire' };
    else return;
    const id = this.sim.enqueue(target);
    if (id === null) {
      sfx(this, 'error', { volume: 0.6 });
      const p = this.overHero(200);
      this.fx.floatText(p.x, p.y, t().float.tooManyTasks, FLOAT.coral, 28);
      return;
    }
    sfx(this, 'click', { volume: 0.8 });
    this.fx.ripple(px, py, FX.ripple);
    this.addMarker(id);
    this.tasksQueued++;
    if (this.tasksQueued === 3 && this.run.night === 0) {
      this.hints.show('chain', () => t().hints.chain);
    }
  }

  // ---------------------------------------------------------------------------
  // Hover: outline what a click would act on, and say what it would do
  // ---------------------------------------------------------------------------

  private syncHover() {
    const p = this.framePoint(this.input.activePointer);
    if (!this.started || this.paused || this.ended) {
      this.hover = null;
      this.setCursor('default');
      this.setOutline(null);
      this.preview.container.setVisible(false);
      return;
    }
    const placing = this.placing();
    if (this.drag?.moved) {
      const tid = this.dropTable(p.x, p.y, this.drag.groupId);
      this.hover = tid === null ? null : { kind: 'table', tableId: tid };
    } else if (coarse && !p.isDown && !this.drag) {
      // No hover on touch: the highlight shows while a finger is down.
      this.hover = null;
    } else {
      this.hover = this.pick(p.x, p.y);
    }
    const h = this.hover;
    this.setCursor(this.drag?.moved ? 'grabbing' : h ? (h.kind === 'queueGroup' ? 'grab' : 'pointer') : 'default');
    this.setOutline(h && h.kind !== 'marker' ? h : null);

    const tip = h ? this.tipFor(h, placing) : null;
    if (!tip || !h) {
      this.preview.container.setVisible(false);
      return;
    }
    // The cart and the wash station are busy to look at, so their tip follows the pointer instead.
    const at = h.kind === 'kitchen' || h.kind === 'tub' ? { x: p.x, y: p.y - 64 } : this.tipAnchor(h);
    this.showPreview(tip.text, tip.tone, at.x, at.y);
  }

  /** What the tooltip says for a target: a verb for what a click does, or who the guests are. */
  private tipFor(h: HitTarget, placing: number | null): { text: string; tone: 'good' | 'bad' | 'plain' } | null {
    const sim = this.sim;
    const v = t().verb;
    if (placing !== null && h.kind === 'table') {
      const g = sim.groups.get(placing);
      const def = this.plan.tables[h.tableId];
      const tb = sim.tables[h.tableId];
      if (!g) return null;
      if (!sim.canSeat(placing, h.tableId)) {
        const why = tb.dirty ? t().float.clearFirst : def.seats < g.size ? t().float.needsSeats(g.size) : t().float.tableBusy;
        return { text: why, tone: 'bad' };
      }
      const mood = this.moodPreview(g, h.tableId);
      const seatsText = t().world.seatHere(def.seats);
      if (mood) return { text: `${seatsText} · ${mood.text}`, tone: mood.good ? 'good' : 'bad' };
      return { text: sim.isWarm(h.tableId) ? `${seatsText} · ${t().preview.warm}` : seatsText, tone: 'good' };
    }
    switch (h.kind) {
      case 'table': {
        const g = sim.groupAtTable(h.tableId);
        const tb = sim.tables[h.tableId];
        if (!g) return tb.dirty ? { text: v.clear, tone: 'plain' } : null;
        const dish = t().dish[g.dish];
        if (g.state === 'ordering') return { text: v.takeOrder, tone: 'plain' };
        if (g.state === 'paying') return { text: v.bill, tone: 'plain' };
        if (g.state === 'waitingFood') {
          const has = sim.hero.hands.some((it) => it.kind === 'dish' && it.groupId === g.id);
          return { text: has ? v.serve(dish) : v.waitingFor(dish), tone: 'plain' };
        }
        const info = this.groupInfo(g);
        return info ? { text: info, tone: 'plain' } : null;
      }
      case 'queueGroup': {
        const g = sim.groups.get(h.groupId);
        if (!g) return null;
        return { text: `${this.groupInfo(g) ?? ''}${this.groupInfo(g) ? ' · ' : ''}${v.drag}`, tone: 'plain' };
      }
      case 'kitchen': {
        const free = sim.stats.capacity - sim.hero.hands.length;
        const parts: string[] = [];
        if (sim.hero.tickets.length) parts.push(v.handIn);
        if (sim.ready.length && free > 0) parts.push(v.pickUp);
        return parts.length ? { text: parts.join(' · '), tone: 'plain' } : null;
      }
      case 'dish': {
        const d = sim.ready.find((r) => r.id === h.dishId);
        return d ? { text: v.pickUpDish(t().dish[d.dish]), tone: 'plain' } : null;
      }
      case 'tub':
        return sim.hero.hands.some((it) => it.kind === 'dirty') ? { text: v.wash, tone: 'plain' } : null;
      case 'fire':
        return { text: sim.fuel > 0 ? v.feedFire : v.lightFire, tone: 'plain' };
      default:
        return null;
    }
  }

  /** Where the tooltip goes: above the target, clear of its hearts and bubble. */
  private tipAnchor(h: HitTarget): Vec {
    switch (h.kind) {
      case 'table': {
        const v = [...this.groupViews.values()].find((g) => g.placement === 'table' && g.tableId === h.tableId);
        if (v) return { x: v.uiAt.x + 40 * markScale(), y: v.uiAt.y - 62 * markScale() };
        const d = this.plan.tables[h.tableId];
        return this.sp(d.x - 20, d.y - 20, 175);
      }
      case 'queueGroup': {
        const v = this.groupViews.get(h.groupId);
        return v ? { x: v.uiAt.x, y: v.uiAt.y - 52 * markScale() } : { x: W / 2, y: H / 2 };
      }
      case 'dish': {
        const p = this.passPlates.get(h.dishId);
        return p ? { x: p.tag.x, y: p.tag.y - 58 * markScale() } : this.overCart(40, 0, 200);
      }
      case 'kitchen':
        return this.overCart(60, 40, 215);
      case 'tub': {
        const { wash } = this.plan;
        return this.sp(wash.x + 20, wash.y + 20, 150);
      }
      case 'fire': {
        const p = this.fire!.over;
        return { x: p.x, y: p.y - 72 * markScale() };
      }
      default:
        return { x: W / 2, y: H / 2 };
    }
  }

  private setOutline(h: HitTarget | null) {
    // A table's outline takes in whoever sits there, so it's redone when they change.
    const seated = h?.kind === 'table' ? this.sim.tables[h.tableId].groupId : null;
    const key = h ? `${hitKey(h)}:${seated ?? ''}:${this.groupViews.get(seated ?? -1)?.placement ?? ''}` : '';
    if (key === this.outlined) return;
    this.outlined = key;
    const objs: THREE.Object3D[] = [];
    if (h?.kind === 'table') {
      objs.push(this.tableViews[h.tableId].handle.object);
      const v = [...this.groupViews.values()].find((g) => g.placement === 'table' && g.tableId === h.tableId);
      if (v) objs.push(...v.members.map((m) => m.root));
    } else if (h?.kind === 'queueGroup') {
      const v = this.groupViews.get(h.groupId);
      if (v) objs.push(...v.members.map((m) => m.root));
    } else if (h?.kind === 'dish') {
      const p = this.passPlates.get(h.dishId);
      if (p) objs.push(p.obj);
    } else if (h?.kind === 'kitchen') {
      objs.push(this.world.cook.root);
      for (const p of this.passPlates.values()) objs.push(p.obj);
    } else if (h?.kind === 'tub') {
      objs.push(this.world.wash);
    }
    this.world.outline(objs);
    this.world.highlight(h?.kind === 'kitchen' || h?.kind === 'tub' || h?.kind === 'fire' ? h.kind : null);
  }

  private setCursor(c: string) {
    if (c === this.cursor) return;
    this.cursor = c;
    this.input.setDefaultCursor(c);
  }

  private showPreview(text: string, tone: 'good' | 'bad' | 'plain', x: number, y: number) {
    const b = this.preview;
    if (b.text.text !== text || b.container.getData('tone') !== tone) {
      b.set(text, tone === 'plain' ? 'paper' : tone);
      b.container.setData('tone', tone);
    }
    // Keep it on screen and clear of the HUD. The bubble's position is its tail's tip, 32 px under
    // where the old pill's centre was.
    const e = safe();
    const w = markScale();
    const hudBottom = hudLayout().rects[0].y1;
    const cx = Phaser.Math.Clamp(x, e.left + (b.w / 2) * w + 12, e.right - (b.w / 2) * w - 12);
    const cy = Phaser.Math.Clamp(y + 32 * w, hudBottom + (24 + b.h) * w, e.bottom - 8);
    b.container.setPosition(cx, cy).setScale(w).setVisible(true);
  }

  private groupInfo(g: Group): string | null {
    const p = t().preview;
    const parts: string[] = [];
    if (g.trait !== 'none') parts.push(t().trait[g.trait].name);
    if (g.mood === 'sunny' && g.trait !== 'star') parts.push(p.sunny);
    if (g.mood === 'grumpy') parts.push(p.grumpy);
    if (g.influence > 0.05) parts.push(p.stressed);
    else if (g.influence < -0.05) parts.push(p.soothed);
    if (g.state === 'queue') parts.unshift(p.party(g.size));
    return parts.length ? parts.join(' · ') : null;
  }

  private moodPreview(g: Group, tableId: number): { text: string; good: boolean } | null {
    const neighbors = this.sim.neighborsAtTable(tableId);
    const sunny = neighbors.filter((n) => n.mood === 'sunny').length;
    const grumpy = neighbors.filter((n) => n.mood === 'grumpy').length;
    const p = t().preview;
    const solo = g.size === 1;
    if (g.mood === 'grumpy' && sunny) return { text: p.willCheer(solo), good: true };
    if (g.mood === 'grumpy' && neighbors.length) return { text: p.willStress(solo), good: false };
    if (g.mood === 'sunny' && grumpy) return { text: p.goodSpot(solo), good: true };
    if (grumpy) return { text: p.grumpyNear, good: false };
    if (sunny) return { text: p.sunnyNear, good: true };
    return null;
  }

  // ---------------------------------------------------------------------------
  // Tutorial coach: on the very first night, point at the next useful thing when idle.
  // ---------------------------------------------------------------------------

  private updateCoach(dt: number) {
    if (!this.coaching) return;
    const busy = this.sim.pendingTasks().length > 0 || this.drag !== null;
    this.idleFor = busy ? 0 : this.idleFor + dt;
    const step = this.idleFor > (this.run.isTutorial ? 0.35 : 1.1) ? this.coachTarget() : null;
    if (!step) {
      if (this.arrow.visible) this.arrow.setVisible(false);
      return;
    }
    if (!this.arrow.visible) {
      this.arrow.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: this.arrow, alpha: 1, duration: 200 });
    }
    const w = markScale();
    this.arrow.setPosition(step.x, Math.max(step.y, hudLayout().rects[0].y1 + 84 * w)).setScale(w);
    const label_ = this.arrowLabel;
    if (label_.text.text !== step.text) label_.set(step.text);
    // Keep the label on screen.
    const half = (label_.w / 2) * w;
    const e = safe();
    label_.container.x = (Math.max(0, e.left + half - step.x + 20) - Math.max(0, step.x + half - e.right + 20)) / w;
  }

  private coachTarget(): { x: number; y: number; text: string } | null {
    const sim = this.sim;
    const h = sim.hero;
    const groups = [...sim.groups.values()];
    const freeHands = sim.stats.capacity - h.hands.length;
    const overTable = (id: number) => {
      const v = [...this.groupViews.values()].find((g) => g.placement === 'table' && g.tableId === id);
      return v ? { x: v.uiAt.x, y: v.uiAt.y - 40 } : this.overTable(id, 200);
    };

    const holding = h.hands.find((it) => it.kind === 'dish');
    if (holding && holding.kind === 'dish') return { ...overTable(holding.tableId), text: t().coach.serve };
    const paying = groups.find((g) => g.state === 'paying');
    if (paying) return { ...overTable(paying.tableId!), text: t().coach.bill };
    const ordering = groups.find((g) => g.state === 'ordering');
    if (ordering) return { ...overTable(ordering.tableId!), text: t().coach.order };
    if (h.tickets.length) return { ...this.overCart(10, 10, 200), text: t().coach.ticket };
    const ready = sim.ready.find((d) => sim.groups.get(d.groupId)?.state === 'waitingFood');
    if (ready && freeHands > 0) {
      const p = this.passPlates.get(ready.id);
      if (p) return { x: p.tag.x, y: p.tag.y - 34, text: t().coach.grab };
    }
    const { wash } = this.plan;
    if (h.hands.some((it) => it.kind === 'dirty')) return { ...this.sp(wash.x, wash.y, 120), text: t().coach.wash };
    const dirty = sim.tables.find((tb) => tb.dirty && tb.groupId === null);
    if (dirty && freeHands > 0) return { ...this.overTable(dirty.id, 130), text: t().coach.clear };
    const front = sim.queue[0];
    if (front !== undefined) {
      const table = sim.tables.find((tb) => sim.canSeat(front, tb.id));
      if (table) {
        if (this.selected === front) return { ...this.overTable(table.id, 130), text: t().coach.freeTable };
        // Wait until they're standing in line, so the arrow doesn't chase them up the mat.
        const v = this.groupViews.get(front);
        if (v && v.placement === 'queue' && v.members.every((m) => !m.moving)) return { x: v.uiAt.x, y: v.uiAt.y - 30, text: t().coach.drag };
      }
    }
    return null;
  }
}
