import { describe, expect, it } from 'vitest';
import { ACROSS, benches, clusterOffsets, seats, tableSpot, type Block, type TableDef, type Vec } from '../src/sim/layout';
import { PLACES, type PlaceId } from '../src/sim/places';
import { BASKET, DECOR_ROOM, FIRE, PERK_ROOM, PHOTO, RAILING, SCENERY, SPRING_AT, TORCHES, onDeck } from '../src/sim/places/forestLayout';
import {
  BIRDCAGE_ARM,
  DECOR,
  HELPER_TURN,
  PERK_SPOTS,
  POLES,
  QUEUE_ROPE,
  QUEUE_SPOTS,
  SPEAKER_OFF,
  STOOL,
  STOOL_ACROSS,
  STOVE_OFF,
  TIP_BOX,
  arrival,
  stoolEntry,
  stoolExit,
  stoolFor,
  stoolLeave,
  stoolOffsets,
  stoolSpot,
  stoolUp,
  stoolWay,
  tipExit,
  turnBack,
} from '../src/sim/places/townLayout';

/**
 * Guests walk round what stands on the floor, never through it. In each place, every route a guest
 * takes into the line, out of it, up from a seat, or down from the player's hand is walked against
 * the furniture, the decor and the other guests, with the house full. Footprints are measured from
 * the props' builders, in centimetres.
 */

/** A guest's half-width at the hips (`TORSO` in character.ts). */
const BODY = 21;
/** A guest's head (`BODY.headR`), the part that meets a rope hung at head height. */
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

const block = (name: string, b: Block): Shape => box(name, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, (b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2);

const DECK = circle("the photo spot's deck", PHOTO, PHOTO.r);

function benchesOf(t: TableDef): Shape[] {
  // buildBench: 50 cm a guest plus 6, and 30 deep.
  const half = (50 * (t.seats / 2) + 6) / 2;
  return benches(t).map((b, i) => box(`table ${t.id}'s ${i ? 'back' : 'side'} bench`, b, b.alongX ? half : 15, b.alongX ? 15 : half));
}

const { town, forest } = PLACES;

/** What stands on each place's floor besides the tables and their benches, met at the hips. */
const STANDING: Record<PlaceId, Shape[]> = {
  town: [
    // stall.ts: the cart body from 26 cm behind its centre to its top's overhang in front.
    box('the cart', town.layout.onCart(24, -15), 50, 140),
    ...[-202, 202].map((along) => circle('a tent pole', town.layout.onCart(91, along), 5)),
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
    // upgrades.ts: the radio's cabinet 67 by 40 turned to face the camera, its speaker 36 by 34,
    // and the busker with the tin at its feet.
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
    // The tip box and the crate under it (`buildTipBox`), all of it below head height.
    box('the tip box', TIP_BOX, 24, 12),
  ],
  forest: [
    // The same cart, mirrored.
    box('the cart', forest.layout.onCart(24, -15), 140, 50),
    ...[-202, 202].map((along) => circle('a tent pole', forest.layout.onCart(91, along), 5)),
    box('the spring', SPRING_AT, 34, 95),
    // The stones, and room for the heat.
    circle('the campfire', FIRE, FIRE.r + 8),
    // Logs 60 long stacked 40 deep, their ends to the camera.
    box('the woodpile', FIRE.wood, 30, 20, -Math.PI / 4),
    box('the railing', { x: RAILING.x, y: (RAILING.y0 + RAILING.y1) / 2 }, 6, (RAILING.y1 - RAILING.y0) / 2),
    // forest.ts: a trunk half as wide again where it spreads into its roots. camp.ts: a tent's floor 124 across.
    circle("the lamp's pine", SCENERY.pine, SCENERY.pine.r * 1.5),
    ...SCENERY.tents.map((t) => box('a tent', t, 62, 62, -t.face)),
    // jeep.ts: a metre across its bumper, and the hooks on it a metre from the middle.
    box('the 4x4', SCENERY.jeep, 50, 102, -SCENERY.jeep.face),
    DECK,
    // torches.ts: a pole and the stones round its foot.
    ...TORCHES.map((p) => circle('a torch', p, 17)),
    ...Object.entries({ ...PERK_ROOM, ...DECOR_ROOM }).map(([name, b]) => block(name, b)),
  ],
};

/** What hangs at head height: Town Park's rope along the line, and the trays on the cart's front post in the forest (`hangTrays`). */
const HANGING: Record<PlaceId, Shape> = {
  town: box('the rope', { x: (QUEUE_ROPE.posts[0] + QUEUE_ROPE.posts[3]) / 2, y: QUEUE_ROPE.y }, (QUEUE_ROPE.posts[3] - QUEUE_ROPE.posts[0]) / 2, 2),
  forest: box('the trays', { x: forest.layout.onCart(91, 202).x + 5, y: forest.layout.onCart(91, 202).y + 5 }, 20, 2, -Math.PI / 4),
};

/** Points every 2 cm along a route. */
function* along(path: Vec[]): Generator<Vec> {
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1];
    const b = path[k];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
    for (let j = 0; j <= n; j++) yield { x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n };
  }
}

/** The furniture, and what else stands on the floor. */
const solidIn = (id: PlaceId): Shape[] => [...PLACES[id].layout.tables.flatMap((t) => [box(`table ${t.id}`, t, t.size / 2, t.size / 2), ...benchesOf(t)]), ...STANDING[id]];

/** What a guest walking a path bumps into, by name, among other guests and leaving out what `skip` picks. */
type Bumps = (path: Vec[], guests?: Vec[], skip?: (s: Shape) => boolean) => string[];

function bumpsIn(id: PlaceId): Bumps {
  const solid = solidIn(id);
  return (path, guests = [], skip = () => false) => {
    const hit = new Set<string>();
    for (const p of along(path)) {
      for (const s of solid) if (!skip(s) && s.edge(p) < BODY) hit.add(s.name);
      if (HANGING[id].edge(p) < HEAD) hit.add(HANGING[id].name);
      for (const g of guests) if (Math.hypot(p.x - g.x, p.y - g.y) < 2 * BODY) hit.add(`a guest at (${Math.round(g.x)}, ${Math.round(g.y)})`);
    }
    return [...hit];
  };
}

const SIZES = [1, 2, 3, 4];

for (const { id, layout } of Object.values(PLACES)) {
  const { tables, line, walkways } = layout;
  const { spots } = line;
  const bumps = bumpsIn(id);
  /** Where the members of a group of `size` stand at place `i` in line. */
  const inLine = (size: number, i: number): Vec[] => clusterOffsets(size).map((o) => ({ x: spots[i].x + o.x, y: spots[i].y + o.y }));

  describe(`${id}: guest routes`, () => {
    it('leaves every seat clear of the tables, the decor and the other diners', () => {
      for (const t of tables) {
        const others = tables.filter((o) => o.id !== t.id).flatMap((o) => seats(o));
        const own = new Set(benchesOf(t).map((b) => b.name));
        seats(t).forEach((s, i) => {
          // Standing up, the first step backs off the guest's own bench.
          const path = [s, ...layout.tableExit(s)];
          expect(bumps(path.slice(0, 2), others, (b) => own.has(b.name)), `table ${t.id} seat ${i}, standing up`).toEqual([]);
          expect(bumps(path.slice(1), others), `table ${t.id} seat ${i}`).toEqual([]);
        });
      }
    });

    it('walks into the line in single file, without passing anyone', () => {
      for (const size of SIZES) {
        spots.forEach((_, spot) => {
          const ahead = spots.slice(0, spot).flatMap((__, j) => inLine(4, j));
          const places = inLine(size, spot);
          // The last member in the list leads the file, so the others are still behind them.
          places.forEach((place, i) => {
            const settled = places.slice(i + 1);
            const path = [line.arrival(i, size), ...line.entry(place)];
            expect(bumps(path, [...ahead, ...settled]), `party of ${size} to spot ${spot}, member ${i}`).toEqual([]);
          });
        });
      }
    });

    it('stands everyone in line clear of what stands along it', () => {
      for (const size of SIZES) {
        spots.forEach((_, spot) => {
          for (const p of inLine(size, spot)) expect(bumps([p, p]), `party of ${size} at spot ${spot}`).toEqual([]);
        });
      }
    });

    it('steps out of the line and away, past everyone still waiting', () => {
      for (const size of SIZES) {
        spots.forEach((_, spot) => {
          // Every other spot full, and the group behind already moved up into this one.
          const waiting = spots.flatMap((__, j) => (j === spot ? [] : inLine(4, j)));
          const movedUp = spot < spots.length - 1 ? inLine(4, spot) : [];
          for (const [i, m] of inLine(size, spot).entries()) {
            const path = [m, ...line.exit(m)];
            expect(bumps(path, waiting), `party of ${size} at spot ${spot}, member ${i}`).toEqual([]);
            // The ones moving up are still a step behind while the leaver steps out.
            expect(bumps(path.slice(1), movedUp), `party of ${size} at spot ${spot}, member ${i}, after stepping out`).toEqual([]);
          }
        });
      }
    });

    it('walks a group up to a full line and back, clear of it and of anyone else on the way', () => {
      const full = spots.flatMap((_, j) => inLine(4, j));
      // Guests who gave up in line, walking off from every place in it.
      const leaving = full.flatMap((m) => [...along(line.exit(m))]);
      // The next group can walk in while this one walks back.
      const mouth = line.entry(spots[spots.length - 1])[0];
      const arriving = [0, 1, 2, 3].flatMap((j) => [...along([line.arrival(j, 4), mouth])]);
      for (const size of SIZES) {
        for (let i = 0; i < size; i++) {
          const { look, away } = line.turnBack(i, size);
          expect(bumps([line.arrival(i, size), look], full), `party of ${size}, member ${i}, walking up`).toEqual([]);
          expect(bumps([look, ...away], [...full, ...leaving]), `party of ${size}, member ${i}, walking back`).toEqual([]);
          expect(bumps(away, arriving), `party of ${size}, member ${i}, past the next group`).toEqual([]);
        }
      }
    });

    it('sets a group carried from anywhere down on a walkway, and walks it out like a diner', () => {
      const diners = tables.flatMap((t) => seats(t));
      const held: Vec[] = [...tables, ...spots, layout.cart, layout.view];
      for (const h of held) {
        const path = layout.dropExit(h);
        expect(bumps(path, diners), `carried at (${h.x}, ${h.y})`).toEqual([]);
      }
    });
  });

  describe(`${id}: Rabbit's walkways`, () => {
    it('runs every walkway clear of the furniture, the decor and the perks', () => {
      const { nodes, nodePos, route } = walkways;
      for (let a = 0; a < nodes.length; a++) {
        for (let b = 0; b < nodes.length; b++) {
          if (a === b) continue;
          const [from, to] = [nodes[a], nodes[b]];
          expect(bumps([nodePos(a), ...route(a, b).map(nodePos)]), `from (${from.x}, ${from.y}) to (${to.x}, ${to.y})`).toEqual([]);
        }
      }
    });
  });
}

describe('forest: the Back Basket', () => {
  it('has room behind Rabbit at every stop, with every seat taken', () => {
    const { tables, kitchen, tub, fire } = forest.layout;
    const solid = [...solidIn('forest'), ...tables.flatMap((t) => seats(t).map((s, i) => circle(`table ${t.id}'s guest ${i}`, s, BODY)))];
    const stops = { kitchen, tub, fire: fire!.spot, woodpile: { ...fire!.spot, face: fire!.wood.face }, ...Object.fromEntries(tables.map((t) => [`table ${t.id}`, tableSpot(t)])) };
    for (const [name, { x, y, face }] of Object.entries(stops)) {
      const hit = new Set<string>();
      for (let back = BODY; back <= BASKET.reach; back++) {
        for (let side = -BASKET.half; side <= BASKET.half; side++) {
          const p = { x: x - Math.sin(face) * back + Math.cos(face) * side, y: y - Math.cos(face) * back - Math.sin(face) * side };
          for (const s of solid) if (s.edge(p) < 0) hit.add(s.name);
        }
      }
      expect([...hit], name).toEqual([]);
    }
  });
});

describe('forest: the photo spot and the snack stand', () => {
  const { tables, exitBy, photo, snacks } = forest.layout;
  const bumps = bumpsIn('forest');
  /** What a group on the deck is let onto. */
  const onIt = (s: Shape) => s === DECK || s.name === 'photo';
  const { bench, frame } = PHOTO;
  const BENCH = box('the bench', onDeck(0, bench.down), bench.half, bench.deep, -Math.PI / 4);
  const FRAME = box('the frame', onDeck(0, frame.down), frame.half, 5, -Math.PI / 4);

  it('takes a diner past either or both of them and on out, from every seat', () => {
    for (const t of tables) {
      const others = tables.filter((o) => o.id !== t.id).flatMap((o) => seats(o));
      seats(t).forEach((s, i) => {
        for (const stops of [{ photo: true }, { snacks: true }, { photo: true, snacks: true }]) {
          const legs = exitBy!(s, stops);
          const stands = [...(stops.photo ? [photo!.way] : []), ...(stops.snacks ? [snacks!] : [])];
          const at = `table ${t.id} seat ${i}, ${Object.keys(stops).join(' and ')}`;
          expect(legs.slice(0, -1).map((leg) => leg.at(-1)), at).toEqual(stands);
          legs.forEach((leg, n) => {
            // The first step, off the guest's own bench, is the same as on any other way out.
            const path = n ? [stands[n - 1], ...leg] : leg;
            expect(bumps(path, others, onIt), `${at}, leg ${n}`).toEqual([]);
          });
          expect(legs.at(-1)!.at(-1), at).toEqual(forest.layout.tableExit(s).at(-1));
        }
      });
    }
  });

  it('gets a whole group onto the deck and off it again without anyone walking through the others, the bench or the frame', () => {
    for (const size of SIZES) {
      const places = photo!.places(size);
      expect(places).toHaveLength(size);
      places.forEach((p, i) => {
        const at = `party of ${size}, place ${i}`;
        // The first ones in are the last ones out, so both ways pass the same friends.
        const walk = [photo!.way, p.foot ?? p];
        expect(bumps(walk, places.slice(0, i), onIt), at).toEqual([]);
        for (const q of along(walk)) for (const s of [BENCH, FRAME]) expect(s.edge(q), `${at}, past ${s.name}`).toBeGreaterThanOrEqual(s === FRAME ? BODY : 0);
        // Everyone stands on the deck, clear of whoever walks by along the railing.
        expect(DECK.edge(p), at).toBeLessThan(-15);
        expect(bumps([p, p], [], onIt), at).toEqual([]);
        for (const q of along(forest.layout.tableExit(seats(tables[0])[0]).slice(1))) expect(Math.hypot(q.x - p.x, q.y - p.y), at).toBeGreaterThanOrEqual(2 * BODY);
      });
    }
  });

  it('lets a guest stop for a snack without standing in the way of the next ones out', () => {
    for (const t of tables) {
      for (const s of seats(t)) for (const q of along(forest.layout.tableExit(s).slice(1))) expect(Math.hypot(q.x - snacks!.x, q.y - snacks!.y), `table ${t.id}`).toBeGreaterThanOrEqual(2 * BODY - 1);
    }
  });
});

describe('town: the tip box and the stools', () => {
  const { tables } = town.layout;
  const bumps = bumpsIn('town');
  /** Where a group sits with the stools out. */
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

  it('walks a diner to the tip box and on out', () => {
    for (const t of tables) {
      const others = tables.filter((o) => o.id !== t.id).flatMap((o) => seats(o));
      seats(t).forEach((s, i) => {
        const { toBox, away } = tipExit(s);
        expect(bumps(toBox, others), `table ${t.id} seat ${i}, to the tip box`).toEqual([]);
        expect(bumps([toBox[toBox.length - 1], ...away], others), `table ${t.id} seat ${i}, from the tip box`).toEqual([]);
      });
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

  // Over three thousand walks, which can take GitHub's runners longer than Vitest's own limit of 5 seconds.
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
  }, 30000);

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
});
