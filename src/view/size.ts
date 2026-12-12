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
  /** Bumped on every change, so cameras know to recompute. */
  version: 0,
};

export type Screen = Omit<typeof screen, 'version'>;

export function setScreen(w: number, h: number, css: number, inset: Edges) {
  const ox = Math.max(0, (w - W) / 2);
  const oy = Math.max(0, (h - H) / 2);
  const s = screen;
  const same =
    s.w === w && s.h === h && s.css === css && s.inset.left === inset.left && s.inset.right === inset.right && s.inset.top === inset.top && s.inset.bottom === inset.bottom;
  if (same) return;
  Object.assign(s, { w, h, ox, oy, css, inset: { ...inset } });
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

/**
 * How much larger the HUD and tips are drawn. On a phone a game pixel is under half a CSS pixel,
 * so 20 px text would read at 8 px; growing the HUD keeps it legible and its buttons tappable.
 * Past 1.3 the HUD cards would reach the wash tub and the back table's hearts on a 16:9 phone.
 */
export function uiScale(s: Screen = screen): number {
  return Math.min(1.3, Math.max(1, 0.5 / s.css));
}
