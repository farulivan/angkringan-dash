import Phaser from 'phaser';
import { PAL, SHAPE, css } from './theme';
import { rr } from './art';

/**
 * The kit's lowest layer: shapes drawn once into canvas textures and reused. Phaser 4's
 * `Graphics` re-triangulates every frame, so nothing static in the UI is a live Graphics object.
 */

export type Ctx = CanvasRenderingContext2D;

/** Draw into a canvas texture once; later calls with the same key reuse it. */
export function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): string {
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
    if (tex) {
      const ctx = tex.getContext();
      ctx.clearRect(0, 0, tex.width, tex.height);
      draw(ctx);
      tex.refresh();
    }
  }
  return key;
}

export interface PlateSpec {
  face: number;
  /** Outline colour; none when left out. Chrome has none; only marks drawn as lines use it. */
  outline?: number;
  /** Outline width, default the kit's 3 px. */
  lw?: number;
  r: number;
  /** The kit's flat shadow under the plate: `true` for the menu strength, or its alpha. */
  shadow?: boolean | number;
  /** The shadow's colour when it isn't the night (sticker tags use coral). */
  shadowColor?: number;
  /** A dashed stitch this colour, `SHAPE.stitch.inset` inside the edge. */
  stitch?: number;
  /** How far inside the edge the stitch runs, when not the kit's. */
  stitchInset?: number;
}

/** Room round a plate's shape. */
const PAD = 2;

export type Plate = Phaser.GameObjects.NineSlice & {
  /** Resize to a face of w×h, keeping the face centred on the plate's position. */
  fit: (w: number, h: number) => Plate;
};

function shadowAlpha(s: PlateSpec) {
  return s.shadow === undefined || s.shadow === false ? 0 : s.shadow === true ? SHAPE.shadowAlpha : s.shadow;
}

function plateKey(s: PlateSpec) {
  return `plate:${s.face}:${s.outline ?? '-'}:${s.lw ?? SHAPE.outline}:${s.r}:${shadowAlpha(s)}:${s.shadowColor ?? '-'}:${s.stitch ?? '-'}:${s.stitchInset ?? '-'}`;
}

/** Fill and outline one rounded shape at (x, y), with the outline kept inside it. */
export function roundShape(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: number | null, outline?: number, lw = SHAPE.outline) {
  if (fill !== null) {
    rr(ctx, x, y, w, h, r);
    ctx.fillStyle = css(fill);
    ctx.fill();
  }
  if (outline !== undefined) {
    rr(ctx, x + lw / 2, y + lw / 2, w - lw, h - lw, Math.max(0, r - lw / 2));
    ctx.strokeStyle = css(outline);
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

/** The kit's flat shadow under a shape. */
export function flatShadow(ctx: Ctx, path: () => void, alpha = SHAPE.shadowAlpha, color: number = PAL.night, dx = 0, dy = SHAPE.shadowY) {
  ctx.save();
  ctx.translate(dx, dy);
  path();
  ctx.fillStyle = css(color);
  ctx.globalAlpha = alpha;
  ctx.fill();
  ctx.restore();
}

/** One period of the stitch: a dash and its gap. */
export const STITCH_PERIOD = SHAPE.stitch.dash + SHAPE.stitch.gap;

/**
 * A rounded plate that stretches to any size: a nine-slice of one small baked texture. Cards,
 * frames, chips, bubbles, rows and meters are all plates. A stitched plate (a frame) has a middle
 * one stitch period wide that tiles, so its dashes repeat along the edges instead of stretching.
 */
export function plate(scene: Phaser.Scene, x: number, y: number, w: number, h: number, spec: PlateSpec): Plate {
  const r = spec.r;
  const corner = r + PAD;
  const alpha = shadowAlpha(spec);
  const sy = alpha > 0 ? SHAPE.shadowY : 0;
  const mid = spec.stitch !== undefined ? STITCH_PERIOD : 4;
  const tw = corner * 2 + mid;
  const th = corner * 2 + mid + sy;
  const key = bake(scene, plateKey(spec), tw, th, (ctx) => {
    const fw = tw - PAD * 2;
    const fh = th - PAD * 2 - sy;
    if (alpha > 0) flatShadow(ctx, () => rr(ctx, PAD, PAD, fw, fh, r), alpha, spec.shadowColor);
    roundShape(ctx, PAD, PAD, fw, fh, r, spec.face);
    if (spec.outline !== undefined) roundShape(ctx, PAD, PAD, fw, fh, r, null, spec.outline, spec.lw ?? SHAPE.outline);
    if (spec.stitch !== undefined) {
      const inset = spec.stitchInset ?? SHAPE.stitch.inset;
      // The dashes start half a gap into each straight run, so tiled middles line up with the corners.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, tw, th);
      ctx.clip();
      const sx = PAD + inset;
      const syy = PAD + inset;
      const ri = Math.max(2, r - inset);
      ctx.setLineDash([SHAPE.stitch.dash, SHAPE.stitch.gap]);
      ctx.lineCap = 'round';
      ctx.lineWidth = SHAPE.stitch.w;
      ctx.strokeStyle = css(spec.stitch);
      // Straight runs: one dash centred in the tiled middle of each side.
      const cx0 = corner;
      const cy0 = corner;
      const seg = (ax: number, ay: number, bx: number, by: number) => {
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      };
      const d0 = (mid - SHAPE.stitch.dash) / 2;
      seg(cx0 + d0, syy, cx0 + d0 + SHAPE.stitch.dash, syy);
      seg(cx0 + d0, PAD + fh - inset, cx0 + d0 + SHAPE.stitch.dash, PAD + fh - inset);
      seg(sx, cy0 + d0, sx, cy0 + d0 + SHAPE.stitch.dash);
      seg(PAD + fw - inset, cy0 + d0, PAD + fw - inset, cy0 + d0 + SHAPE.stitch.dash);
      // Corners: a short dash on the middle of each arc.
      const arc = (ax: number, ay: number, from: number) => {
        ctx.beginPath();
        ctx.arc(ax, ay, ri, from + 0.35, from + Math.PI / 2 - 0.35);
        ctx.stroke();
      };
      arc(sx + ri, syy + ri, Math.PI);
      arc(PAD + fw - inset - ri, syy + ri, -Math.PI / 2);
      arc(PAD + fw - inset - ri, PAD + fh - inset - ri, 0);
      arc(sx + ri, PAD + fh - inset - ri, Math.PI / 2);
      ctx.restore();
    }
  });
  const tiled = spec.stitch !== undefined;
  const ns = scene.add.nineslice(x, y, key, undefined, w + PAD * 2, h + PAD * 2 + sy, corner, corner, corner, corner + sy, tiled, tiled) as Plate;
  ns.fit = (fw: number, fh: number) => {
    const ow = Math.max(corner * 2, fw + PAD * 2);
    const oh = Math.max(corner * 2 + sy, fh + PAD * 2 + sy);
    ns.setSize(ow, oh);
    ns.setOrigin(0.5, (PAD + fh / 2) / oh);
    return ns;
  };
  return ns.fit(w, h);
}

/** Plates the kit uses, by role. */
/**
 * The stitch is the kit's one sewn edge, and one per screen: only the outermost large surface (a
 * frame, the menu panel) carries it. Anything small or tight, and anything inside a stitched
 * surface, is a flat fill with at most a shadow.
 */
export const PLATES = {
  /** Anything that sits straight over the 3D world: HUD plates, bubbles, tip cards. */
  world: { face: PAL.paper, r: SHAPE.md, shadow: SHAPE.worldShadowAlpha },
  /** A card inside a frame or the menu panel: a filled well, since its container has the stitch. */
  card: { face: PAL.well, r: SHAPE.md },
  /** An inset well inside a frame. */
  well: { face: PAL.well, r: SHAPE.md },
  /** An inset inside a filled card or well: paper again, one step lighter than what holds it. */
  inset: { face: PAL.paper, r: SHAPE.md },
  /** Modals, screens and the menu panel: a paper card with the stall's coral stitch round it. */
  frame: { face: PAL.paper, r: SHAPE.lg, shadow: SHAPE.worldShadowAlpha, stitch: PAL.stitch, stitchInset: 14 },
} satisfies Record<string, PlateSpec>;

/** Mix a colour toward white (t > 0) or black (t < 0). */
export function tintTo(c: number, t: number): number {
  const ch = (s: number) => {
    const v = (c >> s) & 255;
    const to = t > 0 ? 255 : 0;
    return Math.round(v + (to - v) * Math.abs(t));
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
