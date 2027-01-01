import { TABLE_SIZE, blockAt, buildWalkways, tableSpot, type Block, type Campfire, type Layout, type Seat, type Stand, type TableDef, type Vec } from '../layout';

/**
 * The Pine Forest's floor plan, in centimetres: a clearing on a ridge, open to the valley on the
 * left. The campfire is at (0, 0) and the tables stand round it.
 *
 * The cart faces +y, so it runs along the back right with its counter to the fire, and the
 * washing-up is beside it at the bamboo spring. Guests climb the trail at the bottom right, wait
 * in rows beside it, and leave to the left past the railing, so the line and the diners never
 * cross.
 */

/** A floor point by where it shows on screen: `right` cm to the right of the fire and `down` cm below it. */
export const onScreen = (right: number, down: number): Vec => ({ x: (right + down) * Math.SQRT1_2, y: (down - right) * Math.SQRT1_2 });
/** How far below the fire a floor point shows. */
const downOf = (p: Vec): number => (p.x + p.y) * Math.SQRT1_2;
/** How far to the right of the fire. */
const rightOf = (p: Vec): number => (p.x - p.y) * Math.SQRT1_2;

/** The angkringan cart's centre. */
export const CART_AT: Vec = { x: -235, y: -460 };
/** The spring's basin, where the dishes are washed, a few steps from the cart. */
export const SPRING_AT: Vec = { x: -460, y: -215 };

const table = (id: number, x: number, y: number, seats: 2 | 4, serve: 'x' | 'y', near: number[]): TableDef => ({ id, x, y, seats, size: TABLE_SIZE[seats], serve, near });

/**
 * Two groups of three round the fire, each served from the side nearest it. Tables 2 and 4 stand
 * a row further out, where the fire doesn't reach.
 */
export const TABLES: TableDef[] = [
  table(0, -230, 0, 4, 'x', [2]),
  table(1, 0, -230, 2, 'y', [4]),
  table(2, -212, 212, 2, 'x', [0, 3]),
  table(3, 0, 230, 4, 'x', [2]),
  table(4, 212, -212, 4, 'y', [1, 5]),
  table(5, 230, 0, 2, 'y', [4]),
];

export const FIRE: Campfire = {
  x: 0,
  y: 0,
  r: 42,
  // On the camera's side but off to the right, so Rabbit hides neither the log going in nor the flames.
  spot: { x: 128, y: 48, face: Math.atan2(-128, -48) },
  wood: { x: 142, y: 142, face: Math.PI / 4 },
  warms: [0, 1, 3, 5],
};

/**
 * The room each perk that stands on its own takes. Every route runs clear of these
 * (tests/routes.test.ts) and every screen shows them whole (tests/iso-ux.test.ts).
 */
export const PERK_ROOM = {
  /** The stones of the large hearth, in place of the small ring. */
  hearth: blockAt(FIRE.x, FIRE.y, 53, 53, 0, 30),
  /** The chopping block, in front of the firewood and to its left on screen. */
  block: blockAt(149, 216, 18, 18, 0, 55),
  /** A frame at the railing, over the town's lights. */
  photo: blockAt(-436, 70, 24, 50, 0, 165),
  /** The stand every diner passes on the way out. */
  snacks: blockAt(-232, 338, 42, 25, 0, 105),
  /** Hung over the railing. */
  sarongs: blockAt(-400, 170, 6, 44, 40, 95),
  /** On a log on the far side of the fire from the cart. */
  singer: blockAt(215, 138, 24, 27, 0, 125),
  /** Hung from the tent, off the cook's free hand. */
  drum: blockAt(CART_AT.x - 60, CART_AT.y - 50, 11, 11, 89, 133),
  /** The helper past the cart's far end, and the clay stove in front of them. */
  helper: blockAt(40, -455, 26, 26, 0, 150),
  stove: blockAt(62, -410, 22, 22, 0, 62),
  /** Lanterns along the open side of the line. */
  lantern1: lantern(410, -165),
  lantern2: lantern(426, -15),
  lantern3: lantern(376, 160),
};

/** The Back Basket: how far it reaches behind the middle of whoever wears it, and half its width. */
export const BASKET = { reach: 38, half: 17 };

/** Its post, the bend at the top and the lantern hanging off it. */
function lantern(right: number, down: number): Block {
  const p = onScreen(right, down);
  return blockAt(p.x, p.y, 14, 14, 0, 127);
}

/** The room the decor on the floor takes. */
export const DECOR_ROOM = {
  /** Left of the lanterns, so it hides none of them and none of the line. */
  signpost: blockAt(onScreen(305, 235).x, onScreen(305, 235).y, 22, 22, 0, 150),
  mushrooms: blockAt(-50, 350, 24, 24, 0, 45),
  hydrangeas: blockAt(298, 44, 28, 28, 0, 65),
};

/** The railing along the edge of the ridge, from behind the photo spot down to the way out. */
export const RAILING = { x: -400, y0: 120, y1: 330 };

/** Scenery that stands where guests come past it, or in sight of the line. */
export const SCENERY = {
  /** The pine at the head of the trail, with the trail's lamp hung on it. `r` is its trunk's radius. */
  pine: { ...onScreen(716, -250), r: 21 },
  /** Hikers' tents, and which way their doors face. */
  tents: [
    { ...onScreen(500, -445), face: Math.PI / 4 + 0.42 },
    { ...onScreen(640, -586), face: Math.PI / 4 - 0.12 },
  ],
};

// ---------------------------------------------------------------------------
// Walkways
// ---------------------------------------------------------------------------

/** At the pass, a little toward the trays from its middle, so Rabbit never hides the plates waiting there. */
export const KITCHEN_SPOT: Stand = { x: CART_AT.x - 20, y: CART_AT.y + 119, face: Math.PI };
export const TUB_SPOT: Stand = { x: SPRING_AT.x + 85, y: SPRING_AT.y, face: -Math.PI / 2 };

/** Every place the hero can stop or turn: a square of paths round the fire, and the ways off it. */
const PATHS = {
  back: { x: -80, y: -80 },
  backLeft: { x: -80, y: 0 },
  left: { x: -80, y: 80 },
  front: { x: 80, y: 80 },
  right: { x: 80, y: -80 },
  backRight: { x: 0, y: -80 },
  feed: { x: FIRE.spot.x, y: FIRE.spot.y },
  /** Where the ways to the cart and the spring part. */
  fork: { x: -150, y: -200 },
  /** Between tables 2 and 3. */
  gap: { x: -132, y: 110 },
  kitchen: { x: KITCHEN_SPOT.x, y: KITCHEN_SPOT.y },
  tub: { x: TUB_SPOT.x, y: TUB_SPOT.y },
  table0: tableSpot(TABLES[0]),
  table1: tableSpot(TABLES[1]),
  table2: tableSpot(TABLES[2]),
  table3: tableSpot(TABLES[3]),
  table4: tableSpot(TABLES[4]),
  table5: tableSpot(TABLES[5]),
} satisfies Record<string, Vec>;

type PathName = keyof typeof PATHS;

const LINKS: [PathName, PathName][] = [
  ['back', 'backLeft'],
  ['backLeft', 'left'],
  ['left', 'front'],
  ['front', 'right'],
  ['right', 'backRight'],
  ['backRight', 'back'],
  ['back', 'fork'],
  ['fork', 'kitchen'],
  ['fork', 'tub'],
  ['kitchen', 'tub'],
  ['backLeft', 'table0'],
  ['backRight', 'table1'],
  ['left', 'gap'],
  ['gap', 'table2'],
  ['front', 'table3'],
  ['right', 'table4'],
  ['front', 'table5'],
  ['front', 'feed'],
  ['right', 'feed'],
  ['feed', 'table5'],
];

const NAMES = Object.keys(PATHS) as PathName[];

export const WALKWAYS = buildWalkways(
  NAMES.map((name) => ({ x: PATHS[name].x, y: PATHS[name].y })),
  LINKS.map(([a, b]) => [NAMES.indexOf(a), NAMES.indexOf(b)]),
);

// ---------------------------------------------------------------------------
// The line
// ---------------------------------------------------------------------------

/** From one row of the line to the next. */
const ROW_GAP = 104;
/** How far each row stands to one side of the first, front row first: the line follows the bend of the trail. */
const LEAN = [0, 13, -38, -25];
/** Four rows across the screen, the front one nearest the cart. */
export const QUEUE_SPOTS: Vec[] = LEAN.map((lean, i) => onScreen(572 + lean, -130 + ROW_GAP * i));
const LAST_ROW = downOf(QUEUE_SPOTS[QUEUE_SPOTS.length - 1]);

/** Guests climb the trail this far to the right of the fire. */
const TRAIL_UP = 500;
/** A group that finds the line full looks at it from here, and one that gave up waiting goes down further out. */
const TRAIL_LOOK = 590;
const TRAIL_DOWN = 750;
/** Below the bottom of the picture, on every screen. */
const TRAIL_END = 800;

/**
 * Where member `i` of a group of `size` appears. They come up in single file, a head's width
 * apart, and whoever will stand furthest right goes first.
 */
function arrival(i: number, size: number): Vec {
  const k = size - 1 - i;
  return onScreen(TRAIL_UP + (k % 2) * 30, TRAIL_END + k * 72);
}

/** Up the trail, then out of the file from far enough behind the row to pass clear of the friends already standing in it. */
function lineEntry(to: Vec): Vec[] {
  return [onScreen(TRAIL_UP, downOf(to) + 100), to];
}

/** Out of the line for a guest who gave up: along the gap in front of their row to the trail's far side, and back down it. */
export function lineExit(from: Vec): Vec[] {
  const gap = downOf(from) - ROW_GAP / 2;
  return [onScreen(rightOf(from), gap), onScreen(TRAIL_DOWN, gap), onScreen(TRAIL_DOWN, TRAIL_END)];
}

/**
 * For a group that finds the line full: they stop two by two right behind the last row, as low as
 * the picture still shows them, then go straight back down beside the way up.
 */
export function turnBack(i: number, size: number): { look: Vec; away: Vec[] } {
  const k = size - 1 - i;
  const right = TRAIL_LOOK + (k % 2) * 64;
  const behind = Math.floor(k / 2) * 64;
  return { look: onScreen(right, LAST_ROW + 80 + behind), away: [onScreen(right, TRAIL_END + behind)] };
}

// ---------------------------------------------------------------------------
// The way out for diners
// ---------------------------------------------------------------------------

/** A lane along the railing, for the tables on that side. */
const LANE_X = -354;
/** Past the end of the railing and off to the left. */
const OUT: Vec[] = [{ x: LANE_X, y: 440 }, { x: -900, y: 520 }];
/** Between tables 2 and 3, past the snack stand and out. Everyone from the other side of the fire comes this way. */
const THROUGH_GAP: Vec[] = [{ x: PATHS.gap.x, y: 330 }, { x: -190, y: 404 }, ...OUT];
const FROM_LEFT: Vec[] = [PATHS.left, PATHS.gap, ...THROUGH_GAP];
const FROM_BACK: Vec[] = [PATHS.back, ...FROM_LEFT];
const FROM_RIGHT: Vec[] = [PATHS.right, ...FROM_BACK];

const nearest = <T extends Vec>(points: readonly T[], p: Vec): T =>
  points.reduce((best, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best));

/** Up from a seat: a step back off the bench, then round the tables to a way out. */
export function tableExit(s: Seat): Vec[] {
  const rear = Math.abs(s.face) < 0.1;
  const back = rear ? { x: s.x, y: s.y - 38 } : { x: s.x - 38, y: s.y };
  switch (nearest(TABLES, s).id) {
    case 0:
    case 2:
      return [back, { x: LANE_X, y: back.y }, ...OUT];
    case 1:
      // Behind the bench at the back, round the far end: the cart's post and its trays are at the near one.
      return rear ? [back, { x: 78, y: back.y }, ...FROM_RIGHT] : [back, { x: -118, y: -170 }, ...FROM_BACK];
    case 3:
      return rear ? [back, ...FROM_LEFT] : [back, { x: PATHS.gap.x, y: back.y }, ...THROUGH_GAP];
    case 4:
      return [back, ...(rear ? [{ x: 85, y: back.y }] : []), ...FROM_RIGHT];
    default:
      return [back, ...(rear ? [{ x: 180, y: -103 }] : []), ...FROM_RIGHT];
  }
}

/** For a group that gives up while the player is carrying it: set down on the paths round the fire, then out like a diner. */
export function dropExit(at: Vec): Vec[] {
  const { back, backLeft, left, front, right, backRight } = PATHS;
  const land = nearest([back, backLeft, left, front, right, backRight], at);
  const { nodeAt, nodePos, route } = WALKWAYS;
  return [land, ...route(nodeAt(land), nodeAt(left)).map(nodePos), PATHS.gap, ...THROUGH_GAP];
}

// ---------------------------------------------------------------------------
// The whole plan
// ---------------------------------------------------------------------------

/** Town Park's cart mirrored left to right on screen: its counter faces +y and runs along +x. */
const onCart = (out: number, along: number): Vec => ({ x: CART_AT.x + along, y: CART_AT.y + out });

export const FOREST_LAYOUT: Layout = {
  view: { x: 90, y: -110 },
  keep: [PERK_ROOM.photo, PERK_ROOM.snacks, PERK_ROOM.singer],
  tables: TABLES,
  cart: CART_AT,
  onCart,
  slips: onCart(-60, -110),
  wash: SPRING_AT,
  fire: FIRE,
  kitchen: KITCHEN_SPOT,
  tub: TUB_SPOT,
  walkways: WALKWAYS,
  line: {
    spots: QUEUE_SPOTS,
    // Toward the tables, turned a little to the camera.
    face: 0.35,
    arrival,
    outside: (p) => downOf(p) > LAST_ROW + 60,
    entry: lineEntry,
    up: (_, to) => [to],
    exit: lineExit,
    turnBack,
  },
  ground: () => 0,
  tableExit,
  dropExit,
};
