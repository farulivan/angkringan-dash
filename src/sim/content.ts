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
  /** Added to the night's weight for sunny guests: a bright stall draws cheerful people. */
  sunnyBonus: number;
}

export const BASE_STATS: RunStats = {
  heroSpeed: 350,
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
  sunnyBonus: 0,
};

/**
 * A run starts with two tables, a small one and a big one. The rest are built with the New Table
 * perk, in this order: big, small, small, big, the order the nights used to open them in.
 */
export const BASE_TABLES = [0, 1];
export const TABLE_ORDER = [3, 4, 2, 5];

export interface NightDef {
  groups: number;
  spawn: [number, number];
  /** Coins for one star (clearing the night). */
  goal: number;
  /** Coins for two and three stars. */
  stars: [number, number];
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

/**
 * Night 0 is the tutorial; a classic run is nights 1 to 15 after it. The curve is long and
 * gentle: the first nights are small and forgiving, and each night after brings one more group,
 * a little sooner and a little less patient, and now and then one new thing: a dish, grumpy
 * guests, then guests with a personality. Events start on night 3 (see `minNight` on the events).
 * Tables aren't part of a night: the player builds them between nights, so the crowd is sized for
 * a player who adds one every couple of nights. Goals and stars come from the balance report, read
 * for the 2-second bot, which plays at about a person's pace: night 1 should give it three stars
 * nearly every time, and the last night should still let it clear about three runs in four, with
 * three stars only on its best nights. From night 11, three stars are also read for the 1-second
 * bot, a practised player, so they get a little harder to earn each night for it too.
 */
export const NIGHTS: NightDef[] = [
  {
    // The tutorial: three small groups, one at a time, one dish, guests in no hurry.
    groups: 3,
    spawn: [2.5, 3.5],
    goal: 20,
    stars: [35, 50],
    menu: menu(1),
    moods: { sunny: 0, plain: 1, grumpy: 0 },
    sizes: [0.5, 0.5, 0, 0],
    traits: {},
    drain: 0.2,
    maxGroups: 1,
  },
  { groups: 7, spawn: [12.8, 16.2], goal: 60, stars: [100, 120], menu: menu(2), moods: { sunny: 0.2, plain: 0.8, grumpy: 0 }, sizes: [0.45, 0.45, 0.1, 0], traits: {}, drain: 0.6 },
  { groups: 8, spawn: [12, 15.2], goal: 95, stars: [140, 165], menu: menu(3), moods: { sunny: 0.25, plain: 0.75, grumpy: 0 }, sizes: [0.4, 0.45, 0.15, 0], traits: {}, drain: 0.64 },
  { groups: 9, spawn: [11.2, 14.3], goal: 135, stars: [185, 215], menu: menu(3), moods: { sunny: 0.25, plain: 0.65, grumpy: 0.1 }, sizes: [0.35, 0.45, 0.15, 0.05], traits: {}, drain: 0.69 },
  { groups: 10, spawn: [10.6, 13.4], goal: 175, stars: [230, 265], menu: menu(4), moods: { sunny: 0.25, plain: 0.6, grumpy: 0.15 }, sizes: [0.33, 0.45, 0.15, 0.07], traits: {}, drain: 0.73 },
  { groups: 11, spawn: [9.9, 12.6], goal: 215, stars: [275, 295], menu: menu(4), moods: { sunny: 0.25, plain: 0.57, grumpy: 0.18 }, sizes: [0.3, 0.45, 0.15, 0.1], traits: { chatty: 0.1 }, drain: 0.77 },
  { groups: 12, spawn: [9.3, 11.9], goal: 260, stars: [325, 365], menu: menu(5), moods: { sunny: 0.25, plain: 0.55, grumpy: 0.2 }, sizes: [0.28, 0.45, 0.17, 0.1], traits: { chatty: 0.1 }, drain: 0.81 },
  { groups: 13, spawn: [8.7, 11.1], goal: 305, stars: [370, 410], menu: menu(5), moods: { sunny: 0.25, plain: 0.52, grumpy: 0.23 }, sizes: [0.26, 0.45, 0.17, 0.12], traits: { chatty: 0.1, rushed: 0.1 }, drain: 0.86 },
  { groups: 14, spawn: [8.2, 10.4], goal: 350, stars: [425, 480], menu: menu(6), moods: { sunny: 0.25, plain: 0.5, grumpy: 0.25 }, sizes: [0.25, 0.44, 0.18, 0.13], traits: { chatty: 0.1, rushed: 0.12 }, drain: 0.9 },
  { groups: 15, spawn: [7.7, 9.8], goal: 395, stars: [480, 535], menu: menu(6), moods: { sunny: 0.25, plain: 0.47, grumpy: 0.28 }, sizes: [0.23, 0.43, 0.19, 0.15], traits: { chatty: 0.12, rushed: 0.12, star: 0.04 }, drain: 0.94 },
  { groups: 16, spawn: [7.2, 9.2], goal: 440, stars: [530, 595], menu: menu(7), moods: { sunny: 0.25, plain: 0.44, grumpy: 0.31 }, sizes: [0.22, 0.41, 0.2, 0.17], traits: { chatty: 0.12, rushed: 0.13, star: 0.04 }, drain: 0.99 },
  { groups: 17, spawn: [6.8, 8.6], goal: 485, stars: [580, 680], menu: menu(7), moods: { sunny: 0.25, plain: 0.41, grumpy: 0.34 }, sizes: [0.2, 0.4, 0.21, 0.19], traits: { chatty: 0.12, rushed: 0.14, star: 0.05 }, drain: 1.03 },
  { groups: 18, spawn: [6.4, 8.1], goal: 530, stars: [625, 750], menu: menu(8), moods: { sunny: 0.24, plain: 0.39, grumpy: 0.37 }, sizes: [0.19, 0.38, 0.22, 0.21], traits: { chatty: 0.12, rushed: 0.15, star: 0.05 }, drain: 1.07 },
  { groups: 19, spawn: [6, 7.6], goal: 570, stars: [665, 800], menu: menu(8), moods: { sunny: 0.24, plain: 0.37, grumpy: 0.39 }, sizes: [0.18, 0.37, 0.23, 0.22], traits: { chatty: 0.12, rushed: 0.16, star: 0.05 }, drain: 1.11 },
  { groups: 20, spawn: [5.6, 7.2], goal: 600, stars: [700, 860], menu: menu(8), moods: { sunny: 0.23, plain: 0.36, grumpy: 0.41 }, sizes: [0.18, 0.36, 0.23, 0.23], traits: { chatty: 0.12, rushed: 0.17, star: 0.05 }, drain: 1.16 },
  { groups: 21, spawn: [5.3, 6.7], goal: 625, stars: [740, 900], menu: menu(8), moods: { sunny: 0.23, plain: 0.35, grumpy: 0.42 }, sizes: [0.18, 0.35, 0.24, 0.23], traits: { chatty: 0.12, rushed: 0.18, star: 0.05 }, drain: 1.2 },
];

/** The number of nights in a classic run, after the tutorial. */
export const CLASSIC_NIGHTS = NIGHTS.length - 1;

/**
 * Classic runs are the nights above. Endless keeps going past the last one: one more group a
 * night, guests a little sooner and a little less patient, and a goal 85 coins higher each night,
 * about twice as steep as the last classic nights climb.
 */
export function nightDef(night: number): NightDef {
  if (night < NIGHTS.length) return NIGHTS[night];
  const last = NIGHTS[NIGHTS.length - 1];
  const k = night - NIGHTS.length + 1;
  const goal = last.goal + 85 * k;
  const sooner = (gap: number, min: number) => Math.max(min, Math.round(gap * 0.94 ** k * 10) / 10);
  return {
    ...last,
    groups: last.groups + k,
    spawn: [sooner(last.spawn[0], 3), sooner(last.spawn[1], 3.8)],
    goal,
    stars: [Math.round((goal * 1.17) / 10) * 10, Math.round((goal * 1.39) / 10) * 10],
    drain: Math.min(1.6, (last.drain ?? 1) + 0.04 * k),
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

export type PerkId =
  | 'table'
  | 'sandals'
  | 'tray'
  | 'burner'
  | 'fan'
  | 'radio'
  | 'tipjar'
  | 'tea'
  | 'busker'
  | 'stools'
  | 'peanuts'
  | 'bell'
  | 'cat'
  | 'lights';

export interface UpgradeDef {
  id: PerkId;
  /** Texture key of the perk icon. */
  icon: string;
  /** How many times it can be taken. */
  max: number;
  apply: (s: RunStats) => void;
}

/**
 * The perks, one picked after each night. Each level stands for one thing added to the stall: a
 * table and its benches, a second grill and then a helper at a clay stove, a jar for tips and
 * then a rooster bank beside it. A perk goes only as high as it has things to add. New Table
 * adds no stats: the run counts its stacks to know which tables are built (`Run.tables`).
 */
export const UPGRADES: UpgradeDef[] = [
  { id: 'table', icon: 'perk_table', max: TABLE_ORDER.length, apply: () => {} },
  { id: 'sandals', icon: 'perk_sandals', max: 2, apply: (s) => { s.heroSpeed *= 1.2; } },
  { id: 'tray', icon: 'perk_tray', max: 2, apply: (s) => { s.capacity += 1; } },
  { id: 'burner', icon: 'perk_burner', max: 2, apply: (s) => { s.burners += 1; } },
  { id: 'fan', icon: 'perk_fan', max: 1, apply: (s) => { s.cookMult *= 0.75; } },
  { id: 'radio', icon: 'perk_radio', max: 2, apply: (s) => { s.drainMult *= 0.85; } },
  { id: 'tipjar', icon: 'perk_tipjar', max: 2, apply: (s) => { s.tipMult *= 1.15; } },
  { id: 'tea', icon: 'perk_tea', max: 1, apply: (s) => { s.grumpyAura *= 0.5; } },
  { id: 'busker', icon: 'perk_busker', max: 1, apply: (s) => { s.sunnyAura *= 2; } },
  { id: 'stools', icon: 'perk_stools', max: 1, apply: (s) => { s.queueDrainMult *= 0.6; } },
  { id: 'peanuts', icon: 'perk_peanuts', max: 1, apply: (s) => { s.waitFoodDrainMult *= 0.65; } },
  { id: 'bell', icon: 'perk_bell', max: 1, apply: (s) => { s.serviceBonus += 0.75; } },
  { id: 'cat', icon: 'perk_cat', max: 1, apply: (s) => { s.promptWindow *= 1.25; s.streakMax += 2; } },
  { id: 'lights', icon: 'perk_lights', max: 2, apply: (s) => { s.sunnyBonus += 0.1; } },
];

export type DecorId = 'snakePlant' | 'banana' | 'flowers' | 'birdcage' | 'becak' | 'shopLights' | 'flags';

/**
 * Decor nobody picks: each piece comes when the run's total stars reach `stars` (the tutorial
 * doesn't count), so good nights dress the stall up sooner. The night report names what the
 * night's stars brought, or how many more the next piece takes, and the piece shows itself on
 * the night after. The balance report prints the night a run reaches each one.
 */
export const STAR_DECOR: { id: DecorId; stars: number }[] = [
  { id: 'snakePlant', stars: 4 },
  { id: 'banana', stars: 8 },
  { id: 'flowers', stars: 12 },
  { id: 'birdcage', stars: 17 },
  { id: 'becak', stars: 22 },
  { id: 'shopLights', stars: 27 },
  { id: 'flags', stars: 32 },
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
  { id: 'newYear', icon: 'event_newyear', minNight: 6, groupsMult: 1.3, spawnMult: 0.85, sunnyBonus: 0.15, goalMult: 1.2, fireworks: true },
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
  /** Seconds a group that found the line full stays away: longer than its walk off screen takes. */
  awayTime: 20,
  /** Hearts a group comes back with after finding the line full: one short, so a full line still costs. */
  backPatience: 4,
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
