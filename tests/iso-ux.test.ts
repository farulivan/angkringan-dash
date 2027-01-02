import { beforeAll, describe, expect, it } from 'vitest';
import { IsoCamera } from '../src/view3d/camera';
import { rayPick, screenRect, snapPick, type Rect } from '../src/view3d/picking';
import {
  GROUP_UI,
  MARK,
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
  setPlace,
  stallOn,
  type HitTarget,
  type PickState,
} from '../src/view3d/plan';
import { ACROSS, TABLE_SIZE, blockAt, mugSpots, seats, tabletop, type Block, type Vec } from '../src/sim/layout';
import { PLACES, type PlaceId } from '../src/sim/places';
import { DECOR_ROOM, PERK_ROOM } from '../src/sim/places/forestLayout';
import { BIRDCAGE_ARM, DECOR, HELPER_TURN, PERK_SPOTS, QUEUE_ROPE, ROOM, SPEAKER_OFF, STOVE_OFF, STREET_DROP, TIP_BOX } from '../src/sim/places/townLayout';
import { H, W, safe, setScreen, textScale, visible, type Screen } from '../src/view/size';

/**
 * Layout checks for the diagonal camera, run without WebGL: in each place, the game camera
 * projects every click box, and the picking rules run over the whole frame with the stall as full
 * as it gets. Each screen frames the stall its own way (`frameFor`), so most checks run on each
 * screen in turn.
 */

/** The feet of a guest on Town Park's street, in cm. */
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
  const cam = new IsoCamera(gameView());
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

const around = (c: Vec, hx: number, hy: number, h0: number, h1: number) => blockAt(c.x, c.y, hx, hy, h0, h1);

interface Floor {
  /** The room each perk that stands on its own takes, and each piece of decor. */
  perks: Record<string, Block>;
  decor: Record<string, Block>;
  /** Open ground, away from everything that can be clicked. */
  far: Vec[];
  /** How many of a group that finds the line full are in the picture when it turns back, from the front. */
  lookers: number;
  /** How large the HUD gets on a TV set to the largest text. */
  tvHud: number;
}

const FLOOR: Record<PlaceId, Floor> = {
  town: {
    perks: {
      // From the foot of its crate up to the top of the clay rooster on its lid.
      'the tip box': around(TIP_BOX, 26, 13, 0, 83),
      // The cabinet turned to face the camera, up to the top of the radio (its aerial is thin).
      'the radio corner': around(PERK_SPOTS.radio, 38, 38, 0, 85),
      "the radio's speaker": blockAt(PERK_SPOTS.radio.x + SPEAKER_OFF * ACROSS.x, PERK_SPOTS.radio.y + SPEAKER_OFF * ACROSS.y, 25, 25, 0, 76),
      // On the street, feet to the tips of the horns.
      'the busker': around(PERK_SPOTS.busker, 30, 30, STREET_Z, STREET_Z + 135),
      // The basket on its crate, up to the cat's ears with its head raised.
      "the cat's bed": around(PERK_SPOTS.cat, 30, 30, 0, 78),
      // The helper up to the tips of the ears, and the clay stove on its crate.
      'the helper': around(PERK_SPOTS.helper, 24, 24, 0, 150),
      "the helper's stove": blockAt(PERK_SPOTS.helper.x + STOVE_OFF * Math.sin(HELPER_TURN), PERK_SPOTS.helper.y + STOVE_OFF * Math.cos(HELPER_TURN), 22, 22, 0, 62),
    },
    decor: {
      // On the street, up to the top of the bougainvillea: the three pots are 88 across as the
      // camera sees them, the corners of a square 68 on a side.
      'the potted flowers': around(DECOR.flowers, 34, 34, STREET_Z, STREET_Z + 85),
      // The stand up to its arm, and the cage hung from it, base to finial.
      "the birdcage's stand": around(DECOR.birdcage, 24, 24, 0, 136),
      'the birdcage': blockAt(DECOR.birdcage.x - BIRDCAGE_ARM * ACROSS.x, DECOR.birdcage.y - BIRDCAGE_ARM * ACROSS.y, 24, 24, 53, 130),
      // The decoration flags from the rope down to the pennants' tips, end post to end post.
      'the decoration flags': { x0: QUEUE_ROPE.posts[0], x1: QUEUE_ROPE.posts.at(-1)!, y0: QUEUE_ROPE.y - 2, y1: QUEUE_ROPE.y + 2, h0: STREET_Z + 47, h1: STREET_Z + 86 },
    },
    // The street past the right edge by the becak, the street in front of the line, and the
    // street behind the back corner under the shopfronts.
    far: [{ x: ROOM.w + 250, y: 600 }, { x: 310, y: ROOM.d + 420 }, { x: -230, y: 70 }],
    // They stand in single file up the street, and only the first two are in view on a wide monitor.
    lookers: 2,
    tvHud: 1.3,
  },
  forest: {
    perks: PERK_ROOM,
    decor: DECOR_ROOM,
    // The valley past the photo spot, the trees behind the line, and the ground in front of table 5.
    far: [{ x: -636, y: 42 }, { x: 127, y: -721 }, { x: 397, y: -27 }],
    lookers: 4,
    tvHud: 1.28,
  },
};

for (const place of Object.values(PLACES)) {
  const { layout } = place;
  const { tables, line } = layout;
  const floor = FLOOR[place.id];

  describe(`${place.id}: the view`, () => {
    beforeAll(() => setPlace(place));

    it('lets guests appear and disappear only off screen, on every screen', () => {
      // Where a guest comes from, and where each way out ends: up from a table, out of the line,
      // back from a full one, and down from the player's hand.
      const ends = [
        ...[0, 1, 2, 3].map((i) => ({ name: `arrival ${i}`, at: line.arrival(i, 4) })),
        ...tables.map((t) => ({ name: `exit from table ${t.id}`, at: layout.tableExit(seats(t)[0]).at(-1)! })),
        { name: 'line exit', at: line.exit(line.spots[0]).at(-1)! },
        ...[0, 1, 2, 3].map((i) => ({ name: `turn back ${i}`, at: line.turnBack(i, 4).away.at(-1)! })),
        { name: 'drop exit', at: layout.dropExit(layout.view).at(-1)! },
      ];
      for (const [screen, s] of Object.entries(SCREENS)) {
        on(s, () => {
          const cam = gameCamera();
          const v = visible();
          for (const { name, at } of ends) {
            // A whole guest, feet to ears, is out of the frame.
            const z = layout.ground(at.x, at.y);
            const feet = cam.project(at.x, at.y, z);
            const head = cam.project(at.x, at.y, z + 140);
            const left = Math.max(feet.x, head.x) < v.left - 30;
            const right = Math.min(feet.x, head.x) > v.right + 30;
            const below = Math.min(feet.y, head.y) > v.bottom + 30;
            const above = Math.max(feet.y, head.y) < v.top - 30;
            expect(left || right || below || above, `${name} on ${screen}`).toBe(true);
          }
        });
      }
    });

    it('shows a group that finds the line full, on every screen', () => {
      for (const [name, s] of Object.entries(SCREENS)) {
        on(s, () => {
          const cam = gameCamera();
          const v = visible();
          for (const size of [1, 2, 3, 4]) {
            for (let i = size - 1; i >= Math.max(0, size - floor.lookers); i--) {
              const { look } = line.turnBack(i, size);
              const z = layout.ground(look.x, look.y);
              // Whoever leads shows whole, and the others from the waist up.
              for (const h of i === size - 1 ? [0, 128] : [50, 128]) {
                const p = cam.project(look.x, look.y, z + h);
                expect(p.x > v.left && p.x < v.right && p.y > v.top && p.y < v.bottom, `party of ${size}, member ${i}, ${h} cm up, on ${name}`).toBe(true);
              }
            }
          }
        });
      }
    });

    it('zooms each screen into a window of the same picture, and unprojects back to the floor', () => {
      const { view, cart } = layout;
      const points: [number, number, number][] = [[view.x, view.y, 0], [cart.x, cart.y, 90], ...tables.map((d): [number, number, number] => [d.x, d.y, PLAN_H.tableTop])];
      const base = new IsoCamera(gameView());
      const before = points.map(([x, y, h]) => ({ ...base.project(x, y, h) }));
      for (const [name, s] of Object.entries(SCREENS)) {
        on(s, () => {
          const cam = gameCamera();
          const f = frameFor();
          points.forEach(([x, y, h], i) => {
            const at = cam.project(x, y, h);
            expect(at.x, name).toBeCloseTo(before[i].x * f.z + f.tx, 6);
            expect(at.y, name).toBeCloseTo(before[i].y * f.z + f.ty, 6);
            const back = cam.unproject(at.x, at.y, h)!;
            expect(back.x, name).toBeCloseTo(x, 3);
            expect(back.y, name).toBeCloseTo(y, 3);
          });
        });
      }
    });

    it('projects the design frame the same on any screen shape when not zoomed', () => {
      const { cart } = layout;
      const cam = new IsoCamera(gameView());
      const before = { ...cam.project(cart.x, cart.y, 90) };
      for (const [name, s] of Object.entries(SCREENS)) {
        on(s, () => {
          const at = cam.project(cart.x, cart.y, 90);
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

    it('keeps the perks that stand on their own, and the decor, on screen and out from under the HUD cards, on every screen', () => {
      for (const [name, s] of Object.entries(SCREENS)) {
        on(s, () => {
          const e = safe();
          for (const [thing, room] of Object.entries({ ...floor.perks, ...floor.decor })) {
            const r = screenRect(gameCamera(), room);
            expect(r.x0 >= e.left && r.x1 <= e.right && r.y0 >= e.top && r.y1 <= e.bottom, `${thing} on ${name}`).toBe(true);
            for (const rect of hudLayout().rects) expect(overlaps(r, rect), `${thing} under the HUD on ${name}`).toBe(false);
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
      expect(hud.tv).toBeGreaterThanOrEqual(floor.tvHud);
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

    it("never lets one group's hearts and bubble cover another's, or the campfire's gauge", () => {
      for (const [name, s] of Object.entries(SCREENS)) {
        on(s, () => {
          const cam = gameCamera();
          const k = markScale();
          const groups: Rect[][] = tables.map((d) => {
            const a = cam.project(d.x - 35, d.y - 35, GROUP_UI.seated);
            return groupUiParts(a.x + GROUP_UI.seatedShift * k, a.y, true, k);
          });
          for (const q of line.spots) {
            const a = cam.project(q.x, q.y, layout.ground(q.x, q.y) + GROUP_UI.queue);
            groups.push(groupUiParts(a.x, a.y, false, k));
          }
          // The gauge floats in one of two places, depending on whether a kettle hangs over the fire.
          const gauges = layout.fire ? Object.values(MARK.fire.h).map((h) => cam.project(layout.fire!.x, layout.fire!.y, h)) : [null];
          for (const a of gauges) {
            const { box } = MARK.fire;
            const all = a ? [...groups, [{ x0: a.x + box.x0 * k, y0: a.y + box.y0 * k, x1: a.x + box.x1 * k, y1: a.y + box.y1 * k }]] : groups;
            all.forEach((g, i) =>
              all.forEach((o, j) => {
                if (j > i) for (const a of g) for (const b of o) expect(overlaps(a, b), `group UI ${i} and ${j} on ${name}`).toBe(false);
              }),
            );
          }
        });
      }
    });

    it('picks the thing under the pointer at the middle of each target', () => {
      const state = fullHouse();
      const { wash, fire } = layout;
      const counter = layout.onCart(40, 90);
      for (const name of ['laptop', 'phone169', 'notchedPhone', 'ipadMini']) {
        on(SCREENS[name], () => {
          const cam = gameCamera();
          for (const coarse of [false, true]) {
            const at = `${name}${coarse ? ' (touch)' : ''}`;
            const wants = (target: HitTarget, x: number, y: number, h: number, what = hitKey(target)) => {
              const p = cam.project(x, y, h);
              expect(pick(cam, state, p.x, p.y, coarse), `${what}, ${at}`).toEqual(target);
            };
            for (const d of tables) {
              wants({ kind: 'table', tableId: d.id }, d.x, d.y, PLAN_H.tableTop);
              for (const s of seats(d)) wants({ kind: 'table', tableId: d.id }, s.x, s.y, SEATED_Z + 100, `guest at table ${d.id}`);
            }
            for (const g of state.queue) for (const m of g.members) wants({ kind: 'queueGroup', groupId: g.groupId }, m.x, m.y, m.z + 70);
            for (const plate of state.plates) {
              const p = passPoint(plate.slot);
              wants({ kind: 'dish', dishId: plate.dishId }, p.x, p.y, p.h + 2);
            }
            wants({ kind: 'kitchen' }, counter.x, counter.y, 60);
            wants({ kind: 'tub' }, wash.x, wash.y, 60);
            if (fire) {
              wants({ kind: 'fire' }, fire.x, fire.y, 25);
              wants({ kind: 'fire' }, fire.wood.x, fire.wood.y, 20, 'the woodpile');
            }
          }
        });
      }
    });

    it('gives every table, group, the cart, the sink and the campfire a click area of at least a 44 px square on a phone', () => {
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
          const keys = [...tables.map((d) => `t${d.id}`), ...state.queue.map((g) => `q${g.groupId}`), 'kitchen', 'tub', ...(layout.fire ? ['fire'] : [])];
          for (const k of keys) expect(area.get(k) ?? 0, `${k} on ${name}`).toBeGreaterThanOrEqual(min * min);
        });
      }
    });

    it('does nothing on a click far from everything', () => {
      const state = fullHouse();
      for (const name of ['laptop', 'phone169']) {
        on(SCREENS[name], () => {
          const cam = gameCamera();
          for (const { x, y } of floor.far) {
            const at = cam.project(x, y, 0);
            const e = safe();
            expect(at.x > e.left && at.x < e.right && at.y > e.top && at.y < e.bottom, `${x},${y} on screen on ${name}`).toBe(true);
            expect(pick(cam, state, at.x, at.y, true), `${x},${y} on ${name}`).toBeNull();
          }
        });
      }
    });
  });
}

describe('a table top', () => {
  it('keeps what stands on it on its top, apart, and off the half the guests sit at', () => {
    for (const size of Object.values(TABLE_SIZE)) {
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

  it('gives every guest a mug of their own, in reach and clear of the food and the jar', () => {
    for (const d of PLACES.forest.layout.tables) {
      const { meal, jar } = tabletop(d.size);
      const mugs = mugSpots(d.size);
      const guests = seats(d);
      expect(mugs).toHaveLength(guests.length);
      mugs.forEach((m, i) => {
        const where = `mug ${i} at table ${d.id}`;
        expect(Math.abs(m.x) + m.r, where).toBeLessThanOrEqual(d.size / 2 - 0.5);
        expect(Math.abs(m.y) + m.r, where).toBeLessThanOrEqual(d.size / 2 - 0.5);
        for (const s of [meal, jar, ...mugs.slice(i + 1)]) expect(Math.hypot(m.x - s.x, m.y - s.y), where).toBeGreaterThanOrEqual(m.r + s.r + 1);
        expect(Math.hypot(d.x + m.x - guests[i].x, d.y + m.y - guests[i].y), where).toBeLessThanOrEqual(40);
      });
    }
  });
});
