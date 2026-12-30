import { UPGRADES, type DecorId, type PerkId } from '../sim/content';
import type { Place, PlaceId } from '../sim/places';
import { bareStall, fullStall, stallFrom, type StallBuild } from '../sim/stall';

/** Halfway through a run: four tables, some lights and comforts, and a plant. */
const MID: Record<PlaceId, { perks: PerkId[]; stars: number }> = {
  town: { perks: ['table', 'lights', 'burner', 'table', 'radio', 'tea', 'stools', 'tipjar'], stars: 7 },
};

/**
 * The stall to show. In development, `?stall=bare`, `mid` or `full` in the address shows that
 * stall instead of the run's, so each stage can be framed the same way for screenshots.
 */
export function shownStall(place: Place, build: StallBuild): StallBuild {
  if (!import.meta.env.DEV) return build;
  const pick = new URLSearchParams(location.search).get('stall');
  const mid = MID[place.id];
  return pick === 'bare' ? bareStall(place) : pick === 'mid' ? stallFrom(place, mid.perks, mid.stars) : pick === 'full' ? fullStall(place) : build;
}

/**
 * The perk to show off as new tonight. In development, `?reveal=` and a perk's id in the address
 * reveals that one instead, on whatever stall is shown; a dev stall without it reveals nothing.
 */
export function shownReveal(perk: PerkId | undefined): PerkId | undefined {
  if (!import.meta.env.DEV) return perk;
  const q = new URLSearchParams(location.search);
  const pick = q.get('reveal');
  if (pick && pick in UPGRADES) return pick as PerkId;
  return q.has('stall') ? undefined : perk;
}

/** The decor to show off as new tonight, the same way: `?reveal=` takes a piece of decor's id too. */
export function shownDecor(place: Place, decor: DecorId[]): DecorId[] {
  if (!import.meta.env.DEV) return decor;
  const q = new URLSearchParams(location.search);
  const pick = place.decor.find((d) => d.id === q.get('reveal'));
  if (pick) return [pick.id];
  return q.has('stall') || q.has('reveal') ? [] : decor;
}
