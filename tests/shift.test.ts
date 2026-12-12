import { describe, expect, it } from 'vitest';
import { BASE_STATS, CLASSIC_NIGHTS, EVENTS_FROM, NIGHTS, TUNING, UPGRADES, nightDef, starThresholds, starsFor, type NightDef, type RunStats } from '../src/sim/content';
import { ShiftSim, FIXED_DT, type ShiftConfig } from '../src/sim/shift';
import { Bot } from '../src/sim/bot';
import { Run } from '../src/sim/run';
import { route, nodeAt, tableSpot, KITCHEN_SPOT } from '../src/sim/layout';

/** A night's shift as a run would set it up, before perks and events. Defaults to night 1. */
function config(overrides: Partial<ShiftConfig> = {}, n: NightDef = NIGHTS[1]): ShiftConfig {
  return {
    seed: 42,
    groups: n.groups,
    spawn: n.spawn,
    goal: n.goal,
    stars: starThresholds(n),
    tables: n.tables,
    menu: n.menu,
    moods: n.moods,
    sizes: n.sizes,
    traits: {},
    stats: { ...BASE_STATS },
    critic: false,
    celebrity: false,
    waves: false,
    maxGroups: n.maxGroups,
    ...overrides,
  };
}

function runFor(sim: ShiftSim, seconds: number, bot?: Bot) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps && !sim.finished; i++) {
    bot?.update(FIXED_DT);
    sim.step(FIXED_DT);
  }
}

function firstGroup(sim: ShiftSim) {
  runFor(sim, TUNING.firstSpawn + 0.1);
  const id = sim.queue[0];
  return sim.groups.get(id)!;
}

const plainPairs = { moods: { sunny: 0, plain: 1, grumpy: 0 }, sizes: [0, 1, 0, 0] as [number, number, number, number] };

describe('walkway routing', () => {
  it('finds a path from the cart to every table', () => {
    for (let t = 0; t < 6; t++) {
      expect(route(nodeAt(KITCHEN_SPOT), nodeAt(tableSpot(t))).length).toBeGreaterThan(0);
    }
  });
});

describe('a full service loop', () => {
  it('seats, takes the order, cooks, serves, gets paid and buses the table', () => {
    const sim = new ShiftSim(config(plainPairs));
    const g = firstGroup(sim);
    expect(sim.seat(g.id, 0)).toBe(true);
    expect(g.state).toBe('seating');

    runFor(sim, TUNING.seatingTime + TUNING.browse[1] + 0.1);
    expect(g.state).toBe('ordering');

    sim.enqueue({ kind: 'table', tableId: 0 });
    runFor(sim, 4);
    expect(g.state).toBe('waitingFood');
    expect(sim.hero.tickets).toHaveLength(1);

    sim.enqueue({ kind: 'kitchen' });
    runFor(sim, 3);
    expect(sim.hero.tickets).toHaveLength(0);

    runFor(sim, 6);
    expect(sim.ready).toHaveLength(1);
    sim.enqueue({ kind: 'kitchen' });
    sim.enqueue({ kind: 'table', tableId: 0 });
    runFor(sim, 6);
    expect(g.state).toBe('eating');

    runFor(sim, TUNING.eat[1] + 0.1);
    expect(g.state).toBe('paying');
    sim.enqueue({ kind: 'table', tableId: 0 });
    runFor(sim, 4);
    expect(sim.coins).toBeGreaterThan(0);
    expect(sim.servedGroups).toBe(1);
    const e = sim.earned;
    expect(e.food + e.tips + e.streak + e.cheer).toBe(sim.coins);
    // A hand was free, so the dishes came along.
    expect(sim.tables[0].dirty).toBe(false);
    expect(sim.hero.hands.some((h) => h.kind === 'dirty')).toBe(true);

    sim.enqueue({ kind: 'tub' });
    runFor(sim, 5);
    expect(sim.hero.hands).toHaveLength(0);
  });

  it('refuses to seat a group at a table that is too small', () => {
    const sim = new ShiftSim(config({ sizes: [0, 0, 1, 0] }));
    const g = firstGroup(sim);
    expect(g.size).toBe(3);
    expect(sim.canSeat(g.id, 0)).toBe(false);
    expect(sim.canSeat(g.id, 1)).toBe(true);
  });

  it('can cancel a queued task but not the one in progress', () => {
    const sim = new ShiftSim(config());
    const a = sim.enqueue({ kind: 'tub' })!;
    const b = sim.enqueue({ kind: 'table', tableId: 3 })!;
    runFor(sim, 0.05);
    expect(sim.hero.task?.id).toBe(a);
    expect(sim.cancelTask(a)).toBe(false);
    expect(sim.cancelTask(b)).toBe(true);
    expect(sim.pendingTasks().map((t) => t.id)).toEqual([a]);
  });
});

describe('service streak', () => {
  it('counts prompt service and resets when a guest is kept waiting', () => {
    const sim = new ShiftSim(config(plainPairs));
    const g = firstGroup(sim);
    sim.seat(g.id, 0);
    runFor(sim, TUNING.seatingTime + TUNING.browse[1] + 0.1);
    expect(g.state).toBe('ordering');
    expect(sim.promptLeft(g)).toBeGreaterThan(0);
    sim.enqueue({ kind: 'table', tableId: 0 });
    runFor(sim, 4);
    expect(sim.streak).toBe(1);
    expect(sim.streakMult).toBeCloseTo(1 + TUNING.streakStep);

    // Drop the ticket, then leave the plate on the pass far too long.
    sim.enqueue({ kind: 'kitchen' });
    runFor(sim, 3 + 6 + sim.stats.promptWindow + 1);
    expect(sim.ready).toHaveLength(1);
    expect(sim.promptLeft(g)).toBe(0);
    sim.enqueue({ kind: 'kitchen' });
    sim.enqueue({ kind: 'table', tableId: 0 });
    runFor(sim, 6);
    expect(g.state).toBe('eating');
    expect(sim.streak).toBe(0);
    expect(sim.bestStreak).toBe(1);
  });
});

describe('mood contagion', () => {
  function seatedPair(neighborMood: 'sunny' | 'grumpy') {
    const sim = new ShiftSim(config({ spawn: [0.2, 0.2], sizes: [1, 0, 0, 0], moods: { sunny: 0, plain: 1, grumpy: 0 } }));
    runFor(sim, TUNING.firstSpawn + 1);
    const [a, b] = sim.queue.map((id) => sim.groups.get(id)!);
    b.mood = neighborMood;
    sim.seat(a.id, 0);
    sim.seat(b.id, 1); // table 1 is next to table 0
    return { sim, a, b };
  }

  it('grumpy neighbors make a table lose patience faster', () => {
    const { sim, a } = seatedPair('grumpy');
    runFor(sim, TUNING.seatingTime + TUNING.browse[1] + 0.2);
    expect(a.state).toBe('ordering');
    expect(a.influence).toBeGreaterThan(0);
  });

  it('sunny neighbors soothe, and eventually cheer up a grumpy table', () => {
    const { sim, a, b } = seatedPair('sunny');
    a.mood = 'grumpy';
    runFor(sim, TUNING.cheerTime + 0.5);
    expect(a.mood).toBe('plain');
    expect(sim.cheeredGroups).toBe(1);
    expect(sim.earned.cheer).toBe(TUNING.cheerBonus);
    expect(b.mood).toBe('sunny');
  });

  it('a celebrity cheers twice as fast as a sunny guest', () => {
    const { sim, a, b } = seatedPair('sunny');
    a.mood = 'grumpy';
    b.trait = 'star';
    runFor(sim, TUNING.cheerTime / TUNING.starAura + 0.3);
    expect(a.mood).toBe('plain');
  });

  it('a group that storms off upsets its neighbors', () => {
    const { sim, a, b } = seatedPair('grumpy');
    runFor(sim, TUNING.seatingTime + TUNING.browse[1] + 0.2);
    const before = b.patience;
    a.patience = 0.001;
    runFor(sim, 0.1);
    expect(sim.lostGroups).toBe(1);
    expect(b.patience).toBeLessThan(before);
  });
});

describe('guest traits', () => {
  it('rushed guests lose patience faster than regulars', () => {
    const sim = new ShiftSim(config({ spawn: [0.2, 0.2], sizes: [1, 0, 0, 0], moods: { sunny: 0, plain: 1, grumpy: 0 } }));
    runFor(sim, TUNING.firstSpawn + 0.5);
    const [a, b] = sim.queue.map((id) => sim.groups.get(id)!);
    b.trait = 'rushed';
    sim.queue = [a.id, b.id];
    const pa = a.patience;
    const pb = b.patience;
    runFor(sim, 3);
    expect(pb - b.patience).toBeGreaterThan(pa - a.patience);
  });

  it('a star sighting brings exactly one celebrity, and the critic event brings the owl', () => {
    const sim = new ShiftSim(config({ celebrity: true, critic: true, traits: { star: 0.5 }, spawn: [0.5, 0.5] }));
    const seen: string[] = [];
    for (let i = 0; i < 6000 && sim.spawnsLeft > 0; i++) {
      sim.step();
      // Keep the line moving so spawns don't stall.
      for (const id of sim.queue) seen.push(`${id}:${sim.groups.get(id)!.trait}`);
      sim.queue = [];
    }
    const traits = new Map(seen.map((s) => s.split(':') as [string, string]));
    const values = [...traits.values()];
    expect(values.filter((t) => t === 'star')).toHaveLength(1);
    expect(values.filter((t) => t === 'critic')).toHaveLength(1);
  });
});

describe('stars and runs', () => {
  it('awards up to three stars, scaled with the night goal', () => {
    for (const n of [...NIGHTS, nightDef(6)]) {
      const [one, two, three] = starThresholds(n);
      expect(one).toBe(n.goal);
      expect(two).toBeGreaterThan(one);
      expect(three).toBeGreaterThan(two);
      expect(starsFor(one - 1, [one, two, three])).toBe(0);
      expect(starsFor(two, [one, two, three])).toBe(2);
      expect(starsFor(three + 50, [one, two, three])).toBe(3);
    }
    const [g, s2] = starThresholds(NIGHTS[2], 1.3);
    expect(g).toBe(Math.round((NIGHTS[2].goal * 1.3) / 5) * 5);
    expect(s2).toBeGreaterThan(g);
  });

  it('derives the same night from the same seed', () => {
    const a = new Run({ seed: 123 });
    const b = new Run({ seed: 123 });
    a.ensureModifier();
    b.ensureModifier();
    expect(a.shiftConfig()).toEqual(b.shiftConfig());
  });

  it('keeps the first nights calm, then rolls events that never repeat back to back', () => {
    const run = new Run({ seed: 5, mode: 'endless' });
    let last = run.ensureModifier().id;
    for (let n = 1; n < 30; n++) {
      run.advance();
      const m = run.ensureModifier();
      expect(run.ensureModifier().id).toBe(m.id);
      if (run.night < EVENTS_FROM) expect(m.id).toBe('clear');
      else expect(m.id).not.toBe(last);
      expect(m.minNight).toBeLessThanOrEqual(run.night);
      last = m.id;
    }
  });

  it('starts a classic run with the tutorial until it has been played', () => {
    const first = new Run({ tutorial: true });
    expect(first.night).toBe(0);
    expect(first.isTutorial).toBe(true);
    expect(first.shiftConfig().maxGroups).toBe(1);
    expect(new Run().night).toBe(1);
    expect(new Run({ mode: 'endless', tutorial: true }).night).toBe(1);
    // The tutorial's coins don't count toward the run's totals.
    first.record({ coins: 40, goal: 20, passed: true, stars: 2, served: 3, lost: 0, cheered: 0, guests: 5, bestStreak: 3, earned: { food: 30, tips: 10, streak: 0, cheer: 0 } });
    expect(first.totalCoins).toBe(0);
    expect(first.nightsCleared).toBe(0);
  });

  it('climbs slowly: every night asks a little more than the one before', () => {
    for (let n = 2; n <= CLASSIC_NIGHTS; n++) {
      expect(NIGHTS[n].goal).toBeGreaterThan(NIGHTS[n - 1].goal);
      expect(NIGHTS[n].groups).toBeGreaterThanOrEqual(NIGHTS[n - 1].groups);
      expect(NIGHTS[n].spawn[1]).toBeLessThanOrEqual(NIGHTS[n - 1].spawn[1]);
    }
  });

  it('relaxed difficulty lowers the goal and slows patience', () => {
    const normal = new Run({ seed: 9 });
    const relaxed = new Run({ seed: 9, difficulty: 'relaxed' });
    normal.ensureModifier();
    relaxed.ensureModifier();
    expect(relaxed.goal()).toBeLessThan(normal.goal());
    expect(relaxed.shiftConfig().stats.drainMult).toBeLessThan(normal.shiftConfig().stats.drainMult);
  });

  it('endless nights keep getting harder', () => {
    expect(nightDef(5).goal).toBeGreaterThan(NIGHTS[4].goal);
    expect(nightDef(8).groups).toBeGreaterThan(nightDef(6).groups);
    const run = new Run({ mode: 'endless' });
    for (let i = 0; i < 7; i++) run.advance();
    expect(run.night).toBe(8);
    expect(run.isLastNight).toBe(false);
  });

  it('offers perks that respect their max stacks', () => {
    const run = new Run({ seed: 7 });
    for (let i = 0; i < 30; i++) {
      const offer = run.offerPerks();
      if (!offer.length) break;
      run.takePerk(offer[0]);
    }
    expect(run.stacksOf('tea')).toBeLessThanOrEqual(1);
    expect(run.stacksOf('tray')).toBeLessThanOrEqual(2);
  });

  it('saves and resumes a run exactly', () => {
    const run = new Run({ seed: 77, difficulty: 'relaxed' });
    run.ensureModifier();
    run.record({ coins: 200, goal: 150, passed: true, stars: 2, served: 9, lost: 0, cheered: 1, guests: 18, bestStreak: 6, earned: { food: 120, tips: 60, streak: 15, cheer: 5 } });
    run.takePerk(run.offerPerks()[0]);
    run.advance();
    run.ensureModifier();
    const copy = Run.fromSave(JSON.parse(JSON.stringify(run.toSave())))!;
    expect(copy.night).toBe(2);
    expect(copy.perks).toEqual(run.perks);
    expect(copy.stats).toEqual(run.stats);
    expect(copy.modifier.id).toBe(run.modifier.id);
    expect(copy.shiftConfig()).toEqual(run.shiftConfig());
    expect(copy.offerPerks().map((p) => p.id)).toEqual(run.offerPerks().map((p) => p.id));
  });
});

describe('balance (bot plays every night)', () => {
  // A rough stand-in for picking a sensible perk after each night: by night n, n - 1 perks.
  const PICKS = ['sandals', 'tray', 'radio', 'fan', 'burner', 'peanuts', 'sandals', 'tipjar', 'bell', 'tray', 'stools', 'fan', 'radio', 'tea'];
  const statsFor = (night: number): RunStats => {
    const s = { ...BASE_STATS };
    for (const id of PICKS.slice(0, Math.max(0, night - 1))) UPGRADES.find((u) => u.id === id)!.apply(s);
    s.drainMult *= nightDef(night).drain ?? 1;
    return s;
  };

  it('the tutorial and night one are cleared by a slow, mood-blind player every time', () => {
    for (const night of [0, 1]) {
      let wins = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const sim = new ShiftSim(config({ seed, stats: statsFor(night) }, NIGHTS[night]));
        runFor(sim, 900, new Bot(sim, 1.2, false));
        if (sim.result().passed) wins++;
      }
      expect(wins, `night ${night}`).toBe(20);
    }
  });

  it('prints a balance report', () => {
    const rows: string[] = [];
    const nights = [...NIGHTS.keys(), CLASSIC_NIGHTS + 1, CLASSIC_NIGHTS + 3, CLASSIC_NIGHTS + 5];
    for (const reaction of [0.45, 1.0]) for (const night of nights) {
      const n = nightDef(night);
      const coins: number[] = [];
      const stars = [0, 0, 0, 0];
      let wins = 0;
      let lost = 0;
      let length = 0;
      let streak = 0;
      const earned = { food: 0, tips: 0, streak: 0, cheer: 0 };
      for (let seed = 1; seed <= 30; seed++) {
        const sim = new ShiftSim(config({ seed: seed * 101 + night, stats: statsFor(night) }, n));
        runFor(sim, 900, new Bot(sim, reaction, true));
        const r = sim.result();
        coins.push(r.coins);
        stars[r.stars]++;
        if (r.passed) wins++;
        lost += r.lost;
        length += sim.t;
        streak += r.bestStreak;
        for (const k of Object.keys(earned) as (keyof typeof earned)[]) earned[k] += r.earned[k] / 30;
      }
      coins.sort((a, b) => a - b);
      const [, s2, s3] = starThresholds(n);
      rows.push(
        `bot ${reaction}s night ${night}: goal ${n.goal}/${s2}/${s3} | p20/50/80 ${coins[6]}/${coins[15]}/${coins[24]} (min ${coins[0]}, max ${coins[29]}) | win ${wins}/30 | stars 0-3: ${stars.join('/')} | lost ${(lost / 30).toFixed(1)} | best streak ${(streak / 30).toFixed(1)} | food/tips/streak/cheer ${earned.food.toFixed(0)}/${earned.tips.toFixed(0)}/${earned.streak.toFixed(0)}/${earned.cheer.toFixed(0)} | ${(length / 30).toFixed(0)}s`,
      );
    }
    console.log('\n' + rows.join('\n'));
    expect(rows).toHaveLength(nights.length * 2);
  }, 300000);
});
