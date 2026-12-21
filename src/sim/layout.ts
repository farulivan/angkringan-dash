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
  /** A seated guest's root height in cm, for a seat that isn't a dining bench (a stool in line). */
  h?: number;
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
