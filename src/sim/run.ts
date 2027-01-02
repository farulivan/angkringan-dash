import { Rng, randomSeed } from './rng';
import {
  BASE_STATS,
  CLASSIC_NIGHTS,
  DIFFICULTY,
  EVENTS_FROM,
  MODIFIERS,
  UPGRADES,
  nightDef,
  starThresholds,
  type DecorId,
  type Difficulty,
  type EventId,
  type ModifierDef,
  type Mood,
  type NightDef,
  type PerkId,
  type RunStats,
  type UpgradeDef,
} from './content';
import { PLACES, type Place, type PlaceId } from './places';
import type { ShiftConfig, ShiftResult } from './shift';
import { decorBetween, stallFrom, type StallBuild } from './stall';

export type RunMode = 'classic' | 'endless';

/** Plain JSON shape of a run between nights, for localStorage. */
export interface RunSave {
  /**
   * Version 3 counts built tables as New Table perks, and version 4 says where the stall stands.
   * Older saves still load (see `fromSave`).
   */
  v: 2 | 3 | 4;
  /** Missing before version 4, when Town Park was the only place. */
  place?: PlaceId;
  seed: number;
  rng: number;
  mode: RunMode;
  difficulty: Difficulty;
  night: number;
  perks: string[];
  results: (ShiftResult | null)[];
  modifier: string;
  modifierNight: number;
  lastModifier: string | null;
}

/**
 * Tables a version 2 save had on its night, when nights opened tables on a schedule (one more on
 * nights 1, 2, 4 and 6), as New Table stacks.
 */
function v2Tables(night: number): number {
  return [1, 2, 4, 6].filter((n) => night >= n).length;
}

/**
 * A run is a string of nights in one place. Night 0 is the tutorial, which a classic run starts
 * with until the player has finished it once. Classic then runs nights 1 to 15; endless starts at
 * night 1 and goes until a night is failed. Between nights the player keeps a perk, and from
 * night 3 each night rolls a random event. The stall starts with two tables and grows with the
 * perks. Everything derives from one seed, so a run can be replayed.
 */
export class Run {
  readonly place: Place;
  readonly seed: number;
  readonly mode: RunMode;
  readonly difficulty: Difficulty;
  night = 0;
  stats: RunStats;
  perks: PerkId[] = [];
  results: (ShiftResult | null)[] = [];
  modifier: ModifierDef = MODIFIERS.clear;
  private modifierNight = -1;
  private lastModifier: string | null = null;
  private rng: Rng;

  constructor(opts: { place?: PlaceId; seed?: number; mode?: RunMode; difficulty?: Difficulty; tutorial?: boolean } = {}) {
    this.place = PLACES[opts.place ?? 'town'];
    this.stats = { ...BASE_STATS, ...this.place.stats };
    this.seed = opts.seed ?? randomSeed();
    this.mode = opts.mode ?? 'classic';
    this.difficulty = opts.difficulty ?? 'normal';
    this.rng = new Rng(this.seed);
    this.night = opts.tutorial && this.mode === 'classic' ? 0 : 1;
  }

  /** Nights in a classic run, not counting the tutorial. */
  get nightCount(): number {
    return this.mode === 'endless' ? Infinity : CLASSIC_NIGHTS;
  }

  get isTutorial(): boolean {
    return this.night === 0;
  }

  get isLastNight(): boolean {
    return this.mode === 'classic' && this.night >= CLASSIC_NIGHTS;
  }

  /** Results of the nights proper; the tutorial doesn't count toward a run's totals. */
  private get played(): (ShiftResult | null)[] {
    return this.results.slice(1);
  }

  get def(): NightDef {
    return nightDef(this.place.nights, this.night);
  }

  /** The tables built so far: the two the stall starts with, then one per New Table. */
  tables(): number[] {
    return [...this.place.firstTables, ...this.place.tableOrder.slice(0, this.stacksOf('table'))];
  }

  /** What the stall has built so far, for the 3D view: tables, perks and the decor the stars have earned. */
  stall(): StallBuild {
    return stallFrom(this.place, this.perks, this.totalStars);
  }

  get totalCoins(): number {
    return this.played.reduce((s, r) => s + (r?.coins ?? 0), 0);
  }

  get totalStars(): number {
    return this.starsThrough(Infinity);
  }

  /** Stars from the nights up to and including `night`. */
  private starsThrough(night: number): number {
    return this.results.slice(1, night + 1).reduce((s, r) => s + (r?.passed ? r.stars : 0), 0);
  }

  /** The decor a night's stars brought: what they took the run's total past. */
  decorFrom(night: number): DecorId[] {
    if (night < 1 || !this.results[night]?.passed) return [];
    return decorBetween(this.place, this.starsThrough(night - 1), this.starsThrough(night));
  }

  get totalServed(): number {
    return this.played.reduce((s, r) => s + (r?.served ?? 0), 0);
  }

  get totalCheered(): number {
    return this.played.reduce((s, r) => s + (r?.cheered ?? 0), 0);
  }

  get totalLost(): number {
    return this.played.reduce((s, r) => s + (r?.lost ?? 0), 0);
  }

  get nightsCleared(): number {
    return this.played.filter((r) => r?.passed).length;
  }

  get bestStreak(): number {
    return this.played.reduce((s, r) => Math.max(s, r?.bestStreak ?? 0), 0);
  }

  /**
   * Roll tonight's event once per night. Retrying a night keeps its event. The first nights
   * are always calm so new players can learn, harder events only turn up later in a run, and no
   * event repeats back to back.
   */
  ensureModifier(): ModifierDef {
    if (this.modifierNight === this.night) return this.modifier;
    if (this.night < EVENTS_FROM) {
      this.modifier = MODIFIERS.clear;
    } else {
      const pool = this.place.events.map((id) => MODIFIERS[id]).filter((m) => m.minNight <= this.night && m.id !== this.lastModifier);
      this.modifier = this.rng.pick(pool);
    }
    this.lastModifier = this.modifier.id;
    this.modifierNight = this.night;
    return this.modifier;
  }

  /** How much tonight's event and the difficulty scale the coin targets. */
  private goalScale(): number {
    const m = this.modifier;
    return (m.goalMult ?? m.groupsMult ?? 1) * DIFFICULTY[this.difficulty].goalMult;
  }

  /** Coins for one, two and three stars tonight. One star clears the night. */
  stars(): [number, number, number] {
    return starThresholds(this.def, this.goalScale());
  }

  goal(): number {
    return this.stars()[0];
  }

  shiftConfig(): ShiftConfig {
    const def = this.def;
    const m = this.modifier;
    const diff = DIFFICULTY[this.difficulty];
    const stats: RunStats = {
      ...this.stats,
      tipMult: this.stats.tipMult * (m.tipMult ?? 1),
      cookMult: this.stats.cookMult * (m.cookMult ?? 1),
      drainMult: this.stats.drainMult * (m.drainMult ?? 1) * diff.drainMult * (def.drain ?? 1),
      burnMult: this.stats.burnMult * (m.burnMult ?? 1),
    };
    const moods: Record<Mood, number> = {
      sunny: def.moods.sunny + (m.sunnyBonus ?? 0) + this.stats.sunnyBonus,
      plain: def.moods.plain,
      grumpy: def.moods.grumpy + (m.grumpyBonus ?? 0),
    };
    const big = m.bigGroups ?? 1;
    const sizes: [number, number, number, number] = [def.sizes[0], def.sizes[1], def.sizes[2] * big, def.sizes[3] * big];
    const spawnMult = m.spawnMult ?? 1;
    return {
      place: this.place.id,
      seed: (this.seed + this.night * 7919) >>> 0,
      groups: Math.round(def.groups * (m.groupsMult ?? 1)),
      spawn: [def.spawn[0] * spawnMult, def.spawn[1] * spawnMult],
      goal: this.goal(),
      stars: this.stars(),
      tables: this.tables(),
      menu: def.menu,
      moods,
      sizes,
      traits: def.traits,
      stats,
      critic: !!m.critic,
      celebrity: !!m.celebrity,
      waves: !!m.waves,
      maxGroups: def.maxGroups,
      burn: def.burn,
      chill: m.chill,
    };
  }

  record(result: ShiftResult) {
    this.results[this.night] = result;
  }

  stacksOf(id: PerkId): number {
    return this.perks.filter((p) => p === id).length;
  }

  /** Whether a perk can still be taken, so it can come up in an offer. */
  canTake(id: PerkId): boolean {
    return this.place.perks.includes(id) && this.stacksOf(id) < UPGRADES[id].max;
  }

  /**
   * The perks on offer after a night. While a table is left to build, New Table is always one of
   * them, so a full line is never down to luck; the rest are drawn at random.
   */
  offerPerks(count = 3): UpgradeDef[] {
    const available = this.place.perks.filter((id) => this.canTake(id)).map((id) => UPGRADES[id]);
    const table = available.find((u) => u.id === 'table');
    const others = this.rng.shuffle(available.filter((u) => u !== table));
    if (!table) return others.slice(0, count);
    return this.rng.shuffle([table, ...others.slice(0, count - 1)]);
  }

  takePerk(perk: UpgradeDef) {
    perk.apply(this.stats);
    this.perks.push(perk.id);
  }

  advance() {
    this.night = this.mode === 'endless' ? this.night + 1 : Math.min(this.night + 1, CLASSIC_NIGHTS);
  }

  toSave(): RunSave {
    return {
      v: 4,
      place: this.place.id,
      seed: this.seed,
      rng: this.rng.snapshot,
      mode: this.mode,
      difficulty: this.difficulty,
      night: this.night,
      perks: [...this.perks],
      results: this.results.map((r) => r ?? null),
      modifier: this.modifier.id,
      modifierNight: this.modifierNight,
      lastModifier: this.lastModifier,
    };
  }

  static fromSave(save: RunSave): Run | null {
    if (!save || ![2, 3, 4].includes(save.v)) return null;
    const place = save.place ?? 'town';
    if (!(place in PLACES)) return null;
    const run = new Run({ place, seed: save.seed, mode: save.mode, difficulty: save.difficulty });
    run.rng.snapshot = save.rng;
    run.night = save.night;
    // A version 2 run keeps the tables its night already had. Perks that now go less high than
    // they used to stop at their new max.
    const perks = save.v === 2 ? [...Array<string>(v2Tables(save.night)).fill('table'), ...save.perks] : save.perks;
    for (const id of perks as PerkId[]) if (run.canTake(id)) run.takePerk(UPGRADES[id]);
    run.results = save.results ?? [];
    run.modifier = MODIFIERS[save.modifier as EventId] ?? MODIFIERS.clear;
    run.modifierNight = save.modifierNight;
    run.lastModifier = save.lastModifier;
    return run;
  }
}
