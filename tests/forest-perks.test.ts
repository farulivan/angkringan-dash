import { describe, expect, it } from 'vitest';
import { BASE_STATS, TUNING, UPGRADES, type PerkId, type RunStats } from '../src/sim/content';
import { PLACES } from '../src/sim/places';
import { FIXED_DT, ShiftSim, type Group, type GroupState, type ShiftConfig, type SimEvent } from '../src/sim/shift';
import { config, runFor } from './night';

const { forest } = PLACES;
/** A table beside the campfire, and one a row further out. */
const [WARM, FAR] = [0, 4];

function withPerks(perks: PerkId[]): RunStats {
  const s = { ...BASE_STATS, ...forest.stats };
  for (const id of perks) UPGRADES[id].apply(s);
  return s;
}

/** The forest with every table built and a fire that lasts a minute. Couples in a plain mood come every few seconds. */
function night(perks: PerkId[], overrides: Partial<ShiftConfig> = {}): ShiftSim {
  const plain = { moods: { sunny: 0, plain: 1, grumpy: 0 }, sizes: [0, 1, 0, 0] as ShiftConfig['sizes'] };
  return new ShiftSim(config({ ...plain, tables: forest.layout.tables.map((t) => t.id), burn: 60, spawn: [3, 3], stats: withPerks(perks), ...overrides }, forest.nights[1], forest));
}

/** The group at the front of the line, once there is one. */
function front(sim: ShiftSim): Group {
  while (!sim.queue.length) runFor(sim, 0.1);
  return sim.groups.get(sim.queue[0])!;
}

/** The next group in line, seated at a table and straight into `state`. */
function diner(sim: ShiftSim, tableId: number, state: GroupState): Group {
  const g = front(sim);
  sim.seat(g.id, tableId);
  Object.assign(g, { state, timer: 0, askedAt: sim.t });
  return g;
}

/** Hearts a group loses in half a second. */
function lost(sim: ShiftSim, g: Group): number {
  const before = g.patience;
  runFor(sim, 0.5);
  return before - g.patience;
}

/** Send Rabbit to a table whose group is done eating, and keep it at `patience` hearts until they get there. */
function pays(sim: ShiftSim, tableId: number, patience: number) {
  const g = diner(sim, tableId, 'paying');
  g.served = true;
  sim.drainEvents();
  sim.enqueue({ kind: 'table', tableId });
  let paid: Extract<SimEvent, { type: 'paid' }> | undefined;
  while (!paid) {
    g.patience = patience;
    runFor(sim, FIXED_DT);
    paid = sim.drainEvents().find((e) => e.type === 'paid');
  }
  return paid;
}

describe("the forest's perks", () => {
  it('Dry Firewood makes each log last 35% longer, a level at a time', () => {
    for (const [perks, lasts] of [[[], 60], [['firewood'], 81], [['firewood', 'firewood'], 109.35]] as [PerkId[], number][]) {
      const sim = night(perks);
      runFor(sim, 30);
      expect(sim.fuel).toBeCloseTo(1 - 30 / lasts);
    }
  });

  it('the Stone Fire Ring warms the far tables too, while the fire burns', () => {
    expect(night([]).isWarm(FAR)).toBe(false);
    const sim = night(['hearth'], { burn: 10 });
    for (const t of forest.layout.tables) expect(sim.isWarm(t.id)).toBe(true);
    runFor(sim, 11);
    for (const t of forest.layout.tables) expect(sim.isWarm(t.id)).toBe(false);
  });

  it('Warm Sarongs give a table on its last heart two more, once', () => {
    const sim = night(['sarong']);
    const g = diner(sim, FAR, 'ordering');
    g.patience = TUNING.wrapAt + 0.01;
    runFor(sim, 0.5);
    expect(g.patience).toBeGreaterThan(2.9);
    expect(sim.drainEvents()).toContainEqual({ type: 'wrapped', groupId: g.id, tableId: FAR });
    g.patience = TUNING.wrapAt + 0.01;
    runFor(sim, 0.5);
    expect(g.patience).toBeLessThan(TUNING.wrapAt);
    // The line is out of reach of them.
    const waiting = front(sim);
    waiting.patience = TUNING.wrapAt;
    runFor(sim, 0.5);
    expect(waiting.wrapped).toBe(false);
  });

  it('a Ginger Drink keeps guests patient until their order is taken', () => {
    const [plain, warmed] = [night([]), night(['ginger'])].map((sim) => {
      const g = diner(sim, WARM, 'ordering');
      const ordering = lost(sim, g);
      g.state = 'waitingFood';
      return { ordering, waiting: lost(sim, g) };
    });
    expect(warmed.ordering / plain.ordering).toBeCloseTo(0.35);
    expect(warmed.waiting).toBeCloseTo(plain.waiting);
  });

  it('a photo by a happy group brings one in cheerful once it has been taken, and there is one every half a minute', () => {
    const sim = night(['photo'], { spawn: [9, 9] });
    expect(pays(sim, 0, TUNING.photoHearts - 0.01).photo).toBe(false);
    expect(pays(sim, 1, TUNING.photoHearts + 0.01).photo).toBe(true);
    const taken = sim.t;
    const [posing, seen] = [diner(sim, 2, 'paying'), diner(sim, 3, 'paying')];
    expect(posing.arrivedAt - taken).toBeLessThan(TUNING.photoSeen);
    expect(posing).toMatchObject({ mood: 'plain', sawPhoto: false });
    expect(seen).toMatchObject({ mood: 'sunny', sawPhoto: true });
    expect(front(sim)).toMatchObject({ mood: 'plain', sawPhoto: false });
    expect(pays(sim, 5, 5).photo).toBe(false);
    runFor(sim, taken + TUNING.photoGap - sim.t);
    expect(pays(sim, 1, 5).photo).toBe(true);
  });

  it('the food critic leaves the photo for the group after', () => {
    const sim = night(['photo'], { critic: true, groups: 4, spawn: [8, 8] });
    diner(sim, 0, 'eating');
    expect(pays(sim, 1, 5).photo).toBe(true);
    expect(diner(sim, 2, 'eating')).toMatchObject({ trait: 'critic', mood: 'plain' });
    expect(diner(sim, 3, 'eating')).toMatchObject({ mood: 'sunny', sawPhoto: true });
  });

  it('Take-Home Snacks earn a coin for each happy guest, and one more with every level', () => {
    for (const level of [1, 2]) {
      const sim = night(Array<PerkId>(level).fill('snack'));
      expect(pays(sim, 0, TUNING.snackHearts - 0.01).snacks).toBe(0);
      expect(pays(sim, 1, TUNING.snackHearts + 0.01).snacks).toBe(2 * level);
      const { food, tips, streak, cheer, snacks } = sim.earned;
      expect(snacks).toBe(2 * level);
      expect(food + tips + streak + cheer + snacks).toBe(sim.coins);
    }
  });

  it("the Back Basket holds four tables' dirty dishes before they take a hand", () => {
    const sim = night(['basket']);
    const { hands } = sim.hero;
    const plate = { kind: 'dish', dishId: 1, groupId: 1, tableId: 1, dish: 'mendoan', readyAt: 0 } as const;
    for (let i = 0; i < 4; i++) hands.push({ kind: 'dirty', tableId: i });
    expect(sim.freeHands()).toBe(2);
    hands.push({ kind: 'dirty', tableId: 4 });
    expect(sim.freeHands()).toBe(1);
    // With a plate in each hand there's still room on Rabbit's back.
    hands.splice(0, hands.length, plate, plate);
    expect(sim.freeHands()).toBe(0);
    sim.tables[0].dirty = true;
    sim.enqueue({ kind: 'table', tableId: 0 });
    runFor(sim, 4);
    expect(sim.tables[0].dirty).toBe(false);
    expect(hands).toHaveLength(3);
  });

  it('the Bamboo Drum gives the group a heart back when its dish is ready', () => {
    const atReady = (perks: PerkId[], patience: number) => {
      const sim = night(perks);
      const g = diner(sim, FAR, 'waitingFood');
      sim.kitchenWaiting.push({ groupId: g.id, tableId: FAR, dish: g.dish });
      let ready: Extract<SimEvent, { type: 'dishReady' }> | undefined;
      while (!ready) {
        g.patience = patience;
        runFor(sim, FIXED_DT);
        ready = sim.drainEvents().find((e) => e.type === 'dishReady');
      }
      expect(ready.groupId).toBe(g.id);
      return { given: ready.hearts, patience: g.patience };
    };
    const heard = atReady(['kentongan'], 3);
    expect(heard.given).toBeCloseTo(1);
    expect(heard.patience).toBeCloseTo(4);
    // Nobody goes past their last heart, and without the drum the dish alone gives nothing.
    expect(atReady(['kentongan'], TUNING.maxPatience).given).toBeCloseTo(0);
    expect(atReady([], 3).given).toBe(0);
  });

  it('Trail Lanterns slow the line down by two fifths', () => {
    const [plain, lit] = [night([]), night(['lanterns'])].map((sim) => lost(sim, front(sim)));
    expect(lit / plain).toBeCloseTo(0.6);
  });

  it('Campfire Songs calm the warm tables and cheer up the grumpy ones, until the fire goes out', () => {
    const sim = night(['songs'], { burn: 20, moods: { sunny: 0, plain: 0, grumpy: 1 } });
    const near = diner(sim, WARM, 'eating');
    const far = diner(sim, FAR, 'eating');
    runFor(sim, TUNING.cheerTime / 0.6 - 4);
    expect(near.influence).toBeLessThan(0);
    expect(far.influence).toBe(0);
    runFor(sim, 4.5);
    expect([near.mood, far.mood]).toEqual(['plain', 'grumpy']);
    runFor(sim, 10);
    expect(sim.fuel).toBe(0);
    expect(near.influence).toBe(0);
  });
});
