import { STAR_DECOR, UPGRADES, type DecorId, type PerkId } from '../sim/content';
import { BARE_STALL, FULL_STALL, MID_STALL, type StallBuild } from '../sim/stall';

/**
 * The stall to show. In development, `?stall=bare`, `mid` or `full` in the address shows that
 * stall instead of the run's, so each stage can be framed the same way for screenshots.
 */
export function shownStall(build: StallBuild): StallBuild {
  if (!import.meta.env.DEV) return build;
  const pick = new URLSearchParams(location.search).get('stall');
  return pick === 'bare' ? BARE_STALL : pick === 'mid' ? MID_STALL : pick === 'full' ? FULL_STALL : build;
}

/**
 * The perk to show off as new tonight. In development, `?reveal=` and a perk's id in the address
 * reveals that one instead, on whatever stall is shown; a dev stall without it reveals nothing.
 */
export function shownReveal(perk: PerkId | undefined): PerkId | undefined {
  if (!import.meta.env.DEV) return perk;
  const q = new URLSearchParams(location.search);
  const pick = UPGRADES.find((u) => u.id === q.get('reveal'));
  if (pick) return pick.id;
  return q.has('stall') ? undefined : perk;
}

/** The decor to show off as new tonight, the same way: `?reveal=` takes a piece of decor's id too. */
export function shownDecor(decor: DecorId[]): DecorId[] {
  if (!import.meta.env.DEV) return decor;
  const q = new URLSearchParams(location.search);
  const pick = STAR_DECOR.find((d) => d.id === q.get('reveal'));
  if (pick) return [pick.id];
  return q.has('stall') || q.has('reveal') ? [] : decor;
}
