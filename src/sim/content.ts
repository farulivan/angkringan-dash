/**
 * What the game is made of, wherever the stall stands: dishes, guest traits, perks, night events
 * and the rules' numbers. Each place picks from these and adds its own nights (`places/town.ts`).
 * Balance by editing the numbers in either, then run `pnpm balance` to let the bot replay every
 * night and print how winnable it is.
 *
 * Names and descriptions shown to the player live in the view's string tables
 * (`src/view/i18n`), keyed by the ids below, so the sim never depends on a language.
 */

export type Mood = 'sunny' | 'plain' | 'grumpy';

/** Personality on top of mood. Changes patience, timing, tips and how a group affects neighbors. */
export type Trait = 'none' | 'rushed' | 'chatty' | 'star' | 'critic';

/** Who comes to eat. The rabbit is the player and the panda is the cook, so they never do. */
export type Animal =
  | 'bear' | 'buffalo' | 'cat' | 'chick' | 'chicken' | 'cow' | 'crocodile' | 'duck' | 'elephant' | 'frog'
  | 'giraffe' | 'goat' | 'gorilla' | 'hippo' | 'horse' | 'kancil' | 'monkey' | 'moose' | 'narwhal' | 'owl'
  | 'parrot' | 'penguin' | 'rhino' | 'sheep' | 'sloth' | 'snake' | 'walrus' | 'whale' | 'zebra'
  | 'boar' | 'deer' | 'eagle' | 'flyingFox' | 'langur' | 'leopard' | 'loris' | 'luwak' | 'pangolin'
  | 'peafowl' | 'porcupine' | 'squirrel';

/** What guests wear, by name; the 3D view decides what each one looks like (`OUTFITS` in view3d/actors). */
export type OutfitId =
  | 'hoodie' | 'stripes' | 'overalls' | 'sweater' | 'scarf' | 'dress' | 'vest' | 'jacket' | 'tee' | 'cardigan'
  | 'puffer' | 'downJacket' | 'gilet' | 'windbreaker' | 'anorak' | 'fleece' | 'halfZip' | 'flannel' | 'flannelBlue' | 'jumper';

export type DishId =
  | 'sate'
  | 'jagungBakar'
  | 'nasiKucing'
  | 'gorengan'
  | 'rotiBakar'
  | 'bakmiGodhog'
  | 'bakmiGoreng'
  | 'kopiJoss'
  | 'jadahTempe'
  | 'mendoan'
  | 'ubiBakar'
  | 'miOngklok'
  | 'wedangRonde'
  | 'wedangUwuh';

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
  // What's eaten up in the hills is roasted in the coals or simmered: it takes its time and pays better.
  jadahTempe: { id: 'jadahTempe', icon: 'dish_jadahtempe', price: 8, cook: 6 },
  mendoan: { id: 'mendoan', icon: 'dish_mendoan', price: 9, cook: 4.5 },
  ubiBakar: { id: 'ubiBakar', icon: 'dish_ubibakar', price: 12, cook: 12 },
  miOngklok: { id: 'miOngklok', icon: 'dish_miongklok', price: 13, cook: 9 },
  wedangRonde: { id: 'wedangRonde', icon: 'dish_wedangronde', price: 11, cook: 8 },
  wedangUwuh: { id: 'wedangUwuh', icon: 'dish_wedanguwuh', price: 12, cook: 8 },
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
  /** How many times longer the campfire burns on a log. */
  burnMult: number;
  /** The campfire warms every table, the far ones too. */
  warmsAll: boolean;
  orderDrainMult: number;
  /** Hearts a table down to its last one gets back, once a visit. */
  wrapHearts: number;
  /** Hearts a group gets back when its dish comes off the grill. */
  readyHearts: number;
  /** How much of a cheerful neighbour the singer is to a table the campfire warms. */
  song: number;
  /** How many tables' dirty dishes Rabbit carries without using a hand. */
  basket: number;
  /** Coins per guest a happy group pays for something to take home. */
  snackPrice: number;
  /** Happy groups stop for a photo on the way out, and it brings the next one in cheerful. */
  photos: boolean;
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
  burnMult: 1,
  warmsAll: false,
  orderDrainMult: 1,
  wrapHearts: 0,
  readyHearts: 0,
  song: 0,
  basket: 0,
  snackPrice: 0,
  photos: false,
};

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
  /** Seconds the campfire takes to burn out from full, in a place that has one. */
  burn?: number;
}

/** The number of nights in a classic run, after the tutorial. */
export const CLASSIC_NIGHTS = 15;

/**
 * Night `night` of a place with these `nights`, the tutorial first. Endless keeps going past the
 * last one: one more group a night, guests a little sooner and a little less patient, a campfire
 * that burns out a second sooner, and a goal 85 coins higher each night, about twice as steep as
 * the last classic nights climb.
 */
export function nightDef(nights: readonly NightDef[], night: number): NightDef {
  if (night < nights.length) return nights[night];
  const last = nights[nights.length - 1];
  const k = night - nights.length + 1;
  const goal = last.goal + 85 * k;
  const sooner = (gap: number, min: number) => Math.max(min, Math.round(gap * 0.94 ** k * 10) / 10);
  return {
    ...last,
    groups: last.groups + k,
    spawn: [sooner(last.spawn[0], 3), sooner(last.spawn[1], 3.8)],
    goal,
    stars: [Math.round((goal * 1.17) / 10) * 10, Math.round((goal * 1.39) / 10) * 10],
    drain: Math.min(1.6, (last.drain ?? 1) + 0.04 * k),
    burn: last.burn && Math.max(30, last.burn - k),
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
  | 'lights'
  | 'firewood'
  | 'hearth'
  | 'sarong'
  | 'ginger'
  | 'photo'
  | 'snack'
  | 'basket'
  | 'kentongan'
  | 'lanterns'
  | 'songs';

export interface UpgradeDef {
  id: PerkId;
  /** Texture key of the perk icon. */
  icon: string;
  /** How many times it can be taken. */
  max: number;
  apply: (s: RunStats) => void;
}

/**
 * Every perk there is, one picked after each night; a place says which of them its stall can
 * have. Each level stands for one thing added to the stall: a table and its benches, a second
 * grill and then a helper at a clay stove, a jar for tips and then a rooster bank beside it. A
 * perk goes only as high as it has things to add. New Table adds no stats: the run counts its
 * stacks to know which tables are built (`Run.tables`).
 */
export const UPGRADES: Record<PerkId, UpgradeDef> = {
  table: { id: 'table', icon: 'perk_table', max: 4, apply: () => {} },
  sandals: { id: 'sandals', icon: 'perk_sandals', max: 2, apply: (s) => { s.heroSpeed *= 1.2; } },
  tray: { id: 'tray', icon: 'perk_tray', max: 2, apply: (s) => { s.capacity += 1; } },
  burner: { id: 'burner', icon: 'perk_burner', max: 2, apply: (s) => { s.burners += 1; } },
  fan: { id: 'fan', icon: 'perk_fan', max: 1, apply: (s) => { s.cookMult *= 0.75; } },
  radio: { id: 'radio', icon: 'perk_radio', max: 2, apply: (s) => { s.drainMult *= 0.85; } },
  tipjar: { id: 'tipjar', icon: 'perk_tipjar', max: 2, apply: (s) => { s.tipMult *= 1.15; } },
  tea: { id: 'tea', icon: 'perk_tea', max: 1, apply: (s) => { s.grumpyAura *= 0.5; } },
  busker: { id: 'busker', icon: 'perk_busker', max: 1, apply: (s) => { s.sunnyAura *= 2; } },
  stools: { id: 'stools', icon: 'perk_stools', max: 1, apply: (s) => { s.queueDrainMult *= 0.6; } },
  peanuts: { id: 'peanuts', icon: 'perk_peanuts', max: 1, apply: (s) => { s.waitFoodDrainMult *= 0.65; } },
  bell: { id: 'bell', icon: 'perk_bell', max: 1, apply: (s) => { s.serviceBonus += 0.75; } },
  cat: { id: 'cat', icon: 'perk_cat', max: 1, apply: (s) => { s.promptWindow *= 1.25; s.streakMax += 2; } },
  lights: { id: 'lights', icon: 'perk_lights', max: 2, apply: (s) => { s.sunnyBonus += 0.1; } },
  firewood: { id: 'firewood', icon: 'perk_firewood', max: 2, apply: (s) => { s.burnMult *= 1.35; } },
  hearth: { id: 'hearth', icon: 'perk_hearth', max: 1, apply: (s) => { s.warmsAll = true; } },
  sarong: { id: 'sarong', icon: 'perk_sarong', max: 1, apply: (s) => { s.wrapHearts = 2; } },
  ginger: { id: 'ginger', icon: 'perk_ginger', max: 1, apply: (s) => { s.orderDrainMult *= 0.35; } },
  photo: { id: 'photo', icon: 'perk_photo', max: 1, apply: (s) => { s.photos = true; } },
  snack: { id: 'snack', icon: 'perk_snack', max: 2, apply: (s) => { s.snackPrice += 1; } },
  basket: { id: 'basket', icon: 'perk_basket', max: 1, apply: (s) => { s.basket = 4; } },
  kentongan: { id: 'kentongan', icon: 'perk_kentongan', max: 1, apply: (s) => { s.readyHearts = 1; } },
  lanterns: { id: 'lanterns', icon: 'perk_lanterns', max: 1, apply: (s) => { s.queueDrainMult *= 0.6; } },
  songs: { id: 'songs', icon: 'perk_songs', max: 1, apply: (s) => { s.song = 0.6; } },
};

export type DecorId =
  | 'snakePlant' | 'banana' | 'flowers' | 'birdcage' | 'becak' | 'shopLights' | 'flags'
  | 'mushrooms' | 'signpost' | 'hydrangeas' | 'chimes' | 'jeep' | 'tentLights' | 'fireflies';

/** A piece of decor, and the run's total stars it comes at. */
export interface StarDecor {
  id: DecorId;
  stars: number;
}

export type EventId =
  | 'clear' | 'drizzle' | 'newYear' | 'critic' | 'dampCharcoal' | 'moon' | 'rush' | 'tour' | 'celebrity'
  | 'mist' | 'coldSnap' | 'campfireNight' | 'hikers' | 'scouts';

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
  /** How long a full campfire lasts: less than 1 and it burns down sooner. */
  burnMult?: number;
  /** How much faster patience falls for everyone the campfire doesn't warm. */
  chill?: number;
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

/** Every event a night can bring; a place says which of them happen there. */
export const MODIFIERS: Record<EventId, ModifierDef> = {
  clear: { id: 'clear', icon: 'event_clear', minNight: 0 },
  drizzle: { id: 'drizzle', icon: 'event_drizzle', minNight: 3, grumpyBonus: 0.15, tipMult: 1.25, rain: true },
  newYear: { id: 'newYear', icon: 'event_newyear', minNight: 6, groupsMult: 1.3, spawnMult: 0.85, sunnyBonus: 0.15, goalMult: 1.2, fireworks: true },
  critic: { id: 'critic', icon: 'event_critic', minNight: 10, critic: true },
  dampCharcoal: { id: 'dampCharcoal', icon: 'event_dampcharcoal', minNight: 4, cookMult: 1.25 },
  moon: { id: 'moon', icon: 'event_moon', minNight: 3, drainMult: 0.85 },
  rush: { id: 'rush', icon: 'event_rush', minNight: 8, waves: true, tipMult: 1.15 },
  tour: { id: 'tour', icon: 'event_tour', minNight: 9, bigGroups: 2.4, goalMult: 1.12 },
  celebrity: { id: 'celebrity', icon: 'event_star', minNight: 7, celebrity: true },
  mist: { id: 'mist', icon: 'event_mist', minNight: 3, burnMult: 1 / 1.4, tipMult: 1.25 },
  coldSnap: { id: 'coldSnap', icon: 'event_cold', minNight: 4, chill: 1.2 },
  campfireNight: { id: 'campfireNight', icon: 'event_campfire', minNight: 6, groupsMult: 1.3, spawnMult: 0.85, sunnyBonus: 0.15, goalMult: 1.2 },
  hikers: { id: 'hikers', icon: 'event_hikers', minNight: 8, waves: true, tipMult: 1.15 },
  scouts: { id: 'scouts', icon: 'event_scouts', minNight: 9, bigGroups: 2.4, goalMult: 1.12 },
};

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
  /** How long Rabbit stands still after each task, and after feeding the campfire: a log to pick up and toss. */
  actionPause: 0.2,
  feedPause: 0.5,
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
  /** How fast patience drains at a table a burning campfire warms, and everywhere once it's out. */
  warmDrain: 0.7,
  coldDrain: 1.2,
  /** The campfire is low once less than this much of it is left. */
  lowFire: 1 / 3,
  /** Hearts a table has left when it reaches for the warm sarongs. */
  wrapAt: 1,
  /**
   * Hearts a group has left when it pays happy enough for a photo, the seconds between two photos,
   * and the seconds before anyone has seen one, in which the group walks over and poses for it.
   */
  photoHearts: 4,
  photoGap: 30,
  photoSeen: 10,
  /** The same for a snack to take home. */
  snackHearts: 3,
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
