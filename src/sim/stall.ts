import { BASE_TABLES, STAR_DECOR, TABLE_ORDER, UPGRADES, type DecorId, type PerkId } from './content';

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

const noPerks = (): Record<PerkId, number> => Object.fromEntries(UPGRADES.map((u) => [u.id, 0])) as Record<PerkId, number>;

/** The build for a list of picked perks and a star total. */
export function stallFrom(picked: readonly string[], stars: number): StallBuild {
  const perks = noPerks();
  for (const id of picked) if (id in perks) perks[id as PerkId] = Math.min(perks[id as PerkId] + 1, UPGRADES.find((u) => u.id === id)!.max);
  return {
    tables: [...BASE_TABLES, ...TABLE_ORDER.slice(0, perks.table)],
    perks,
    decor: STAR_DECOR.filter((d) => stars >= d.stars).map((d) => d.id),
  };
}

/** The decor that comes between two star totals: past `from`, up to `to`. */
export function decorBetween(from: number, to: number): DecorId[] {
  return STAR_DECOR.filter((d) => d.stars > from && d.stars <= to).map((d) => d.id);
}

/** The next piece of decor past a star total, and the total it comes at; null once all have come. */
export function nextDecor(stars: number): { id: DecorId; stars: number } | null {
  return STAR_DECOR.find((d) => d.stars > stars) ?? null;
}

/** Night 1 of every run: the cart, two tables and one bare bulb. */
export const BARE_STALL: StallBuild = stallFrom([], 0);

/** Every perk as far as it goes and every piece of decor: the stall a run can end with. */
export const FULL_STALL: StallBuild = stallFrom(
  UPGRADES.flatMap((u) => Array<string>(u.max).fill(u.id)),
  Infinity,
);

/** Halfway through a run: four tables, one string of lights, a few comforts and two plants. */
export const MID_STALL: StallBuild = stallFrom(['table', 'lights', 'burner', 'table', 'radio', 'tea', 'stools', 'tipjar'], 7);
