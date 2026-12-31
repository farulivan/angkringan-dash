import { UPGRADES, type DecorId, type PerkId, type StarDecor } from './content';
import type { Place } from './places';

/**
 * What the stall has built: its tables, how far each perk has gone, and the decor the run's stars
 * have earned. The 3D view builds the stall from this and nothing else, so a run's own stall, the
 * title's trophy and the dev views all come out of the same description.
 */
export interface StallBuild {
  tables: number[];
  perks: Record<PerkId, number>;
  decor: DecorId[];
}

/** The build for a list of picked perks and a star total. */
export function stallFrom(place: Place, picked: readonly string[], stars: number): StallBuild {
  const perks = Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, 0])) as Record<PerkId, number>;
  for (const id of picked as PerkId[]) if (id in perks) perks[id] = Math.min(perks[id] + 1, UPGRADES[id].max);
  return {
    tables: [...place.firstTables, ...place.tableOrder.slice(0, perks.table)],
    perks,
    decor: place.decor.filter((d) => stars >= d.stars).map((d) => d.id),
  };
}

/** The decor that comes between two star totals: past `from`, up to `to`. */
export function decorBetween(place: Place, from: number, to: number): DecorId[] {
  return place.decor.filter((d) => d.stars > from && d.stars <= to).map((d) => d.id);
}

/** The next piece of decor past a star total; null once all have come. */
export function nextDecor(place: Place, stars: number): StarDecor | null {
  return place.decor.find((d) => d.stars > stars) ?? null;
}

/** Night 1 of every run: the cart, the first tables and nothing else. */
export function bareStall(place: Place): StallBuild {
  return stallFrom(place, [], 0);
}

/** Every perk as far as it goes and every piece of decor: the stall a run can end with. */
export function fullStall(place: Place): StallBuild {
  return stallFrom(place, place.perks.flatMap((id) => Array<PerkId>(UPGRADES[id].max).fill(id)), Infinity);
}
