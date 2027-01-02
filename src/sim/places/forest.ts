import type { DishId, NightDef } from '../content';
import type { Place } from '.';
import { FOREST_LAYOUT } from './forestLayout';
import { town } from './town';

/**
 * The Pine Forest: a clearing on a ridge above the town, where it's cold enough that guests need
 * the campfire. They dress for a hike and order what's eaten up in the hills. The stall grows with
 * perks about the fire and the cold beside the four both places share.
 */

/** The menu, in the order the nights open it. */
const MENU: DishId[] = ['jadahTempe', 'nasiKucing', 'jagungBakar', 'mendoan', 'ubiBakar', 'miOngklok', 'wedangRonde', 'wedangUwuh'];
const menu = (n: number) => MENU.slice(0, n);

/**
 * These are for a player who has cleared Town Park, so the first ones already bring a grumpy
 * guest, guests with a personality and a third and fourth dish, and the whole menu is open by
 * night 11. Night 1 is also colder: patience falls faster than on Town Park's by as much as a
 * burning campfire slows it, so the tables beside the fire are as easygoing as the town's and the
 * others aren't. The fire burns down a second sooner each night. Goals and stars are read from the
 * balance report the way Town Park's are, a step higher: the last night should let the 2-second
 * bot clear about two runs in three. Without ever feeding the fire, that bot should clear the first
 * nights with fewer stars, night 10 about every other time, and the last one hardly ever.
 */
const NIGHTS: NightDef[] = [
  { ...town.nights[0], menu: menu(1), burn: 50 },
  { groups: 8, spawn: [12, 15.2], goal: 85, stars: [125, 150], menu: menu(2), moods: { sunny: 0.2, plain: 0.7, grumpy: 0.1 }, sizes: [0.42, 0.45, 0.13, 0], traits: {}, drain: 0.85, burn: 50 },
  { groups: 9, spawn: [11.3, 14.4], goal: 120, stars: [160, 190], menu: menu(3), moods: { sunny: 0.25, plain: 0.62, grumpy: 0.13 }, sizes: [0.38, 0.45, 0.15, 0.02], traits: { chatty: 0.08 }, drain: 0.87, burn: 49 },
  { groups: 10, spawn: [10.7, 13.6], goal: 160, stars: [215, 265], menu: menu(4), moods: { sunny: 0.25, plain: 0.59, grumpy: 0.16 }, sizes: [0.34, 0.45, 0.15, 0.06], traits: { chatty: 0.1, rushed: 0.06 }, drain: 0.89, burn: 48 },
  { groups: 11, spawn: [10.1, 12.8], goal: 200, stars: [255, 300], menu: menu(4), moods: { sunny: 0.25, plain: 0.56, grumpy: 0.19 }, sizes: [0.3, 0.45, 0.16, 0.09], traits: { chatty: 0.1, rushed: 0.08 }, drain: 0.91, burn: 47 },
  { groups: 12, spawn: [9.5, 12.1], goal: 245, stars: [315, 370], menu: menu(5), moods: { sunny: 0.25, plain: 0.54, grumpy: 0.21 }, sizes: [0.28, 0.45, 0.17, 0.1], traits: { chatty: 0.1, rushed: 0.1, star: 0.03 }, drain: 0.94, burn: 46 },
  { groups: 13, spawn: [9, 11.4], goal: 290, stars: [365, 415], menu: menu(5), moods: { sunny: 0.25, plain: 0.51, grumpy: 0.24 }, sizes: [0.26, 0.45, 0.17, 0.12], traits: { chatty: 0.1, rushed: 0.11, star: 0.03 }, drain: 0.96, burn: 45 },
  { groups: 14, spawn: [8.5, 10.8], goal: 340, stars: [415, 475], menu: menu(6), moods: { sunny: 0.25, plain: 0.49, grumpy: 0.26 }, sizes: [0.25, 0.44, 0.18, 0.13], traits: { chatty: 0.1, rushed: 0.12, star: 0.04 }, drain: 0.98, burn: 44 },
  { groups: 15, spawn: [8, 10.2], goal: 390, stars: [470, 535], menu: menu(6), moods: { sunny: 0.25, plain: 0.46, grumpy: 0.29 }, sizes: [0.23, 0.43, 0.19, 0.15], traits: { chatty: 0.12, rushed: 0.13, star: 0.04 }, drain: 1, burn: 43 },
  { groups: 16, spawn: [7.5, 9.6], goal: 440, stars: [525, 600], menu: menu(7), moods: { sunny: 0.25, plain: 0.43, grumpy: 0.32 }, sizes: [0.22, 0.41, 0.2, 0.17], traits: { chatty: 0.12, rushed: 0.14, star: 0.04 }, drain: 1.02, burn: 42 },
  { groups: 17, spawn: [7.1, 9], goal: 490, stars: [580, 670], menu: menu(7), moods: { sunny: 0.24, plain: 0.41, grumpy: 0.35 }, sizes: [0.2, 0.4, 0.21, 0.19], traits: { chatty: 0.12, rushed: 0.15, star: 0.05 }, drain: 1.04, burn: 41 },
  { groups: 18, spawn: [6.7, 8.5], goal: 545, stars: [640, 750], menu: menu(8), moods: { sunny: 0.24, plain: 0.39, grumpy: 0.37 }, sizes: [0.19, 0.38, 0.22, 0.21], traits: { chatty: 0.12, rushed: 0.16, star: 0.05 }, drain: 1.06, burn: 40 },
  { groups: 19, spawn: [6.3, 8], goal: 595, stars: [675, 800], menu: menu(8), moods: { sunny: 0.24, plain: 0.37, grumpy: 0.39 }, sizes: [0.18, 0.37, 0.23, 0.22], traits: { chatty: 0.12, rushed: 0.17, star: 0.05 }, drain: 1.08, burn: 39 },
  { groups: 20, spawn: [5.9, 7.5], goal: 645, stars: [725, 870], menu: menu(8), moods: { sunny: 0.23, plain: 0.36, grumpy: 0.41 }, sizes: [0.18, 0.36, 0.23, 0.23], traits: { chatty: 0.12, rushed: 0.18, star: 0.05 }, drain: 1.11, burn: 38 },
  { groups: 21, spawn: [5.6, 7.1], goal: 700, stars: [775, 930], menu: menu(8), moods: { sunny: 0.23, plain: 0.35, grumpy: 0.42 }, sizes: [0.18, 0.35, 0.24, 0.23], traits: { chatty: 0.12, rushed: 0.18, star: 0.05 }, drain: 1.13, burn: 37 },
  { groups: 22, spawn: [5.3, 6.7], goal: 745, stars: [830, 1020], menu: menu(8), moods: { sunny: 0.23, plain: 0.35, grumpy: 0.42 }, sizes: [0.18, 0.34, 0.24, 0.24], traits: { chatty: 0.12, rushed: 0.19, star: 0.05 }, drain: 1.15, burn: 36 },
];

export const forest: Place = {
  id: 'forest',
  layout: FOREST_LAYOUT,
  nights: NIGHTS,
  // One warm table for four and one for two to start with. The first two built are on the line's side.
  firstTables: [0, 1],
  tableOrder: [4, 5, 3, 2],
  // Only one grill made it up the hill, so Panda cooks a dish at a time until there's another.
  stats: { burners: 1 },
  perks: ['table', 'sandals', 'tray', 'burner', 'firewood', 'hearth', 'sarong', 'ginger', 'photo', 'snack', 'basket', 'kentongan', 'lanterns', 'songs'],
  decor: [
    { id: 'mushrooms', stars: 4 },
    { id: 'signpost', stars: 8 },
    { id: 'hydrangeas', stars: 12 },
    { id: 'chimes', stars: 17 },
    { id: 'jeep', stars: 22 },
    { id: 'tentLights', stars: 27 },
    { id: 'fireflies', stars: 32 },
  ],
  events: ['clear', 'moon', 'mist', 'coldSnap', 'campfireNight', 'celebrity', 'hikers', 'scouts', 'critic'],
  // The animals of the ridge first, then the ones who walked up from the town.
  guests: [
    'boar', 'deer', 'eagle', 'flyingFox', 'langur', 'leopard', 'loris', 'luwak', 'pangolin', 'peafowl', 'porcupine', 'squirrel',
    'cat', 'cow', 'duck', 'frog', 'goat', 'monkey', 'owl', 'sheep',
  ],
  outfits: ['puffer', 'downJacket', 'gilet', 'windbreaker', 'anorak', 'fleece', 'halfZip', 'flannel', 'flannelBlue', 'jumper'],
};
