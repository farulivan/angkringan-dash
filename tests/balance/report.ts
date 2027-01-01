import { expect, it } from 'vitest';
import { Bot, pickPerk, type PerkPolicy } from '../../src/sim/bot';
import { CLASSIC_NIGHTS, nightDef, starThresholds } from '../../src/sim/content';
import type { Place } from '../../src/sim/places';
import { Run, type RunMode } from '../../src/sim/run';
import { ShiftSim, type ShiftResult, type SimEvent } from '../../src/sim/shift';
import { runFor } from '../night';

interface Played {
  result: ShiftResult;
  tables: number;
  stars: number;
  length: number;
  /** How many logs the campfire got, and how many times it went out. */
  fed: number;
  out: number;
}

interface Player {
  place: Place;
  /** Seconds the bot takes between two things it does. */
  reaction: number;
  /** Whether it looks after the campfire, in a place that has one. */
  feedsFire: boolean;
}

/** What a line of the report opens with: the place, and the bot. */
const nameOf = ({ place, reaction, feedsFire }: Player) => `${place.id} bot ${reaction}s${feedsFire ? '' : ' (fire never fed)'}`;

/**
 * A run from night 1, as a player would play it: tonight's event, the perks the run offers, one
 * picked by `policy` after each night. A failed night counts as failed and the run carries on,
 * as if the player had retried it. A classic run plays to its end, an endless one to `until`.
 */
function playRun({ place, reaction, feedsFire }: Player, seed: number, policy: PerkPolicy, mode: RunMode = 'classic', until = CLASSIC_NIGHTS): Played[] {
  const run = new Run({ place: place.id, seed, mode });
  const out: Played[] = [];
  for (;;) {
    run.ensureModifier();
    const sim = new ShiftSim(run.shiftConfig());
    runFor(sim, 900, new Bot(sim, reaction, true, feedsFire));
    run.record(sim.result());
    const events = sim.drainEvents();
    const count = (type: SimEvent['type']) => events.filter((e) => e.type === type).length;
    out.push({ result: sim.result(), tables: run.tables().length, stars: run.totalStars, length: sim.t, fed: count('fireFed'), out: count('fireOut') });
    if (run.isLastNight || run.night >= until) return out;
    const perk = pickPerk(run, run.offerPerks(), policy);
    if (perk) run.takePerk(perk);
    run.advance();
  }
}

const RUNS = 30;
const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function nightRow(player: Player, night: number, nights: Played[]): string {
  const { place } = player;
  const coins = nights.map((p) => p.result.coins);
  const stars = [0, 0, 0, 0];
  for (const p of nights) stars[p.result.stars]++;
  const def = nightDef(place.nights, night);
  const [, s2, s3] = starThresholds(def);
  return (
    `${nameOf(player)} night ${night}: goal ${def.goal}/${s2}/${s3} | p20/50/80 ${pct(coins, 0.2)}/${pct(coins, 0.5)}/${pct(coins, 0.8)}` +
    ` | win ${nights.filter((p) => p.result.passed).length}/${RUNS} | stars 0-3: ${stars.join('/')}` +
    ` | lost ${avg(nights.map((p) => p.result.lost)).toFixed(1)} | walked ${avg(nights.map((p) => p.result.walkedBy ?? 0)).toFixed(1)}` +
    ` | line ${avg(nights.map((p) => p.result.lineWait ?? 0)).toFixed(1)}s` +
    ` | tables ${avg(nights.map((p) => p.tables)).toFixed(1)} | ${avg(nights.map((p) => p.length)).toFixed(0)}s` +
    (place.layout.fire ? ` | fire fed ${avg(nights.map((p) => p.fed)).toFixed(1)}, out ${avg(nights.map((p) => p.out)).toFixed(1)}` : '')
  );
}

/** What each night pays a bot, how often it clears it, and when each piece of decor comes. */
function balance(player: Player): string[] {
  const { place } = player;
  const rows: string[] = [];
  for (const policy of ['balanced', 'tablesFirst', 'noTables'] as PerkPolicy[]) {
    const runs = Array.from({ length: RUNS }, (_, i) => playRun(player, i * 101 + 7, policy));
    if (policy !== 'balanced') {
      const wins = runs[0].map((_, n) => runs.filter((r) => r[n].result.passed).length);
      rows.push(`${nameOf(player)} ${policy}: wins by night ${wins.join(' ')} (of ${RUNS})`);
      continue;
    }
    for (let n = 0; n < CLASSIC_NIGHTS; n++) rows.push(nightRow(player, n + 1, runs.map((r) => r[n])));
    if (!place.decor.length) continue;
    // The night each piece of decor arrives, on average, for runs that reach it.
    const arrivals = place.decor.map((d) => {
      const at = runs.map((r) => r.findIndex((p) => p.stars >= d.stars)).filter((i) => i >= 0);
      return `${d.id} ${d.stars}★ ${at.length ? `night ${(avg(at) + 1).toFixed(1)}` : 'never'} (${at.length}/${RUNS})`;
    });
    rows.push(`${nameOf(player)} decor: ${arrivals.join(' | ')}`);
  }
  // Endless carries on from the last classic night's crowd.
  const endless = Array.from({ length: RUNS }, (_, i) => playRun(player, i * 101 + 7, 'balanced', 'endless', 20));
  for (const night of [16, 18, 20]) rows.push(nightRow(player, night, endless.map((r) => r[night - 1])));
  return rows;
}

/** The balance report for one place and one bot. Each bot has a test file of its own, so they play side by side. */
export function reportOn(place: Place, reaction: number, feedsFire = true) {
  it(`prints the ${place.id}'s balance report for the ${reaction} s bot${feedsFire ? '' : ' that never feeds the fire'}`, () => {
    const rows = balance({ place, reaction, feedsFire });
    console.log(`\n${rows.join('\n')}`);
    expect(rows.length).toBeGreaterThan(0);
  }, 600000);
}
