import { describe, expect, it } from 'vitest';
import { seats, type Vec } from '../src/sim/layout';
import { PLACES } from '../src/sim/places';
import { Rng } from '../src/sim/rng';
import { paces, type Walker } from '../src/view3d/actors/spacing';

const { exitBy, tables } = PLACES.forest.layout;
/** Two guests closer than this, in cm, are walking through each other. */
const TOUCHING = 42;
const DT = 1 / 60;
const SPEED = 150;

interface Leaver extends Walker {
  start: number;
  legs: Vec[][];
  /** Seconds left at the snack stand. */
  busy: number;
}

/** One step along the way. True once there's nowhere left to go. */
function step(g: Leaver, pace: number): boolean {
  if (g.busy > 0) {
    g.busy -= DT;
    return false;
  }
  let left = SPEED * pace * DT;
  while (left > 0 && g.legs[0].length) {
    const [p] = g.legs[0];
    const d = Math.hypot(p.x - g.x, p.y - g.y);
    const k = Math.min(1, left / Math.max(d, 1e-9));
    Object.assign(g, { x: g.x + (p.x - g.x) * k, y: g.y + (p.y - g.y) * k });
    if (k === 1) g.legs[0].shift();
    left -= d;
  }
  if (g.legs[0].length) return false;
  g.legs.shift();
  g.busy = 0.78;
  return !g.legs.length;
}

/** Groups at three tables get up within two seconds of each other, and the last guest of each buys a snack. */
function rush(seed: number, spaced: boolean): { touching: number; took: number } {
  const rng = new Rng(seed);
  let inside: Leaver[] = rng
    .shuffle([...tables])
    .slice(0, 3)
    .flatMap((t) => {
      const start = rng.range(0, 2);
      const size = rng.int(1, t.seats);
      return seats(t)
        .slice(0, size)
        .map((s, i) => ({ x: s.x, y: s.y, start: start + i * 0.33, legs: exitBy!(s, { snacks: i === size - 1 }).map((leg) => [...leg]), busy: 0 }));
    });
  let touching = 0;
  let t = 0;
  for (; inside.length && t < 60; t += DT) {
    const up = inside.filter((g) => t >= g.start);
    const pace = spaced ? paces(up.map((g) => ({ x: g.x, y: g.y, next: g.busy > 0 ? undefined : g.legs[0][0] }))) : up.map(() => 1);
    const out = new Set(up.filter((g, i) => step(g, pace[i])));
    inside = inside.filter((g) => !out.has(g));
    const on = up.filter((g) => !out.has(g));
    on.forEach((a, i) => on.slice(i + 1).forEach((b) => (touching += Math.hypot(a.x - b.x, a.y - b.y) < TOUCHING ? DT : 0)));
  }
  return { touching, took: t };
}

describe('guests on the way out', () => {
  const east = (x: number, y = 0): Walker => ({ x, y, next: { x: 500, y } });

  it('keep a step behind the one in front, who walks on', () => {
    expect(paces([east(0), east(80)])).toEqual([1, 1]);
    const [behind, front] = paces([east(0), east(52)]);
    expect(front).toBe(1);
    expect(behind).toBeGreaterThan(0);
    expect(behind).toBeLessThan(1);
    expect(paces([east(40), east(0)])).toEqual([1, 0]);
  });

  it('stop for someone standing in the way, and walk on past someone standing beside it', () => {
    expect(paces([{ x: 45, y: 0 }, east(0)])).toEqual([1, 0]);
    expect(paces([{ x: 0, y: 45 }, east(0)])).toEqual([1, 1]);
  });

  it('take turns where two ways come together', () => {
    const next = { x: 100, y: 0 };
    const [far, near]: Walker[] = [{ x: 50, y: 0, next }, { x: 100, y: 25, next }];
    for (const [pace, other] of [paces([near, far]), paces([far, near]).reverse()]) {
      expect(pace).toBe(1);
      expect(other).toBeLessThan(1);
    }
    // Side by side, the one who got up first.
    expect(paces([east(0), east(0, 30)])).toEqual([1, 0]);
  });

  it('leave the forest from three tables at once without walking through each other, and nobody is held up for good', () => {
    const sum = { loose: 0, spaced: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      const loose = rush(seed, false);
      const spaced = rush(seed, true);
      sum.loose += loose.touching;
      sum.spaced += spaced.touching;
      expect(spaced.took, `rush ${seed}`).toBeLessThan(loose.took + 4);
    }
    expect(sum.spaced).toBeLessThan(sum.loose * 0.05);
  });
});
