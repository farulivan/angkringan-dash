import * as THREE from 'three';
import { M, type IsoCamera } from './camera';

/**
 * Turning a click on the 3D view into a target. Phaser's UI (markers, bubbles, plate tags) is
 * checked first by the scene; this handles the world:
 *
 * 1. A ray from the camera against boxes round the things that can be clicked: a table and its
 *    benches, each guest, the cart, the wash station, each ready plate. Decor has no box, so a
 *    click passes straight through it. The nearest box along the ray wins; boxes met at about
 *    the same depth go to the higher-priority target.
 * 2. If the ray meets nothing, the click goes to the nearest target on screen, but only within
 *    a radius and only when that target is clearly nearer than any other. A click in a gap still
 *    works, and a click halfway between two things does nothing rather than the wrong thing.
 *
 * Only three.js math is used, so the rules can be tested without WebGL.
 */

/** A box on the floor plan owned by one target, in centimetres; h is height above the deck. */
export interface Part<T> {
  target: T;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  h0: number;
  h1: number;
}

/** A point a target can be snapped to, in floor centimetres. */
export interface Anchor<T> {
  target: T;
  x: number;
  y: number;
  h: number;
}

export interface PickRules<T> {
  /** Lower wins when the ray meets two boxes at about the same depth. */
  rank(t: T): number;
  /** Identity of a target, so several boxes or anchors can belong to one. */
  key(t: T): string;
  /** How far from a target's anchor a click still snaps to it, in game pixels. */
  snapRadius?: number;
  /** The nearest target must be at most this fraction of the next one's distance. */
  snapRatio?: number;
}

export interface Pick<T> {
  target: T;
  via: 'hit' | 'snap';
}

/** Boxes met within this distance of each other along the ray (metres) count as a tie. */
const TIE = 0.04;

const ray = new THREE.Ray();
const box = new THREE.Box3();
const hit = new THREE.Vector3();
const screen = { x: 0, y: 0 };

/** The target under a game-frame pixel, or null. */
export function pickAt<T>(iso: IsoCamera, sx: number, sy: number, parts: readonly Part<T>[], anchors: readonly Anchor<T>[], rules: PickRules<T>): Pick<T> | null {
  const direct = rayPick(iso, sx, sy, parts, rules);
  if (direct !== null) return { target: direct, via: 'hit' };
  const near = snapPick(iso, sx, sy, anchors, rules);
  return near === null ? null : { target: near, via: 'snap' };
}

/** The front-most box under the pixel. */
export function rayPick<T>(iso: IsoCamera, sx: number, sy: number, parts: readonly Part<T>[], rules: PickRules<T>): T | null {
  iso.ray(sx, sy, ray);
  let best: T | null = null;
  let bestD = Infinity;
  for (const p of parts) {
    box.min.set(p.x0 * M, p.h0 * M, p.y0 * M);
    box.max.set(p.x1 * M, p.h1 * M, p.y1 * M);
    if (!ray.intersectBox(box, hit)) continue;
    const d = hit.distanceTo(ray.origin);
    const tie = Math.abs(d - bestD) < TIE;
    if ((!tie && d < bestD) || (tie && best !== null && rules.rank(p.target) < rules.rank(best))) {
      best = p.target;
      bestD = Math.min(d, bestD);
    }
  }
  return best;
}

/** The target whose anchor is clearly the nearest on screen, within the snap radius. */
export function snapPick<T>(iso: IsoCamera, sx: number, sy: number, anchors: readonly Anchor<T>[], rules: PickRules<T>): T | null {
  const radius = rules.snapRadius ?? 110;
  const ratio = rules.snapRatio ?? 0.75;
  const byTarget = new Map<string, { target: T; d: number }>();
  for (const a of anchors) {
    iso.project(a.x, a.y, a.h, screen);
    const d = Math.hypot(screen.x - sx, screen.y - sy);
    const k = rules.key(a.target);
    const cur = byTarget.get(k);
    if (!cur || d < cur.d) byTarget.set(k, { target: a.target, d });
  }
  let first: { target: T; d: number } | null = null;
  let second = Infinity;
  for (const c of byTarget.values()) {
    if (!first || c.d < first.d) {
      if (first) second = Math.min(second, first.d);
      first = c;
    } else {
      second = Math.min(second, c.d);
    }
  }
  if (!first || first.d > radius) return null;
  return first.d <= ratio * second ? first.target : null;
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The screen box round a part's eight corners, in game pixels. */
export function screenRect(iso: IsoCamera, p: Part<unknown>): Rect {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const x of [p.x0, p.x1]) {
    for (const y of [p.y0, p.y1]) {
      for (const h of [p.h0, p.h1]) {
        iso.project(x, y, h, screen);
        r.x0 = Math.min(r.x0, screen.x);
        r.y0 = Math.min(r.y0, screen.y);
        r.x1 = Math.max(r.x1, screen.x);
        r.y1 = Math.max(r.y1, screen.y);
      }
    }
  }
  return r;
}

/** A box round a floor point: `w` wide and deep, from `h0` up to `h1`. */
export function boxAt<T>(target: T, x: number, y: number, w: number, h0: number, h1: number): Part<T> {
  return { target, x0: x - w / 2, x1: x + w / 2, y0: y - w / 2, y1: y + w / 2, h0, h1 };
}
