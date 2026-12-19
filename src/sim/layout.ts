/**
 * The floor plan, in centimetres. x runs along the back-right wall and y along the back-left
 * wall; the back corner (0, 0) is at the top of the screen and the camera looks in from the
 * front corner. The sim walks the hero along these aisles, and the 3D view builds the stall from
 * the same numbers, so moving a table is a one-line change.
 *
 * It follows how a restaurant zones its floor. The back of house is the tiled strip along the
 * back-left wall: storage in the corner, then the washing-up, then the angkringan cart, so dirty
 * dishes never cross the dining area where food goes out. Guests wait on a mat on the street
 * outside the front-left edge and are seated in the dining area, facing the camera.
 */
export interface Vec {
  x: number;
  y: number;
}

export interface TableDef {
  id: number;
  /** Centre of the table top. */
  x: number;
  y: number;
  seats: 2 | 4;
  /** Edge length of the square top. */
  size: number;
  /** Position in the 2 x 3 grid that decides which tables are neighbours. */
  row: number;
  col: number;
}

/** A place on a bench, and the way a guest sitting there faces (radians, 0 faces +y). */
export interface Seat extends Vec {
  face: number;
}

export const ROOM = { w: 830, d: 950 };
/** The tiled staff strip along the back-left wall. */
export const BOH = { w: 235 };
/** The angkringan cart's centre, its counter facing the dining area. */
export const STALL_AT: Vec = { x: 115, y: 760 };
/** The wash station's centre, its back against the wall, a step from the cart's back end. */
export const WASH_AT: Vec = { x: 45, y: 430 };
/**
 * The woven mat guests wait on, on the street outside the front-left edge. It's wide enough for
 * a party of four standing across it to keep their heads clear of the rope.
 */
export const QUEUE_MAT = { x: 0, y: ROOM.d + 118, length: 650, width: 186 };
/**
 * A rope on four bamboo posts along the mat's deck side keeps the line off the deck. The street
 * side is open, so a guest who gives up can step out of line.
 */
export const QUEUE_ROPE = {
  y: QUEUE_MAT.y - QUEUE_MAT.width / 2 - 12,
  posts: [0, 1, 2, 3].map((i) => 15 + (i * (QUEUE_MAT.length - 30)) / 3),
};
/** The street is a step below the deck. */
export const STREET_DROP = 16;

/** Decor standing on the floor. The guests' routes keep clear of it (tests/routes.test.ts). */
export const DECOR = {
  /** A banana plant in the back-right corner, out of the aisle along the right edge. */
  banana: { x: 770, y: 95 },
  snakePlant: { x: 300, y: 34 },
  /** A petromax on a bamboo post, and the menu board, where the line starts. */
  lamp: { x: -40, y: ROOM.d + 40 },
  board: { x: -60, y: ROOM.d + 15 },
};
/** Bamboo poles for the bulb strings, at three corners of the deck. */
export const POLES: Vec[] = [
  { x: 12, y: 12 },
  { x: ROOM.w - 12, y: 12 },
  { x: 12, y: ROOM.d - 12 },
];

const TABLE_SIZE = { 2: 78, 4: 115 } as const;
/** Grid rows run along x, columns along y: column 0 is the front row, nearest the cart and the door. */
const ROW_X = [465, 695];
const COL_Y = [790, 545, 300];
/** How far a bench sits out from the table's edge. */
const BENCH_OUT = 26;

const table = (id: number, row: number, col: number, seats: 2 | 4): TableDef => ({
  id,
  x: ROW_X[row],
  y: COL_Y[col],
  seats,
  size: TABLE_SIZE[seats],
  row,
  col,
});

export const TABLE_DEFS: TableDef[] = [
  table(0, 0, 0, 2),
  table(1, 0, 1, 4),
  table(2, 0, 2, 2),
  table(3, 1, 0, 4),
  table(4, 1, 1, 2),
  table(5, 1, 2, 4),
];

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

/** Tables that share an edge influence each other's mood. */
export function tableNeighbors(id: number): number[] {
  const t = TABLE_DEFS[id];
  return TABLE_DEFS.filter(
    (o) => o.id !== id && Math.abs(o.row - t.row) + Math.abs(o.col - t.col) === 1,
  ).map((o) => o.id);
}

/**
 * Benches stand on a table's two far sides, so every guest faces the camera and nobody hides
 * their own table. Seats are listed in the order a group fills them: a couple at a big table
 * takes the two seats round the back corner, close to each other.
 */
export function seats(id: number): Seat[] {
  const t = TABLE_DEFS[id];
  const back = t.size / 2 + BENCH_OUT;
  const left = (dy: number): Seat => ({ x: t.x - back, y: t.y + dy, face: Math.PI / 2 });
  const rear = (dx: number): Seat => ({ x: t.x + dx, y: t.y - back, face: 0 });
  return t.seats === 4 ? [left(-28), rear(-28), left(28), rear(28)] : [left(0), rear(0)];
}

/** Where the bench on each far side stands: along y on the -x side, along x on the -y side. */
export function benches(id: number): { x: number; y: number; alongX: boolean }[] {
  const t = TABLE_DEFS[id];
  const back = t.size / 2 + BENCH_OUT;
  return [
    { x: t.x - back, y: t.y, alongX: false },
    { x: t.x, y: t.y - back, alongX: true },
  ];
}

// ---------------------------------------------------------------------------
// Where the hero stands to do things
// ---------------------------------------------------------------------------

/** Walkways along y, at a constant x: by the cart, between the two rows of tables, by the right edge. */
export const AISLE_X = [305, 560, 790];
/** Walkways along x, at a constant y: in front of each column of tables. */
export const AISLE_Y = [400, 650, 895];

/**
 * At the pass, an arm's length from the cart's counter. A little toward the trays from the
 * middle of the pass, so Rabbit's head and ears never hide the plates waiting there.
 */
export const KITCHEN_SPOT: Vec = { x: 234, y: 740 };
/** In front of the wash station. */
export const TUB_SPOT: Vec = { x: 130, y: WASH_AT.y };
export const HERO_START: Vec = { ...KITCHEN_SPOT };

/** The aisle in front of a table, the side the hero serves from. */
function aisleFor(t: TableDef): number {
  return AISLE_Y.find((y) => y > t.y) ?? AISLE_Y[AISLE_Y.length - 1];
}

/** Where the hero stands to serve a table: at its near edge, facing the guests. */
export function tableSpot(id: number): Vec {
  const t = TABLE_DEFS[id];
  return { x: t.x, y: t.y + t.size / 2 + 30 };
}

// ---------------------------------------------------------------------------
// The line
// ---------------------------------------------------------------------------

/** Front of the line is index 0, nearest the dining area; newcomers join further out. */
export const QUEUE_SPOTS: Vec[] = [558, 418, 278, 138].map((x) => ({ x, y: QUEUE_MAT.y }));
/**
 * Off screen at the far end of the mat, where guests come from: far enough up the street that a
 * group of four starts out of sight on every screen, the zoomed-in phones included.
 */
export const ENTRANCE: Vec = { x: -450, y: QUEUE_MAT.y };

/** One step to the right on screen, as a floor direction. */
export const ACROSS: Vec = { x: Math.SQRT1_2, y: -Math.SQRT1_2 };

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

// ---------------------------------------------------------------------------
// How guests come and go. The view walks them along these; the sim never needs them.
// ---------------------------------------------------------------------------

/** Inside the mat's open end. Guests walk in single file to here, then spread out to their places. */
export const LINE_MOUTH: Vec = { x: 40, y: QUEUE_MAT.y };
/** A lane on the street past the line's open side, where guests who give up walk away. */
export const STREET_LANE = QUEUE_MAT.y + QUEUE_MAT.width / 2 + 45;
/** Off screen past the front corner, where guests head once they've eaten or given up at a table. */
export const EXIT: Vec[] = [{ x: ROOM.w + 80, y: ROOM.d + 20 }, { x: ROOM.w + 230, y: ROOM.d + 160 }];

/**
 * Where member `i` of a group of `size` appears, off screen. They come in single file, a head's
 * width apart and led by whoever will stand nearest the deck, so nobody walks past a friend
 * already in place.
 */
export function arrival(i: number, size: number): Vec {
  const k = size - 1 - i;
  return { x: ENTRANCE.x - k * 72, y: ENTRANCE.y + (k % 2) * 30 };
}

/** Into the line: through the open end, then to the place in it. */
export function lineEntry(spot: Vec): Vec[] {
  return [LINE_MOUTH, spot];
}

/**
 * Out of the line, for a guest who gave up waiting. Each group waits in a row across the mat with
 * a gap before the next row: they step into the gap in front of them, follow it out the open
 * side, and walk back along the street the way they came, past everyone still waiting.
 */
export function lineExit(at: Vec): Vec[] {
  // Half the gap between two rows, along each floor axis.
  const half = (QUEUE_SPOTS[0].x - QUEUE_SPOTS[1].x) / 4;
  const gap = { x: at.x + half, y: at.y + half };
  const out = STREET_LANE - gap.y;
  return [gap, { x: gap.x - out, y: STREET_LANE }, { x: ENTRANCE.x - 120, y: STREET_LANE }];
}

/**
 * The lane a group that finds the line full walks back along: off the mat, between the way in and
 * `STREET_LANE`, clear of anyone walking either.
 */
export const BACK_LANE = QUEUE_MAT.y + 84;

/**
 * For a group that comes by while the line is full. They come up the street in single file like
 * everyone else, stop behind the last group at the mat's open end to look at the line, then turn
 * and walk back the way they came. Member `i` keeps their place in the file. The view holds
 * everyone at `look` until the whole group is there, so they turn together.
 */
export function turnBack(i: number, size: number): { look: Vec; away: Vec[] } {
  const k = size - 1 - i;
  const look = { x: 20 - k * 72, y: QUEUE_MAT.y + (k % 2) * 30 };
  return { look, away: [{ x: look.x - 50, y: BACK_LANE }, { x: ENTRANCE.x - 120, y: BACK_LANE }] };
}

/**
 * Up from a seat and out along the aisles: a step back off the bench, to the nearest aisle, down
 * to the front of the room, and off past the front corner.
 */
export function tableExit(s: Seat): Vec[] {
  const rear = Math.abs(s.face) < 0.1;
  const back = rear ? { x: s.x, y: s.y - 38 } : { x: s.x - 38, y: s.y };
  const ax = rear
    ? AISLE_X.reduce((best, x) => (Math.abs(x - back.x) < Math.abs(best - back.x) ? x : best), AISLE_X[0])
    : [...AISLE_X].reverse().find((x) => x < back.x) ?? AISLE_X[0];
  const front = AISLE_Y[AISLE_Y.length - 1];
  return [back, { x: ax, y: back.y }, { x: ax, y: front }, { x: AISLE_X[AISLE_X.length - 1], y: front }, ...EXIT];
}

/**
 * For a group that gives up while the player is carrying it: set down where two aisles cross,
 * the nearest such spot, then out along the aisles past the front corner like a diner. The first
 * point is where they land.
 */
export function dropExit(at: Vec): Vec[] {
  let land: Vec = { x: AISLE_X[0], y: AISLE_Y[0] };
  for (const x of AISLE_X) {
    for (const y of AISLE_Y) if (Math.hypot(x - at.x, y - at.y) < Math.hypot(land.x - at.x, land.y - at.y)) land = { x, y };
  }
  const corner = { x: AISLE_X[AISLE_X.length - 1], y: AISLE_Y[AISLE_Y.length - 1] };
  return [land, ...route(nodeAt(land), nodeAt(corner)).map(nodePos), ...EXIT];
}

// ---------------------------------------------------------------------------
// Walkway graph. The hero only walks along aisles, so pathing is a tiny Dijkstra.
// ---------------------------------------------------------------------------

export interface PathNode extends Vec {
  id: number;
}

interface Graph {
  nodes: PathNode[];
  edges: Map<number, { to: number; cost: number }[]>;
}

function buildGraph(): Graph {
  const nodes: PathNode[] = [];
  const add = (x: number, y: number): PathNode => {
    const found = nodes.find((n) => n.x === x && n.y === y);
    if (found) return found;
    const n = { id: nodes.length, x, y };
    nodes.push(n);
    return n;
  };
  const edges = new Map<number, { to: number; cost: number }[]>();
  const link = (a: PathNode, b: PathNode) => {
    const cost = Math.hypot(a.x - b.x, a.y - b.y);
    if (!edges.has(a.id)) edges.set(a.id, []);
    if (!edges.has(b.id)) edges.set(b.id, []);
    edges.get(a.id)!.push({ to: b.id, cost });
    edges.get(b.id)!.push({ to: a.id, cost });
  };

  for (const x of AISLE_X) for (const y of AISLE_Y) add(x, y);
  // The pass and the wash station each hang off the aisle by the cart.
  const pass = add(KITCHEN_SPOT.x, KITCHEN_SPOT.y);
  const passAisle = add(AISLE_X[0], KITCHEN_SPOT.y);
  const tub = add(TUB_SPOT.x, TUB_SPOT.y);
  const tubAisle = add(AISLE_X[0], TUB_SPOT.y);
  // Each table's spot is a short step off the aisle in front of it.
  const spurs = TABLE_DEFS.map((t) => [add(tableSpot(t.id).x, tableSpot(t.id).y), add(t.x, aisleFor(t))] as const);

  for (const y of AISLE_Y) {
    const row = nodes.filter((n) => n.y === y).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) link(row[i - 1], row[i]);
  }
  for (const x of AISLE_X) {
    const col = nodes.filter((n) => n.x === x).sort((a, b) => a.y - b.y);
    for (let i = 1; i < col.length; i++) link(col[i - 1], col[i]);
  }
  link(pass, passAisle);
  link(tub, tubAisle);
  for (const [spot, aisle] of spurs) link(spot, aisle);
  return { nodes, edges };
}

const GRAPH = buildGraph();

/** Every point on the walkways where the hero can stop or turn. */
export const PATH_NODES: readonly Vec[] = GRAPH.nodes.map((n) => ({ x: n.x, y: n.y }));

export function nodeAt(p: Vec): number {
  let best = 0;
  let bestD = Infinity;
  for (const n of GRAPH.nodes) {
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = n.id;
    }
  }
  return best;
}

export function nodePos(id: number): Vec {
  const n = GRAPH.nodes[id];
  return { x: n.x, y: n.y };
}

/** Node ids to walk through, excluding the start node. */
export function route(from: number, to: number): number[] {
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
    for (const e of GRAPH.edges.get(cur) ?? []) {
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

export function routeLength(from: number, to: number): number {
  let len = 0;
  let cur = nodePos(from);
  for (const id of route(from, to)) {
    const p = nodePos(id);
    len += Math.hypot(p.x - cur.x, p.y - cur.y);
    cur = p;
  }
  return len;
}

/** Floor points along the aisles from one place to another, ending exactly at `to`. */
export function walkway(from: Vec, to: Vec): Vec[] {
  const a = nodeAt(from);
  const b = nodeAt(to);
  const pts = [nodePos(a), ...route(a, b).map(nodePos)];
  pts.push({ ...to });
  return pts;
}
