import { describe, expect, it } from 'vitest';
import { BASE_STATS, CLASSIC_NIGHTS, DISHES, EVENTS_FROM, MODIFIERS, TRAITS, TUNING, UPGRADES, nightDef, starThresholds, starsFor, type EventId, type PerkId, type Trait } from '../src/sim/content';
import { ShiftSim, FIXED_DT, LONG_LINE, lineBackedUp, type ShiftResult } from '../src/sim/shift';
import { Bot } from '../src/sim/bot';
import { Run, type RunSave } from '../src/sim/run';
import { tableSpot } from '../src/sim/layout';
import { PLACES } from '../src/sim/places';
import { bareStall, decorBetween, fullStall, nextDecor } from '../src/sim/stall';
import { config, runFor } from './night';

const { town, forest } = PLACES;

/** The icons drawn so far, by file name. */
const ICONS = Object.keys(import.meta.glob('../public/assets/art/*/*.svg')).map((file) => file.replace(/^.*\/|\.svg$/g, ''));

function firstGroup(sim: ShiftSim) {
  runFor(sim, TUNING.firstSpawn + 0.1);
  const id = sim.queue[0];
  return sim.groups.get(id)!;
}

const plainPairs = { moods: { sunny: 0, plain: 1, grumpy: 0 }, sizes: [0, 1, 0, 0] as [number, number, number, number] };

describe('every place', () => {
  for (const place of Object.values(PLACES)) {
    const { layout } = place;

    it(`${place.id}: finds a path from the cart to the sink and every table`, () => {
      const { nodeAt, route } = layout.walkways;
      for (const spot of [layout.tub, ...layout.tables.map(tableSpot)]) expect(route(nodeAt(layout.kitchen), nodeAt(spot)).length).toBeGreaterThan(0);
    });

    it(`${place.id}: has a tutorial and every classic night, each asking a little more than the one before`, () => {
      const { nights } = place;
      expect(nights).toHaveLength(CLASSIC_NIGHTS + 1);
      for (let n = 2; n <= CLASSIC_NIGHTS; n++) {
        expect(nights[n].goal).toBeGreaterThan(nights[n - 1].goal);
        expect(nights[n].groups).toBeGreaterThanOrEqual(nights[n - 1].groups);
        expect(nights[n].spawn[1]).toBeLessThanOrEqual(nights[n - 1].spawn[1]);
      }
    });

    it(`${place.id}: keeps a dish on the menu once it's there`, () => {
      const menus = place.nights.map((night) => night.menu);
      for (let n = 1; n < menus.length; n++) expect(menus[n].slice(0, menus[n - 1].length)).toEqual(menus[n - 1]);
    });

    it(`${place.id}: has an icon for each dish, perk, event and kind of guest it brings`, () => {
      const last = place.nights[CLASSIC_NIGHTS];
      const needed = [
        ...last.menu.map((id) => DISHES[id]),
        ...place.perks.map((id) => UPGRADES[id]),
        ...place.events.map((id) => MODIFIERS[id]),
        ...Object.keys(last.traits).map((id) => TRAITS[id as Trait]),
      ];
      for (const { icon } of needed) expect(ICONS).toContain(icon);
    });

    it(`${place.id}: builds every table once, and New Table goes as far as there are tables left`, () => {
      const built = [...place.firstTables, ...place.tableOrder];
      expect([...built].sort()).toEqual(layout.tables.map((t) => t.id));
      expect(place.tableOrder).toHaveLength(UPGRADES.table.max);
      layout.tables.forEach((t, i) => expect(t.id).toBe(i));
    });

    it(`${place.id}: tables near each other are near both ways`, () => {
      for (const t of layout.tables) for (const o of t.near) expect(layout.tables[o].near, `${o} near ${t.id}`).toContain(t.id);
    });

    it(`${place.id}: only offers its own perks, and brings its decor a few stars at a time`, () => {
      const run = new Run({ place: place.id, seed: 3 });
      for (let i = 0; i < CLASSIC_NIGHTS; i++) {
        const offer = run.offerPerks();
        for (const u of offer) expect(place.perks).toContain(u.id);
        if (offer.length) run.takePerk(offer.at(-1)!);
        run.advance();
      }
      place.decor.forEach((d, i) => expect(d.stars).toBeGreaterThan(place.decor[i - 1]?.stars ?? 0));
    });
  }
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

describe('the campfire', () => {
  /** The forest with every table built and a fire that burns out in ten seconds. */
  const byTheFire = (overrides: Parameters<typeof config>[0] = {}) =>
    new ShiftSim(config({ burn: 10, tables: forest.layout.tables.map((t) => t.id), spawn: [0.2, 0.2], ...plainPairs, ...overrides }, forest.nights[1], forest));
  /** Hearts a group loses in half a second. */
  const lost = (sim: ShiftSim, id: number) => {
    const g = sim.groups.get(id)!;
    const before = g.patience;
    runFor(sim, 0.5);
    return before - g.patience;
  };

  it('burns down, gets low, and goes out once', () => {
    const sim = byTheFire();
    runFor(sim, 5);
    expect(sim.fuel).toBeCloseTo(0.5);
    runFor(sim, 20);
    expect(sim.fuel).toBe(0);
    expect(sim.drainEvents().map((e) => e.type).filter((t) => t.startsWith('fire'))).toEqual(['fireLow', 'fireOut']);
  });

  it('slows the tables beside it, and only those', () => {
    const sim = byTheFire({ burn: 60 });
    runFor(sim, TUNING.firstSpawn + 0.5);
    const [warm, cold] = sim.queue;
    const [near, far] = [0, 4];
    expect(sim.isWarm(near)).toBe(true);
    expect(sim.isWarm(far)).toBe(false);
    sim.seat(warm, near);
    sim.seat(cold, far);
    runFor(sim, TUNING.seatingTime + TUNING.browse[1] + 0.1);
    expect(lost(sim, warm) / lost(sim, cold)).toBeCloseTo(TUNING.warmDrain);
  });

  it('leaves everyone cold once it is out, the line included', () => {
    const sim = byTheFire();
    runFor(sim, TUNING.firstSpawn + 0.5);
    const [diner, waiting] = sim.queue;
    sim.seat(diner, 0);
    runFor(sim, TUNING.seatingTime + TUNING.browse[1] + 0.1);
    const lit = { diner: lost(sim, diner), waiting: lost(sim, waiting) };
    runFor(sim, 10);
    expect(sim.isWarm(0)).toBe(false);
    expect(lost(sim, waiting) / lit.waiting).toBeCloseTo(TUNING.coldDrain);
    expect(lost(sim, diner) / lit.diner).toBeCloseTo(TUNING.coldDrain / TUNING.warmDrain);
  });

  it('takes a free hand to feed, and one log fills it up again', () => {
    const sim = byTheFire();
    runFor(sim, 11);
    sim.hero.hands = [{ kind: 'dirty', tableId: 0 }, { kind: 'dirty', tableId: 1 }];
    sim.drainEvents();
    sim.enqueue({ kind: 'fire' });
    runFor(sim, 3);
    expect(sim.fuel).toBe(0);
    expect(sim.drainEvents()).toContainEqual({ type: 'handsFull' });

    sim.hero.hands.pop();
    sim.enqueue({ kind: 'fire' });
    runFor(sim, 0.1);
    expect(sim.fuel).toBeGreaterThan(0.95);
    expect(sim.drainEvents()).toContainEqual({ type: 'fireFed', relit: true });
    expect(sim.hero.hands).toHaveLength(1);
  });

  it('bites harder away from the fire on a cold night, and no more than usual beside it', () => {
    const calm = byTheFire({ burn: 60 });
    const cold = byTheFire({ burn: 60, chill: 1.2 });
    const [near, far] = [calm, cold].map((sim) => {
      runFor(sim, TUNING.firstSpawn + 0.5);
      const [diner, waiting] = sim.queue;
      sim.seat(diner, 0);
      runFor(sim, TUNING.seatingTime + TUNING.browse[1] + 0.1);
      return { sim, diner, waiting };
    });
    expect(lost(far.sim, far.waiting) / lost(near.sim, near.waiting)).toBeCloseTo(1.2);
    expect(lost(far.sim, far.diner) / lost(near.sim, near.diner)).toBeCloseTo(1);
    far.sim.fuel = near.sim.fuel = 0;
    expect(lost(far.sim, far.diner) / lost(near.sim, near.diner)).toBeCloseTo(1.2);
  });

  it('dies down 40% faster in the mist, whatever the firewood', () => {
    for (const perks of [[], [UPGRADES.firewood]]) {
      const run = new Run({ place: 'forest', seed: 3 });
      for (const p of perks) run.takePerk(p);
      const burnt = (event: EventId) => {
        run.modifier = MODIFIERS[event];
        const { stats } = run.shiftConfig();
        const sim = byTheFire({ burn: 60, stats });
        runFor(sim, 5);
        return 1 - sim.fuel;
      };
      run.ensureModifier();
      expect(burnt('mist') / burnt('clear')).toBeCloseTo(1.4);
    }
  });

  it('keeps guests from walking out by the middle of a run', () => {
    const walkedOut = (feedsFire: boolean) => {
      let lost = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const run = new Run({ place: 'forest', seed });
        run.night = 8;
        for (const id of ['table', 'table', 'sandals', 'tray'] as const) run.takePerk(UPGRADES[id]);
        const sim = new ShiftSim(run.shiftConfig());
        runFor(sim, 900, new Bot(sim, 2, true, feedsFire));
        lost += sim.result().lost;
      }
      return lost;
    };
    expect(walkedOut(false)).toBeGreaterThan(2 * walkedOut(true));
  });

  it('burns out sooner each night, and never in less than half a minute', () => {
    const { nights } = forest;
    for (let n = 2; n <= 40; n++) expect(nightDef(nights, n).burn).toBeLessThanOrEqual(nightDef(nights, n - 1).burn!);
    expect(nightDef(nights, 40).burn).toBe(30);
    const run = new Run({ place: 'forest', seed: 2 });
    run.ensureModifier();
    expect(run.shiftConfig().burn).toBe(nights[1].burn);
    expect(nightDef(town.nights, 20).burn).toBeUndefined();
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
    for (const n of [...town.nights, nightDef(town.nights, 18)]) {
      const [one, two, three] = starThresholds(n);
      expect(one).toBe(n.goal);
      expect(two).toBeGreaterThan(one);
      expect(three).toBeGreaterThan(two);
      expect(starsFor(one - 1, [one, two, three])).toBe(0);
      expect(starsFor(two, [one, two, three])).toBe(2);
      expect(starsFor(three + 50, [one, two, three])).toBe(3);
    }
    const [g, s2] = starThresholds(town.nights[2], 1.3);
    expect(g).toBe(Math.round((town.nights[2].goal * 1.3) / 5) * 5);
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

  it('relaxed difficulty lowers the goal and slows patience', () => {
    const normal = new Run({ seed: 9 });
    const relaxed = new Run({ seed: 9, difficulty: 'relaxed' });
    normal.ensureModifier();
    relaxed.ensureModifier();
    expect(relaxed.goal()).toBeLessThan(normal.goal());
    expect(relaxed.shiftConfig().stats.drainMult).toBeLessThan(normal.shiftConfig().stats.drainMult);
  });

  it('endless nights keep getting harder', () => {
    const { nights } = town;
    expect(nightDef(nights, 16).goal).toBeGreaterThan(nights[15].goal);
    expect(nightDef(nights, 18).groups).toBeGreaterThan(nightDef(nights, 16).groups);
    const run = new Run({ mode: 'endless' });
    for (let i = 0; i < 7; i++) run.advance();
    expect(run.night).toBe(8);
    expect(run.isLastNight).toBe(false);
  });

  it('starts the forest with one grill, and keeps the ones it adds', () => {
    const run = new Run({ place: 'forest', seed: 4 });
    expect(run.stats).toEqual({ ...BASE_STATS, burners: 1 });
    run.takePerk(UPGRADES.burner);
    expect(run.stats.burners).toBe(2);
    expect(Run.fromSave(run.toSave())!.stats).toEqual(run.stats);
    expect(new Run({ seed: 4 }).stats).toEqual(BASE_STATS);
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
    expect(run.tables()).toEqual(town.firstTables);
    for (let i = 0; i < 6; i++) {
      const offer = run.offerPerks();
      expect(offer).toHaveLength(3);
      const table = offer.find((u) => u.id === 'table');
      expect(run.canTake('table')).toBe(run.stacksOf('table') < town.tableOrder.length);
      if (run.stacksOf('table') < town.tableOrder.length) {
        expect(table, `pick ${i}`).toBeDefined();
        run.takePerk(table!);
      } else {
        expect(table).toBeUndefined();
      }
    }
    expect(run.tables()).toEqual([...town.firstTables, ...town.tableOrder]);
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
    run.takePerk(UPGRADES.lights);
    expect(run.shiftConfig().moods.sunny).toBeCloseTo(before + 0.1);
  });

  it("describes the stall it has built: tables, perks, and decor from the night's stars", () => {
    const run = new Run({ seed: 21 });
    expect(run.stall()).toEqual(bareStall(town));
    expect(run.stall().tables).toEqual(town.firstTables);
    for (const id of ['table', 'lights', 'table', 'tea'] as PerkId[]) run.takePerk(UPGRADES[id]);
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
    const full = fullStall(town);
    expect(full.tables).toHaveLength(town.layout.tables.length);
    for (const id of town.perks) expect(full.perks[id], id).toBe(UPGRADES[id].max);
    expect(full.decor).toEqual(town.decor.map((d) => d.id));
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
    expect(decorBetween(town, 2, 8)).toEqual(['snakePlant', 'banana']);
    expect(nextDecor(town, 8)).toEqual({ id: 'flowers', stars: 12 });
    expect(nextDecor(town, 31)?.id).toBe('flags');
    expect(nextDecor(town, town.decor.at(-1)!.stars)).toBeNull();
  });

  it('loads a version 2 save with the tables its night had', () => {
    const save = { v: 2, seed: 4, rng: 4, mode: 'classic', difficulty: 'normal', night: 5, perks: ['sandals', 'sandals', 'sandals', 'tea'], results: [], modifier: 'clear', modifierNight: 5, lastModifier: null } as RunSave;
    const run = Run.fromSave(save)!;
    expect(run.tables()).toEqual([0, 1, 3, 4, 2]);
    // Sandals go to two now, not three.
    expect(run.stacksOf('sandals')).toBe(2);
    expect(run.stacksOf('tea')).toBe(1);
    expect(run.place).toBe(town);
    expect(run.toSave().v).toBe(4);
  });

  it('carries on a version 3 save in Town Park, and turns down a save from a place it has never heard of', () => {
    const { v: _, place: __, ...rest } = new Run({ seed: 8 }).toSave();
    expect(Run.fromSave({ ...rest, v: 3 })?.place).toBe(town);
    expect(Run.fromSave({ ...rest, v: 4, place: 'moon' } as unknown as RunSave)).toBeNull();
  });

  it('saves and resumes a run exactly', () => {
    const run = new Run({ seed: 77, difficulty: 'relaxed' });
    run.ensureModifier();
    run.record({ coins: 200, goal: 150, passed: true, stars: 2, served: 9, lost: 0, cheered: 1, guests: 18, bestStreak: 6, earned: { food: 120, tips: 60, streak: 15, cheer: 5 } });
    run.takePerk(run.offerPerks()[0]);
    run.advance();
    run.ensureModifier();
    const copy = Run.fromSave(JSON.parse(JSON.stringify(run.toSave())))!;
    expect(copy.place).toBe(run.place);
    expect(copy.night).toBe(2);
    expect(copy.perks).toEqual(run.perks);
    expect(copy.stats).toEqual(run.stats);
    expect(copy.tables()).toEqual(run.tables());
    expect(copy.modifier.id).toBe(run.modifier.id);
    expect(copy.shiftConfig()).toEqual(run.shiftConfig());
    expect(copy.offerPerks().map((p) => p.id)).toEqual(run.offerPerks().map((p) => p.id));
  });
});

describe('the first nights', () => {
  for (const place of Object.values(PLACES)) {
    it(`${place.id}: the tutorial and night one are cleared by a slow, mood-blind player every time`, () => {
      for (const night of [0, 1]) {
        let wins = 0;
        for (let seed = 1; seed <= 20; seed++) {
          const stats = { ...BASE_STATS, ...place.stats, drainMult: place.nights[night].drain ?? 1 };
          const sim = new ShiftSim(config({ seed, stats }, place.nights[night], place));
          runFor(sim, 900, new Bot(sim, 1.2, false));
          if (sim.result().passed) wins++;
        }
        expect(wins, `night ${night}`).toBe(20);
      }
    });
  }

  it('night one gives three stars to a player at about a person\'s pace', () => {
    let three = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const stats = { ...BASE_STATS, drainMult: town.nights[1].drain ?? 1 };
      const sim = new ShiftSim(config({ seed, stats }));
      runFor(sim, 900, new Bot(sim, 2));
      if (sim.result().stars === 3) three++;
    }
    expect(three).toBeGreaterThanOrEqual(16);
  });
});
