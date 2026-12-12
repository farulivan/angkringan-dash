import { describe, expect, it } from 'vitest';
import { IsoCamera } from '../src/view3d/camera';
import { rayPick, screenRect, snapPick, type Rect } from '../src/view3d/picking';
import {
  GAME_VIEW,
  GROUP_UI,
  HUD_RECTS,
  PLAN_H,
  SEAT_TOP_Y,
  colliders,
  groupUiRect,
  hitKey,
  inHud,
  passPoint,
  pickRules,
  type HitTarget,
  type PickState,
} from '../src/view3d/plan';
import { KITCHEN_SPOT, QUEUE_SPOTS, STALL_AT, TABLE_DEFS, TUB_SPOT, WASH_AT, clusterOffsets, seats, tableSpot } from '../src/sim/layout';
import { H, W } from '../src/view/size';

/**
 * Layout checks for the diagonal camera, run without WebGL: the game camera projects every click
 * box, and the picking rules run over the whole frame with the room as full as it gets.
 */

const iso = new IsoCamera(GAME_VIEW);
/** A seated guest's feet, and a guest in line standing on the street. */
const SEATED_Z = (SEAT_TOP_Y - 0.26) * 100;
const STREET_Z = -16;
/** 44 CSS px on a 375 px tall phone in landscape, in game pixels. */
const MIN_TARGET = 130;

/** Every table taken, four groups of four in line, five plates up on the pass. */
function fullHouse(): PickState {
  return {
    open: TABLE_DEFS.map((d) => d.id),
    seated: TABLE_DEFS.map((d) => ({ tableId: d.id, members: seats(d.id).map((s) => ({ x: s.x, y: s.y, z: SEATED_Z })) })),
    queue: QUEUE_SPOTS.map((spot, i) => ({
      groupId: 100 + i,
      spot,
      members: clusterOffsets(4).map((o) => ({ x: spot.x + o.x, y: spot.y + o.y, z: STREET_Z })),
    })),
    plates: [0, 1, 2, 3, 4].map((slot) => ({ dishId: 200 + slot, slot })),
  };
}

function pick(state: PickState, x: number, y: number, coarse: boolean): HitTarget | null {
  if (inHud(x, y)) return null;
  const { parts, anchors } = colliders(state);
  const rules = pickRules(coarse);
  return rayPick(iso, x, y, parts, rules) ?? snapPick(iso, x, y, anchors, rules);
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const p = (x: number, y: number, h: number) => iso.project(x, y, h);

describe('iso layout', () => {
  it('keeps everything clickable out from under the HUD cards', () => {
    const { parts } = colliders(fullHouse());
    for (const part of parts) {
      const r = screenRect(iso, part);
      for (const hud of HUD_RECTS) expect(overlaps(r, hud), `${hitKey(part.target)} under the HUD`).toBe(false);
    }
  });

  it('keeps every task marker spot on screen and clear of the HUD', () => {
    const spots = [...TABLE_DEFS.map((d) => tableSpot(d.id)), KITCHEN_SPOT, TUB_SPOT];
    for (const s of spots) {
      const at = p(s.x, s.y, 0);
      expect(at.x).toBeGreaterThan(40);
      expect(at.x).toBeLessThan(W - 40);
      expect(at.y).toBeGreaterThan(140);
      expect(at.y).toBeLessThan(H - 40);
      expect(inHud(at.x, at.y)).toBe(false);
    }
  });

  it('picks the thing under the pointer at the middle of each target', () => {
    const state = fullHouse();
    for (const coarse of [false, true]) {
      for (const d of TABLE_DEFS) {
        const top = p(d.x, d.y, PLAN_H.tableTop);
        expect(pick(state, top.x, top.y, coarse)).toEqual({ kind: 'table', tableId: d.id });
        for (const s of seats(d.id)) {
          const head = p(s.x, s.y, SEATED_Z + 100);
          expect(pick(state, head.x, head.y, coarse), `guest at table ${d.id}`).toEqual({ kind: 'table', tableId: d.id });
        }
      }
      for (const g of state.queue) {
        for (const m of g.members) {
          const body = p(m.x, m.y, m.z + 70);
          expect(pick(state, body.x, body.y, coarse)).toEqual({ kind: 'queueGroup', groupId: g.groupId });
        }
      }
      for (const plate of state.plates) {
        const at = passPoint(plate.slot);
        const c = p(at.x, at.y, at.h + 2);
        expect(pick(state, c.x, c.y, coarse)).toEqual({ kind: 'dish', dishId: plate.dishId });
      }
      const cart = p(STALL_AT.x + 40, STALL_AT.y + 90, 60);
      expect(pick(state, cart.x, cart.y, coarse)).toEqual({ kind: 'kitchen' });
      const sink = p(WASH_AT.x, WASH_AT.y, 60);
      expect(pick(state, sink.x, sink.y, coarse)).toEqual({ kind: 'tub' });
    }
  });

  it('gives every table, group, the cart and the sink a click area of at least a 44 px square on a phone', () => {
    const state = fullHouse();
    const step = 8;
    const area = new Map<string, number>();
    for (let y = step / 2; y < H; y += step) {
      for (let x = step / 2; x < W; x += step) {
        const hit = pick(state, x, y, true);
        if (hit) area.set(hitKey(hit), (area.get(hitKey(hit)) ?? 0) + step * step);
      }
    }
    const keys = [...TABLE_DEFS.map((d) => `t${d.id}`), ...state.queue.map((g) => `q${g.groupId}`), 'kitchen', 'tub'];
    for (const k of keys) expect(area.get(k) ?? 0, k).toBeGreaterThanOrEqual(MIN_TARGET * MIN_TARGET);
  });

  it('does nothing on a click far from everything', () => {
    const state = fullHouse();
    // The street past the front-right edge, by the becak, and the shopfronts over the back corner.
    for (const [x, y] of [[1750, 980], [1080, 150], [60, 1040]]) expect(pick(state, x, y, true)).toBeNull();
  });

  it("never lets one group's hearts and bubble cover another's", () => {
    const rects: Rect[] = TABLE_DEFS.map((d) => {
      const a = p(d.x - 35, d.y - 35, GROUP_UI.seated);
      return groupUiRect(a.x, a.y, true);
    });
    for (const s of QUEUE_SPOTS) {
      const a = p(s.x, s.y, STREET_Z + GROUP_UI.queue);
      rects.push(groupUiRect(a.x, a.y, false));
    }
    rects.forEach((r, i) => {
      for (const hud of HUD_RECTS) expect(overlaps(r, hud), `group UI ${i} under the HUD`).toBe(false);
      rects.forEach((o, j) => {
        if (j > i) expect(overlaps(r, o), `group UI ${i} and ${j}`).toBe(false);
      });
    });
  });
});
