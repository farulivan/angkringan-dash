import { Bot, pickPerk } from '../sim/bot';
import { BASE_STATS, MODIFIERS, UPGRADES, type DecorId, type Difficulty, type EventId, type PerkId } from '../sim/content';
import type { Place, PlaceId } from '../sim/places';
import { Run, type RunMode } from '../sim/run';
import { FIXED_DT, ShiftSim } from '../sim/shift';
import { bareStall, fullStall, stallFrom, type StallBuild } from '../sim/stall';

/** Halfway through a run: four tables and some comforts, and in Town Park some lights and a plant. */
const MID: Record<PlaceId, { perks: PerkId[]; stars: number }> = {
  town: { perks: ['table', 'lights', 'burner', 'table', 'radio', 'tea', 'stools', 'tipjar'], stars: 7 },
  forest: { perks: ['table', 'firewood', 'burner', 'table', 'sarong', 'snack', 'ginger', 'photo'], stars: 7 },
};

/**
 * Where a new run starts: Town Park, or the Pine Forest with `?place=forest` in the address. That
 * works on the live site too, so the forest can be tested there before the game leads to it.
 */
export function startPlace(): PlaceId {
  return new URLSearchParams(location.search).get('place') === 'forest' ? 'forest' : 'town';
}

/**
 * A new run. In development, `?night=8` in the address starts it at night 8: the balance bot plays
 * the nights before it and picks a perk after each, so the stall has grown the way a run's would.
 */
export function newRun(opts: { mode: RunMode; difficulty: Difficulty; tutorial: boolean }): Run {
  const place = startPlace();
  // The tutorial is Town Park's first night.
  const tutorial = opts.tutorial && place === 'town';
  if (!import.meta.env.DEV) return new Run({ ...opts, place, tutorial });
  const from = Number(new URLSearchParams(location.search).get('night')) || 0;
  const run = new Run({ ...opts, place, tutorial: tutorial && !from });
  while (run.night < from && !run.isLastNight) {
    run.ensureModifier();
    const sim = new ShiftSim(run.shiftConfig());
    const bot = new Bot(sim, 1);
    while (!sim.finished) {
      bot.update(FIXED_DT);
      sim.step(FIXED_DT);
    }
    run.record(sim.result());
    const perk = pickPerk(run, run.offerPerks(), 'balanced');
    if (perk) run.takePerk(perk);
    run.advance();
  }
  return run;
}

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
 * In development, a night on a stall from the address plays by that stall's tables and perks, so
 * each of them can be tried without a run behind it.
 */
export function playShown(run: Run, build: StallBuild) {
  if (!import.meta.env.DEV || !new URLSearchParams(location.search).has('stall')) return;
  run.stats = { ...BASE_STATS, ...run.place.stats };
  for (const [id, level] of Object.entries(build.perks)) for (let i = 0; i < level; i++) UPGRADES[id as PerkId].apply(run.stats);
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

/** Roll tonight's event. In development, `?event=moon` in the address plays that one instead, on any night. */
export function rollEvent(run: Run) {
  run.ensureModifier();
  if (!import.meta.env.DEV) return;
  const pick = new URLSearchParams(location.search).get('event');
  if (pick && pick in MODIFIERS) run.modifier = MODIFIERS[pick as EventId];
}

/** The decor to show off as new tonight, the same way: `?reveal=` takes a piece of decor's id too. */
export function shownDecor(place: Place, decor: DecorId[]): DecorId[] {
  if (!import.meta.env.DEV) return decor;
  const q = new URLSearchParams(location.search);
  const pick = place.decor.find((d) => d.id === q.get('reveal'));
  if (pick) return [pick.id];
  return q.has('stall') || q.has('reveal') ? [] : decor;
}
