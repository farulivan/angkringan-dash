/**
 * All tunable game content lives here: menu, guest traits, nights, perks, night events.
 * Balance by editing numbers in this file, then run `pnpm balance` to let the bot
 * replay every night and print how winnable it is.
 *
 * Names and descriptions shown to the player live in the view's string tables
 * (`src/view/i18n`), keyed by the ids below, so the sim never depends on a language.
 */

export type Mood = 'sunny' | 'plain' | 'grumpy';

/** Personality on top of mood. Changes patience, timing, tips and how a group affects neighbors. */
export type Trait = 'none' | 'rushed' | 'chatty' | 'star' | 'critic';

/** The angkringan's menu, from the first night's three dishes to the fifth night's kopi joss. */
export type DishId =
  | 'sate'
  | 'jagungBakar'
  | 'nasiKucing'
  | 'gorengan'
  | 'rotiBakar'
  | 'bakmiGodhog'
  | 'bakmiGoreng'
  | 'kopiJoss';

export interface DishDef {
  id: DishId;
  /** Texture key of the dish art. */
  icon: string;
  price: number;
  /** Seconds on one burner before the plate hits the pass. */
  cook: number;
}

export const DISHES: Record<DishId, DishDef> = {
  sate: { id: 'sate', icon: 'dish_sate', price: 8, cook: 4.5 },
  jagungBakar: { id: 'jagungBakar', icon: 'dish_jagungbakar', price: 6, cook: 3.5 },
  nasiKucing: { id: 'nasiKucing', icon: 'dish_nasikucing', price: 6, cook: 3 },
  gorengan: { id: 'gorengan', icon: 'dish_gorengan', price: 9, cook: 5 },
  rotiBakar: { id: 'rotiBakar', icon: 'dish_rotibakar', price: 9, cook: 4.5 },
  bakmiGodhog: { id: 'bakmiGodhog', icon: 'dish_bakmigodhog', price: 11, cook: 6 },
  bakmiGoreng: { id: 'bakmiGoreng', icon: 'dish_bakmigoreng', price: 10, cook: 5.5 },
  kopiJoss: { id: 'kopiJoss', icon: 'dish_kopijoss', price: 12, cook: 5 },
};

export interface TraitDef {
  id: Trait;
  /** Badge texture key (empty for plain guests). */
  icon: string;
  drainMult: number;
  tipMult: number;
  browseMult: number;
  eatMult: number;
}

export const TRAITS: Record<Trait, TraitDef> = {
  none: { id: 'none', icon: '', drainMult: 1, tipMult: 1, browseMult: 1, eatMult: 1 },
  rushed: {
    id: 'rushed',
    icon: 'trait_rushed',
    drainMult: 1.45,
    tipMult: 1.6,
    browseMult: 0.6,
    eatMult: 0.6,
  },
  chatty: {
    id: 'chatty',
    icon: 'trait_chatty',
    drainMult: 0.6,
    tipMult: 1,
    browseMult: 1.7,
    eatMult: 1.6,
  },
  star: {
    id: 'star',
    icon: 'trait_star',
    drainMult: 1.15,
    tipMult: 2,
    browseMult: 1,
    eatMult: 1,
  },
  critic: {
    id: 'critic',
    icon: 'trait_critic',
    drainMult: 1.6,
    tipMult: 2,
    browseMult: 1,
    eatMult: 1,
  },
};

/** Customer species. The rabbit is the player and the panda is the cook, so they're left out. */
export const CUSTOMER_ANIMALS = [
  'bear', 'buffalo', 'cat', 'chick', 'chicken', 'cow', 'crocodile', 'duck', 'elephant', 'frog',
  'giraffe', 'goat', 'gorilla', 'hippo', 'horse', 'kancil', 'monkey', 'moose', 'narwhal', 'owl',
  'parrot', 'penguin', 'rhino', 'sheep', 'sloth', 'snake', 'walrus', 'whale', 'zebra',
] as const;

/** Guest outfits, by id; the 3D view decides what each looks like (see `view3d/world.ts`). */
export const OUTFITS = [
  'hoodie', 'stripes', 'overalls', 'sweater', 'scarf', 'dress', 'vest', 'jacket', 'tee', 'cardigan',
] as const;

/** Stats the player improves with perks. Modifiers multiply on top of these for one night. */
export interface RunStats {
  /** Walking speed along the aisles, in centimetres per second. */
  heroSpeed: number;
  capacity: number;
  burners: number;
  cookMult: number;
  drainMult: number;
  queueDrainMult: number;
  waitFoodDrainMult: number;
  tipMult: number;
  grumpyAura: number;
  sunnyAura: number;
  serviceBonus: number;
  /** Seconds a guest can wait on a request and still count as promptly served. */
  promptWindow: number;
  streakMax: number;
}

export const BASE_STATS: RunStats = {
  heroSpeed: 370,
  capacity: 2,
  burners: 2,
  cookMult: 1,
  drainMult: 1,
  queueDrainMult: 1,
  waitFoodDrainMult: 1,
  tipMult: 1,
  grumpyAura: 1,
  sunnyAura: 1,
  serviceBonus: 0.75,
  promptWindow: 6,
  streakMax: 6,
};

export interface NightDef {
  groups: number;
  spawn: [number, number];
  /** Coins for one star (clearing the night). */
  goal: number;
  /** Coins for two and three stars. */
  stars: [number, number];
  tables: number[];
  menu: DishId[];
  moods: Record<Mood, number>;
  /** Weights for group sizes 1, 2, 3, 4. */
  sizes: [number, number, number, number];
  /** Chance that a group has each trait. Whatever is left over is a regular group. */
  traits: Partial<Record<Exclude<Trait, 'none' | 'critic'>, number>>;
  /**
   * How fast patience drains, as a fraction of the full rate: below 1 on the gentle early nights,
   * above it on the last ones, where the crowd is bigger than any stall can comfortably serve.
   */
  drain?: number;
  /** At most this many groups in at once; the tutorial brings them one by one. */
  maxGroups?: number;
}

const MENU: DishId[] = ['sate', 'nasiKucing', 'jagungBakar', 'gorengan', 'rotiBakar', 'bakmiGodhog', 'bakmiGoreng', 'kopiJoss'];
/** The first `n` dishes of the menu, in the order the nights bring them in. */
const menu = (n: number) => MENU.slice(0, n);
const ALL_TABLES = [0, 1, 2, 3, 4, 5];

/**
 * Night 0 is the tutorial; a classic run is nights 1 to 15 after it. The curve is long and
 * gentle: the first nights are small and forgiving, and each night after adds a little, one
 * new thing at a time: a table, a dish, grumpy guests, then guests with a personality. Events
 * start on night 3 (see `minNight` on the events). Goals and stars come from the balance
 * report: the slow bot should clear night 1 every time and still clear the last night more
 * often than not.
 */
export const NIGHTS: NightDef[] = [
  {
    // The tutorial: three small groups, one at a time, one dish, guests in no hurry.
    groups: 3,
    spawn: [2.5, 3.5],
    goal: 20,
    stars: [35, 50],
    tables: [0, 1],
    menu: menu(1),
    moods: { sunny: 0, plain: 1, grumpy: 0 },
    sizes: [0.5, 0.5, 0, 0],
    traits: {},
    drain: 0.2,
    maxGroups: 1,
  },
  { groups: 7, spawn: [13, 16], goal: 55, stars: [120, 180], tables: [0, 1, 3], menu: menu(2), moods: { sunny: 0.2, plain: 0.8, grumpy: 0 }, sizes: [0.45, 0.45, 0.1, 0], traits: {}, drain: 0.6 },
  { groups: 8, spawn: [12, 15], goal: 85, stars: [155, 220], tables: [0, 1, 3, 4], menu: menu(3), moods: { sunny: 0.25, plain: 0.75, grumpy: 0 }, sizes: [0.4, 0.45, 0.15, 0], traits: {}, drain: 0.7 },
  { groups: 9, spawn: [11, 14], goal: 150, stars: [205, 260], tables: [0, 1, 3, 4], menu: menu(3), moods: { sunny: 0.25, plain: 0.65, grumpy: 0.1 }, sizes: [0.35, 0.45, 0.15, 0.05], traits: {}, drain: 0.75 },
  { groups: 10, spawn: [10, 12.5], goal: 215, stars: [260, 305], tables: [0, 1, 2, 3, 4], menu: menu(4), moods: { sunny: 0.25, plain: 0.6, grumpy: 0.15 }, sizes: [0.33, 0.45, 0.15, 0.07], traits: {}, drain: 0.8 },
  { groups: 11, spawn: [9.5, 12], goal: 225, stars: [280, 345], tables: [0, 1, 2, 3, 4], menu: menu(4), moods: { sunny: 0.25, plain: 0.57, grumpy: 0.18 }, sizes: [0.3, 0.45, 0.15, 0.1], traits: { chatty: 0.1 }, drain: 0.85 },
  { groups: 12, spawn: [8.5, 11], goal: 275, stars: [340, 405], tables: ALL_TABLES, menu: menu(5), moods: { sunny: 0.25, plain: 0.55, grumpy: 0.2 }, sizes: [0.28, 0.45, 0.17, 0.1], traits: { chatty: 0.1 }, drain: 0.9 },
  { groups: 13, spawn: [8, 10.5], goal: 335, stars: [400, 460], tables: ALL_TABLES, menu: menu(5), moods: { sunny: 0.25, plain: 0.52, grumpy: 0.23 }, sizes: [0.26, 0.45, 0.17, 0.12], traits: { chatty: 0.1, rushed: 0.1 }, drain: 0.95 },
  { groups: 14, spawn: [7.4, 9.8], goal: 375, stars: [450, 520], tables: ALL_TABLES, menu: menu(6), moods: { sunny: 0.25, plain: 0.5, grumpy: 0.25 }, sizes: [0.25, 0.44, 0.18, 0.13], traits: { chatty: 0.1, rushed: 0.12 } },
  { groups: 16, spawn: [6.6, 9], goal: 560, stars: [635, 710], tables: ALL_TABLES, menu: menu(6), moods: { sunny: 0.25, plain: 0.47, grumpy: 0.28 }, sizes: [0.23, 0.43, 0.19, 0.15], traits: { chatty: 0.12, rushed: 0.12, star: 0.04 }, drain: 1.05 },
  { groups: 17, spawn: [6, 8.4], goal: 595, stars: [685, 775], tables: ALL_TABLES, menu: menu(7), moods: { sunny: 0.25, plain: 0.44, grumpy: 0.31 }, sizes: [0.22, 0.41, 0.2, 0.17], traits: { chatty: 0.12, rushed: 0.13, star: 0.04 }, drain: 1.1 },
  { groups: 19, spawn: [5.4, 7.8], goal: 690, stars: [790, 890], tables: ALL_TABLES, menu: menu(7), moods: { sunny: 0.25, plain: 0.41, grumpy: 0.34 }, sizes: [0.2, 0.4, 0.21, 0.19], traits: { chatty: 0.12, rushed: 0.14, star: 0.05 }, drain: 1.15 },
  { groups: 21, spawn: [4.9, 7.2], goal: 810, stars: [915, 1010], tables: ALL_TABLES, menu: menu(8), moods: { sunny: 0.24, plain: 0.39, grumpy: 0.37 }, sizes: [0.19, 0.38, 0.22, 0.21], traits: { chatty: 0.12, rushed: 0.15, star: 0.05 }, drain: 1.2 },
  { groups: 23, spawn: [4.4, 6.6], goal: 890, stars: [1000, 1110], tables: ALL_TABLES, menu: menu(8), moods: { sunny: 0.24, plain: 0.37, grumpy: 0.39 }, sizes: [0.18, 0.37, 0.23, 0.22], traits: { chatty: 0.12, rushed: 0.16, star: 0.05 }, drain: 1.25 },
  { groups: 25, spawn: [4, 6], goal: 975, stars: [1115, 1255], tables: ALL_TABLES, menu: menu(8), moods: { sunny: 0.23, plain: 0.36, grumpy: 0.41 }, sizes: [0.18, 0.36, 0.23, 0.23], traits: { chatty: 0.12, rushed: 0.17, star: 0.05 }, drain: 1.3 },
  { groups: 27, spawn: [3.6, 5.4], goal: 1030, stars: [1160, 1285], tables: ALL_TABLES, menu: menu(8), moods: { sunny: 0.23, plain: 0.35, grumpy: 0.42 }, sizes: [0.18, 0.35, 0.24, 0.23], traits: { chatty: 0.12, rushed: 0.18, star: 0.05 }, drain: 1.35 },
];

/** The number of nights in a classic run, after the tutorial. */
export const CLASSIC_NIGHTS = NIGHTS.length - 1;

/** Classic runs are the nights above. Endless keeps going past the last one with this curve. */
export function nightDef(night: number): NightDef {
  if (night < NIGHTS.length) return NIGHTS[night];
  const last = NIGHTS[NIGHTS.length - 1];
  const k = night - NIGHTS.length + 1;
  return {
    ...last,
    groups: last.groups + 2 * k,
    spawn: [Math.max(2.9, last.spawn[0] - 0.22 * k), Math.max(4.2, last.spawn[1] - 0.3 * k)],
    goal: Math.round((last.goal + 105 * k) / 10) * 10,
    stars: [Math.round(((last.goal + 105 * k) * 1.15) / 10) * 10, Math.round(((last.goal + 105 * k) * 1.3) / 10) * 10],
    moods: {
      sunny: 0.24,
      plain: Math.max(0.2, last.moods.plain - 0.03 * k),
      grumpy: Math.min(0.56, last.moods.grumpy + 0.03 * k),
    },
    traits: {
      rushed: Math.min(0.26, 0.16 + 0.02 * k),
      chatty: 0.12,
      star: 0.05,
    },
  };
}

export type PerkId = 'sandals' | 'tray' | 'burner' | 'fan' | 'radio' | 'tipjar' | 'tea' | 'busker' | 'stools' | 'peanuts' | 'bell' | 'cat';

export interface UpgradeDef {
  id: PerkId;
  /** Texture key of the perk icon. */
  icon: string;
  max: number;
  apply: (s: RunStats) => void;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'sandals', icon: 'perk_sandals', max: 3, apply: (s) => { s.heroSpeed *= 1.2; } },
  { id: 'tray', icon: 'perk_tray', max: 2, apply: (s) => { s.capacity += 1; } },
  { id: 'burner', icon: 'perk_burner', max: 2, apply: (s) => { s.burners += 1; } },
  { id: 'fan', icon: 'perk_fan', max: 3, apply: (s) => { s.cookMult *= 0.8; } },
  { id: 'radio', icon: 'perk_radio', max: 3, apply: (s) => { s.drainMult *= 0.85; } },
  { id: 'tipjar', icon: 'perk_tipjar', max: 3, apply: (s) => { s.tipMult *= 1.3; } },
  { id: 'tea', icon: 'perk_tea', max: 1, apply: (s) => { s.grumpyAura *= 0.5; } },
  { id: 'busker', icon: 'perk_busker', max: 1, apply: (s) => { s.sunnyAura *= 2; } },
  { id: 'stools', icon: 'perk_stools', max: 1, apply: (s) => { s.queueDrainMult *= 0.6; } },
  { id: 'peanuts', icon: 'perk_peanuts', max: 2, apply: (s) => { s.waitFoodDrainMult *= 0.7; } },
  { id: 'bell', icon: 'perk_bell', max: 2, apply: (s) => { s.serviceBonus += 0.5; } },
  { id: 'cat', icon: 'perk_cat', max: 1, apply: (s) => { s.promptWindow *= 1.5; s.streakMax += 4; } },
];

export type EventId = 'clear' | 'drizzle' | 'newYear' | 'critic' | 'dampCharcoal' | 'moon' | 'rush' | 'tour' | 'celebrity';

export interface ModifierDef {
  id: EventId;
  /** Texture key of the event icon. */
  icon: string;
  /** The first night this event can turn up, so the harder ones come later in a run. */
  minNight: number;
  groupsMult?: number;
  spawnMult?: number;
  sunnyBonus?: number;
  grumpyBonus?: number;
  tipMult?: number;
  cookMult?: number;
  drainMult?: number;
  goalMult?: number;
  /** Multiplies the weights of group sizes 3 and 4. */
  bigGroups?: number;
  /** Guests arrive in bursts with lulls in between. */
  waves?: boolean;
  critic?: boolean;
  celebrity?: boolean;
  rain?: boolean;
  fireworks?: boolean;
}

export const MODIFIERS: ModifierDef[] = [
  { id: 'clear', icon: 'event_clear', minNight: 0 },
  { id: 'drizzle', icon: 'event_drizzle', minNight: 3, grumpyBonus: 0.15, tipMult: 1.25, rain: true },
  { id: 'newYear', icon: 'event_newyear', minNight: 6, groupsMult: 1.3, spawnMult: 0.85, sunnyBonus: 0.15, goalMult: 1.3, fireworks: true },
  { id: 'critic', icon: 'event_critic', minNight: 10, critic: true },
  { id: 'dampCharcoal', icon: 'event_dampcharcoal', minNight: 4, cookMult: 1.25 },
  { id: 'moon', icon: 'event_moon', minNight: 3, drainMult: 0.85 },
  { id: 'rush', icon: 'event_rush', minNight: 8, waves: true, tipMult: 1.15 },
  { id: 'tour', icon: 'event_tour', minNight: 9, bigGroups: 2.4, goalMult: 1.12 },
  { id: 'celebrity', icon: 'event_star', minNight: 7, celebrity: true },
];

/** Nights before this one are always calm, so a new player learns the stall first. */
export const EVENTS_FROM = 3;

export type Difficulty = 'relaxed' | 'normal';

export const DIFFICULTY: Record<Difficulty, { drainMult: number; goalMult: number }> = {
  relaxed: { drainMult: 0.75, goalMult: 0.85 },
  normal: { drainMult: 1, goalMult: 1 },
};

/** Gameplay feel constants. Numbers are hearts (max 5) and seconds. */
export const TUNING = {
  maxPatience: 5,
  baseDrain: 0.12,
  queueFactor: 0.8,
  waitingFoodFactor: 0.85,
  seatBonus: 0.25,
  selfMood: { sunny: 0.85, plain: 1, grumpy: 1.25 } as Record<Mood, number>,
  grumpyNeighbor: 0.4,
  sunnyNeighbor: 0.25,
  /** A celebrity's cheer counts this many times over. */
  starAura: 2,
  minDrainMult: 0.3,
  cheerTime: 6,
  cheerBonus: 5,
  stormPenalty: 1,
  stormFloor: 0.5,
  browse: [3, 5] as [number, number],
  eat: [5, 7] as [number, number],
  seatingTime: 0.8,
  leaveTime: 1.2,
  actionPause: 0.2,
  tipMood: { sunny: 1.5, plain: 1, grumpy: 0.6 } as Record<Mood, number>,
  criticPriceMult: 3,
  /** Each streak step (a guest served promptly) adds this much to the tip multiplier. */
  streakStep: 0.1,
  firstSpawn: 1.5,
  queueCap: 4,
  taskCap: 6,
};

/** Coins needed for one, two and three stars, scaled for events and difficulty. */
export function starThresholds(def: NightDef, goalScale = 1): [number, number, number] {
  const r = (v: number) => Math.round((v * goalScale) / 5) * 5;
  return [r(def.goal), r(def.stars[0]), r(def.stars[1])];
}

export function starsFor(coins: number, thresholds: readonly number[]): number {
  return thresholds.filter((t) => coins >= t).length;
}
