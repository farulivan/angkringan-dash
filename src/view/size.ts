/** Design resolution. Every layout is written for this frame, and the 3D camera projects into it. */
export const W = 1920;
export const H = 1080;

export interface Edges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * What the screen shows, in game pixels. The design frame is always whole and centred: a phone
 * wider than 16:9 adds width on both sides, a 4:3 tablet adds height above and below, and the 3D
 * world fills the extra. `inset` is the part of each edge under a notch or a rounded corner, and
 * `css` is how many CSS pixels one game pixel takes on screen.
 */
export const screen = {
  w: W,
  h: H,
  ox: 0,
  oy: 0,
  inset: { left: 0, right: 0, top: 0, bottom: 0 } as Edges,
  css: 1,
  /** The Text size setting: how much larger than the screen alone asks for. */
  text: 1,
  /** Bumped on every change, so cameras know to recompute. */
  version: 0,
};

export type Screen = Omit<typeof screen, 'version'>;

export function setScreen(w: number, h: number, css: number, inset: Edges, text = screen.text) {
  const ox = Math.max(0, (w - W) / 2);
  const oy = Math.max(0, (h - H) / 2);
  const s = screen;
  const same =
    s.w === w &&
    s.h === h &&
    s.css === css &&
    s.text === text &&
    s.inset.left === inset.left &&
    s.inset.right === inset.right &&
    s.inset.top === inset.top &&
    s.inset.bottom === inset.bottom;
  if (same) return;
  Object.assign(s, { w, h, ox, oy, css, text, inset: { ...inset } });
  s.version++;
}

/** The whole visible area, in design coordinates. */
export function visible(s: Screen = screen): Edges {
  return { left: -s.ox, top: -s.oy, right: W + s.ox, bottom: H + s.oy };
}

/** The visible area less notches and rounded corners: where UI pinned to an edge goes. */
export function safe(s: Screen = screen): Edges {
  const v = visible(s);
  return { left: v.left + s.inset.left, top: v.top + s.inset.top, right: v.right - s.inset.right, bottom: v.bottom - s.inset.bottom };
}

/** The smallest text in the game, in game pixels (`TYPE.min`). */
const SMALLEST = 20;
/**
 * The CSS pixels the smallest text should take on screen. On a desktop monitor, where the game
 * reads comfortably, it takes about 18; one more helps Retina laptops, whose CSS pixel looks a
 * little smaller from where you sit.
 */
const READS_AT = 19;

/**
 * How much larger than design size text, and the UI round it, should be drawn on this screen:
 * enough for the smallest text to reach `READS_AT` CSS pixels, times the Text size setting.
 * Devices size the CSS pixel for how far away they're held, so one target reads about the same
 * on a phone, a tablet and a laptop: about 1.25 on a 13" laptop, 1.6 on an iPad mini, more than
 * fits on a phone. Each piece of UI takes as much of it as fits: panels in `fitPanel`, the HUD
 * in `hudLayout`, the marks over the world in `markScale`.
 */
export function textScale(s: Screen = screen): number {
  return Math.max(1, READS_AT / (SMALLEST * s.css)) * s.text;
}
