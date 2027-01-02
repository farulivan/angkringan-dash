import type { Vec } from '../../sim/layout';

/** A guest on the way out, and the next point they walk to, if they're walking. */
export interface Walker extends Vec {
  readonly next?: Vec;
}

/** Guests on the way out follow each other this far apart, in cm, and come to a stop over the next `EASE`. */
const APART = 60;
const EASE = 14;
/** The cosine of how far off a guest's heading someone can be and still be in front of them, about 70 degrees. Further round is beside them. */
const BESIDE = 0.35;

/** How much in front of `a` the other one is: 1 straight ahead, 0 beside, -1 behind, or anywhere around someone standing still. */
function inFront({ x, y, next }: Walker, b: Vec, d: number): number {
  if (!next) return -1;
  const way = Math.hypot(next.x - x, next.y - y);
  return way && d ? ((next.x - x) * (b.x - x) + (next.y - y) * (b.y - y)) / (way * d) : 0;
}

/**
 * How much of their speed each guest on the way out keeps, 0 to 1, so that nobody walks into the
 * one in front. Where two ways come together, the one further ahead goes first, and of two walking
 * side by side the one earlier in the list.
 */
export function paces(walkers: readonly Walker[]): number[] {
  const out = walkers.map(() => 1);
  walkers.forEach((a, i) => {
    for (let j = i + 1; j < walkers.length; j++) {
      const b = walkers[j];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d >= APART) continue;
      const [ahead, back] = [inFront(a, b, d), inFront(b, a, d)];
      const waits = ahead > BESIDE && ahead > back ? i : back > (a.next ? -BESIDE : BESIDE) ? j : -1;
      if (waits >= 0) out[waits] = Math.min(out[waits], Math.max(0, (d - APART) / EASE + 1));
    }
  });
  return out;
}
