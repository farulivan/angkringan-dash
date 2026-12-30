import { describe, expect, it } from 'vitest';
import { IsoCamera } from '../src/view3d/camera';
import { rayPick, screenRect, snapPick, type Rect } from '../src/view3d/picking';
import {
  GROUP_UI,
  MARK_MAX,
  PLAN_H,
  SEATED_Z,
  colliders,
  frameFor,
  fullHouse,
  gameView,
  groupUiParts,
  hitKey,
  hudLayout,
  inHud,
  markScale,
  passPoint,
  pickRules,
  stallOn,
  type HitTarget,
  type PickState,
} from '../src/view3d/plan';
import { ACROSS, seats, tabletop, type Vec } from '../src/sim/layout';
import { BIRDCAGE_ARM, DECOR, EXIT, HELPER_TURN, PERK_SPOTS, QUEUE_ROPE, QUEUE_SPOTS, ROOM, SPEAKER_OFF, STALL_AT, STOVE_OFF, STREET_DROP, TABLES, TIP_BOX, WASH_AT, arrival, lineExit, tableExit, turnBack } from '../src/sim/places/townLayout';
import { H, W, safe, setScreen, textScale, visible, type Screen } from '../src/view/size';

/**
 * Layout checks for the diagonal camera, run without WebGL: the game camera projects every click
 * box, and the picking rules run over the whole frame with the room as full as it gets. Each
 * screen frames the stall its own way (`frameFor`), so most checks run on each screen in turn.
 */

/** The game camera's view of Town Park, and the feet of a guest on the street, in cm. */
const VIEW = gameView();
const STREET_Z = -STREET_DROP;

/** The game's screen for a viewport of this many CSS pixels, as Phaser's EXPAND mode sizes it. */
function screenFor(cssW: number, cssH: number, inset = { left: 0, right: 0, top: 0, bottom: 0 }, text = 1): Screen {
  const wide = cssW / cssH > W / H;
  const w = wide ? (cssW / cssH) * H : W;
  const h = wide ? H : (cssH / cssW) * W;
  const css = cssH / h;
  const px = (v: number) => v / css;
  return { w, h, ox: (w - W) / 2, oy: (h - H) / 2, css, text, inset: { left: px(inset.left), right: px(inset.right), top: px(inset.top), bottom: px(inset.bottom) } };
}

/** Laptops, a desktop monitor, tablets, phones (one with a notch), and a TV on the largest text. */
const SCREENS: Record<string, Screen> = {
  laptop: screenFor(1470, 830),
  laptop169: screenFor(1440, 810),
  monitor: screenFor(1920, 970),
  ipadMini: screenFor(1133, 744),
  ipadMiniBars: screenFor(1133, 690),
  ipad: screenFor(1180, 820),
  ipad43: screenFor(1024, 768),
  phone: screenFor(915, 412),
  notchedPhone: screenFor(852, 393, { left: 59, right: 59, top: 0, bottom: 21 }),
  phone169: screenFor(667, 375),
  tv: screenFor(1920, 1080, undefined, 1.4),
};

/** Run `fn` with the game on screen `s`. */
function on<T>(s: Screen, fn: () => T): T {
  setScreen(s.w, s.h, s.css, s.inset, s.text);
  try {
    return fn();
  } finally {
    setScreen(W, H, 1, { left: 0, right: 0, top: 0, bottom: 0 }, 1);
  }
}

/** The game camera, zoomed for whichever screen is current. */
function gameCamera() {
  const cam = new IsoCamera(VIEW);
  cam.frame = frameFor;
  return cam;
}

function pick(cam: IsoCamera, state: PickState, x: number, y: number, coarse: boolean): HitTarget | null {
  if (inHud(x, y)) return null;
  const { parts, anchors } = colliders(state);
  const rules = pickRules(coarse);
  return rayPick(cam, x, y, parts, rules) ?? snapPick(cam, x, y, anchors, rules);
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('iso layout', () => {
  it('lets guests appear and disappear only off screen, on every screen', () => {
    // Where a guest comes from, and where each way out ends: up from a table, out of the line,
    // and back from a full one.
    const ends = [
      ...[0, 1, 2, 3].map((i) => ({ name: `arrival ${i}`, at: arrival(i, 4) })),
      { name: 'exit', at: EXIT[EXIT.length - 1] },
      { name: 'table exit', at: tableExit(seats(TABLES[0])[0]).at(-1)! },
      { name: 'line exit', at: lineExit(QUEUE_SPOTS[0]).at(-1)! },
      ...[0, 1, 2, 3].map((i) => ({ name: `turn back ${i}`, at: turnBack(i, 4).away.at(-1)! })),
    ];
    for (const [screen, s] of Object.entries(SCREENS)) {
      on(s, () => {
        const cam = gameCamera();
        const v = visible();
        for (const { name, at } of ends) {
          // A whole guest, feet to ears, is out of the frame.
          const feet = cam.project(at.x, at.y, STREET_Z);
          const head = cam.project(at.x, at.y, STREET_Z + 140);
          const left = Math.max(feet.x, head.x) < v.left - 30;
          const right = Math.min(feet.x, head.x) > v.right + 30;
          const below = Math.min(feet.y, head.y) > v.bottom + 30;
          const above = Math.max(feet.y, head.y) < v.top - 30;
          expect(left || right || below || above, `${name} on ${screen}`).toBe(true);
        }
      });
    }
  });

  it('zooms each screen into a window of the same picture, and unprojects back to the floor', () => {
    const points: [number, number, number][] = [[VIEW.target.x, VIEW.target.y, 0], [STALL_AT.x, STALL_AT.y, 90], ...TABLES.map((d): [number, number, number] => [d.x, d.y, PLAN_H.tableTop])];
    const base = new IsoCamera(VIEW);
    const before = points.map(([x, y, h]) => ({ ...base.project(x, y, h) }));
    for (const [name, s] of Object.entries(SCREENS)) {
      on(s, () => {
        const cam = gameCamera();
        const f = frameFor();
        points.forEach(([x, y, h], i) => {
          const at = cam.project(x, y, h);
          expect(at.x, name).toBeCloseTo(before[i].x * f.z + f.tx, 6);
          expect(at.y, name).toBeCloseTo(before[i].y * f.z + f.ty, 6);
          const floor = cam.unproject(at.x, at.y, h)!;
          expect(floor.x, name).toBeCloseTo(x, 3);
          expect(floor.y, name).toBeCloseTo(y, 3);
        });
      });
    }
  });

  it('projects the design frame the same on any screen shape when not zoomed', () => {
    const cam = new IsoCamera(VIEW);
    const before = { ...cam.project(STALL_AT.x, STALL_AT.y, 90) };
    for (const [name, s] of Object.entries(SCREENS)) {
      on(s, () => {
        const at = cam.project(STALL_AT.x, STALL_AT.y, 90);
        expect(at.x, name).toBeCloseTo(before.x, 6);
        expect(at.y, name).toBeCloseTo(before.y, 6);
      });
    }
  });

  it('never draws the stall smaller than it was designed, and comes closer on laptops and monitors', () => {
    const z = Object.fromEntries(Object.entries(SCREENS).map(([name, s]) => [name, frameFor(s).z]));
    for (const [name, v] of Object.entries(z)) expect(v, name).toBeGreaterThanOrEqual(1);
    expect(z.laptop).toBeGreaterThanOrEqual(1.03);
    expect(z.monitor).toBeGreaterThanOrEqual(1.05);
    expect(z.ipadMini).toBeGreaterThanOrEqual(1.1);
  });

  it('keeps the stall, Rabbit and every mark on screen and out from under the HUD, on every screen', () => {
    for (const [name, s] of Object.entries(SCREENS)) {
      const e = safe(s);
      const hud = hudLayout(s);
      for (const r of stallOn(s)) {
        expect(r.x0, name).toBeGreaterThanOrEqual(e.left);
        expect(r.x1, name).toBeLessThanOrEqual(e.right);
        expect(r.y0, name).toBeGreaterThanOrEqual(e.top);
        expect(r.y1, name).toBeLessThanOrEqual(e.bottom);
        for (const rect of hud.rects) expect(overlaps(r, rect), `${JSON.stringify(r)} under the HUD on ${name}`).toBe(false);
      }
    }
  });

  it('keeps the perks that stand on their own on screen and out from under the HUD cards, on every screen', () => {
    const around = (c: Vec, hx: number, hy: number, h0: number, h1: number) => ({ target: null, x0: c.x - hx, x1: c.x + hx, y0: c.y - hy, y1: c.y + hy, h0, h1 });
    const speaker = { x: PERK_SPOTS.radio.x + SPEAKER_OFF * ACROSS.x, y: PERK_SPOTS.radio.y + SPEAKER_OFF * ACROSS.y };
    const stove = { x: PERK_SPOTS.helper.x + STOVE_OFF * Math.sin(HELPER_TURN), y: PERK_SPOTS.helper.y + STOVE_OFF * Math.cos(HELPER_TURN) };
    const perks = {
      // From the foot of its crate up to the top of the clay rooster on its lid.
      'the tip box': around(TIP_BOX, 26, 13, 0, 83),
      // The cabinet turned to face the camera, up to the top of the radio (its aerial is thin).
      'the radio corner': around(PERK_SPOTS.radio, 38, 38, 0, 85),
      "the radio's speaker": around(speaker, 25, 25, 0, 76),
      // On the street, feet to the tips of the horns.
      'the busker': around(PERK_SPOTS.busker, 30, 30, STREET_Z, STREET_Z + 135),
      // The basket on its crate, up to the cat's ears with its head raised.
      "the cat's bed": around(PERK_SPOTS.cat, 30, 30, 0, 78),
      // The helper up to the tips of the ears, and the clay stove on its crate.
      'the helper': around(PERK_SPOTS.helper, 24, 24, 0, 150),
      "the helper's stove": around(stove, 22, 22, 0, 62),
    };
    for (const [name, s] of Object.entries(SCREENS)) {
      on(s, () => {
        const e = safe();
        for (const [perk, part] of Object.entries(perks)) {
          const r = screenRect(gameCamera(), part);
          expect(r.x0 >= e.left && r.x1 <= e.right && r.y0 >= e.top && r.y1 <= e.bottom, `${perk} on ${name}`).toBe(true);
          for (const rect of hudLayout().rects) expect(overlaps(r, rect), `${perk} under the HUD on ${name}`).toBe(false);
        }
      });
    }
  });

  it('keeps the decor the stars bring on screen and out from under the HUD cards, on every screen', () => {
    const around = (c: Vec, hx: number, hy: number, h0: number, h1: number) => ({ target: null, x0: c.x - hx, x1: c.x + hx, y0: c.y - hy, y1: c.y + hy, h0, h1 });
    const cage = { x: DECOR.birdcage.x - BIRDCAGE_ARM * ACROSS.x, y: DECOR.birdcage.y - BIRDCAGE_ARM * ACROSS.y };
    const decor = {
      // On the street, up to the top of the bougainvillea: the three pots are 88 across as the
      // camera sees them, the corners of a square 68 on a side.
      'the potted flowers': around(DECOR.flowers, 34, 34, STREET_Z, STREET_Z + 85),
      // The stand up to its arm, and the cage hung from it, base to finial.
      "the birdcage's stand": around(DECOR.birdcage, 24, 24, 0, 136),
      'the birdcage': around(cage, 24, 24, 53, 130),
      // The decoration flags from the rope down to the pennants' tips, end post to end post.
      'the decoration flags': { target: null, x0: QUEUE_ROPE.posts[0], x1: QUEUE_ROPE.posts.at(-1)!, y0: QUEUE_ROPE.y - 2, y1: QUEUE_ROPE.y + 2, h0: STREET_Z + 47, h1: STREET_Z + 86 },
    };
    for (const [name, s] of Object.entries(SCREENS)) {
      on(s, () => {
        const e = safe();
        for (const [piece, part] of Object.entries(decor)) {
          const r = screenRect(gameCamera(), part);
          expect(r.x0 >= e.left && r.x1 <= e.right && r.y0 >= e.top && r.y1 <= e.bottom, `${piece} on ${name}`).toBe(true);
          for (const rect of hudLayout().rects) expect(overlaps(r, rect), `${piece} under the HUD on ${name}`).toBe(false);
        }
      });
    }
  });

  it('keeps everything clickable out from under the HUD cards, as the zoomed camera draws it', () => {
    const { parts } = colliders(fullHouse());
    for (const [name, s] of Object.entries(SCREENS)) {
      on(s, () => {
        const cam = gameCamera();
        const hud = hudLayout();
        for (const part of parts) {
          const r = screenRect(cam, part);
          for (const rect of hud.rects) expect(overlaps(r, rect), `${hitKey(part.target)} under the HUD on ${name}`).toBe(false);
        }
      });
    }
  });

  it('draws text, the HUD and the marks larger where a game pixel is small', () => {
    const hud = Object.fromEntries(Object.entries(SCREENS).map(([name, s]) => [name, hudLayout(s).scale]));
    const marks = Object.fromEntries(Object.entries(SCREENS).map(([name, s]) => [name, markScale(s)]));
    // On a laptop the HUD gives a little of what text wants (`HUD_GIVE`) so the camera comes closer.
    expect(hud.laptop).toBeGreaterThanOrEqual(1.12);
    expect(hud.laptop169).toBeGreaterThanOrEqual(1.12);
    expect(hud.monitor).toBeLessThanOrEqual(1.1);
    expect(hud.ipadMini).toBeGreaterThanOrEqual(1.4);
    expect(hud.ipadMiniBars).toBeGreaterThanOrEqual(1.35);
    expect(hud.tv).toBeGreaterThanOrEqual(1.3);
    expect(hud.phone).toBeGreaterThanOrEqual(1.3);
    expect(hud.phone169).toBeGreaterThanOrEqual(1.3);
    // A notch and the home bar leave the least room of all: the HUD and the marks share it.
    expect(hud.notchedPhone).toBeGreaterThanOrEqual(1.05);
    expect(marks.laptop).toBeGreaterThanOrEqual(1.2);
    expect(marks.ipadMini).toBeGreaterThanOrEqual(1.4);
    expect(marks.phone).toBeGreaterThanOrEqual(1.3);
    expect(marks.phone169).toBeGreaterThanOrEqual(1.25);
    expect(marks.notchedPhone).toBeGreaterThanOrEqual(1.05);
    // Never larger than text asks for, or than the zoom has already made the world.
    for (const [name, s] of Object.entries(SCREENS)) {
      expect(hud[name], name).toBeLessThanOrEqual(Math.max(1, textScale(s)) + 1e-9);
      expect(marks[name], name).toBeLessThanOrEqual(Math.min(MARK_MAX, Math.max(frameFor(s).z, textScale(s), 1)) + 1e-9);
    }
  });

  it('keeps the HUD cards on screen, clear of notches and of each other', () => {
    for (const [name, s] of Object.entries(SCREENS)) {
      const [left, right] = hudLayout(s).rects;
      expect(left.x0, name).toBeGreaterThanOrEqual(-s.ox + s.inset.left);
      expect(right.x1, name).toBeLessThanOrEqual(W + s.ox - s.inset.right);
      expect(left.y0, name).toBeGreaterThanOrEqual(-s.oy + s.inset.top);
      expect(right.x0 - left.x1, name).toBeGreaterThanOrEqual(100 - 1e-6);
    }
  });

  it("never lets one group's hearts and bubble cover another's", () => {
    for (const [name, s] of Object.entries(SCREENS)) {
      on(s, () => {
        const cam = gameCamera();
        const k = markScale();
        const groups: Rect[][] = TABLES.map((d) => {
          const a = cam.project(d.x - 35, d.y - 35, GROUP_UI.seated);
          return groupUiParts(a.x + GROUP_UI.seatedShift * k, a.y, true, k);
        });
        for (const q of QUEUE_SPOTS) {
          const a = cam.project(q.x, q.y, STREET_Z + GROUP_UI.queue);
          groups.push(groupUiParts(a.x, a.y, false, k));
        }
        groups.forEach((g, i) =>
          groups.forEach((o, j) => {
            if (j > i) for (const a of g) for (const b of o) expect(overlaps(a, b), `group UI ${i} and ${j} on ${name}`).toBe(false);
          }),
        );
      });
    }
  });

  it('picks the thing under the pointer at the middle of each target', () => {
    const state = fullHouse();
    for (const name of ['laptop', 'phone169', 'notchedPhone', 'ipadMini']) {
      on(SCREENS[name], () => {
        const cam = gameCamera();
        const p = (x: number, y: number, h: number) => cam.project(x, y, h);
        for (const coarse of [false, true]) {
          const at = `${name}${coarse ? ' (touch)' : ''}`;
          for (const d of TABLES) {
            const top = p(d.x, d.y, PLAN_H.tableTop);
            expect(pick(cam, state, top.x, top.y, coarse), at).toEqual({ kind: 'table', tableId: d.id });
            for (const s of seats(d)) {
              const head = p(s.x, s.y, SEATED_Z + 100);
              expect(pick(cam, state, head.x, head.y, coarse), `guest at table ${d.id}, ${at}`).toEqual({ kind: 'table', tableId: d.id });
            }
          }
          for (const g of state.queue) {
            for (const m of g.members) {
              const body = p(m.x, m.y, m.z + 70);
              expect(pick(cam, state, body.x, body.y, coarse), at).toEqual({ kind: 'queueGroup', groupId: g.groupId });
            }
          }
          for (const plate of state.plates) {
            const pp = passPoint(plate.slot);
            const c = p(pp.x, pp.y, pp.h + 2);
            expect(pick(cam, state, c.x, c.y, coarse), at).toEqual({ kind: 'dish', dishId: plate.dishId });
          }
          const cart = p(STALL_AT.x + 40, STALL_AT.y + 90, 60);
          expect(pick(cam, state, cart.x, cart.y, coarse), at).toEqual({ kind: 'kitchen' });
          const sink = p(WASH_AT.x, WASH_AT.y, 60);
          expect(pick(cam, state, sink.x, sink.y, coarse), at).toEqual({ kind: 'tub' });
        }
      });
    }
  });

  it('gives every table, group, the cart and the sink a click area of at least a 44 px square on a phone', () => {
    const state = fullHouse();
    const step = 8;
    for (const name of ['phone169', 'notchedPhone']) {
      const s = SCREENS[name];
      on(s, () => {
        const cam = gameCamera();
        const e = safe();
        const area = new Map<string, number>();
        for (let y = e.top + step / 2; y < e.bottom; y += step) {
          for (let x = e.left + step / 2; x < e.right; x += step) {
            const hit = pick(cam, state, x, y, true);
            if (hit) area.set(hitKey(hit), (area.get(hitKey(hit)) ?? 0) + step * step);
          }
        }
        const min = 44 / s.css;
        const keys = [...TABLES.map((d) => `t${d.id}`), ...state.queue.map((g) => `q${g.groupId}`), 'kitchen', 'tub'];
        for (const k of keys) expect(area.get(k) ?? 0, `${k} on ${name}`).toBeGreaterThanOrEqual(min * min);
      });
    }
  });

  it('keeps what stands on a table on its top, apart, and off the half the guests sit at', () => {
    for (const size of new Set(TABLES.map((t) => t.size))) {
      const spots = Object.entries(tabletop(size));
      for (const [name, s] of spots) {
        expect(Math.abs(s.x) + s.r, `${name} on a ${size} cm table`).toBeLessThanOrEqual(size / 2 - 1);
        expect(Math.abs(s.y) + s.r, `${name} on a ${size} cm table`).toBeLessThanOrEqual(size / 2 - 1);
      }
      for (const [i, [a, p]] of spots.entries()) {
        for (const [b, q] of spots.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y), `${a} and ${b} on a ${size} cm table`).toBeGreaterThanOrEqual(p.r + q.r + 1);
      }
      // The perks' things face the camera, past the middle toward the front corner.
      const { tea, peanuts } = tabletop(size);
      for (const s of [tea, peanuts]) expect(s.x + s.y).toBeGreaterThan(0);
    }
  });

  it('does nothing on a click far from everything', () => {
    const state = fullHouse();
    // The street past the right edge by the becak, the street in front of the line, and the street
    // behind the back corner under the shopfronts.
    const far: [number, number, number][] = [[ROOM.w + 250, 600, 0], [310, ROOM.d + 420, 0], [-230, 70, 0]];
    for (const name of ['laptop', 'phone169']) {
      on(SCREENS[name], () => {
        const cam = gameCamera();
        for (const [x, y, h] of far) {
          const at = cam.project(x, y, h);
          const e = safe();
          expect(at.x > e.left && at.x < e.right && at.y > e.top && at.y < e.bottom, `${x},${y} on screen on ${name}`).toBe(true);
          expect(pick(cam, state, at.x, at.y, true), `${x},${y} on ${name}`).toBeNull();
        }
      });
    }
  });
});
