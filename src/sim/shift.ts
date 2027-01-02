import { Rng } from './rng';
import {
  DISHES,
  TRAITS,
  TUNING,
  starsFor,
  type Animal,
  type DishId,
  type Mood,
  type NightDef,
  type OutfitId,
  type RunStats,
  type Trait,
} from './content';
import { tableSpot, type Layout } from './layout';
import { PLACES, type Place, type PlaceId } from './places';

/**
 * One night at the stall, as pure data + rules. No Phaser in here.
 * The view calls `step()` at a fixed rate, sends player commands (`seat`, `enqueue`),
 * and reads state + `drainEvents()` to animate.
 */

export const FIXED_DT = 1 / 60;

export type GroupState =
  | 'queue'
  | 'seating'
  | 'browsing'
  | 'ordering'
  | 'waitingFood'
  | 'eating'
  | 'paying'
  | 'leaving';

const SEATED: ReadonlySet<GroupState> = new Set([
  'seating', 'browsing', 'ordering', 'waitingFood', 'eating', 'paying',
]);
const DRAINING: Partial<Record<GroupState, number>> = {
  queue: TUNING.queueFactor,
  ordering: 1,
  waitingFood: TUNING.waitingFoodFactor,
  paying: 1,
};

export interface Member {
  animal: Animal;
  outfit: OutfitId;
}

export interface Group {
  id: number;
  size: number;
  mood: Mood;
  trait: Trait;
  members: Member[];
  dish: DishId;
  state: GroupState;
  /** Seconds left for timed states (seating, browsing, eating, leaving). */
  timer: number;
  /** Length of the current timed state, for progress rings. */
  timerTotal: number;
  /** When the group last asked for something (to order or to pay). */
  askedAt: number;
  /** When the group joined the line. */
  arrivedAt: number;
  patience: number;
  tableId: number | null;
  served: boolean;
  /** Seconds a grumpy group has spent next to sunny neighbors. */
  cheer: number;
  happyLeave: boolean;
  /** Net neighbor effect on drain this frame: >0 stressed by grumpy, <0 soothed by sunny. */
  influence: number;
  /** Found the line full earlier tonight, turned back and came back. */
  back: boolean;
  /** Has had its turn with the warm sarongs. */
  wrapped: boolean;
  /** Came cheerful because of a photo another group took here. */
  sawPhoto: boolean;
}

export interface Table {
  id: number;
  open: boolean;
  groupId: number | null;
  dirty: boolean;
}

export interface Ticket {
  groupId: number;
  tableId: number;
  dish: DishId;
}

export interface CookingDish extends Ticket {
  id: number;
  remaining: number;
  total: number;
}

export interface ReadyDish extends Ticket {
  id: number;
  readyAt: number;
}

export type HandItem =
  | { kind: 'dish'; dishId: number; groupId: number; tableId: number; dish: DishId; readyAt: number }
  | { kind: 'dirty'; tableId: number };

export type Target =
  | { kind: 'table'; tableId: number }
  | { kind: 'kitchen' }
  | { kind: 'dish'; dishId: number }
  | { kind: 'tub' }
  | { kind: 'fire' };

export interface Task {
  id: number;
  target: Target;
}

export interface Hero {
  x: number;
  y: number;
  node: number;
  path: number[];
  task: Task | null;
  queue: Task[];
  hands: HandItem[];
  tickets: Ticket[];
  pause: number;
  moving: boolean;
}

export interface Earnings {
  food: number;
  tips: number;
  streak: number;
  cheer: number;
  /** Snacks to take home. Saves from before there were any have none. */
  snacks?: number;
}

export type SimEvent =
  | { type: 'groupArrived'; groupId: number }
  /** A group came by, found the line full and turned back. It comes back later (`Group.back`). */
  | { type: 'walkedBy'; members: Member[] }
  | { type: 'seated'; groupId: number; tableId: number }
  | { type: 'readyToOrder'; groupId: number }
  | { type: 'orderTaken'; groupId: number; tableId: number }
  | { type: 'ticketsDropped'; count: number }
  | { type: 'cookStarted'; dishId: number }
  /** `hearts` is how much patience hearing about it gave the group waiting for it. */
  | { type: 'dishReady'; dishId: number; groupId: number; hearts: number }
  | { type: 'pickedUp'; dishId: number }
  | { type: 'served'; groupId: number; tableId: number }
  | { type: 'readyToPay'; groupId: number }
  /** `snacks` is what the group pays for something to take home, and `photo` says it stops for one on the way out. */
  | { type: 'paid'; groupId: number; tableId: number; amount: number; tip: number; streakBonus: number; snacks: number; photo: boolean }
  | { type: 'bussed'; tableId: number }
  | { type: 'washed'; count: number }
  | { type: 'stormedOff'; groupId: number; tableId: number | null }
  | { type: 'upset'; groupId: number }
  | { type: 'wrapped'; groupId: number; tableId: number }
  | { type: 'cheered'; groupId: number; tableId: number; bonus: number }
  | { type: 'dishDiscarded'; dishId: number }
  | { type: 'handsFull' }
  | { type: 'nothingToDo' }
  | { type: 'taskStarted'; taskId: number }
  | { type: 'taskDone'; taskId: number }
  | { type: 'taskCancelled'; taskId: number }
  | { type: 'streak'; streak: number; groupId: number }
  | { type: 'streakLost'; streak: number }
  | { type: 'fireLow' }
  | { type: 'fireOut' }
  | { type: 'fireFed'; relit: boolean }
  | { type: 'shiftEnd' };

export interface ShiftConfig {
  place: PlaceId;
  seed: number;
  groups: number;
  spawn: [number, number];
  goal: number;
  /** Coins for one, two and three stars. */
  stars: [number, number, number];
  tables: number[];
  menu: DishId[];
  moods: Record<Mood, number>;
  sizes: [number, number, number, number];
  traits: NightDef['traits'];
  stats: RunStats;
  critic: boolean;
  celebrity: boolean;
  waves: boolean;
  /** At most this many groups in at once (the tutorial brings them one by one). */
  maxGroups?: number;
  /** Seconds the campfire takes to burn out from full, in a place that has one. */
  burn?: number;
  /** How much faster patience falls away from the campfire, on a cold night. */
  chill?: number;
}

export interface ShiftResult {
  coins: number;
  goal: number;
  passed: boolean;
  stars: number;
  served: number;
  lost: number;
  cheered: number;
  guests: number;
  bestStreak: number;
  earned: Earnings;
  /** Average seconds a group spent in line before it was seated or gave up. Saves from before it was kept have none. */
  lineWait?: number;
  /** Groups that found the line full and turned back. Saves from before it was kept have none. */
  walkedBy?: number;
}

/** A group waiting this many seconds in line, on average, is a line a player would notice. */
export const LONG_LINE = 10;

/** The line backed up: a group found it full and turned back, or groups waited long in it. */
export function lineBackedUp(r: ShiftResult): boolean {
  return (r.walkedBy ?? 0) > 0 || (r.lineWait ?? 0) > LONG_LINE;
}

export class ShiftSim {
  readonly cfg: ShiftConfig;
  readonly place: Place;
  readonly rng: Rng;
  t = 0;
  coins = 0;
  servedGroups = 0;
  lostGroups = 0;
  /** Groups that found the line full and turned back, to come back once there was room. */
  walkedBy = 0;
  cheeredGroups = 0;
  guestsServed = 0;
  finished = false;
  streak = 0;
  bestStreak = 0;
  readonly earned: Required<Earnings> = { food: 0, tips: 0, streak: 0, cheer: 0, snacks: 0 };
  /** How much of the campfire is left, from 1 (just fed) to 0 (out), in a place that has one. */
  fuel = 1;
  /** Seconds groups have spent in line, and how many groups have left it. */
  private lineTime = 0;
  private lineLeft = 0;

  readonly tables: Table[];
  readonly groups = new Map<number, Group>();
  /** Group ids waiting in line; index 0 is the front. */
  queue: number[] = [];
  readonly hero: Hero;
  kitchenWaiting: Ticket[] = [];
  cooking: CookingDish[] = [];
  ready: ReadyDish[] = [];

  spawnsLeft: number;
  /** Groups that turned back from a full line, in the order they left, and when each can come back. */
  private away: { group: Group; at: number }[] = [];
  private nextSpawnAt = TUNING.firstSpawn;
  private criticAt: number;
  private celebrityAt: number;
  private starSpawned = false;
  /** When the last photo was asked for, and from when on a new group has seen it, until one that has comes along. */
  private photoAt = -Infinity;
  private photoOut = Infinity;
  private nextId = 1;
  private events: SimEvent[] = [];

  constructor(cfg: ShiftConfig) {
    this.cfg = cfg;
    this.place = PLACES[cfg.place];
    this.rng = new Rng(cfg.seed);
    this.spawnsLeft = cfg.groups;
    this.criticAt = cfg.critic ? Math.floor(cfg.groups / 2) : -1;
    this.celebrityAt = cfg.celebrity ? Math.max(2, Math.floor(cfg.groups * 0.35)) : -1;
    this.tables = this.layout.tables.map((t) => ({
      id: t.id,
      open: cfg.tables.includes(t.id),
      groupId: null,
      dirty: false,
    }));
    const { walkways, kitchen } = this.layout;
    const start = walkways.nodeAt(kitchen);
    const p = walkways.nodePos(start);
    this.hero = {
      x: p.x,
      y: p.y,
      node: start,
      path: [],
      task: null,
      queue: [],
      hands: [],
      tickets: [],
      pause: 0,
      moving: false,
    };
  }

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------

  get layout(): Layout {
    return this.place.layout;
  }

  get stats(): RunStats {
    return this.cfg.stats;
  }

  /** Groups that turned back from a full line and haven't come back yet. */
  get awayCount(): number {
    return this.away.length;
  }

  /** Tip multiplier the current streak is worth. */
  get streakMult(): number {
    return 1 + TUNING.streakStep * Math.min(this.streak, this.stats.streakMax);
  }

  /**
   * How much of the prompt window is left on a group's current request (1 = just asked,
   * 0 = too slow to count for the streak), or null when they aren't waiting on Rabbit.
   */
  promptLeft(g: Group): number | null {
    let since: number | null = null;
    if (g.state === 'ordering' || g.state === 'paying') since = g.askedAt;
    else if (g.state === 'waitingFood') {
      const d = this.ready.find((r) => r.groupId === g.id)
        ?? this.hero.hands.find((h): h is Extract<HandItem, { kind: 'dish' }> => h.kind === 'dish' && h.groupId === g.id);
      if (d) since = d.readyAt;
    }
    if (since === null) return null;
    return Math.max(0, 1 - (this.t - since) / this.stats.promptWindow);
  }

  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  groupAtTable(tableId: number): Group | undefined {
    const id = this.tables[tableId].groupId;
    return id === null ? undefined : this.groups.get(id);
  }

  isSeated(g: Group): boolean {
    return SEATED.has(g.state);
  }

  isDraining(g: Group): boolean {
    return DRAINING[g.state] !== undefined;
  }

  canSeat(groupId: number, tableId: number): boolean {
    const g = this.groups.get(groupId);
    const t = this.tables[tableId];
    if (!g || !t || g.state !== 'queue') return false;
    return t.open && t.groupId === null && !t.dirty && this.layout.tables[tableId].seats >= g.size;
  }

  /** Whether the campfire keeps this table warm right now. */
  isWarm(tableId: number): boolean {
    const { fire } = this.layout;
    return this.fuel > 0 && !!fire && (this.stats.warmsAll || fire.warms.includes(tableId));
  }

  /** Hands Rabbit has free. Dirty dishes take none until the back basket is full. */
  freeHands(): number {
    const dirty = this.dirtyHeld();
    return this.stats.capacity - (this.hero.hands.length - dirty) - Math.max(0, dirty - this.stats.basket);
  }

  /** Whether Rabbit has room for another table's dirty dishes, in the back basket or a hand. */
  canClear(): boolean {
    return this.dirtyHeld() < this.stats.basket || this.freeHands() > 0;
  }

  private dirtyHeld(): number {
    return this.hero.hands.filter((it) => it.kind === 'dirty').length;
  }

  /** Groups whose mood touches this one (line neighbors or adjacent tables). */
  neighborsOf(g: Group): Group[] {
    if (g.state === 'queue') {
      const i = this.queue.indexOf(g.id);
      return [this.queue[i - 1], this.queue[i + 1]]
        .filter((id): id is number => id !== undefined)
        .map((id) => this.groups.get(id)!)
        .filter(Boolean);
    }
    if (g.tableId === null || !SEATED.has(g.state)) return [];
    return this.neighborsAtTable(g.tableId);
  }

  /** Seated groups next to a table. */
  neighborsAtTable(tableId: number): Group[] {
    return this.layout.tables[tableId].near
      .map((tid) => this.groupAtTable(tid))
      .filter((n): n is Group => !!n && SEATED.has(n.state));
  }

  /** Every task Rabbit still has to do, current one first. */
  pendingTasks(): Task[] {
    return [...(this.hero.task ? [this.hero.task] : []), ...this.hero.queue];
  }

  result(): ShiftResult {
    return {
      coins: this.coins,
      goal: this.cfg.goal,
      passed: this.coins >= this.cfg.goal,
      stars: starsFor(this.coins, this.cfg.stars),
      served: this.servedGroups,
      lost: this.lostGroups,
      cheered: this.cheeredGroups,
      guests: this.guestsServed,
      bestStreak: this.bestStreak,
      earned: { ...this.earned },
      lineWait: this.lineLeft ? this.lineTime / this.lineLeft : 0,
      walkedBy: this.walkedBy,
    };
  }

  // -------------------------------------------------------------------------
  // Player commands
  // -------------------------------------------------------------------------

  seat(groupId: number, tableId: number): boolean {
    if (!this.canSeat(groupId, tableId)) return false;
    const g = this.groups.get(groupId)!;
    this.leaveLine(g);
    this.tables[tableId].groupId = groupId;
    g.tableId = tableId;
    g.state = 'seating';
    g.timer = g.timerTotal = TUNING.seatingTime;
    this.addPatience(g, TUNING.seatBonus);
    this.emit({ type: 'seated', groupId, tableId });
    return true;
  }

  /** Queue a walk-and-act task for the hero. Returns the task id, or null if the queue is full. */
  enqueue(target: Target): number | null {
    const pending = this.hero.queue.length + (this.hero.task ? 1 : 0);
    if (pending >= TUNING.taskCap) return null;
    const task: Task = { id: this.nextId++, target };
    this.hero.queue.push(task);
    return task.id;
  }

  /** Drop a task Rabbit hasn't started yet. */
  cancelTask(taskId: number): boolean {
    const i = this.hero.queue.findIndex((t) => t.id === taskId);
    if (i < 0) return false;
    this.hero.queue.splice(i, 1);
    this.emit({ type: 'taskCancelled', taskId });
    return true;
  }

  // -------------------------------------------------------------------------
  // Simulation
  // -------------------------------------------------------------------------

  step(dt: number = FIXED_DT): void {
    if (this.finished) return;
    this.t += dt;
    this.updateSpawns();
    this.updateFire(dt);
    this.updateGroups(dt);
    this.updateKitchen(dt);
    this.updateHero(dt);
    if (this.spawnsLeft === 0 && this.groups.size === 0 && this.away.length === 0) {
      this.finished = true;
      this.emit({ type: 'shiftEnd' });
    }
  }

  private emit(e: SimEvent) {
    this.events.push(e);
  }

  /** Out of the line, to a table or for good. */
  private leaveLine(g: Group) {
    if (!this.queue.includes(g.id)) return;
    this.queue = this.queue.filter((id) => id !== g.id);
    this.lineTime += this.t - g.arrivedAt;
    this.lineLeft++;
  }

  /** Prompt service builds the streak; keeping a guest waiting too long breaks it. */
  private judge(g: Group, since: number) {
    if (this.t - since <= this.stats.promptWindow) {
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.emit({ type: 'streak', streak: this.streak, groupId: g.id });
    } else {
      this.breakStreak();
    }
  }

  private breakStreak() {
    const lost = this.streak;
    this.streak = 0;
    if (lost > 0) this.emit({ type: 'streakLost', streak: lost });
  }

  /**
   * Groups turn up on the night's schedule whether or not there's room for them. One that finds
   * the line full turns back, and comes back once it has been away a while and the line has room,
   * ahead of anyone new and a heart short of full. A stall short of seats keeps its guests waiting,
   * and its night runs long.
   */
  private updateSpawns() {
    const full = !!this.cfg.maxGroups && this.groups.size >= this.cfg.maxGroups;
    const back = this.away[0];
    if (back && this.t >= back.at && this.queue.length < TUNING.queueCap && !full) {
      this.away.shift();
      this.join(back.group);
    }
    if (this.spawnsLeft <= 0 || this.t < this.nextSpawnAt) return;
    if (full) {
      // The next group comes a moment after one leaves.
      this.nextSpawnAt = this.t + 1.5;
      return;
    }
    const g = this.newGroup();
    if (this.queue.length >= TUNING.queueCap) this.turnBack(g);
    else this.join(g);
    this.spawnsLeft--;
    let gap = this.rng.range(this.cfg.spawn[0], this.cfg.spawn[1]);
    if (this.cfg.waves) {
      // Bursts of three, then a long lull. Same average rate as a normal night.
      const index = this.cfg.groups - this.spawnsLeft;
      gap *= index % 3 === 0 ? 2.3 : 0.35;
    }
    this.nextSpawnAt = this.t + gap;
  }

  private updateFire(dt: number) {
    if (!this.layout.fire || !this.cfg.burn || this.fuel <= 0) return;
    const before = this.fuel;
    this.fuel = Math.max(0, before - dt / (this.cfg.burn * this.stats.burnMult));
    if (this.fuel === 0) this.emit({ type: 'fireOut' });
    else if (before >= TUNING.lowFire && this.fuel < TUNING.lowFire) this.emit({ type: 'fireLow' });
  }

  /** What the campfire and the cold do to how fast a group's patience drains. */
  private chill(g: Group): number {
    if (!this.layout.fire) return 1;
    if (g.tableId !== null && this.isWarm(g.tableId)) return TUNING.warmDrain;
    return (this.fuel > 0 ? 1 : TUNING.coldDrain) * (this.cfg.chill ?? 1);
  }

  private rollTrait(): Trait {
    const roll = this.rng.next();
    let acc = 0;
    for (const [trait, p] of Object.entries(this.cfg.traits) as [Trait, number][]) {
      acc += p;
      if (roll < acc) {
        if (trait === 'star' && this.starSpawned) return 'none';
        return trait;
      }
    }
    return 'none';
  }

  /** Into the line, new or back from a full one. */
  private join(g: Group) {
    g.arrivedAt = this.t;
    if (g.back) g.patience = TUNING.backPatience;
    this.groups.set(g.id, g);
    this.queue.push(g.id);
    this.emit({ type: 'groupArrived', groupId: g.id });
  }

  private turnBack(g: Group) {
    g.back = true;
    this.away.push({ group: g, at: this.t + TUNING.awayTime });
    this.walkedBy++;
    this.emit({ type: 'walkedBy', members: g.members });
  }

  /** The group the schedule brings next, before it sees the line. */
  private newGroup(): Group {
    const spawnIndex = this.cfg.groups - this.spawnsLeft;
    let trait: Trait = this.rollTrait();
    if (spawnIndex === this.criticAt) trait = 'critic';
    else if (spawnIndex === this.celebrityAt && !this.starSpawned) trait = 'star';
    if (trait === 'star') this.starSpawned = true;

    const maxSeats = Math.max(...this.tables.filter((t) => t.open).map((t) => this.layout.tables[t.id].seats));
    let size = trait === 'critic' ? 1 : this.rng.weightedIndex(this.cfg.sizes) + 1;
    if (trait === 'star') size = Math.min(size, 2);
    size = Math.min(size, maxSeats);
    let mood: Mood = this.rng.weighted(this.cfg.moods);
    if (trait === 'critic') mood = 'plain';
    if (trait === 'star') mood = 'sunny';
    // No photo wins the critic over, so it waits for the group after.
    const sawPhoto = this.t >= this.photoOut && trait !== 'critic';
    if (sawPhoto) {
      mood = 'sunny';
      this.photoOut = Infinity;
    }
    const animals = this.rng.shuffle([...this.place.guests]).slice(0, size);
    if (trait === 'critic') animals[0] = 'owl';
    const members = animals.map((animal) => ({ animal, outfit: this.rng.pick(this.place.outfits) }));
    return {
      id: this.nextId++,
      size,
      mood,
      trait,
      members,
      dish: this.rng.pick(this.cfg.menu),
      state: 'queue',
      timer: 0,
      timerTotal: 0,
      askedAt: 0,
      arrivedAt: this.t,
      patience: TUNING.maxPatience,
      tableId: null,
      served: false,
      cheer: 0,
      happyLeave: false,
      influence: 0,
      back: false,
      wrapped: false,
      sawPhoto,
    };
  }

  /** How much a neighbor pushes drain up (grumpy) or down (sunny). */
  auraOf(n: Group): number {
    if (n.mood === 'grumpy') return TUNING.grumpyNeighbor * this.stats.grumpyAura;
    if (n.mood === 'sunny') return -TUNING.sunnyNeighbor * this.stats.sunnyAura * this.cheerPower(n);
    return 0;
  }

  private cheerPower(n: Group): number {
    if (n.mood !== 'sunny') return 0;
    return n.trait === 'star' ? TUNING.starAura : 1;
  }

  /** What the singer by the campfire is to a group, next to a cheerful neighbour's 1. Nobody sings round a fire that's out. */
  private songFor(g: Group): number {
    return SEATED.has(g.state) && this.isWarm(g.tableId!) ? this.stats.song : 0;
  }

  private updateGroups(dt: number) {
    for (const g of [...this.groups.values()]) {
      // Mood: neighbors push drain up (grumpy) or down (sunny).
      const neighbors = this.neighborsOf(g);
      const song = this.songFor(g);
      g.influence = neighbors.reduce((sum, n) => sum + this.auraOf(n), 0) - TUNING.sunnyNeighbor * song;

      const factor = DRAINING[g.state];
      if (factor !== undefined) {
        const self = TUNING.selfMood[g.mood] * TRAITS[g.trait].drainMult;
        const mult = Math.max(TUNING.minDrainMult, self + g.influence);
        let rate = TUNING.baseDrain * factor * mult * this.stats.drainMult;
        if (g.state === 'queue') rate *= this.stats.queueDrainMult;
        if (g.state === 'ordering') rate *= this.stats.orderDrainMult;
        if (g.state === 'waitingFood') rate *= this.stats.waitFoodDrainMult;
        g.patience -= rate * this.chill(g) * dt;
        if (this.stats.wrapHearts && !g.wrapped && g.tableId !== null && g.patience <= TUNING.wrapAt) {
          g.wrapped = true;
          this.addPatience(g, this.stats.wrapHearts);
          this.emit({ type: 'wrapped', groupId: g.id, tableId: g.tableId });
        }
        if (g.patience <= 0) {
          this.stormOff(g);
          continue;
        }
      }

      // Sunny neighbors slowly win over grumpy guests, and so does a song.
      if (g.mood === 'grumpy' && SEATED.has(g.state)) {
        const cheer = neighbors.reduce((sum, n) => sum + this.cheerPower(n), 0) + song;
        if (cheer > 0) {
          g.cheer += dt * cheer * this.stats.sunnyAura;
          if (g.cheer >= TUNING.cheerTime) {
            g.mood = 'plain';
            g.cheer = 0;
            this.cheeredGroups++;
            this.coins += TUNING.cheerBonus;
            this.earned.cheer += TUNING.cheerBonus;
            this.addPatience(g, 1);
            this.emit({ type: 'cheered', groupId: g.id, tableId: g.tableId!, bonus: TUNING.cheerBonus });
          }
        }
      }

      if (g.timer > 0) {
        g.timer -= dt;
        if (g.timer <= 0) this.advanceTimed(g);
      }
    }
  }

  private advanceTimed(g: Group) {
    const trait = TRAITS[g.trait];
    switch (g.state) {
      case 'seating':
        g.state = 'browsing';
        g.timer = g.timerTotal = this.rng.range(TUNING.browse[0], TUNING.browse[1]) * trait.browseMult;
        break;
      case 'browsing':
        g.state = 'ordering';
        g.timer = 0;
        g.askedAt = this.t;
        this.emit({ type: 'readyToOrder', groupId: g.id });
        break;
      case 'eating':
        g.state = 'paying';
        g.timer = 0;
        g.askedAt = this.t;
        this.emit({ type: 'readyToPay', groupId: g.id });
        break;
      case 'leaving':
        this.groups.delete(g.id);
        break;
    }
  }

  /** Returns how much of it there was room for. */
  private addPatience(g: Group, amount: number): number {
    const before = g.patience;
    g.patience = Math.min(TUNING.maxPatience, g.patience + amount);
    return g.patience - before;
  }

  private stormOff(g: Group) {
    const tableId = g.tableId;
    const neighbors = this.neighborsOf(g);
    g.patience = 0;
    g.state = 'leaving';
    g.timer = g.timerTotal = TUNING.leaveTime;
    g.happyLeave = false;
    this.lostGroups++;
    this.leaveLine(g);
    if (tableId !== null) {
      const t = this.tables[tableId];
      t.groupId = null;
      t.dirty = g.served;
    }
    // Anything in flight for this group is wasted.
    this.hero.tickets = this.hero.tickets.filter((tk) => tk.groupId !== g.id);
    this.kitchenWaiting = this.kitchenWaiting.filter((tk) => tk.groupId !== g.id);
    this.cooking = this.cooking.filter((c) => c.groupId !== g.id);
    for (const d of this.ready.filter((d) => d.groupId === g.id)) {
      this.emit({ type: 'dishDiscarded', dishId: d.id });
    }
    this.ready = this.ready.filter((d) => d.groupId !== g.id);
    this.hero.hands = this.hero.hands.filter((h) => {
      if (h.kind === 'dish' && h.groupId === g.id) {
        this.emit({ type: 'dishDiscarded', dishId: h.dishId });
        return false;
      }
      return true;
    });
    this.emit({ type: 'stormedOff', groupId: g.id, tableId });
    this.breakStreak();
    // A scene upsets the neighbors. A celebrity walking out is twice the scene.
    const penalty = TUNING.stormPenalty * (g.trait === 'star' ? 2 : 1);
    for (const n of neighbors) {
      if (n.state === 'leaving') continue;
      n.patience = Math.max(TUNING.stormFloor, n.patience - penalty);
      this.emit({ type: 'upset', groupId: n.id });
    }
  }

  private updateKitchen(dt: number) {
    for (const c of this.cooking) {
      c.remaining -= dt;
      if (c.remaining <= 0) {
        const dish: ReadyDish = { id: c.id, groupId: c.groupId, tableId: c.tableId, dish: c.dish, readyAt: this.t };
        this.ready.push(dish);
        const g = this.groups.get(c.groupId);
        const hearts = g ? this.addPatience(g, this.stats.readyHearts) : 0;
        this.emit({ type: 'dishReady', dishId: dish.id, groupId: c.groupId, hearts });
      }
    }
    this.cooking = this.cooking.filter((c) => c.remaining > 0);
    while (this.cooking.length < this.stats.burners && this.kitchenWaiting.length) {
      const tk = this.kitchenWaiting.shift()!;
      const total = DISHES[tk.dish].cook * this.stats.cookMult;
      const id = this.nextId++;
      this.cooking.push({ ...tk, id, remaining: total, total });
      this.emit({ type: 'cookStarted', dishId: id });
    }
  }

  private targetNode(target: Target): number {
    const { walkways, tables, tub, kitchen, fire } = this.layout;
    switch (target.kind) {
      case 'table':
        return walkways.nodeAt(tableSpot(tables[target.tableId]));
      case 'tub':
        return walkways.nodeAt(tub);
      case 'fire':
        return walkways.nodeAt(fire!.spot);
      default:
        return walkways.nodeAt(kitchen);
    }
  }

  private updateHero(dt: number) {
    const h = this.hero;
    if (h.pause > 0) {
      h.pause -= dt;
      h.moving = false;
      return;
    }
    if (!h.task) {
      const next = h.queue.shift();
      if (!next) {
        h.moving = false;
        return;
      }
      h.task = next;
      h.path = this.layout.walkways.route(h.node, this.targetNode(next.target));
      this.emit({ type: 'taskStarted', taskId: next.id });
    }

    let budget = this.stats.heroSpeed * dt;
    while (budget > 0 && h.path.length) {
      const p = this.layout.walkways.nodePos(h.path[0]);
      const dx = p.x - h.x;
      const dy = p.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d <= budget) {
        h.x = p.x;
        h.y = p.y;
        h.node = h.path.shift()!;
        budget -= d;
      } else {
        h.x += (dx / d) * budget;
        h.y += (dy / d) * budget;
        budget = 0;
      }
    }
    h.moving = h.path.length > 0;
    if (!h.moving) {
      const task = h.task!;
      h.task = null;
      h.pause = TUNING.actionPause;
      this.perform(task.target);
      this.emit({ type: 'taskDone', taskId: task.id });
    }
  }

  private perform(target: Target) {
    switch (target.kind) {
      case 'table':
        return this.actAtTable(target.tableId);
      case 'kitchen':
        return this.actAtKitchen(null);
      case 'dish':
        return this.actAtKitchen(target.dishId);
      case 'tub':
        return this.actAtTub();
      case 'fire':
        return this.feedFire();
    }
  }

  private actAtTable(tableId: number) {
    const h = this.hero;
    const t = this.tables[tableId];
    const g = this.groupAtTable(tableId);

    if (g?.state === 'ordering') {
      h.tickets.push({ groupId: g.id, tableId, dish: g.dish });
      g.state = 'waitingFood';
      this.addPatience(g, this.stats.serviceBonus);
      this.emit({ type: 'orderTaken', groupId: g.id, tableId });
      this.judge(g, g.askedAt);
      return;
    }

    if (g?.state === 'waitingFood') {
      const idx = h.hands.findIndex((it) => it.kind === 'dish' && it.groupId === g.id);
      if (idx >= 0) {
        const [plate] = h.hands.splice(idx, 1);
        g.state = 'eating';
        g.served = true;
        g.timer = g.timerTotal = this.rng.range(TUNING.eat[0], TUNING.eat[1]) * TRAITS[g.trait].eatMult;
        this.addPatience(g, this.stats.serviceBonus);
        this.emit({ type: 'served', groupId: g.id, tableId });
        if (plate.kind === 'dish') this.judge(g, plate.readyAt);
        return;
      }
    }

    if (g?.state === 'paying') {
      this.judge(g, g.askedAt);
      const trait = TRAITS[g.trait];
      let amount = DISHES[g.dish].price * g.size;
      let tip = Math.floor(g.patience) * g.size * TUNING.tipMood[g.mood] * this.stats.tipMult * trait.tipMult;
      if (g.trait === 'critic') amount *= TUNING.criticPriceMult;
      const streakBonus = Math.round(tip * (this.streakMult - 1));
      amount = Math.round(amount);
      tip = Math.round(tip);
      const snacks = g.patience >= TUNING.snackHearts ? this.stats.snackPrice * g.size : 0;
      this.coins += amount + tip + streakBonus + snacks;
      this.earned.food += amount;
      this.earned.tips += tip;
      this.earned.streak += streakBonus;
      this.earned.snacks += snacks;
      const photo = this.stats.photos && g.patience >= TUNING.photoHearts && this.t - this.photoAt >= TUNING.photoGap;
      if (photo) {
        this.photoAt = this.t;
        this.photoOut = this.t + TUNING.photoSeen;
      }
      this.servedGroups++;
      this.guestsServed += g.size;
      g.state = 'leaving';
      g.timer = g.timerTotal = TUNING.leaveTime;
      g.happyLeave = true;
      t.groupId = null;
      t.dirty = true;
      this.emit({ type: 'paid', groupId: g.id, tableId, amount, tip, streakBonus, snacks, photo });
      // Grab the dishes on the way out if there's room for them.
      if (this.canClear()) this.bus(tableId);
      return;
    }

    if (!g && t.dirty) {
      if (this.canClear()) this.bus(tableId);
      else this.emit({ type: 'handsFull' });
      return;
    }

    this.emit({ type: 'nothingToDo' });
  }

  private bus(tableId: number) {
    this.tables[tableId].dirty = false;
    this.hero.hands.push({ kind: 'dirty', tableId });
    this.emit({ type: 'bussed', tableId });
  }

  private actAtKitchen(dishId: number | null) {
    const h = this.hero;
    let didSomething = false;
    if (h.tickets.length) {
      this.kitchenWaiting.push(...h.tickets);
      this.emit({ type: 'ticketsDropped', count: h.tickets.length });
      h.tickets = [];
      didSomething = true;
    }

    const take = (d: ReadyDish) => {
      this.ready = this.ready.filter((r) => r.id !== d.id);
      h.hands.push({ kind: 'dish', dishId: d.id, groupId: d.groupId, tableId: d.tableId, dish: d.dish, readyAt: d.readyAt });
      this.emit({ type: 'pickedUp', dishId: d.id });
      didSomething = true;
    };

    if (dishId !== null) {
      const d = this.ready.find((r) => r.id === dishId);
      if (d) {
        if (this.freeHands() > 0) take(d);
        else this.emit({ type: 'handsFull' });
      }
    } else {
      for (const d of [...this.ready]) {
        if (this.freeHands() <= 0) break;
        take(d);
      }
      if (this.ready.length && this.freeHands() <= 0 && !didSomething) this.emit({ type: 'handsFull' });
    }
    if (!didSomething && !this.ready.length) this.emit({ type: 'nothingToDo' });
  }

  private actAtTub() {
    const dirty = this.dirtyHeld();
    if (!dirty) {
      this.emit({ type: 'nothingToDo' });
      return;
    }
    this.hero.hands = this.hero.hands.filter((it) => it.kind !== 'dirty');
    this.emit({ type: 'washed', count: dirty });
  }

  /** One log fills the fire up again, however low it was. It takes a free hand to carry it. */
  private feedFire() {
    if (this.freeHands() <= 0) {
      this.emit({ type: 'handsFull' });
      return;
    }
    const relit = this.fuel <= 0;
    this.fuel = 1;
    this.hero.pause = TUNING.feedPause;
    this.emit({ type: 'fireFed', relit });
  }
}
