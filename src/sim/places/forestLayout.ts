import { TABLE_SIZE, blockAt, buildWalkways, tableSpot, type Block, type Campfire, type Layout, type PhotoPlace, type Seat, type Stand, type Stops, type TableDef, type Vec } from '../layout';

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
 * The photo spot: a round deck reaching out over the drop, a heart-shaped frame across its far side
 * and a bench in front of that. Each is `down` cm nearer the camera than the deck's middle.
 */
export const PHOTO = {
  x: -460,
  y: 6,
  r: 82,
  /** The deck's top over the ground. */
  h: 12,
  /** `h` is its top over the deck. */
  bench: { down: -14, half: 62, deep: 15, h: 32 },
  frame: { down: -38, half: 76, h: 205 },
  /** Where the front row stands. */
  front: 44,
};
/** A point on the deck by where it shows on screen, from the deck's middle. */
export function onDeck(right: number, down: number): Vec {
  const p = onScreen(right, down);
  return { x: PHOTO.x + p.x, y: PHOTO.y + p.y };
}

/**
 * The room each perk that stands on its own takes. Every route runs clear of these
 * (tests/routes.test.ts) and every screen shows them whole (tests/iso-ux.test.ts).
 */
export const PERK_ROOM = {
  /** The stones of the large hearth, in place of the small ring. */
  hearth: blockAt(FIRE.x, FIRE.y, 53, 53, 0, 30),
  /** The chopping block, in front of the firewood and to its left on screen. */
  block: blockAt(149, 216, 18, 18, 0, 55),
  /** The photo spot's deck, as wide on screen as the round one, and the two sides of its frame. */
  photo: blockAt(PHOTO.x, PHOTO.y, PHOTO.r * Math.SQRT1_2, PHOTO.r * Math.SQRT1_2, 0, PHOTO.h),
  heart1: heart(-1),
  heart2: heart(1),
  /** The stand every diner passes on the way out. */
  snacks: blockAt(-232, 338, 42, 25, 0, 118),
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

/** One side of the photo spot's frame. */
function heart(side: -1 | 1): Block {
  const { down, half, h } = PHOTO.frame;
  const p = onDeck(side * (half - 11), down);
  return blockAt(p.x, p.y, 8, 8, 0, h);
}

/** The Back Basket: how far it reaches behind the middle of whoever wears it, and half its width. */
export const BASKET = { reach: 38, half: 17 };

/** Its post, the bend at the top and the lantern hanging off it. */
function lantern(right: number, down: number): Block {
  const p = onScreen(right, down);
  return blockAt(p.x, p.y, 14, 14, 0, 127);
}

/** The room the decor takes. */
export const DECOR_ROOM = {
  /** Left of the lanterns, so it hides none of them and none of the line. */
  signpost: blockAt(onScreen(305, 235).x, onScreen(305, 235).y, 22, 22, 0, 150),
  mushrooms: blockAt(-50, 350, 28, 28, 0, 47),
  hydrangeas: blockAt(298, 44, 28, 28, 0, 65),
  /** Hung from the branch that holds the trail's lamp, between the lamp and the trunk. */
  chimes: blockAt(onScreen(683, -236).x, onScreen(683, -236).y, 10, 10, 90, 195),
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
    { ...onScreen(460, -606), face: Math.PI / 4 + 0.05 },
  ],
  /** The hikers' 4x4, backed in beside the tents off the forest road. */
  jeep: { ...onScreen(652, -530), face: 0.45 },
};

/** Where torches stand on a Campfire Night: round the edges of the clearing, the first one tied to the railing's middle post. */
export const TORCHES: Vec[] = [
  { x: RAILING.x - 10, y: (RAILING.y0 + RAILING.y1) / 2 },
  onScreen(425, 300),
  onScreen(394, -306),
];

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
/** Between tables 2 and 3 and round the front of the snack stand. Everyone from the other side of the fire comes this way. */
const THROUGH_GAP: Vec[] = [{ x: PATHS.gap.x, y: 330 }, { x: -190, y: 404 }];
/** From there to the snacks: between table 2 and the back of the stand, so nobody meets the one before them on their way out. */
const BEHIND_STAND: Vec[] = [{ x: PATHS.gap.x, y: 282 }, { x: -288, y: 282 }];
/** From the gap to the railing's lane, between tables 0 and 2. */
const PASSAGE: Vec = { x: -330, y: 95 };
const FROM_LEFT: Vec[] = [PATHS.left, PATHS.gap];
const FROM_BACK: Vec[] = [PATHS.back, ...FROM_LEFT];
const FROM_RIGHT: Vec[] = [PATHS.right, ...FROM_BACK];

/** At the snack stand's left end on screen, by the shelf with the boxes: turned to it and half to the camera. */
export const SNACK_STOP: Stand = { x: -302, y: 312, face: 1.35 };
/** Where a group steps onto the photo spot's deck, off the railing's lane. */
const ONTO_DECK: Vec = { x: -372, y: 62 };

/** One guest in front of the heart, or two side by side with the rest up on the bench behind them. */
export function photoPlaces(size: number): PhotoPlace[] {
  const { front, bench } = PHOTO;
  const face = Math.PI / 4;
  const across = (n: number) => (n === 1 ? [0] : [-32, 32]);
  return [
    ...(size > 2 ? across(size - 2) : []).map((right) => ({ ...onDeck(right, bench.down), face, foot: onDeck(right, bench.down + bench.deep + 16) })),
    ...across(Math.min(2, size)).map((right) => ({ ...onDeck(right, front), face })),
  ];
}

const nearest = <T extends Vec>(points: readonly T[], p: Vec): T =>
  points.reduce((best, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best));

/** Up from a seat: a step back off the bench, then round the tables to the railing's lane or to the gap between tables 2 and 3. */
function upFrom(s: Seat): { way: Vec[]; lane: boolean } {
  const rear = Math.abs(s.face) < 0.1;
  const back = rear ? { x: s.x, y: s.y - 38 } : { x: s.x - 38, y: s.y };
  switch (nearest(TABLES, s).id) {
    case 0:
    case 2:
      return { way: [back, { x: LANE_X, y: back.y }], lane: true };
    case 1:
      // Behind the bench at the back, round the far end: the cart's post and its trays are at the near one.
      return { way: rear ? [back, { x: 78, y: back.y }, ...FROM_RIGHT] : [back, { x: -118, y: -170 }, ...FROM_BACK], lane: false };
    case 3:
      return { way: rear ? [back, ...FROM_LEFT] : [back, { x: PATHS.gap.x, y: back.y }], lane: false };
    case 4:
      return { way: [back, ...(rear ? [{ x: 85, y: back.y }] : []), ...FROM_RIGHT], lane: false };
    default:
      return { way: [back, ...(rear ? [{ x: 180, y: -103 }] : []), ...FROM_RIGHT], lane: false };
  }
}

/** The way out from a seat in legs: to the photo spot, to the snack stand, and off to the left. */
export function exitBy(s: Seat, { photo, snacks }: Stops): Vec[][] {
  const { way, lane } = upFrom(s);
  const legs = [way];
  const go = (...to: Vec[]) => legs[legs.length - 1].push(...to);
  if (photo) {
    go(...(lane ? [] : [PATHS.gap, PASSAGE]), ONTO_DECK);
    legs.push([{ x: LANE_X, y: PASSAGE.y }]);
  }
  if (snacks) {
    go(...(lane || photo ? [{ x: LANE_X, y: 290 }] : BEHIND_STAND), SNACK_STOP);
    legs.push([{ x: -322, y: 370 }]);
  } else if (!lane && !photo) go(...THROUGH_GAP);
  go(...OUT);
  return legs;
}

export const tableExit = (s: Seat): Vec[] => exitBy(s, {})[0];

/** For a group that gives up while the player is carrying it: set down on the paths round the fire, then out like a diner. */
export function dropExit(at: Vec): Vec[] {
  const { back, backLeft, left, front, right, backRight } = PATHS;
  const land = nearest([back, backLeft, left, front, right, backRight], at);
  const { nodeAt, nodePos, route } = WALKWAYS;
  return [land, ...route(nodeAt(land), nodeAt(left)).map(nodePos), PATHS.gap, ...THROUGH_GAP, ...OUT];
}

/** The clearing is level. The photo spot's deck is a step up, and its bench another. */
function ground(x: number, y: number): number {
  const { r, h, bench } = PHOTO;
  const p = { x: x - PHOTO.x, y: y - PHOTO.y };
  if (Math.abs(rightOf(p)) < bench.half && Math.abs(downOf(p) - bench.down) < bench.deep) return h + bench.h;
  // The step up is as long as a foot.
  return h * Math.min(1, Math.max(0, (r + 6 - Math.hypot(p.x, p.y)) / 12));
}

// ---------------------------------------------------------------------------
// The whole plan
// ---------------------------------------------------------------------------

/** Town Park's cart mirrored left to right on screen: its counter faces +y and runs along +x. */
const onCart = (out: number, along: number): Vec => ({ x: CART_AT.x + along, y: CART_AT.y + out });

export const FOREST_LAYOUT: Layout = {
  view: { x: 90, y: -110 },
  keep: [PERK_ROOM.photo, PERK_ROOM.heart1, PERK_ROOM.heart2, PERK_ROOM.snacks, PERK_ROOM.singer],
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
  ground,
  tableExit,
  exitBy,
  photo: { way: ONTO_DECK, places: photoPlaces },
  snacks: SNACK_STOP,
  dropExit,
};
