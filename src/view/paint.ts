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
  /** Outline colour; none when left out. */
  outline?: number;
  /** Outline width, default the kit's 3 px. */
  lw?: number;
  r: number;
  /** The kit's one flat shadow under the plate. */
  shadow?: boolean;
  /** A coloured band inside the outline (frames). */
  band?: { color: number; width: number };
  /** A keyline ring inset this far inside the face (frames). */
  inner?: number;
}

/** Room round a plate's shape for its outline. */
const PAD = 2;

export type Plate = Phaser.GameObjects.NineSlice & {
  /** Resize to a face of w×h, keeping the face centred on the plate's position. */
  fit: (w: number, h: number) => Plate;
};

function plateKey(s: PlateSpec) {
  return `plate:${s.face}:${s.outline ?? '-'}:${s.lw ?? SHAPE.outline}:${s.r}:${s.shadow ? 1 : 0}:${s.band ? `${s.band.color}/${s.band.width}` : '-'}:${s.inner ?? '-'}`;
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
export function flatShadow(ctx: Ctx, path: () => void) {
  ctx.save();
  ctx.translate(0, SHAPE.shadowY);
  path();
  ctx.fillStyle = css(PAL.night);
  ctx.globalAlpha = SHAPE.shadowAlpha;
  ctx.fill();
  ctx.restore();
}

/**
 * A rounded plate that stretches to any size (a nine-slice of one small baked texture): cards,
 * frames, chips, bubbles and meters are all plates.
 */
export function plate(scene: Phaser.Scene, x: number, y: number, w: number, h: number, spec: PlateSpec): Plate {
  const r = spec.r;
  const corner = r + PAD;
  const sy = spec.shadow ? SHAPE.shadowY : 0;
  const tw = corner * 2 + 4;
  const th = corner * 2 + 4 + sy;
  const key = bake(scene, plateKey(spec), tw, th, (ctx) => {
    const fw = tw - PAD * 2;
    const fh = th - PAD * 2 - sy;
    if (spec.shadow) flatShadow(ctx, () => rr(ctx, PAD, PAD, fw, fh, r));
    if (spec.band) {
      roundShape(ctx, PAD, PAD, fw, fh, r, spec.band.color);
      const b = spec.band.width;
      roundShape(ctx, PAD + b, PAD + b, fw - b * 2, fh - b * 2, Math.max(2, r - b), spec.face);
    } else {
      roundShape(ctx, PAD, PAD, fw, fh, r, spec.face);
    }
    if (spec.outline !== undefined) roundShape(ctx, PAD, PAD, fw, fh, r, null, spec.outline, spec.lw ?? SHAPE.outline);
    if (spec.inner !== undefined) {
      const inset = (spec.band?.width ?? 0) + spec.inner;
      roundShape(ctx, PAD + inset, PAD + inset, fw - inset * 2, fh - inset * 2, Math.max(4, r - inset), null, PAL.keyline, SHAPE.keyline);
    }
  });
  const ns = scene.add.nineslice(x, y, key, undefined, w + PAD * 2, h + PAD * 2 + sy, corner, corner, corner, corner + sy) as Plate;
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
export const PLATES = {
  /** Anything that sits straight over the 3D world: HUD plates, bubbles, tip cards. */
  world: { face: PAL.paper, outline: PAL.ink, r: SHAPE.md, shadow: true },
  /** A card inside a frame. */
  card: { face: PAL.paper, outline: PAL.keyline, lw: SHAPE.keyline, r: SHAPE.md },
  /** An inset well inside a card or frame. */
  well: { face: PAL.well, r: SHAPE.md },
  /** Modals and screens: a plum band round a paper face, with a keyline ring inside. */
  frame: { face: PAL.paper, outline: PAL.ink, r: SHAPE.lg, shadow: true, band: { color: PAL.plum, width: 12 }, inner: 8 },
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
