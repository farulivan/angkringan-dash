import { describe, expect, it } from 'vitest';
import {
  BIRDCAGE_ARM,
  DECOR,
  HELPER_TURN,
  LINE_MOUTH,
  PATH_NODES,
  PERK_SPOTS,
  POLES,
  QUEUE_ROPE,
  QUEUE_SPOTS,
  SPEAKER_OFF,
  STALL_AT,
  STOOL,
  STOOL_ACROSS,
  STOVE_OFF,
  TABLE_DEFS,
  TIP_BOX,
  ACROSS,
  arrival,
  benches,
  clusterOffsets,
  dropExit,
  lineEntry,
  lineExit,
  nodePos,
  route,
  seats,
  stoolEntry,
  stoolExit,
  stoolFor,
  stoolLeave,
  stoolOffsets,
  stoolSpot,
  stoolUp,
  stoolWay,
  tableExit,
  tipExit,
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
  // decor.ts: three pots in a cluster 96 across, and the birdcage's crossed foot 46 across with
  // its cage hung an arm's length to the left on screen, low enough to meet a guest's head.
  circle('the potted flowers', DECOR.flowers, 48),
  circle("the birdcage's stand", DECOR.birdcage, 24),
  circle('the birdcage', { x: DECOR.birdcage.x - BIRDCAGE_ARM * ACROSS.x, y: DECOR.birdcage.y - BIRDCAGE_ARM * ACROSS.y }, 24),
  circle("the petromax's post", DECOR.lamp, 15),
  // An A-frame 60 wide and 40 across its feet, turned to face the camera.
  box('the menu board', DECOR.board, 30, 20, -Math.PI / 4),
  ...POLES.map((p) => circle('a bulb-string pole', p, 15)),
  ...QUEUE_ROPE.posts.map((x) => circle("a rope's post", { x, y: QUEUE_ROPE.y }, 10)),
  // upgrades.ts: the radio's cabinet 67 by 40 turned to face the camera, its speaker 36 by 34, and
  // the busker with the tin at its feet.
  box('the radio corner', PERK_SPOTS.radio, 34, 20, -Math.PI / 4),
  box("the radio's speaker", { x: PERK_SPOTS.radio.x + SPEAKER_OFF * ACROSS.x, y: PERK_SPOTS.radio.y + SPEAKER_OFF * ACROSS.y }, 18, 17, -Math.PI / 4),
  circle('the busker', PERK_SPOTS.busker, 50),
  // The cat's basket, 35 round to the outside of its rim, at the world's CAT_SCALE of 1.2, with
  // its crate's corners under the rim. The helper, and the crate under the clay stove, 44 by 40,
  // turned with the corner.
  circle("the cat's bed", PERK_SPOTS.cat, 42),
  circle('the helper', PERK_SPOTS.helper, 24),
  box(
    "the helper's stove",
    { x: PERK_SPOTS.helper.x + STOVE_OFF * Math.sin(HELPER_TURN), y: PERK_SPOTS.helper.y + STOVE_OFF * Math.cos(HELPER_TURN) },
    22,
    20,
    -HELPER_TURN,
  ),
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
/** Where they sit with the stools out. */
const onStools = (size: number, i: number): Vec[] => stoolOffsets(size, i).map((o) => ({ x: QUEUE_SPOTS[i].x + o.x, y: QUEUE_SPOTS[i].y + o.y }));

/** The standby stools, each named by its row and place across it. */
const STOOLS: Shape[] = QUEUE_SPOTS.flatMap((_, row) => STOOL_ACROSS.map((d, i) => circle(`the stool at row ${row}, ${d}`, stoolSpot(row, i), STOOL.r)));
/** The stool under a seat. */
const stoolAt = (p: Vec) => STOOLS.find((s) => s.edge(p) < 0)!;
/** What a guest walking `path` bumps into with the stools out, leaving out the stools in `own`. */
const bumpsAmongStools = (path: Vec[], guests: Vec[], own: Shape[] = []): string[] => {
  const hit = new Set(bumps(path, guests));
  for (const p of along(path)) for (const s of STOOLS) if (!own.includes(s) && s.edge(p) < BODY) hit.add(s.name);
  return [...hit];
};

/** The Tip Box and the crate under it (`buildTipBox`), all of it below head height. */
const TIP_STAND = box('the tip box', TIP_BOX, 24, 12);
/** What a diner walking `path` bumps into with the Tip Box out. */
const bumpsPastBox = (path: Vec[], guests: Vec[], skip?: (s: Shape) => boolean): string[] => {
  const hit = new Set(bumps(path, guests, skip));
  for (const p of along(path)) if (TIP_STAND.edge(p) < BODY) hit.add(TIP_STAND.name);
  return [...hit];
};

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

  it('walks every diner out past the tip box, and the one with the tip to it and on out', () => {
    for (const t of TABLE_DEFS) {
      const others = TABLE_DEFS.filter((o) => o.id !== t.id).flatMap((o) => seats(o.id));
      seats(t.id).forEach((s, i) => {
        const at = `table ${t.id} seat ${i}`;
        expect(bumpsPastBox(tableExit(s), others), at).toEqual([]);
        const { toBox, away } = tipExit(s);
        expect(bumpsPastBox(toBox, others), `${at}, to the tip box`).toEqual([]);
        expect(bumpsPastBox([toBox[toBox.length - 1], ...away], others), `${at}, from the tip box`).toEqual([]);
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

  it("walks into the line along the mat's street edge and between the rows, and sits back onto a stool", () => {
    for (const size of SIZES) {
      QUEUE_SPOTS.forEach((_, row) => {
        const ahead = QUEUE_SPOTS.slice(0, row).flatMap((__, j) => onStools(4, j));
        const places = onStools(size, row);
        places.forEach((stool, i) => {
          const settled = places.slice(i + 1);
          const walk = [arrival(i, size), ...stoolEntry(row, stoolFor(size, i))];
          const at = `party of ${size} to row ${row}, member ${i}`;
          expect(bumpsAmongStools(walk, [...ahead, ...settled]), at).toEqual([]);
          expect(bumpsAmongStools([walk[walk.length - 1], stool], [...ahead, ...settled], [stoolAt(stool)]), `${at}, sitting down`).toEqual([]);
        });
      });
    }
  });

  it('sits everyone in line clear of the rope, its posts and the stools beside them', () => {
    for (const size of SIZES) {
      QUEUE_SPOTS.forEach((_, row) => {
        for (const p of onStools(size, row)) expect(bumpsAmongStools([p, p], [], [stoolAt(p)]), `party of ${size} at row ${row}`).toEqual([]);
      });
    }
  });

  it('moves a seated group up a place along the gap in front, clear of the stools either side', () => {
    for (const size of SIZES) {
      for (let row = 1; row < QUEUE_SPOTS.length; row++) {
        const others = QUEUE_SPOTS.flatMap((__, j) => (j === row || j === row - 1 ? [] : onStools(4, j)));
        for (const [i, from] of onStools(size, row).entries()) {
          const to = onStools(size, row - 1)[i];
          const way = stoolUp(row, stoolFor(size, i));
          const at = `party of ${size} up from row ${row}, member ${i}`;
          expect(bumpsAmongStools([from, way[0]], others, [stoolAt(from)]), `${at}, standing up`).toEqual([]);
          expect(bumpsAmongStools(way, others), at).toEqual([]);
          expect(bumpsAmongStools([way[way.length - 1], to], others, [stoolAt(to)]), `${at}, sitting down`).toEqual([]);
        }
      }
    }
  });

  it('takes a guest still walking in on to their stool when the line moves on', () => {
    for (const size of SIZES) {
      for (let row = 1; row < QUEUE_SPOTS.length; row++) {
        for (let i = 0; i < size; i++) {
          const stool = stoolFor(size, i);
          const walkIn = [...along(stoolEntry(row, stool))].filter((_, k) => k % 6 === 0);
          // The line moves on by one place or more while they walk in. The rows in front are
          // still taken; those they walk between are emptying.
          for (let to = row - 1; to >= 0; to--) {
            const others = QUEUE_SPOTS.flatMap((__, j) => (j < to ? onStools(4, j) : []));
            for (const p of walkIn) {
              const { way, on } = stoolWay(p, to, stool);
              const seat = stoolSpot(on, stool);
              const at = `party of ${size} into row ${row}, member ${i}, moved on to row ${to} at (${Math.round(p.x)}, ${Math.round(p.y)})`;
              expect(bumpsAmongStools([p, ...way], others), at).toEqual([]);
              expect(bumpsAmongStools([way[way.length - 1], seat], others, [stoolAt(seat)]), `${at}, sitting down`).toEqual([]);
            }
          }
        }
      }
    }
  });

  it('steps off a stool into the gap and out onto the street, past everyone still waiting', () => {
    for (const size of SIZES) {
      QUEUE_SPOTS.forEach((_, row) => {
        const waiting = QUEUE_SPOTS.flatMap((__, j) => (j === row ? [] : onStools(4, j)));
        for (const [i, m] of onStools(size, row).entries()) {
          const path = [m, ...stoolExit(row, stoolFor(size, i))];
          const at = `party of ${size} at row ${row}, member ${i}`;
          expect(bumpsAmongStools(path.slice(0, 2), waiting, [stoolAt(m)]), `${at}, getting up`).toEqual([]);
          expect(bumpsAmongStools(path.slice(1), waiting), at).toEqual([]);
        }
      });
    }
  });

  it('walks a guest who gives up on the way in back out, past everyone waiting', () => {
    for (const size of SIZES) {
      QUEUE_SPOTS.forEach((_, row) => {
        const ahead = QUEUE_SPOTS.slice(0, row).flatMap((__, j) => onStools(4, j));
        for (let i = 0; i < size; i++) {
          const walk = [arrival(i, size), ...stoolEntry(row, stoolFor(size, i))];
          for (const p of [...along(walk)].filter((_, k) => k % 6 === 0)) {
            expect(bumpsAmongStools([p, ...stoolLeave(p)], ahead), `party of ${size} into row ${row}, member ${i}, at (${Math.round(p.x)}, ${Math.round(p.y)})`).toEqual([]);
          }
        }
      });
    }
  });

  it('walks a group up to a full line on the stools and back, clear of it', () => {
    const full = QUEUE_SPOTS.flatMap((_, j) => onStools(4, j));
    for (const size of SIZES) {
      for (let i = 0; i < size; i++) {
        const { look, away } = turnBack(i, size);
        expect(bumpsAmongStools([arrival(i, size), look], full), `party of ${size}, member ${i}, walking up`).toEqual([]);
        expect(bumpsAmongStools([look, ...away], full), `party of ${size}, member ${i}, walking back`).toEqual([]);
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

describe("Rabbit's walkways", () => {
  it('runs every walkway clear of the furniture, the decor and the perks', () => {
    for (let a = 0; a < PATH_NODES.length; a++) {
      for (let b = 0; b < PATH_NODES.length; b++) {
        if (a === b) continue;
        const path = [nodePos(a), ...route(a, b).map(nodePos)];
        const hit = new Set<string>();
        for (const p of along(path)) for (const s of [...SOLID, TIP_STAND]) if (s.edge(p) < BODY) hit.add(s.name);
        const [from, to] = [PATH_NODES[a], PATH_NODES[b]];
        expect([...hit], `from (${from.x}, ${from.y}) to (${to.x}, ${to.y})`).toEqual([]);
      }
    }
  });
});
