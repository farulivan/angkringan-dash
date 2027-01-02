import { IsoCamera, type IsoView } from './camera';
import { benches, clusterOffsets, seats, tableSpot, type Layout, type Vec } from '../sim/layout';
import { PLACES, type Place } from '../sim/places';
import { boxAt, screenRect, type Anchor, type Part, type PickRules, type Rect } from './picking';
import { safe, screen, textScale, type Screen } from '../view/size';

/**
 * Numbers the 3D kit, the shift scene and the layout tests share: the camera, the heights things
 * stand at, where ready plates wait, and the boxes a click is tested against. They're read off the
 * floor plan of the place on screen. Nothing here touches the DOM, so tests can load it without a
 * browser.
 */

let place: Place = PLACES.town;

/** Show this place from now on. The world sets it before it builds anything. */
export function setPlace(p: Place) {
  if (p === place) return;
  place = p;
  parts = null;
  frameCache.version = -1;
}

/** The floor plan of the place on screen. */
export function plan(): Layout {
  return place.layout;
}

/**
 * The game camera: the floor's back corner at the top of the screen, the front corner at the
 * bottom. Each screen then shows its own window of this view (`frameFor`), zoomed in as far as
 * that screen allows.
 */
export function gameView(): IsoView {
  return { yaw: 45, pitch: 35, fov: 16, target: { ...plan().view }, distance: 29.5 };
}

/** Top of a dining table, in metres. */
export const TABLE_TOP_Y = 0.66;
/** Top of a bench seat, in metres. */
export const SEAT_TOP_Y = 0.46;
/** Height of a table runner's top surface above the table top, in metres. */
export const RUNNER_H = 0.009;
/** Top of the cart, where plates wait, in metres. */
export const COUNTER_Y = 0.95;

/** The same heights in centimetres, for floor-plan code. */
export const PLAN_H = {
  tableTop: (TABLE_TOP_Y + RUNNER_H) * 100,
  counter: COUNTER_Y * 100 + 0.4,
};

/**
 * Where ready plates wait on the pass, in the cart's own space (x toward the room, z along the
 * counter), in the order they fill: a row along the front edge between the trays and the plate
 * stacks, then two more behind it, clear of the grill.
 */
const PASS_SLOTS: [number, number][] = [[0.45, -0.24], [0.45, 0.08], [0.45, 0.4], [0.22, 0.4], [0.22, 0.0]];

/** A pass slot as a floor point (cm) and height. A sixth plate and on stand a little to the side. */
export function passPoint(i: number): { x: number; y: number; h: number } {
  const [x, z] = PASS_SLOTS[i % PASS_SLOTS.length];
  const extra = Math.floor(i / PASS_SLOTS.length);
  return { ...plan().onCart(x * 100 - extra * 6, z * 100 + extra * 10), h: PLAN_H.counter + extra * 2.5 };
}

// ---------------------------------------------------------------------------
// Marks over the world
// ---------------------------------------------------------------------------

/**
 * The marks drawn over the 3D world (a group's hearts and request bubble, tags over ready
 * plates, order slips over the cart, task numbers, the slips Rabbit holds) are laid out here at
 * design size and drawn `markScale()` times larger. Past `MARK_MAX` the hearts of one table
 * would reach the next table's.
 */
export const MARK_MAX = 1.45;

/**
 * A group's marks, in game pixels at design size round the middle of the hearts. The hearts float
 * `queue` or `seated` cm over the group (seated: over the table's back corner), on a pill with
 * the mood icon left of it and the trait and neighbour icons right of it. The request bubble
 * sits right of the hearts; its picture fits inside `icon` with room to spare, and the ring that
 * counts down the prompt goes round it. A seated group's marks shift left by `seatedShift`, so
 * the hearts and the bubble together sit over the middle of the table.
 */
export const GROUP_UI = {
  queue: 152,
  seated: 172,
  seatedShift: -26,
  hearts: { w: 156, h: 36, step: 26, scale: 0.56, mood: -99, trait: 97, next: 131 },
  bubble: { x: 112, y: 8, scale: 0.8, icon: { w: 52, h: 40 }, ring: { x: 8, y: -4, r: 47, w: 7 } },
};

/**
 * The boxes a group's marks take round where they're drawn, at scale `k`: the hearts row with
 * its mood, trait and neighbour icons, then the bubble with its prompt ring.
 */
export function groupUiParts(x: number, y: number, withBubble: boolean, k = 1): Rect[] {
  const h = GROUP_UI.hearts;
  const parts: Rect[] = [{ x0: x + (h.mood - 20) * k, y0: y - 31 * k, x1: x + (h.next + 15) * k, y1: y + 21 * k }];
  const b = GROUP_UI.bubble;
  if (withBubble) parts.push({ x0: x + (b.x - 45) * k, y0: y + (b.y - 55) * k, x1: x + (b.x + 59) * k, y1: y + (b.y + 47) * k });
  return parts;
}

/** The other marks, in game pixels at design size, each with the box it takes round its point. */
export const MARK = {
  /** Tags over ready plates: their spacing (wider for fingers), lift over the highest plate, press radius. */
  tag: { gap: 62, gapTouch: 74, lift: 62, hit: 28, hitTouch: 36, box: { x0: -29, y0: -29, x1: 29, y1: 41 } },
  /** Order slips over the cart, from `Layout.slips` on: their height (cm), then the step from one to the next. */
  slip: { h: 225, step: { x: 62, y: 0 }, scale: 0.86, box: { x0: -29, y0: 0, x1: 29, y1: 74 } },
  /** Task numbers by the spot a task is done at: the step between two at one spot, press radius. */
  marker: { step: 54, hit: 28, hitTouch: 38, box: { x0: -25, y0: -19, x1: 25, y1: 31 } },
  /** The slips Rabbit holds: a chip this high over Rabbit's feet (cm), to the right of the head. */
  badge: { h: 165, x: 50, box: { x0: -36, y0: -22, x1: 36, y1: 22 } },
  /** A request bubble takes presses this far round its middle. */
  bubbleHit: 48,
  /** The gauge over the campfire: how high it floats (cm) over the flames, and over the kettle once one hangs there, its radius, press radius. */
  fire: { h: { flames: 118, kettle: 142 }, r: 26, hit: 30, hitTouch: 40, box: { x0: -29, y0: -29, x1: 29, y1: 31 } },
};

// ---------------------------------------------------------------------------
// Click targets
// ---------------------------------------------------------------------------

export type HitTarget =
  | { kind: 'queueGroup'; groupId: number }
  | { kind: 'table'; tableId: number }
  | { kind: 'dish'; dishId: number }
  | { kind: 'marker'; taskId: number }
  | { kind: 'kitchen' }
  | { kind: 'tub' }
  | { kind: 'fire' };

/** Ties between boxes met at the same depth go to the lower rank: markers, then groups, plates, tables, the cart, the sink, the campfire. */
export const RANK: Record<HitTarget['kind'], number> = { marker: 0, queueGroup: 1, dish: 2, table: 3, kitchen: 4, tub: 5, fire: 6 };

export function hitKey(h: HitTarget): string {
  switch (h.kind) {
    case 'queueGroup':
      return `q${h.groupId}`;
    case 'table':
      return `t${h.tableId}`;
    case 'dish':
      return `d${h.dishId}`;
    case 'marker':
      return `m${h.taskId}`;
    default:
      return h.kind;
  }
}

export function pickRules(coarse: boolean): PickRules<HitTarget> {
  return { rank: (h) => RANK[h.kind], key: hitKey, snapRadius: coarse ? 140 : 110 };
}

/** A character's place on the floor and the height of its feet, in cm. */
export interface Body {
  x: number;
  y: number;
  z: number;
}

/** What's in the world that can be clicked right now. */
export interface PickState {
  open: readonly number[];
  seated: readonly { tableId: number; members: readonly Body[] }[];
  queue: readonly { groupId: number; spot: Vec; members: readonly Body[] }[];
  plates: readonly { dishId: number; slot: number }[];
}

/**
 * The box each HUD card takes at design size, in game pixels, its shadow included: the left one
 * at (16, 10) on a 16:9 screen, the right one mirrored. On other screens they stay pinned to the
 * top corners.
 */
export const HUD_BOX = { w: 504, h: 126, x: 16, y: 10 };

export interface HudLayout {
  /** How much larger than design size the cards are drawn. */
  scale: number;
  /** Left card, then right card, in design coordinates. */
  rects: [Rect, Rect];
}

/**
 * Where the HUD cards sit on a screen: pinned to the top corners, as large as `frameFor` chose. A
 * press inside belongs to the HUD, and nothing that can be clicked in the world sits under them.
 */
export function hudLayout(s: Screen = screen): HudLayout {
  return hudAt(s, frameFor(s).hud);
}

function hudAt(s: Screen, k: number): HudLayout {
  const e = safe(s);
  const top = e.top + HUD_BOX.y;
  const left = e.left + HUD_BOX.x;
  const right = e.right - HUD_BOX.x;
  const w = HUD_BOX.w * k;
  const h = HUD_BOX.h * k;
  return {
    scale: k,
    rects: [
      { x0: left, y0: top, x1: left + w, y1: top + h },
      { x0: right - w, y0: top, x1: right, y1: top + h },
    ],
  };
}

export function inHud(x: number, y: number, layout: HudLayout = hudLayout()): boolean {
  return layout.rects.some((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
}

/** Boxes round everything clickable in the world, and the points a click can snap to. */
export function colliders(s: PickState, opts: { tablesOnly?: boolean } = {}): { parts: Part<HitTarget>[]; anchors: Anchor<HitTarget>[] } {
  const parts: Part<HitTarget>[] = [];
  const anchors: Anchor<HitTarget>[] = [];
  const { tables, onCart, kitchen: pass, wash, fire } = plan();
  for (const id of s.open) {
    const d = tables[id];
    const target: HitTarget = { kind: 'table', tableId: id };
    const half = d.size / 2;
    parts.push({ target, x0: d.x - half, x1: d.x + half, y0: d.y - half, y1: d.y + half, h0: 0, h1: PLAN_H.tableTop + 14 });
    const len = 50 * (d.seats / 2) + 6;
    for (const b of benches(d)) {
      parts.push(
        b.alongX
          ? { target, x0: b.x - len / 2, x1: b.x + len / 2, y0: b.y - 15, y1: b.y + 15, h0: 0, h1: 47 }
          : { target, x0: b.x - 15, x1: b.x + 15, y0: b.y - len / 2, y1: b.y + len / 2, h0: 0, h1: 47 },
      );
    }
    anchors.push({ target, x: d.x, y: d.y, h: 55 }, { target, x: d.x - half, y: d.y - half, h: 120 });
  }
  for (const g of s.seated) {
    const target: HitTarget = { kind: 'table', tableId: g.tableId };
    for (const m of g.members) parts.push(boxAt(target, m.x, m.y, 50, m.z, m.z + 128));
  }
  if (opts.tablesOnly) return { parts, anchors };
  for (const g of s.queue) {
    const target: HitTarget = { kind: 'queueGroup', groupId: g.groupId };
    for (const m of g.members) parts.push(boxAt(target, m.x, m.y, 56, m.z, m.z + 126));
    anchors.push({ target, x: g.spot.x, y: g.spot.y, h: 45 });
  }
  for (const p of s.plates) {
    const at = passPoint(p.slot);
    // As flat as a plate with food on it, so a plate behind another can still be clicked.
    parts.push(boxAt({ kind: 'dish', dishId: p.dishId }, at.x, at.y, 28, at.h - 1, at.h + 6));
  }
  const kitchen: HitTarget = { kind: 'kitchen' };
  const [back, front] = [onCart(-30, -155), onCart(75, 125)];
  parts.push({ target: kitchen, x0: back.x, x1: front.x, y0: back.y, y1: front.y, h0: 0, h1: PLAN_H.counter + 4 });
  const cook = onCart(-52, 12);
  parts.push(boxAt(kitchen, cook.x, cook.y, 52, 40, 172));
  anchors.push({ target: kitchen, ...onCart(30, 0), h: 90 }, { target: kitchen, x: pass.x, y: pass.y, h: 40 });
  const tub: HitTarget = { kind: 'tub' };
  parts.push({ target: tub, x0: wash.x - 32, x1: wash.x + 34, y0: wash.y - 95, y1: wash.y + 95, h0: 0, h1: 92 });
  anchors.push({ target: tub, x: wash.x, y: wash.y, h: 60 });
  if (fire) {
    // Flames and stones, and the logs, stacked as high as they ever are.
    const target: HitTarget = { kind: 'fire' };
    parts.push(boxAt(target, fire.x, fire.y, fire.r * 2, 0, 76), boxAt(target, fire.wood.x, fire.wood.y, 60, 0, 70));
    anchors.push({ target, x: fire.x, y: fire.y, h: 30 });
  }
  return { parts, anchors };
}

// ---------------------------------------------------------------------------
// Framing each screen
// ---------------------------------------------------------------------------

/** A seated guest's feet, in cm. */
export const SEATED_Z = (SEAT_TOP_Y - 0.26) * 100;

/** Every table taken, four groups of four in line, five plates up on the pass. */
export function fullHouse(): PickState {
  const { tables, line, ground } = plan();
  return {
    open: tables.map((d) => d.id),
    seated: tables.map((d) => ({ tableId: d.id, members: seats(d).map((s) => ({ x: s.x, y: s.y, z: SEATED_Z })) })),
    queue: line.spots.map((spot, i) => ({
      groupId: 100 + i,
      spot,
      members: clusterOffsets(4).map((o) => ({ x: spot.x + o.x, y: spot.y + o.y, z: ground(spot.x, spot.y) })),
    })),
    plates: PASS_SLOTS.map((_, slot) => ({ dishId: 200 + slot, slot })),
  };
}

/** Rabbit's height to the tips of the ears, and the width of the body, in cm. */
const HERO = { tall: 165, wide: 44 };
/** Most of each mark there can be at once. */
const MOST = { slips: 5, markers: 3 };

/** A mark over the world: the point it's drawn at, and the box it takes round it at design size. */
interface MarkBox {
  x: number;
  y: number;
  box: Rect;
}

/**
 * Everything that must stay in view and uncovered with the house full, as `gameView` shows it
 * on a 16:9 screen: the boxes of whatever can be clicked, of Rabbit at every stop and of what else
 * the plan keeps in view, which grow with the zoom, and the marks, which grow with the mark scale
 * round their points.
 */
function stallParts(): { world: Rect[]; marks: MarkBox[]; crowd: number; focus: number } {
  const { tables, line, ground, walkways, kitchen, tub, slips, fire, keep } = plan();
  const cam = new IsoCamera(gameView());
  const at = (x: number, y: number, h: number) => ({ ...cam.project(x, y, h) });
  const clickable = colliders(fullHouse()).parts;
  // Where the eye goes: the middle of the cart, the sink and the tables, across the screen.
  const room = clickable.filter((p) => p.target.kind !== 'queueGroup' && p.target.kind !== 'dish').map((p) => screenRect(cam, p));
  const focus = (Math.min(...room.map((r) => r.x0)) + Math.max(...room.map((r) => r.x1))) / 2;
  const world = [
    ...clickable.map((p) => screenRect(cam, p)),
    ...walkways.nodes.map((n) => screenRect(cam, boxAt(null, n.x, n.y, HERO.wide, 0, HERO.tall))),
    ...keep.map((b) => screenRect(cam, b)),
  ];
  const marks: MarkBox[] = [];
  const shifted = (b: Rect, dx: number, dy = 0): Rect => ({ x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy });
  const groups: MarkBox[][] = [
    ...tables.map((d) => {
      const p = at(d.x - 35, d.y - 35, GROUP_UI.seated);
      return groupUiParts(GROUP_UI.seatedShift, 0, true).map((box) => ({ ...p, box }));
    }),
    ...line.spots.map((s) => {
      const p = at(s.x, s.y, ground(s.x, s.y) + GROUP_UI.queue);
      return groupUiParts(0, 0, false).map((box) => ({ ...p, box }));
    }),
    // The gauge keeps clear of the groups' marks the way they keep clear of each other.
    ...(fire ? [[{ ...at(fire.x, fire.y, MARK.fire.h.kettle), box: MARK.fire.box }]] : []),
  ];
  for (const g of groups) marks.push(...g);
  const plates = PASS_SLOTS.map((_, i) => {
    const p = passPoint(i);
    return at(p.x, p.y, p.h);
  });
  const row = { x: plates.reduce((sum, p) => sum + p.x, 0) / plates.length, y: Math.min(...plates.map((p) => p.y)) };
  plates.forEach((_, i) => marks.push({ ...row, box: shifted(MARK.tag.box, (i - (plates.length - 1) / 2) * MARK.tag.gapTouch, -MARK.tag.lift) }));
  const slip = at(slips.x, slips.y, MARK.slip.h);
  for (let i = 0; i < MOST.slips; i++) marks.push({ ...slip, box: shifted(MARK.slip.box, i * MARK.slip.step.x, i * MARK.slip.step.y) });
  for (const s of [...tables.map(tableSpot), kitchen, tub, ...(fire ? [fire.spot] : [])]) {
    const p = at(s.x, s.y, 0);
    for (let n = 0; n < MOST.markers; n++) marks.push({ ...p, box: shifted(MARK.marker.box, n * MARK.marker.step, 6) });
  }
  for (const n of walkways.nodes) marks.push({ ...at(n.x, n.y, MARK.badge.h), box: shifted(MARK.badge.box, MARK.badge.x) });
  return { world, marks, crowd: crowding(groups), focus };
}

/** Room kept between two groups' marks, in game pixels at design size. */
const GROUP_GAP = 1;

/**
 * How many times larger than the zoom the groups' marks can grow before two groups' marks meet.
 * Zoomed by z with marks at k, two boxes a and b stay apart along x while
 * (b.x - a.x)·z ≥ (a.x1 - b.x0)·k, so while k/z stays under the ratio of the two; likewise along y.
 */
function crowding(groups: MarkBox[][]): number {
  let crowd = Infinity;
  groups.forEach((g, i) =>
    groups.slice(i + 1).forEach((o) => {
      for (const a of g)
        for (const b of o) {
          const apart = [
            [b.x - a.x, a.box.x1 - b.box.x0],
            [a.x - b.x, b.box.x1 - a.box.x0],
            [b.y - a.y, a.box.y1 - b.box.y0],
            [a.y - b.y, b.box.y1 - a.box.y0],
          ].map(([gap, reach]) => (reach + GROUP_GAP <= 0 ? Infinity : gap > 0 ? gap / (reach + GROUP_GAP) : 0));
          crowd = Math.min(crowd, Math.max(...apart));
        }
    }),
  );
  return crowd;
}

let parts: ReturnType<typeof stallParts> | null = null;

/**
 * How a screen shows the stall. A point that `gameView` puts at (x, y) on a 16:9 screen shows at
 * (x·z + tx, y·z + ty) here: zoomed by `z` and moved, a window of the same picture, so the look
 * never changes. `hud` and `marks` are how much larger than design size the HUD cards and the
 * marks over the world are drawn.
 */
export interface Frame {
  z: number;
  tx: number;
  ty: number;
  hud: number;
  marks: number;
}

/** The furthest any screen zooms in; past it the stall would feel cramped. */
const ZOOM_MAX = 1.3;
/**
 * The HUD gives up to this share of what text wants, so the camera can come closer: on a laptop,
 * text in it then still reads about as large as on a desktop monitor. It never has to be larger
 * than `HUD_FLOOR` for the camera to come closer either.
 */
const HUD_GIVE = 0.92;
const HUD_FLOOR = 1.35;
/** Room kept round the stall at the screen's edges, between the HUD cards, and round each card. */
const EDGE = 12;
const HUD_GAP = 100;
const HUD_CLEAR = 8;

const frameCache = { version: -1, frame: null as unknown as Frame };

/**
 * Frame the stall for a screen. Text wants everything `textScale` times larger; the stall, its
 * marks and the HUD then share what the screen has. The stall sits whole, centred and low, so the
 * HUD has the top; the HUD cards grow as far as they can, clear of everything in the stall. From
 * the closest zoom out, the first framing that leaves the HUD near what text wants wins, with the
 * marks as large as text wants (never smaller than the zoom has made the world, at most
 * `MARK_MAX`). Where even the widest view leaves the HUD short, the HUD and the marks share
 * what room there is, so neither falls far behind.
 */
export function frameFor(s: Screen = screen): Frame {
  if (s === screen && frameCache.version === screen.version) return frameCache.frame;
  parts ??= stallParts();
  const { crowd } = parts;
  const want = textScale(s);
  const hudWant = Math.max(1, Math.min(want * HUD_GIVE, HUD_FLOOR));
  const marks = Math.min(MARK_MAX, Math.max(1, want));
  // The marks wanted at zoom z, short of where one group's would meet another's.
  const marksAt = (z: number) => Math.min(Math.max(z, marks), crowd * z);
  let frame: (Frame & { room: number }) | null = null;
  let best: (Frame & { room: number }) | null = null;
  for (let step = Math.round((ZOOM_MAX - 1) * 100); step >= 0 && !frame; step--) {
    const z = 1 + step / 100;
    const f = frameAt(s, z, marksAt(z), want, hudWant);
    if (f && f.room >= hudWant) frame = f;
  }
  // Short of room even at the widest view: the marks and the HUD give size back evenly.
  const most = marksAt(1);
  const short = (f: Frame & { room: number }) => Math.min(f.room / hudWant, f.marks / most);
  for (let step = 0; most - step * 0.05 >= 1 && !frame; step++) {
    const f = frameAt(s, 1, Math.round((most - step * 0.05) * 100) / 100, want, hudWant);
    if (f && f.room >= hudWant) frame = f;
    else if (f && (!best || short(f) > short(best))) best = f;
  }
  frame ??= best;
  const { z, tx, ty, hud, marks: k } = frame ?? { z: 1, tx: 0, ty: 0, hud: 1, marks: 1 };
  const out = { z, tx, ty, hud, marks: k };
  if (s === screen) Object.assign(frameCache, { version: screen.version, frame: out });
  return out;
}

/**
 * The stall zoomed by z with its marks at k, placed on the screen, and how large the HUD could be
 * (`room`) before it covered something; null if the stall doesn't fit. It sits low, so the HUD
 * has the top, and across the screen where the HUD can be as large as `hudWant`, as near as that
 * allows to having the cart and the tables in the middle. Where no place gives the HUD that much,
 * it goes where the HUD can be largest.
 */
function frameAt(s: Screen, z: number, k: number, want: number, hudWant: number): (Frame & { room: number }) | null {
  const e = safe(s);
  const boxes = boxesAt(z, 0, 0, k);
  const b = boxes.reduce((o, r) => ({ x0: Math.min(o.x0, r.x0), y0: Math.min(o.y0, r.y0), x1: Math.max(o.x1, r.x1), y1: Math.max(o.y1, r.y1) }));
  if (b.x1 - b.x0 > e.right - e.left - 2 * EDGE) return null;
  const ty = e.bottom - EDGE - b.y1;
  if (b.y0 + ty < e.top + EDGE) return null;
  parts ??= stallParts();
  const lo = e.left + EDGE - b.x0;
  const hi = e.right - EDGE - b.x1;
  const centred = Math.min(hi, Math.max(lo, (e.left + e.right) / 2 - parts.focus * z));
  let best: { tx: number; room: number } | null = null;
  for (const tx of [centred, ...Array.from({ length: TRIES + 1 }, (_, i) => lo + ((hi - lo) * i) / TRIES)]) {
    const room = hudRoom(e, boxes, tx, ty);
    const better = !best || (room >= hudWant ? best.room < hudWant || Math.abs(tx - centred) < Math.abs(best.tx - centred) : room > best.room);
    if (better) best = { tx, room };
  }
  const { tx, room } = best!;
  return { z, tx, ty, hud: Math.max(1, Math.min(want, room)), marks: k, room };
}

/** How many places across the screen `frameAt` tries for the stall, besides the centred one. */
const TRIES = 12;

/**
 * How large the HUD cards can be before one covers a box moved by (tx, ty). A card grown to h
 * reaches x = left + w·h and y = top + h·h, so it only meets a box past both its left and top edges.
 */
function hudRoom(e: ReturnType<typeof safe>, boxes: readonly Rect[], tx: number, ty: number): number {
  const left = e.left + HUD_BOX.x;
  const right = e.right - HUD_BOX.x;
  const top = e.top + HUD_BOX.y;
  let room = (right - left - HUD_GAP) / (2 * HUD_BOX.w);
  for (const r of boxes) {
    if (r.y1 + ty <= top) continue;
    const x0 = r.x0 + tx;
    const x1 = r.x1 + tx;
    const down = (r.y0 + ty - HUD_CLEAR - top) / HUD_BOX.h;
    if (x1 > left) room = Math.min(room, Math.max((x0 - HUD_CLEAR - left) / HUD_BOX.w, down));
    if (x0 < right) room = Math.min(room, Math.max((right - x1 - HUD_CLEAR) / HUD_BOX.w, down));
  }
  return room;
}

/** How much larger than design size the marks over the world are drawn on this screen. */
export function markScale(s: Screen = screen): number {
  return frameFor(s).marks;
}

/** The stall's boxes zoomed by z and moved by (tx, ty), with the marks drawn k times design size. */
function boxesAt(z: number, tx: number, ty: number, k: number): Rect[] {
  parts ??= stallParts();
  return [
    ...parts.world.map((r) => ({ x0: r.x0 * z + tx, y0: r.y0 * z + ty, x1: r.x1 * z + tx, y1: r.y1 * z + ty })),
    ...parts.marks.map((m) => {
      const x = m.x * z + tx;
      const y = m.y * z + ty;
      return { x0: x + m.box.x0 * k, y0: y + m.box.y0 * k, x1: x + m.box.x1 * k, y1: y + m.box.y1 * k };
    }),
  ];
}

/**
 * Where everything `frameFor` keeps in view lands on a screen: whatever can be clicked with the
 * house full, Rabbit at every stop, and every mark at its largest count.
 */
export function stallOn(s: Screen = screen): Rect[] {
  const f = frameFor(s);
  return boxesAt(f.z, f.tx, f.ty, f.marks);
}
