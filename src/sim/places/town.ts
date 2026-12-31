import type { DishId, NightDef, StarDecor } from '../content';
import type { Place } from '.';
import { TOWN_LAYOUT } from './townLayout';

/** Town Park: an empty lot among the kampung's shops, where the stall starts out. */

/** The menu, from the first night's sate to the twelfth night's kopi joss. */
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
const NIGHTS: NightDef[] = [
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

/**
 * Decor nobody picks: each piece comes when the run's total stars reach `stars` (the tutorial
 * doesn't count), so good nights dress the stall up sooner. The night report names what the
 * night's stars brought, or how many more the next piece takes, and the piece shows itself on
 * the night after. The balance report prints the night a run reaches each one.
 */
const DECOR: StarDecor[] = [
  { id: 'snakePlant', stars: 4 },
  { id: 'banana', stars: 8 },
  { id: 'flowers', stars: 12 },
  { id: 'birdcage', stars: 17 },
  { id: 'becak', stars: 22 },
  { id: 'shopLights', stars: 27 },
  { id: 'flags', stars: 32 },
];

export const town: Place = {
  id: 'town',
  layout: TOWN_LAYOUT,
  nights: NIGHTS,
  // A small table and a big one to start with, then big, small, small, big.
  firstTables: [0, 1],
  tableOrder: [3, 4, 2, 5],
  perks: ['table', 'sandals', 'tray', 'burner', 'fan', 'radio', 'tipjar', 'tea', 'busker', 'stools', 'peanuts', 'bell', 'cat', 'lights'],
  decor: DECOR,
  events: ['clear', 'drizzle', 'newYear', 'critic', 'dampCharcoal', 'moon', 'rush', 'tour', 'celebrity'],
  guests: [
    'bear', 'buffalo', 'cat', 'chick', 'chicken', 'cow', 'crocodile', 'duck', 'elephant', 'frog',
    'giraffe', 'goat', 'gorilla', 'hippo', 'horse', 'kancil', 'monkey', 'moose', 'narwhal', 'owl',
    'parrot', 'penguin', 'rhino', 'sheep', 'sloth', 'snake', 'walrus', 'whale', 'zebra',
  ],
  outfits: ['hoodie', 'stripes', 'overalls', 'sweater', 'scarf', 'dress', 'vest', 'jacket', 'tee', 'cardigan'],
};
