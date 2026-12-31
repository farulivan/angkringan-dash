import { ACROSS, buildWalkways, tableSpot, type Layout, type Seat, type Stand, type TableDef, type Vec, type Walkways } from '../layout';

/**
 * Town Park's floor plan, in centimetres: a wooden deck on an empty lot among the kampung's
 * shops. x runs along the back-right wall and y along the back-left wall; the back corner (0, 0)
 * is at the top of the screen.
 *
 * It follows how a restaurant zones its floor. The back of house is the tiled strip along the
 * back-left wall: storage in the corner, then the washing-up, then the angkringan cart, so dirty
 * dishes never cross the dining area where food goes out. Guests wait on a mat on the street
 * outside the front-left edge and are seated in the dining area, facing the camera.
 */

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
  /**
   * Potted flowers on the street just past the right edge, behind where the busker plays: as far
   * back as a tablet's narrower picture still shows them whole, clear of the aisle along that edge.
   */
  flowers: { x: 876, y: 400 },
  /**
   * The birdcage's stand on the back strip, between the radio corner and the banana plant. Its
   * arm reaches `BIRDCAGE_ARM` to the left on screen, so the banana's leaves never hang over the
   * cage, and the cage hangs low enough to stay clear of the HUD cards on every screen.
   */
  birdcage: { x: 636, y: 66 },
  /** A petromax on a bamboo post, and the menu board, where the line starts. */
  lamp: { x: -40, y: ROOM.d + 40 },
  board: { x: -60, y: ROOM.d + 15 },
};
/** How far the birdcage's stand reaches out with the cage, in cm. */
export const BIRDCAGE_ARM = 36;
/**
 * Where the perks that stand on their own go. Each is in view on every screen, clear of the HUD
 * and out of every route (tests/routes.test.ts, tests/iso-ux.test.ts).
 */
export const PERK_SPOTS = {
  /**
   * The radio corner on the back strip, between the two back tables as the camera sees them, so
   * nobody at those tables sits in front of it. It faces the camera, and the tier II speaker
   * stands at its right, toward the back edge.
   */
  radio: { x: 480, y: 125 },
  /** The busker, on the street past the right edge, where nobody walks. */
  busker: { x: 870, y: 560 },
  /**
   * The cat's bed, on the staff tiles past the cart's far end, where the deck begins. It sits to
   * the right of the tent's far pole as the camera sees it, so the pole never seems to stand in
   * the basket, and clear of the path to the wash station.
   */
  cat: { x: 230, y: 502 },
  /**
   * Where the helper stands at the clay stove, on the staff tiles in front of the crates, facing
   * the cart and turned a little toward the camera (`HELPER_TURN`).
   */
  helper: { x: 180, y: 312 },
};
/** How far the radio's tier II speaker stands from it, along `ACROSS`, in cm. */
export const SPEAKER_OFF = 58;
/** How far in front of the helper the clay stove stands, in cm. */
export const STOVE_OFF = 46;
/**
 * How far the helper's corner turns from facing the cart (+y) toward the camera, in radians:
 * enough for the fan to show its face, not so far that the stove hides the helper.
 */
export const HELPER_TURN = 0.4;

/** Bamboo poles for the bulb strings, at three corners of the deck. */
export const POLES: Vec[] = [
  { x: 12, y: 12 },
  { x: ROOM.w - 12, y: 12 },
  { x: 12, y: ROOM.d - 12 },
];

const TABLE_SIZE = { 2: 78, 4: 115 } as const;
/** Two rows along x, three columns along y: the first column is the front one, nearest the cart and the door. */
const ROW_X = [465, 695];
const COL_Y = [790, 545, 300];

const table = (id: number, row: number, col: number, seats: 2 | 4, near: number[]): TableDef => ({ id, x: ROW_X[row], y: COL_Y[col], seats, size: TABLE_SIZE[seats], near });

/** Tables that share an edge of the grid influence each other's mood. */
export const TABLES: TableDef[] = [
  table(0, 0, 0, 2, [1, 3]),
  table(1, 0, 1, 4, [0, 2, 4]),
  table(2, 0, 2, 2, [1, 5]),
  table(3, 1, 0, 4, [0, 4]),
  table(4, 1, 1, 2, [1, 3, 5]),
  table(5, 1, 2, 4, [2, 4]),
];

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
export const KITCHEN_SPOT: Stand = { x: 234, y: 740, face: -Math.PI / 2 };
/** In front of the wash station. */
export const TUB_SPOT: Stand = { x: 130, y: WASH_AT.y, face: -Math.PI / 2 };

/** The aisle in front of a table, the side the hero serves from. */
function aisleFor(t: TableDef): number {
  return AISLE_Y.find((y) => y > t.y) ?? AISLE_Y[AISLE_Y.length - 1];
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
/** Guests in line look toward the dining area, turned a little toward the camera. */
const QUEUE_FACE = Math.PI / 2 - 0.35;

/** Square to the rows, toward the front of the line. */
const FORWARD: Vec = { x: Math.SQRT1_2, y: Math.SQRT1_2 };

/** A point so far along `ACROSS` and `FORWARD` from the middle of place `row` in line. */
function inRow(row: number, across: number, ahead: number): Vec {
  const at = QUEUE_SPOTS[row];
  return { x: at.x + ACROSS.x * across + FORWARD.x * ahead, y: at.y + ACROSS.y * across + FORWARD.y * ahead };
}

/** How far `p` is along `ACROSS` and `FORWARD` from the middle of place `row` in line. */
function fromRow(row: number, p: Vec): { across: number; ahead: number } {
  const dx = p.x - QUEUE_SPOTS[row].x;
  const dy = p.y - QUEUE_SPOTS[row].y;
  return { across: dx * ACROSS.x + dy * ACROSS.y, ahead: dx * FORWARD.x + dy * FORWARD.y };
}

/**
 * With Queue Stools, a row of four stools stands ready at each place in line, where a party of
 * four would stand (`clusterOffsets`): these are their places along `ACROSS` from the row's
 * middle. Each row then falls between the guests of the row in front, so nobody sits straight
 * behind someone's head.
 */
export const STOOL_ACROSS = [-96, -32, 32, 96];
/** A stool's round seat, in cm (`buildStool`): the widest part of it, at a walker's hips. */
export const STOOL = { r: 20 };
/**
 * How each stool was set down, row by row from the front and street side first: how far it was
 * moved along its row toward the rope and toward the front of the line, both in cm, and how far
 * it was turned, in degrees. Stools set out by hand never stand on a grid. Each one still leaves
 * a guest sitting on it with their head clear of the next and of the rope, and room to walk
 * between the rows (tests/routes.test.ts).
 */
const SET_DOWN: [number, number, number][][] = [
  [[-8, -2, 87], [2, 20, 65], [-14, -16, 45], [-2, 2, 10]],
  [[-13, -6, 63], [7, 9, 13], [2, 20, 55], [-5, 0, 78]],
  [[-13, -6, 69], [-14, 12, 29], [-14, -6, 7], [14, 20, 63]],
  [[-14, -7, 72], [14, -20, 32], [0, 17, 60], [-9, -9, 27]],
];

/** Where stool `i` (`STOOL_ACROSS`) of the row at place `row` in line stands. */
export function stoolSpot(row: number, i: number): Vec {
  const [along, ahead] = SET_DOWN[row][i];
  return inRow(row, STOOL_ACROSS[i] + along, ahead);
}

/** How far stool `i` of row `row` is turned, in radians. */
export function stoolTurn(row: number, i: number): number {
  return (SET_DOWN[row][i][2] * Math.PI) / 180;
}

/** The stools a group of each size takes: the middle two first, then the rope side. Street side first, as in `clusterOffsets`. */
const STOOLS_TAKEN = [[], [2], [1, 2], [1, 2, 3], [0, 1, 2, 3]];

/** The stool member `member` of a group of `size` sits on, whichever row the group is at. */
export function stoolFor(size: number, member: number): number {
  return STOOLS_TAKEN[size][member];
}

/** Where each member of a group waiting at place `row` sits with the stools out, from the place's middle. */
export function stoolOffsets(size: number, row: number): Vec[] {
  const at = QUEUE_SPOTS[row];
  return STOOLS_TAKEN[size].map((i) => {
    const s = stoolSpot(row, i);
    return { x: s.x - at.x, y: s.y - at.y };
  });
}

/** The stool nearest a guest at `p`, if they're within `within` of its middle: its row and place in the row. */
export function stoolUnder(p: Vec, within = STOOL.r): { row: number; i: number } | null {
  let found: { row: number; i: number } | null = null;
  let best = within;
  for (let row = 0; row < QUEUE_SPOTS.length; row++) {
    for (let i = 0; i < STOOL_ACROSS.length; i++) {
      const s = stoolSpot(row, i);
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < best) [found, best] = [{ row, i }, d];
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// How guests come and go. The view walks them along these; the sim never needs them.
// ---------------------------------------------------------------------------

/** Inside the mat's open end. Guests walk in single file to here, then spread out to their places. */
export const LINE_MOUTH: Vec = { x: 40, y: QUEUE_MAT.y };
/** A lane on the street past the line's open side, where guests who give up walk away. */
export const STREET_LANE = QUEUE_MAT.y + QUEUE_MAT.width / 2 + 66;
/**
 * With the stools out, the way to a row: on the street off the mat's edge, clear of the stools
 * and of anyone walking away along `STREET_LANE`.
 */
export const STOOL_LANE = QUEUE_MAT.y + QUEUE_MAT.width / 2 + 22;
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

/** Half the gap between two rows in line, square to them. */
const HALF_GAP = ((QUEUE_SPOTS[0].x - QUEUE_SPOTS[1].x) * Math.SQRT1_2) / 2;

/** In the gap in front of a place in line, halfway to the next row. */
export function beforeSpot(at: Vec): Vec {
  return { x: at.x + FORWARD.x * HALF_GAP, y: at.y + FORWARD.y * HALF_GAP };
}

/**
 * What someone walking between the rows keeps from the middle of a stool, or of a guest sitting
 * on one, in cm: their own hips and the other's (`TORSO` in character.ts is 21 at its widest,
 * wider than a stool's seat), and a cm to spare.
 */
const PASSING = 2 * 21 + 1;
/** How near the rope a guest's head may come, in cm: its radius (`BODY.headR` in character.ts) clear of the rope, and a cm to spare. */
const ROPE_HEAD = 37;

/**
 * How far ahead of row `row` the way along the gap in front of it runs, at `across`: halfway to
 * the next row, unless a stool on either side stands out into the gap, when it bends round it.
 */
function gapAhead(row: number, across: number): number {
  let behind = -Infinity;
  let front = Infinity;
  for (let r = 0; r < QUEUE_SPOTS.length; r++) {
    for (let i = 0; i < STOOL_ACROSS.length; i++) {
      const s = fromRow(row, stoolSpot(r, i));
      const off = across - s.across;
      if (Math.abs(off) >= PASSING) continue;
      const reach = Math.sqrt(PASSING * PASSING - off * off);
      if (s.ahead < HALF_GAP) behind = Math.max(behind, s.ahead + reach);
      else front = Math.min(front, s.ahead - reach);
    }
  }
  return Math.min(Math.max(HALF_GAP, behind), front);
}

/** Along the gap in front of row `row`, from `from` to `to` along `ACROSS`. */
function alongGap(row: number, from: number, to: number): Vec[] {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / 6));
  const at = (k: number) => from + ((to - from) * k) / n;
  const aheads = Array.from({ length: n + 1 }, (_, k) => gapAhead(row, at(k)));
  const way: Vec[] = [];
  aheads.forEach((ahead, k) => {
    // Of a straight stretch only its ends are kept.
    if (k > 0 && k < n && aheads[k - 1] === HALF_GAP && ahead === HALF_GAP && aheads[k + 1] === HALF_GAP) return;
    way.push(inRow(row, at(k), ahead));
  });
  return way;
}

/** How far along `ACROSS` the middle of the gap in front of a row is at `y`. */
function gapAt(y: number): number {
  return HALF_GAP - (y - QUEUE_MAT.y) / Math.SQRT1_2;
}

/**
 * Along the gap in front of row `row`, from `from` to where a guest gets onto stool `i`: of that
 * row, sitting back onto it, or with `up` of the row in front, from behind. The rope-side stools
 * stand too near the rope for a head to pass behind them, so a guest going up to one stops in the
 * gap as near the rope as their head may come, and gets on from there.
 */
function gapToStool(row: number, from: Vec, i: number, up: boolean): Vec[] {
  const to = fromRow(row, stoolSpot(up ? row - 1 : row, i)).across;
  return alongGap(row, fromRow(row, from).across, up ? Math.min(to, gapAt(QUEUE_ROPE.y + ROPE_HEAD)) : to);
}

/**
 * Into the line with the stools out: up the street along the mat's edge (`STOOL_LANE`), into the
 * gap in front of the row and along it to stand before stool `i`. They sit back onto it from
 * there. Only empty rows are behind the row a group joins, and it fills its row from the rope
 * side, so nobody walks past anyone already sitting.
 */
export function stoolEntry(row: number, i: number): Vec[] {
  const lane = inRow(row, gapAt(STOOL_LANE), HALF_GAP);
  return [{ x: LINE_MOUTH.x - 80, y: STOOL_LANE }, ...gapToStool(row, lane, i, false)];
}

/**
 * Up the line on the stools, from stool `i` of row `row` to the same stool a row up: off it into
 * the gap in front, along the gap, and onto the other from behind. The first point is where they
 * land off the stool, the last where they get on from.
 */
export function stoolUp(row: number, i: number): Vec[] {
  return gapToStool(row, stoolSpot(row, i), i, true);
}

/**
 * Out of the line from stool `i` of row `row`, for a guest who gave up waiting: off it into the
 * gap in front, along the gap out onto the street, and back along it the way they came, past
 * everyone still waiting. The first point is where they land off the stool.
 */
export function stoolExit(row: number, i: number): Vec[] {
  return [...alongGap(row, fromRow(row, stoolSpot(row, i)).across, gapAt(STREET_LANE)), { x: ENTRANCE.x - 120, y: STREET_LANE }];
}

/** The row whose gap in front a guest at `p` is walking along, if they're between the rows. */
function gapRow(p: Vec): number | null {
  for (let row = 0; row < QUEUE_SPOTS.length; row++) {
    const { across, ahead } = fromRow(row, p);
    if (Math.abs(ahead - HALF_GAP) < HALF_GAP / 2 && across > gapAt(STOOL_LANE) - 1) return row;
  }
  return null;
}

/**
 * On into the line with the stools out to stool `i` of row `row`, for a guest at `p` who isn't
 * sitting down: along the gap they're walking to the stool behind it or the one in front, or else
 * up the lane and in. `on` is the row of the stool they get onto at the end. It falls short of
 * `row` when the line moves on by more than a row while they're between the rows, and they go
 * on up from there.
 */
export function stoolWay(p: Vec, row: number, i: number): { way: Vec[]; on: number } {
  const gap = gapRow(p);
  if (gap !== null && gap >= row) return { way: gapToStool(gap, p, i, gap > row), on: gap > row ? gap - 1 : gap };
  const way = stoolEntry(row, i);
  return { way: p.x < way[0].x ? way : way.slice(1), on: row };
}

/**
 * Out of the line with the stools out, for a guest who gave up wherever they are: off their
 * stool, on along the gap they're walking, or straight out from the lane, then back along the
 * street.
 */
export function stoolLeave(p: Vec): Vec[] {
  const away = { x: ENTRANCE.x - 120, y: STREET_LANE };
  const on = stoolUnder(p);
  if (on) return stoolExit(on.row, on.i);
  const row = gapRow(p);
  if (row !== null) return [...alongGap(row, fromRow(row, p).across, gapAt(STREET_LANE)), away];
  return [{ x: p.x, y: STREET_LANE }, away];
}

/**
 * Out of the line, for a guest who gave up waiting. Each group waits in a row across the mat with
 * a gap before the next row: they step into the gap in front of them, follow it out the open
 * side, and walk back along the street the way they came, past everyone still waiting.
 */
export function lineExit(at: Vec): Vec[] {
  const gap = beforeSpot(at);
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
 * With the Tip Box, a box for tips on a low crate at the front edge of the deck, beside the front
 * aisle every diner walks out along. It's low enough that heads pass over it.
 */
export const TIP_BOX: Vec = { x: 745, y: 932 };

/**
 * Out from a seat like any diner, with a stop in the front aisle at the tip box to drop the
 * group's tip in: the way to the box, then the rest of the way out.
 */
export function tipExit(s: Seat): { toBox: Vec[]; away: Vec[] } {
  const path = tableExit(s);
  return { toBox: [...path.slice(0, 3), { x: TIP_BOX.x, y: AISLE_Y[AISLE_Y.length - 1] }], away: path.slice(3) };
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
  const { nodeAt, nodePos, route } = WALKWAYS;
  return [land, ...route(nodeAt(land), nodeAt(corner)).map(nodePos), ...EXIT];
}

// ---------------------------------------------------------------------------
// The whole plan
// ---------------------------------------------------------------------------

/** The aisles, with the pass, the wash station and each table's spot a short step off the nearest one. */
function buildAisles(): Walkways {
  const nodes: Vec[] = [];
  const add = (x: number, y: number): number => {
    const found = nodes.findIndex((n) => n.x === x && n.y === y);
    return found < 0 ? nodes.push({ x, y }) - 1 : found;
  };
  for (const x of AISLE_X) for (const y of AISLE_Y) add(x, y);
  const spurs: [number, number][] = [
    [add(KITCHEN_SPOT.x, KITCHEN_SPOT.y), add(AISLE_X[0], KITCHEN_SPOT.y)],
    [add(TUB_SPOT.x, TUB_SPOT.y), add(AISLE_X[0], TUB_SPOT.y)],
  ];
  for (const t of TABLES) {
    const spot = tableSpot(t);
    spurs.push([add(spot.x, spot.y), add(t.x, aisleFor(t))]);
  }
  const links: [number, number][] = [];
  /** Link each point on an aisle to the next one along it. */
  const link = (on: (n: Vec) => boolean, along: 'x' | 'y') => {
    const ids = [...nodes.keys()].filter((id) => on(nodes[id])).sort((a, b) => nodes[a][along] - nodes[b][along]);
    for (let i = 1; i < ids.length; i++) links.push([ids[i - 1], ids[i]]);
  };
  for (const y of AISLE_Y) link((n) => n.y === y, 'x');
  for (const x of AISLE_X) link((n) => n.x === x, 'y');
  return buildWalkways(nodes, [...links, ...spurs]);
}

export const WALKWAYS = buildAisles();

/** Floor height under a point: the deck inside the room, the street a step below outside it. */
function ground(x: number, y: number): number {
  const outside = Math.max(x - ROOM.w, -x, y - ROOM.d, -y);
  const k = Math.min(1, Math.max(0, outside / 18));
  return -STREET_DROP * (k * k * (3 - 2 * k));
}

const onCart = (out: number, along: number): Vec => ({ x: STALL_AT.x + out, y: STALL_AT.y + along });

export const TOWN_LAYOUT: Layout = {
  view: { x: 315, y: 585 },
  tables: TABLES,
  cart: STALL_AT,
  onCart,
  slips: onCart(-60, -150),
  wash: WASH_AT,
  kitchen: KITCHEN_SPOT,
  tub: TUB_SPOT,
  walkways: WALKWAYS,
  line: {
    spots: QUEUE_SPOTS,
    face: QUEUE_FACE,
    arrival,
    // Short of the mat's open end.
    outside: (p) => p.x < LINE_MOUTH.x,
    entry: lineEntry,
    up: (from, to) => [{ x: from.x + 0.01, y: to.y }, to],
    exit: lineExit,
    turnBack,
    stools: { taken: stoolFor, offsets: stoolOffsets, spot: stoolSpot, under: stoolUnder, up: stoolUp, way: stoolWay, leave: stoolLeave },
  },
  ground,
  tableExit,
  tipExit,
  dropExit,
};
