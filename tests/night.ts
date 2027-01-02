import { BASE_STATS, starThresholds, type NightDef } from '../src/sim/content';
import type { Bot } from '../src/sim/bot';
import { PLACES, type Place } from '../src/sim/places';
import { FIXED_DT, type ShiftConfig, type ShiftSim } from '../src/sim/shift';

/**
 * A night's shift as a new run would set it up: no perks, no event, the two first tables. Town
 * Park's night 1 unless another is given.
 */
export function config(overrides: Partial<ShiftConfig> = {}, n: NightDef = PLACES.town.nights[1], place: Place = PLACES.town): ShiftConfig {
  return {
    place: place.id,
    seed: 42,
    groups: n.groups,
    spawn: n.spawn,
    goal: n.goal,
    stars: starThresholds(n),
    tables: [...place.firstTables],
    menu: n.menu,
    moods: n.moods,
    sizes: n.sizes,
    traits: {},
    stats: { ...BASE_STATS, ...place.stats },
    critic: false,
    celebrity: false,
    waves: false,
    maxGroups: n.maxGroups,
    burn: n.burn,
    ...overrides,
  };
}

/** Play `seconds` of a night, with `bot` at the counter if there is one. */
export function runFor(sim: ShiftSim, seconds: number, bot?: Bot) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps && !sim.finished; i++) {
    bot?.update(FIXED_DT);
    sim.step(FIXED_DT);
  }
}
