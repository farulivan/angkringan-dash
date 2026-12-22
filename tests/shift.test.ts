import { describe, expect, it } from 'vitest';
import { BASE_STATS, BASE_TABLES, CLASSIC_NIGHTS, EVENTS_FROM, NIGHTS, TABLE_ORDER, STAR_DECOR, TUNING, UPGRADES, nightDef, starThresholds, starsFor, type NightDef } from '../src/sim/content';
import { ShiftSim, FIXED_DT, LONG_LINE, lineBackedUp, type ShiftConfig, type ShiftResult } from '../src/sim/shift';
import { Bot, pickPerk, type PerkPolicy } from '../src/sim/bot';
import { Run, type RunMode, type RunSave } from '../src/sim/run';
import { route, nodeAt, tableSpot, KITCHEN_SPOT, TABLE_DEFS } from '../src/sim/layout';
import { BARE_STALL, FULL_STALL, decorBetween, nextDecor } from '../src/sim/stall';

/** A night's shift as a new run would set it up: no perks, no event, the two first tables. Defaults to night 1. */
function config(overrides: Partial<ShiftConfig> = {}, n: NightDef = NIGHTS[1]): ShiftConfig {
  return {
    seed: 42,
    groups: n.groups,
    spawn: n.spawn,
    goal: n.goal,
    stars: starThresholds(n),
    tables: BASE_TABLES,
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

describe('a full line', () => {
  it('turns a group back, and brings it back a heart short once it has been away and the line has room', () => {
    // A group a second and nobody seated, so the fifth finds four groups in line.
    const sim = new ShiftSim(config({ groups: 5, spawn: [1, 1], ...plainPairs }));
    runFor(sim, TUNING.firstSpawn + 4.5);
    expect(sim.queue).toHaveLength(4);
    expect(sim.walkedBy).toBe(1);
    expect(sim.awayCount).toBe(1);
    const turned = sim.drainEvents().find((e) => e.type === 'walkedBy');
    expect(turned).toBeDefined();

    // Room in the line doesn't bring it straight back: it's still walking off.
    sim.seat(sim.queue[0], 0);
    runFor(sim, 1);
    expect(sim.awayCount).toBe(1);

    for (let i = 0; i < TUNING.awayTime / FIXED_DT && sim.awayCount > 0; i++) sim.step(FIXED_DT);
    expect(sim.awayCount).toBe(0);
    const back = [...sim.groups.values()].find((g) => g.back);
    expect(back?.members).toEqual(turned?.type === 'walkedBy' ? turned.members : null);
    expect(back?.patience).toBeCloseTo(TUNING.backPatience, 1);
    expect(sim.queue).toContain(back?.id);
    expect(sim.walkedBy).toBe(1);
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

  it('always offers a new table while one is left to build, and builds them in order', () => {
    const run = new Run({ seed: 11 });
    expect(run.tables()).toEqual(BASE_TABLES);
    for (let i = 0; i < 6; i++) {
      const offer = run.offerPerks();
      expect(offer).toHaveLength(3);
      const table = offer.find((u) => u.id === 'table');
      expect(run.canTake('table')).toBe(run.stacksOf('table') < TABLE_ORDER.length);
      if (run.stacksOf('table') < TABLE_ORDER.length) {
        expect(table, `pick ${i}`).toBeDefined();
        run.takePerk(table!);
      } else {
        expect(table).toBeUndefined();
      }
    }
    expect(run.tables()).toEqual([...BASE_TABLES, ...TABLE_ORDER]);
    run.ensureModifier();
    expect(run.shiftConfig().tables).toEqual(run.tables());
  });

  it('calls the line backed up when a group turned back or the wait ran long', () => {
    // A night saved before the line was measured has neither count.
    const night: ShiftResult = { coins: 0, goal: 0, passed: true, stars: 0, served: 0, lost: 0, cheered: 0, guests: 0, bestStreak: 0, earned: { food: 0, tips: 0, streak: 0, cheer: 0 } };
    expect(lineBackedUp(night)).toBe(false);
    expect(lineBackedUp({ ...night, lineWait: LONG_LINE, walkedBy: 0 })).toBe(false);
    expect(lineBackedUp({ ...night, lineWait: LONG_LINE + 0.5, walkedBy: 0 })).toBe(true);
    expect(lineBackedUp({ ...night, lineWait: 2, walkedBy: 1 })).toBe(true);
  });

  it('string lights bring more sunny guests', () => {
    const run = new Run({ seed: 3 });
    run.ensureModifier();
    const before = run.shiftConfig().moods.sunny;
    run.takePerk(UPGRADES.find((u) => u.id === 'lights')!);
    expect(run.shiftConfig().moods.sunny).toBeCloseTo(before + 0.1);
  });

  it("describes the stall it has built: tables, perks, and decor from the night's stars", () => {
    const run = new Run({ seed: 21 });
    expect(run.stall()).toEqual(BARE_STALL);
    expect(BARE_STALL.tables).toEqual(BASE_TABLES);
    for (const id of ['table', 'lights', 'table', 'tea']) run.takePerk(UPGRADES.find((u) => u.id === id)!);
    const night = (stars: number): ShiftResult => ({ coins: 300, goal: 55, passed: true, stars, served: 9, lost: 0, cheered: 0, guests: 14, bestStreak: 4, earned: { food: 250, tips: 50, streak: 0, cheer: 0 } });
    run.record(night(3));
    expect(run.stall().decor).toEqual([]);
    run.advance();
    run.record(night(2));
    const built = run.stall();
    expect(built.tables).toEqual(run.tables());
    expect(built.perks.lights).toBe(1);
    expect(built.perks.tea).toBe(1);
    expect(built.perks.radio).toBe(0);
    // The first piece of decor takes four stars, so it comes with the second night.
    expect(built.decor).toEqual(['snakePlant']);
    expect(FULL_STALL.tables).toHaveLength(TABLE_DEFS.length);
    for (const u of UPGRADES) expect(FULL_STALL.perks[u.id], u.id).toBe(u.max);
    expect(FULL_STALL.decor).toEqual(STAR_DECOR.map((d) => d.id));
  });

  it('brings each piece of decor on the night its stars pass, and knows the next', () => {
    const night = (stars: number, passed = true): ShiftResult => ({ coins: 300, goal: 55, passed, stars, served: 9, lost: 0, cheered: 0, guests: 14, bestStreak: 4, earned: { food: 250, tips: 50, streak: 0, cheer: 0 } });
    const run = new Run({ seed: 21 });
    run.results = [null, night(3), night(2), night(0, false), night(3)];
    expect(run.totalStars).toBe(8);
    // Night 2 passes four stars and brings the snake plant; night 4 reaches eight and brings the banana.
    expect([0, 1, 2, 3, 4, 5].map((n) => run.decorFrom(n))).toEqual([[], [], ['snakePlant'], [], ['banana'], []]);
    // A lost night's stars don't count.
    run.results[3] = night(2, false);
    expect(run.decorFrom(4)).toEqual(['banana']);
    expect(decorBetween(2, 8)).toEqual(['snakePlant', 'banana']);
    expect(nextDecor(8)).toEqual({ id: 'flowers', stars: 12 });
    expect(nextDecor(31)?.id).toBe('flags');
    expect(nextDecor(STAR_DECOR.at(-1)!.stars)).toBeNull();
  });

  it('loads a version 2 save with the tables its night had', () => {
    const save = { v: 2, seed: 4, rng: 4, mode: 'classic', difficulty: 'normal', night: 5, perks: ['sandals', 'sandals', 'sandals', 'tea'], results: [], modifier: 'clear', modifierNight: 5, lastModifier: null } as RunSave;
    const run = Run.fromSave(save)!;
    expect(run.tables()).toEqual([0, 1, 3, 4, 2]);
    // Sandals go to two now, not three.
    expect(run.stacksOf('sandals')).toBe(2);
    expect(run.stacksOf('tea')).toBe(1);
    expect(run.toSave().v).toBe(3);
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
    expect(copy.tables()).toEqual(run.tables());
    expect(copy.modifier.id).toBe(run.modifier.id);
    expect(copy.shiftConfig()).toEqual(run.shiftConfig());
    expect(copy.offerPerks().map((p) => p.id)).toEqual(run.offerPerks().map((p) => p.id));
  });
});

describe('balance (bot plays whole runs)', () => {
  it('the tutorial and night one are cleared by a slow, mood-blind player every time', () => {
    for (const night of [0, 1]) {
      let wins = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const stats = { ...BASE_STATS, drainMult: nightDef(night).drain ?? 1 };
        const sim = new ShiftSim(config({ seed, stats }, NIGHTS[night]));
        runFor(sim, 900, new Bot(sim, 1.2, false));
        if (sim.result().passed) wins++;
      }
      expect(wins, `night ${night}`).toBe(20);
    }
  });

  it('night one gives three stars to a player at about a person\'s pace', () => {
    let three = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const stats = { ...BASE_STATS, drainMult: NIGHTS[1].drain ?? 1 };
      const sim = new ShiftSim(config({ seed, stats }));
      runFor(sim, 900, new Bot(sim, 2));
      if (sim.result().stars === 3) three++;
    }
    expect(three).toBeGreaterThanOrEqual(16);
  });

  interface Played {
    result: ShiftResult;
    tables: number;
    stars: number;
    length: number;
  }

  /**
   * A run from night 1, as a player would play it: tonight's event, the perks the run offers, one
   * picked by `policy` after each night. A failed night counts as failed and the run carries on,
   * as if the player had retried it. A classic run plays to its end, an endless one to `until`.
   */
  function playRun(seed: number, reaction: number, policy: PerkPolicy, mode: RunMode = 'classic', until = CLASSIC_NIGHTS): Played[] {
    const run = new Run({ seed, mode });
    const out: Played[] = [];
    for (;;) {
      run.ensureModifier();
      const sim = new ShiftSim(run.shiftConfig());
      runFor(sim, 900, new Bot(sim, reaction, true));
      run.record(sim.result());
      out.push({ result: sim.result(), tables: run.tables().length, stars: run.totalStars, length: sim.t });
      if (run.isLastNight || run.night >= until) return out;
      const perk = pickPerk(run, run.offerPerks(), policy);
      if (perk) run.takePerk(perk);
      run.advance();
    }
  }

  const RUNS = 30;
  const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

  function nightRow(reaction: number, night: number, nights: Played[]): string {
    const coins = nights.map((p) => p.result.coins);
    const stars = [0, 0, 0, 0];
    for (const p of nights) stars[p.result.stars]++;
    const def = nightDef(night);
    const [, s2, s3] = starThresholds(def);
    return (
      `bot ${reaction}s night ${night}: goal ${def.goal}/${s2}/${s3} | p20/50/80 ${pct(coins, 0.2)}/${pct(coins, 0.5)}/${pct(coins, 0.8)}` +
      ` | win ${nights.filter((p) => p.result.passed).length}/${RUNS} | stars 0-3: ${stars.join('/')}` +
      ` | lost ${avg(nights.map((p) => p.result.lost)).toFixed(1)} | walked ${avg(nights.map((p) => p.result.walkedBy ?? 0)).toFixed(1)}` +
      ` | line ${avg(nights.map((p) => p.result.lineWait ?? 0)).toFixed(1)}s` +
      ` | tables ${avg(nights.map((p) => p.tables)).toFixed(1)} | ${avg(nights.map((p) => p.length)).toFixed(0)}s`
    );
  }

  it('prints a balance report', () => {
    const rows: string[] = [];
    for (const reaction of [0.45, 1.0, 2.0]) {
      for (const policy of ['balanced', 'tablesFirst', 'noTables'] as PerkPolicy[]) {
        const runs = Array.from({ length: RUNS }, (_, i) => playRun(i * 101 + 7, reaction, policy));
        if (policy !== 'balanced') {
          const wins = runs[0].map((_, n) => runs.filter((r) => r[n].result.passed).length);
          rows.push(`bot ${reaction}s ${policy}: wins by night ${wins.join(' ')} (of ${RUNS})`);
          continue;
        }
        for (let n = 0; n < CLASSIC_NIGHTS; n++) rows.push(nightRow(reaction, n + 1, runs.map((r) => r[n])));
        // The night each piece of decor arrives, on average, for runs that reach it.
        const arrivals = STAR_DECOR.map((d) => {
          const at = runs.map((r) => r.findIndex((p) => p.stars >= d.stars)).filter((i) => i >= 0);
          return `${d.id} ${d.stars}★ ${at.length ? `night ${(avg(at) + 1).toFixed(1)}` : 'never'} (${at.length}/${RUNS})`;
        });
        rows.push(`bot ${reaction}s decor: ${arrivals.join(' | ')}`);
      }
      // Endless carries on from the last classic night's crowd.
      const endless = Array.from({ length: RUNS }, (_, i) => playRun(i * 101 + 7, reaction, 'balanced', 'endless', 20));
      for (const night of [16, 18, 20]) rows.push(nightRow(reaction, night, endless.map((r) => r[night - 1])));
    }
    console.log('\n' + rows.join('\n'));
    expect(rows.length).toBeGreaterThan(0);
  }, 600000);
});
