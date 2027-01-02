/**
 * What every floor plan is made of, in centimetres. Each place lays out its own stall from these
 * (`places/townLayout.ts`). x runs down to the right on screen and y down to the left, and the
 * camera looks in from the front corner. The sim walks the hero along a plan's walkways, and the
 * 3D view builds the stall from the same numbers, so moving a table is a one-line change.
 */
export interface Vec {
  x: number;
  y: number;
}

/** Where Rabbit stands to do something, and the way they face doing it (radians, 0 faces +y). */
export interface Stand extends Vec {
  face: number;
}

export interface TableDef {
  id: number;
  /** Centre of the table top. */
  x: number;
  y: number;
  seats: 2 | 4;
  /** Edge length of the square top. */
  size: number;
  /** The open side the hero serves from: +x, down to the right on screen, or +y, down to the left. */
  serve: 'x' | 'y';
  /** The tables close enough for a mood to carry, by id. */
  near: readonly number[];
}

/** A place on a bench, and the way a guest sitting there faces (radians, 0 faces +y). */
export interface Seat extends Vec {
  face: number;
  /** A seated guest's root height in cm, for a seat that isn't a dining bench (a stool in line). */
  h?: number;
}

/** One step to the right on screen, as a floor direction. */
export const ACROSS: Vec = { x: Math.SQRT1_2, y: -Math.SQRT1_2 };

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

/** Edge length of a table's top, by how many it seats. */
export const TABLE_SIZE = { 2: 78, 4: 115 } as const;
/** How far a bench sits out from the table's edge. */
const BENCH_OUT = 26;

/** A round footprint on a table top, in cm from the table's centre along the floor's axes. */
export interface TableSpot {
  x: number;
  y: number;
  r: number;
}

/**
 * What stands on a table of the given size, in cm from its centre. The guests sit along -x and -y,
 * so their dish goes on the back corner in front of them, a plate's width (`meal.r`) from the
 * edges. The perks take the front half, the side the camera sees and nobody sits at: the tea tray
 * toward the front corner, the basket of peanuts on the right corner, and the saucer for shells
 * just in front of the basket, where nothing hides it. The jar of crackers keeps the left corner
 * (`buildTable`). Footprints include each rim.
 */
export function tabletop(size: number): { meal: TableSpot; tea: TableSpot; peanuts: TableSpot; shells: TableSpot; jar: TableSpot } {
  const h = size / 2;
  const big = size > 100;
  const peanuts = { x: h * 0.64, y: -h * 0.56, r: big ? 15 : 13 };
  return {
    meal: { x: -h * 0.44, y: -h * 0.44, r: 17 },
    tea: { x: h * 0.31, y: h * 0.53, r: big ? 20 : 17 },
    peanuts,
    shells: { x: peanuts.x + 5.5, y: peanuts.y + peanuts.r + 10, r: 7 },
    jar: { x: -h + 17, y: h - 12, r: 8 },
  };
}

/** Where a mug stands in front of each guest, in the order of `seats`, in cm from the table's centre: clear of the meal and the jar, and at a big table off the runner. */
export function mugSpots(size: number): TableSpot[] {
  const at = size > 100 ? [[-49, -34], [-34, -49], [-49, 27], [27, -49]] : [[-31, 12], [12, -31]];
  return at.map(([x, y]) => ({ x, y, r: 7 }));
}

/**
 * Benches stand on a table's two far sides, so every guest faces the camera and nobody hides
 * their own table. Seats are listed in the order a group fills them: a couple at a big table
 * takes the two seats round the back corner, close to each other.
 */
export function seats(t: TableDef): Seat[] {
  const back = t.size / 2 + BENCH_OUT;
  const left = (dy: number): Seat => ({ x: t.x - back, y: t.y + dy, face: Math.PI / 2 });
  const rear = (dx: number): Seat => ({ x: t.x + dx, y: t.y - back, face: 0 });
  return t.seats === 4 ? [left(-28), rear(-28), left(28), rear(28)] : [left(0), rear(0)];
}

/** Where the bench on each far side stands: along y on the -x side, along x on the -y side. */
export function benches(t: TableDef): { x: number; y: number; alongX: boolean }[] {
  const back = t.size / 2 + BENCH_OUT;
  return [
    { x: t.x - back, y: t.y, alongX: false },
    { x: t.x, y: t.y - back, alongX: true },
  ];
}

/** Where the hero stands to serve a table: at one of its two near edges, facing the guests. */
export function tableSpot(t: TableDef): Stand {
  const out = t.size / 2 + 30;
  return t.serve === 'x' ? { x: t.x + out, y: t.y, face: -Math.PI / 2 } : { x: t.x, y: t.y + out, face: Math.PI };
}

// ---------------------------------------------------------------------------
// The line
// ---------------------------------------------------------------------------

/**
 * Where each member of a waiting group stands. They stand side by side across the screen, so
 * nobody is hidden behind a friend.
 */
export function clusterOffsets(size: number): Vec[] {
  const step = 64;
  return Array.from({ length: size }, (_, i) => {
    const d = (i - (size - 1) / 2) * step;
    return { x: ACROSS.x * d, y: ACROSS.y * d };
  });
}

/** Where groups wait to be seated, and how guests come to the line and leave it. */
export interface Line {
  /** The middle of each group's place. The front of the line is index 0. */
  spots: readonly Vec[];
  /** The way guests in line face. */
  face: number;
  /** Where member `i` of a group of `size` appears, off screen. */
  arrival(i: number, size: number): Vec;
  /** Still on the way in, short of the line itself. */
  outside(p: Vec): boolean;
  /** The way in to a place in the line. */
  entry(to: Vec): Vec[];
  /** On up the line, from one place to another. */
  up(from: Vec, to: Vec): Vec[];
  /** Out of the line, for a guest who gave up waiting. */
  exit(from: Vec): Vec[];
  /** For a group that finds the line full: where member `i` stops to look, and the way back. */
  turnBack(i: number, size: number): { look: Vec; away: Vec[] };
  /** The same line with Queue Stools out, in a place where the stall can have them. */
  stools?: StoolLine;
}

/** A line with a row of stools standing ready at each place. */
export interface StoolLine {
  /** The stool member `member` of a group of `size` sits on, whichever row the group is at. */
  taken(size: number, member: number): number;
  /** Where each member of a group at place `row` sits, from the place's middle. */
  offsets(size: number, row: number): Vec[];
  /** Where stool `i` of row `row` stands. */
  spot(row: number, i: number): Vec;
  /** The stool under a guest at `p`, if there is one. */
  under(p: Vec): { row: number; i: number } | null;
  /** Up a row, from one stool to the same one in front. */
  up(row: number, i: number): Vec[];
  /** On into the line toward stool `i` of row `row`, for a guest at `p` who isn't sitting; `on` is the row they get to. */
  way(p: Vec, row: number, i: number): { way: Vec[]; on: number };
  /** Out of the line, for a guest who gave up wherever they are. */
  leave(p: Vec): Vec[];
}

// ---------------------------------------------------------------------------
// Walkways. The hero only walks along them, so pathing is a tiny Dijkstra.
// ---------------------------------------------------------------------------

export interface Walkways {
  /** Every point on the walkways where the hero can stop or turn. */
  nodes: readonly Vec[];
  nodeAt(p: Vec): number;
  nodePos(id: number): Vec;
  /** Node ids to walk through, excluding the start node. */
  route(from: number, to: number): number[];
  routeLength(from: number, to: number): number;
  /** Floor points along the walkways from one place to another, ending exactly at `to`. */
  walkway(from: Vec, to: Vec): Vec[];
}

/** The walkways through `nodes`, with a way both ways between each linked pair. */
export function buildWalkways(nodes: readonly Vec[], links: readonly (readonly [number, number])[]): Walkways {
  const edges: { to: number; cost: number }[][] = nodes.map(() => []);
  for (const [a, b] of links) {
    const cost = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
    edges[a].push({ to: b, cost });
    edges[b].push({ to: a, cost });
  }

  function nodeAt(p: Vec): number {
    let best = 0;
    let bestD = Infinity;
    nodes.forEach((n, id) => {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < bestD) [best, bestD] = [id, d];
    });
    return best;
  }

  const nodePos = (id: number): Vec => ({ x: nodes[id].x, y: nodes[id].y });

  function route(from: number, to: number): number[] {
    if (from === to) return [];
    const dist = new Map<number, number>([[from, 0]]);
    const prev = new Map<number, number>();
    const open = new Set<number>([from]);
    while (open.size) {
      let cur = -1;
      let curD = Infinity;
      for (const id of open) {
        const d = dist.get(id)!;
        if (d < curD) {
          curD = d;
          cur = id;
        }
      }
      open.delete(cur);
      if (cur === to) break;
      for (const e of edges[cur]) {
        const nd = curD + e.cost;
        if (nd < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, nd);
          prev.set(e.to, cur);
          open.add(e.to);
        }
      }
    }
    const path: number[] = [];
    let n: number | undefined = to;
    while (n !== undefined && n !== from) {
      path.unshift(n);
      n = prev.get(n);
    }
    return n === from ? path : [];
  }

  function routeLength(from: number, to: number): number {
    let len = 0;
    let cur = nodePos(from);
    for (const id of route(from, to)) {
      const p = nodePos(id);
      len += Math.hypot(p.x - cur.x, p.y - cur.y);
      cur = p;
    }
    return len;
  }

  function walkway(from: Vec, to: Vec): Vec[] {
    const a = nodeAt(from);
    return [nodePos(a), ...route(a, nodeAt(to)).map(nodePos), { x: to.x, y: to.y }];
  }

  return { nodes, nodeAt, nodePos, route, routeLength, walkway };
}

// ---------------------------------------------------------------------------
// A place's floor plan
// ---------------------------------------------------------------------------

/** A box on the floor plan, from height `h0` to `h1` above the floor. */
export interface Block {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  h0: number;
  h1: number;
}

/** A box round a floor point, `hx` out along x and `hy` out along y. */
export function blockAt(x: number, y: number, hx: number, hy: number, h0: number, h1: number): Block {
  return { x0: x - hx, x1: x + hx, y0: y - hy, y1: y + hy, h0, h1 };
}

/** Where a group stands for a photo together on its way out. */
export interface PhotoSpot {
  /** Everyone gets on and off here. */
  way: Vec;
  /** A place each for `size` guests, in the order they get there: whoever goes furthest in comes first. */
  places(size: number): PhotoPlace[];
}

export interface PhotoPlace extends Stand {
  /** For a place on the bench, where they hop up from. */
  foot?: Vec;
}

/** What a diner stops for on the way out. */
export interface Stops {
  photo?: boolean;
  snacks?: boolean;
}

/** A campfire the hero keeps lit. It warms the tables beside it. */
export interface Campfire extends Vec {
  /** Out to the edge of its ring of stones. */
  r: number;
  /** Where the hero stands to put a log on. */
  spot: Stand;
  /** The middle of the woodpile, and the way its logs' ends face. */
  wood: Stand;
  /** The tables it warms while it burns, by id. */
  warms: readonly number[];
}

export interface Layout {
  /** The floor point the game camera looks at. */
  view: Vec;
  /** What every screen keeps in view besides everything the player can click. */
  keep: readonly Block[];
  /** Every table the stall can have, by id. */
  tables: readonly TableDef[];
  /** The angkringan cart's middle. */
  cart: Vec;
  /** A floor point on the cart, in its own space: `out` cm toward the guests, `along` cm along the counter. */
  onCart(out: number, along: number): Vec;
  /** Where the first order slip hangs over the cart. The rest follow to its right. */
  slips: Vec;
  /** The wash station's middle. */
  wash: Vec;
  /** The campfire, in a place that has one. */
  fire?: Campfire;
  /** Where the hero stands at the pass (and starts the night), and at the wash station. */
  kitchen: Stand;
  tub: Stand;
  walkways: Walkways;
  line: Line;
  /** The floor's height under a point, in cm. */
  ground(x: number, y: number): number;
  /** The way out from a seat, for a diner. */
  tableExit(from: Seat): Vec[];
  /** The same with a stop at the tip box, in a place where the stall can have one. */
  tipExit?(from: Seat): { toBox: Vec[]; away: Vec[] };
  /** The same in legs, one to each stop in turn and the last one out, in a place with somewhere to stop. */
  exitBy?(from: Seat, stops: Stops): Vec[][];
  photo?: PhotoSpot;
  /** Where a diner stands to take something home. */
  snacks?: Stand;
  /** For a group that gives up while carried: where it's set down, then the way out. */
  dropExit(at: Vec): Vec[];
}
