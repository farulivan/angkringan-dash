import { describe, expect, it } from 'vitest';
import {
  DECOR,
  LINE_MOUTH,
  POLES,
  QUEUE_ROPE,
  QUEUE_SPOTS,
  STALL_AT,
  TABLE_DEFS,
  arrival,
  benches,
  clusterOffsets,
  dropExit,
  lineEntry,
  lineExit,
  seats,
  tableExit,
  turnBack,
  type Vec,
} from '../src/sim/layout';

/**
 * Guests walk round what stands on the floor, never through it. Every route a guest takes into
 * the line, out of it, up from a seat, or down from the player's hand is walked against the
 * furniture, the decor and the other guests, with the house full. Footprints are measured from
 * the props' builders, in centimetres.
 */

/** A guest's half-width at the hips (`TORSO` in character.ts). */
const BODY = 21;
/** A guest's head (`BODY.headR`), the part that meets the rope, which hangs at head height. */
const HEAD = 34;

interface Shape {
  name: string;
  /** Distance from a floor point to the shape's edge, negative inside. */
  edge: (p: Vec) => number;
}

const circle = (name: string, c: Vec, r: number): Shape => ({ name, edge: (p) => Math.hypot(p.x - c.x, p.y - c.y) - r });

/** A box with half-extents `hu` along the floor direction `turn` and `hv` across it. */
function box(name: string, c: Vec, hu: number, hv: number, turn = 0): Shape {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return {
    name,
    edge: (p) => {
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const u = Math.abs(dx * cos + dy * sin) - hu;
      const v = Math.abs(-dx * sin + dy * cos) - hv;
      return u > 0 || v > 0 ? Math.hypot(Math.max(u, 0), Math.max(v, 0)) : Math.max(u, v);
    },
  };
}

function benchesOf(id: number): Shape[] {
  const t = TABLE_DEFS[id];
  // buildBench: 50 cm a guest plus 6, and 30 deep.
  const half = (50 * (t.seats / 2) + 6) / 2;
  return benches(id).map((b, i) => box(`table ${id}'s ${i ? 'back' : 'side'} bench`, b, b.alongX ? half : 15, b.alongX ? 15 : half));
}

/** Everything solid on the floor, met at the hips. */
const SOLID: Shape[] = [
  ...TABLE_DEFS.flatMap((t) => [box(`table ${t.id}`, t, t.size / 2, t.size / 2), ...benchesOf(t.id)]),
  // stall.ts: the cart body from 26 cm behind its centre to its top's overhang in front.
  box('the cart', { x: STALL_AT.x + 24, y: STALL_AT.y - 15 }, 50, 140),
  ...[-202, 202].map((dy) => circle('a tent pole', { x: STALL_AT.x + 91, y: STALL_AT.y + dy }, 5)),
  circle('the banana plant', DECOR.banana, 34),
  circle('the snake plant', DECOR.snakePlant, 26),
  circle("the petromax's post", DECOR.lamp, 15),
  // An A-frame 60 wide and 40 across its feet, turned to face the camera.
  box('the menu board', DECOR.board, 30, 20, -Math.PI / 4),
  ...POLES.map((p) => circle('a bulb-string pole', p, 15)),
  ...QUEUE_ROPE.posts.map((x) => circle("a rope's post", { x, y: QUEUE_ROPE.y }, 10)),
];

/** The line's rope, met at head height. */
const ROPE = box('the rope', { x: (QUEUE_ROPE.posts[0] + QUEUE_ROPE.posts[3]) / 2, y: QUEUE_ROPE.y }, (QUEUE_ROPE.posts[3] - QUEUE_ROPE.posts[0]) / 2, 2);

/** Points every 2 cm along a route. */
function* along(path: Vec[]): Generator<Vec> {
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1];
    const b = path[k];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
    for (let j = 0; j <= n; j++) yield { x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n };
  }
}

/** What a guest walking `path` bumps into, by name. */
function bumps(path: Vec[], guests: Vec[] = [], skip: (s: Shape) => boolean = () => false): string[] {
  const hit = new Set<string>();
  for (const p of along(path)) {
    for (const s of SOLID) if (!skip(s) && s.edge(p) < BODY) hit.add(s.name);
    if (ROPE.edge(p) < HEAD) hit.add(ROPE.name);
    for (const g of guests) if (Math.hypot(p.x - g.x, p.y - g.y) < 2 * BODY) hit.add(`a guest at (${Math.round(g.x)}, ${Math.round(g.y)})`);
  }
  return [...hit];
}

/** Where the members of a group of `size` stand at line spot `i`. */
const inLine = (size: number, i: number): Vec[] => clusterOffsets(size).map((o) => ({ x: QUEUE_SPOTS[i].x + o.x, y: QUEUE_SPOTS[i].y + o.y }));

const SIZES = [1, 2, 3, 4];

describe('guest routes', () => {
  it('leaves every seat along the aisles, clear of the tables, the decor and the other diners', () => {
    for (const t of TABLE_DEFS) {
      const others = TABLE_DEFS.filter((o) => o.id !== t.id).flatMap((o) => seats(o.id));
      const own = new Set(benchesOf(t.id).map((b) => b.name));
      seats(t.id).forEach((s, i) => {
        // Standing up, the first step backs off the guest's own bench.
        const path = [s, ...tableExit(s)];
        expect(bumps(path.slice(0, 2), others, (b) => own.has(b.name)), `table ${t.id} seat ${i}, standing up`).toEqual([]);
        expect(bumps(path.slice(1), others), `table ${t.id} seat ${i}`).toEqual([]);
      });
    }
  });

  it('walks into the line in single file, past the lamp and the board, without passing anyone', () => {
    for (const size of SIZES) {
      QUEUE_SPOTS.forEach((_, spot) => {
        const ahead = QUEUE_SPOTS.slice(0, spot).flatMap((__, j) => inLine(4, j));
        const places = inLine(size, spot);
        // The member nearest the deck stands last in the list and arrives first.
        places.forEach((place, i) => {
          const settled = places.slice(i + 1);
          const path = [arrival(i, size), ...lineEntry(place)];
          expect(bumps(path, [...ahead, ...settled]), `party of ${size} to spot ${spot}, member ${i}`).toEqual([]);
        });
      });
    }
  });

  it('stands everyone in line clear of the rope and its posts', () => {
    for (const size of SIZES) {
      QUEUE_SPOTS.forEach((_, spot) => {
        for (const p of inLine(size, spot)) expect(bumps([p, p]), `party of ${size} at spot ${spot}`).toEqual([]);
      });
    }
  });

  it('steps out of the line onto the street, past everyone still waiting', () => {
    for (const size of SIZES) {
      QUEUE_SPOTS.forEach((_, spot) => {
        // Every other spot full, and the group behind already moved up into this one.
        const waiting = QUEUE_SPOTS.flatMap((__, j) => (j === spot ? [] : inLine(4, j)));
        const movedUp = spot < QUEUE_SPOTS.length - 1 ? inLine(4, spot) : [];
        for (const [i, m] of inLine(size, spot).entries()) {
          const path = [m, ...lineExit(m)];
          expect(bumps(path, waiting), `party of ${size} at spot ${spot}, member ${i}`).toEqual([]);
          // The ones moving up are still a step behind while the leaver steps out.
          expect(bumps(path.slice(1), movedUp), `party of ${size} at spot ${spot}, member ${i}, after stepping out`).toEqual([]);
        }
      });
    }
  });

  it('walks a group up to a full line and back, clear of it and of anyone else on the street', () => {
    const full = QUEUE_SPOTS.flatMap((_, j) => inLine(4, j));
    // Guests who gave up in line, walking off along the street from every place in it.
    const leaving = full.flatMap((m) => [...along(lineExit(m))]);
    for (const size of SIZES) {
      for (let i = 0; i < size; i++) {
        const { look, away } = turnBack(i, size);
        expect(bumps([arrival(i, size), look], full), `party of ${size}, member ${i}, walking up`).toEqual([]);
        expect(bumps([look, ...away], [...full, ...leaving]), `party of ${size}, member ${i}, walking back`).toEqual([]);
        // The next group can walk in while this one walks back.
        const arriving = [0, 1, 2, 3].flatMap((j) => [...along([arrival(j, 4), LINE_MOUTH])]);
        expect(bumps(away, arriving), `party of ${size}, member ${i}, past the next group`).toEqual([]);
      }
    }
  });

  it('sets a group carried from anywhere down on an aisle, and walks it out like a diner', () => {
    const diners = TABLE_DEFS.flatMap((t) => seats(t.id));
    const held: Vec[] = [...TABLE_DEFS, ...QUEUE_SPOTS, STALL_AT, { x: 560, y: 650 }];
    for (const h of held) {
      const path = dropExit(h);
      expect(bumps(path, diners), `carried at (${h.x}, ${h.y})`).toEqual([]);
    }
  });
});
