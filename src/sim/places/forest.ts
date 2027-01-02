import { CLASSIC_NIGHTS, type DishId, type NightDef } from '../content';
import type { Place } from '.';
import { FOREST_LAYOUT } from './forestLayout';
import { town } from './town';

/**
 * The Pine Forest: a clearing on a ridge above the town, where it's cold enough that guests need
 * the campfire. They dress for a hike and order what's eaten up in the hills. The nights are as
 * busy as Town Park's, and the stall grows with perks about the fire and the cold beside the four
 * both places share.
 */

/** The menu, in the order the nights open it. */
const MENU: DishId[] = ['jadahTempe', 'nasiKucing', 'jagungBakar', 'mendoan', 'ubiBakar', 'miOngklok', 'wedangRonde', 'wedangUwuh'];

/** Seconds the campfire takes to burn out on the first night and on the last. */
const BURN = { first: 50, last: 36 };

const NIGHTS: NightDef[] = town.nights.map((night, n) => ({
  ...night,
  menu: MENU.slice(0, night.menu.length),
  burn: BURN.first + ((BURN.last - BURN.first) * Math.max(0, n - 1)) / (CLASSIC_NIGHTS - 1),
}));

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
