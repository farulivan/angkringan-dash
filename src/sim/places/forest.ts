import { CLASSIC_NIGHTS, type NightDef } from '../content';
import type { Place } from '.';
import { FOREST_LAYOUT } from './forestLayout';
import { town } from './town';

/**
 * The Pine Forest: a clearing on a ridge above the town, where it's cold enough that guests need
 * the campfire. Its nights, menu and guests are Town Park's, and the stall can build only the
 * perks both places share.
 */

/** Seconds the campfire takes to burn out on the first night and on the last. */
const BURN = { first: 50, last: 36 };

const NIGHTS: NightDef[] = town.nights.map((night, n) => ({
  ...night,
  burn: BURN.first + ((BURN.last - BURN.first) * Math.max(0, n - 1)) / (CLASSIC_NIGHTS - 1),
}));

export const forest: Place = {
  id: 'forest',
  layout: FOREST_LAYOUT,
  nights: NIGHTS,
  // One warm table for four and one for two to start with. The first two built are on the line's side.
  firstTables: [0, 1],
  tableOrder: [4, 5, 3, 2],
  perks: ['table', 'sandals', 'tray', 'burner'],
  decor: [],
  events: ['clear', 'moon', 'critic', 'celebrity'],
  guests: town.guests,
  outfits: town.outfits,
};
