import type { IsoView } from './camera';
import { STALL_AT, TABLE_DEFS, WASH_AT, KITCHEN_SPOT, benches, type Vec } from '../sim/layout';
import { boxAt, type Anchor, type Part, type PickRules, type Rect } from './picking';
import { safe, screen, uiScale, type Screen } from '../view/size';

/**
 * Numbers the 3D kit, the shift scene and the layout tests share: the camera, the heights things
 * stand at, where ready plates wait, and the boxes a click is tested against. Nothing here touches
 * the DOM, so tests can load it without a browser.
 */

/** The game camera: the room's back corner at the top of the screen, the front corner at the bottom. */
export const GAME_VIEW: IsoView = { yaw: 45, pitch: 35, fov: 16, target: { x: 430, y: 590 }, distance: 29.5 };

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
  return { x: STALL_AT.x + x * 100 - extra * 6, y: STALL_AT.y + z * 100 + extra * 10, h: PLAN_H.counter + extra * 2.5 };
}

/**
 * A group's hearts float this high over them, in cm above the ground (seated: above the table's
 * back corner); the request bubble sits this far to the right of the hearts, in game pixels.
 */
export const GROUP_UI = { queue: 152, seated: 172, bubble: { x: 112, y: 16 } };

/** The screen box a group's hearts and bubble take up, around the hearts' centre. */
export function groupUiRect(x: number, y: number, withBubble: boolean) {
  const r = { x0: x - 100, y0: y - 20, x1: x + 76, y1: y + 18 };
  if (withBubble) {
    r.x1 = x + GROUP_UI.bubble.x + 54;
    r.y1 = y + GROUP_UI.bubble.y + 44;
    r.y0 = Math.min(r.y0, y + GROUP_UI.bubble.y - 48);
  }
  return r;
}

// ---------------------------------------------------------------------------
// Click targets
// ---------------------------------------------------------------------------

export type HitTarget =
  | { kind: 'queueGroup'; groupId: number }
  | { kind: 'table'; tableId: number }
  | { kind: 'dish'; dishId: number }
  | { kind: 'marker'; taskId: number }
  | { kind: 'kitchen' }
  | { kind: 'tub' };

/** Ties between boxes met at the same depth go to the lower rank: markers, then groups, plates, tables, the cart, the sink. */
export const RANK: Record<HitTarget['kind'], number> = { marker: 0, queueGroup: 1, dish: 2, table: 3, kitchen: 4, tub: 5 };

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
 * The box each HUD card takes at design size, in game pixels: the left one at (16, 10) on a 16:9
 * screen, the right one mirrored. On other screens they stay pinned to the top corners.
 */
export const HUD_BOX = { w: 504, h: 116, x: 16, y: 10 };

export interface HudLayout {
  /** How much larger than design size the cards are drawn (see `uiScale`). */
  scale: number;
  /** Left card, then right card, in design coordinates. */
  rects: [Rect, Rect];
}

/**
 * Where the HUD cards sit on a screen. A press inside belongs to the HUD, and nothing that can be
 * clicked in the world may sit under them.
 */
export function hudLayout(s: Screen = screen): HudLayout {
  const k = uiScale(s);
  const e = safe(s);
  const w = HUD_BOX.w * k;
  const h = HUD_BOX.h * k;
  const top = e.top + HUD_BOX.y;
  const left = e.left + HUD_BOX.x;
  const right = e.right - HUD_BOX.x;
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
  for (const id of s.open) {
    const d = TABLE_DEFS[id];
    const target: HitTarget = { kind: 'table', tableId: id };
    const half = d.size / 2;
    parts.push({ target, x0: d.x - half, x1: d.x + half, y0: d.y - half, y1: d.y + half, h0: 0, h1: PLAN_H.tableTop + 14 });
    const len = 50 * (d.seats / 2) + 6;
    for (const b of benches(id)) {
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
  parts.push({ target: kitchen, x0: STALL_AT.x - 30, x1: STALL_AT.x + 75, y0: STALL_AT.y - 155, y1: STALL_AT.y + 125, h0: 0, h1: PLAN_H.counter + 4 });
  parts.push(boxAt(kitchen, STALL_AT.x - 52, STALL_AT.y + 12, 52, 40, 172));
  anchors.push({ target: kitchen, x: STALL_AT.x + 30, y: STALL_AT.y, h: 90 }, { target: kitchen, x: KITCHEN_SPOT.x, y: KITCHEN_SPOT.y, h: 40 });
  const tub: HitTarget = { kind: 'tub' };
  parts.push({ target: tub, x0: WASH_AT.x - 32, x1: WASH_AT.x + 34, y0: WASH_AT.y - 95, y1: WASH_AT.y + 95, h0: 0, h1: 92 });
  anchors.push({ target: tub, x: WASH_AT.x, y: WASH_AT.y, h: 60 });
  return { parts, anchors };
}
