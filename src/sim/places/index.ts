import type { Animal, EventId, NightDef, OutfitId, PerkId, RunStats, StarDecor } from '../content';
import type { Layout } from '../layout';
import { forest } from './forest';
import { town } from './town';

export type PlaceId = 'town' | 'forest';

/**
 * Somewhere the stall can stand, and everything that belongs to it: the floor plan, the nights,
 * what the stall can build and who comes to eat. A run is played in one place.
 */
export interface Place {
  id: PlaceId;
  layout: Layout;
  /** Night 0 is the tutorial, then the `CLASSIC_NIGHTS` of a classic run. */
  nights: readonly NightDef[];
  /** The tables a run starts with, and the order New Table builds the rest in. */
  firstTables: readonly number[];
  tableOrder: readonly number[];
  /** What a stall can do here before any perks, where that isn't `BASE_STATS`. */
  stats?: Partial<RunStats>;
  /** The perks on offer between nights. */
  perks: readonly PerkId[];
  /** The decor a run's stars bring, the fewest stars first. */
  decor: readonly StarDecor[];
  /** The events a night can roll, the clear night first. */
  events: readonly EventId[];
  guests: readonly Animal[];
  /** What they wear. */
  outfits: readonly OutfitId[];
}

export const PLACES: Record<PlaceId, Place> = { town, forest };
