import type { Place } from '.';
import { FOREST_LAYOUT } from './forestLayout';
import { town } from './town';

/**
 * The Pine Forest: a clearing on a ridge above the town. Its nights, menu and guests are Town
 * Park's, and the stall can build only the perks both places share.
 */

export const forest: Place = {
  id: 'forest',
  layout: FOREST_LAYOUT,
  nights: town.nights,
  // One warm table for four and one for two to start with. The first two built are on the line's side.
  firstTables: [0, 1],
  tableOrder: [4, 5, 3, 2],
  perks: ['table', 'sandals', 'tray', 'burner'],
  decor: [],
  events: ['clear', 'moon', 'critic', 'celebrity'],
  guests: town.guests,
  outfits: town.outfits,
};
