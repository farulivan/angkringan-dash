import Phaser from 'phaser';
import { PAL, SHAPE, TXT, css, title } from './theme';
import { bake, flatShadow, roundShape, tintTo, type Ctx } from './paint';
import { bindLang, resolve, type Text } from './i18n';

/**
 * The kit's decorations. Every piece is something from the stall itself, so the UI reads as the
 * same place: the cart's cloth banner (ribbon), its striped tarp (awning), the bulb strings over
 * the deck (garland) and the banana leaves (sprigs). Only frames carry them, at most two per frame.
 */

/** The cart banner's woven pinstripes, a thin paper line along both long edges. */
function lurik(ctx: Ctx, x: number, w: number, top: number, bottom: number) {
  ctx.fillStyle = css(PAL.paper);
  ctx.globalAlpha = 0.45;
  ctx.fillRect(x, top + 5, w, 2);
  ctx.fillRect(x, bottom - 7, w, 2);
  ctx.globalAlpha = 1;
}

export type Ribbon = Phaser.GameObjects.Container & { ribbonW: number; ribbonH: number };

/**
 * A cloth banner carrying a title, like the one tied under the cart's beam: a coral band whose
 * ends fold back behind it into notched tails, leaning a little. The title is paper on the
 * deep coral, so it reads like the stall's own painted banner.
 */
export function ribbon(scene: Phaser.Scene, x: number, y: number, text: Text, opts: { size?: number; minW?: number; tilt?: number } = {}): Ribbon {
  const size = opts.size ?? 44;
  const h = Math.round(size * 1.5);
  const c = scene.add.container(x, y) as Ribbon;
  const pad = 2;
  const sy = SHAPE.shadowY;
  const r = 6;
  const corner = r + pad;
  const band = PAL.coralDeep;
  const back = tintTo(PAL.coralDeep, -0.18);
  const fold = tintTo(PAL.coralDeep, -0.4);
  // The body stretches sideways; its height is baked.
  const bodyKey = bake(scene, `ribbon:body:${h}`, corner * 2 + 4, h + pad * 2 + sy, (ctx) => {
    const w = corner * 2 + 4 - pad * 2;
    flatShadow(ctx, () => {
      ctx.beginPath();
      ctx.rect(pad, pad, w, h);
    });
    roundShape(ctx, pad, pad, w, h, r, band);
    lurik(ctx, pad, w, pad, pad + h);
  });
  // A tail sits lower than the band and tucks behind it; a dark fold shows where the cloth turns.
  const drop = Math.round(h * 0.26);
  const tw = Math.round(h * 0.9);
  const tailKey = bake(scene, `ribbon:tail:${h}`, tw + 4, h + drop + 4, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(2, drop + 2);
    ctx.lineTo(tw + 2, drop + 2);
    ctx.lineTo(tw + 2, drop + h + 2);
    ctx.lineTo(2, drop + h + 2);
    ctx.lineTo(2 + tw * 0.34, drop + h / 2 + 2);
    ctx.closePath();
    ctx.fillStyle = css(back);
    ctx.fill();
    // The fold: a small triangle from the band's bottom corner down to the tail.
    ctx.beginPath();
    ctx.moveTo(tw + 2, drop + 2);
    ctx.lineTo(tw + 2, drop + h + 2);
    ctx.lineTo(tw + 2 - Math.round(h * 0.28), drop + h + 2);
    ctx.closePath();
    ctx.fillStyle = css(fold);
    ctx.fill();
  });
  const tailY = drop / 2 + 4;
  const left = scene.add.image(0, tailY, tailKey);
  const right = scene.add.image(0, tailY, tailKey).setFlipX(true);
  const body = scene.add.nineslice(0, 0, bodyKey, undefined, 100, h + pad * 2 + sy, corner, corner, 0, 0);
  body.setOrigin(0.5, (pad + h / 2) / (h + pad * 2 + sy));
  const t = title(scene, 0, -1, resolve(text), size, { color: TXT.paper });
  c.add([left, right, body, t]);
  const layout = () => {
    const w = Math.max(opts.minW ?? 0, t.width + size * 1.4);
    body.setSize(w + pad * 2, h + pad * 2 + sy);
    left.x = -w / 2 - tw / 2 + Math.round(h * 0.28);
    right.x = w / 2 + tw / 2 - Math.round(h * 0.28);
    c.ribbonW = w + (tw - Math.round(h * 0.28)) * 2;
    c.ribbonH = h;
  };
  layout();
  c.setAngle(opts.tilt ?? SHAPE.tilt.ribbon);
  if (typeof text === 'function') {
    bindLang(c, () => {
      t.setText(text());
      layout();
    });
  }
  return c;
}

/**
 * The cart tarp's striped valance, scalloped along the bottom. `y` is its top edge.
 * Returns the image; its height is the band plus the scallops.
 */
export function awning(scene: Phaser.Scene, x: number, y: number, w: number): Phaser.GameObjects.Image {
  const count = Math.max(4, Math.round(w / 46));
  const sw = w / count;
  const band = 22;
  const drop = sw / 2;
  const pad = 3;
  const tw = Math.ceil(w + pad * 2);
  const th = Math.ceil(band + drop + pad * 2 + SHAPE.shadowY);
  const key = bake(scene, `awning:${Math.round(w)}`, tw, th, (ctx) => {
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pad, pad);
      ctx.lineTo(pad + w, pad);
      ctx.lineTo(pad + w, pad + band);
      for (let i = count - 1; i >= 0; i--) {
        const cx = pad + sw * (i + 0.5);
        ctx.arc(cx, pad + band, sw / 2, 0, Math.PI, false);
      }
      ctx.closePath();
    };
    flatShadow(ctx, path, SHAPE.worldShadowAlpha);
    path();
    ctx.fillStyle = css(PAL.paper);
    ctx.fill();
    ctx.save();
    path();
    ctx.clip();
    ctx.fillStyle = css(PAL.coral);
    for (let i = 0; i < count; i += 2) ctx.fillRect(pad + sw * i, 0, sw, th);
    ctx.restore();
  });
  return scene.add.image(x, y, key).setOrigin(0.5, pad / th);
}

/**
 * A string of warm bulbs sagging between two points, like the ones strung over the deck. A few
 * bulbs glow brighter now and then.
 */
export function garland(scene: Phaser.Scene, x: number, y: number, w: number, sag = 24): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const pad = 14;
  const tw = Math.ceil(w + pad * 2);
  const th = Math.ceil(sag + pad * 2 + 24);
  const at = (t: number) => {
    // A quadratic curve from end to end through a low middle.
    const px = pad + w * t;
    const py = pad + 4 * sag * t * (1 - t);
    return { x: px, y: py };
  };
  const n = Math.max(3, Math.round(w / 64));
  const bulbs: { x: number; y: number }[] = [];
  for (let i = 0; i <= n; i++) bulbs.push(at((i + 0.5) / (n + 1)));
  const key = bake(scene, `garland:${Math.round(w)}:${sag}`, tw, th, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(pad, pad);
    ctx.quadraticCurveTo(pad + w / 2, pad + sag * 2, pad + w, pad);
    ctx.strokeStyle = css(PAL.plum);
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const b of bulbs) {
      ctx.fillStyle = css(PAL.plum);
      ctx.fillRect(b.x - 4, b.y, 8, 6);
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 13, 7, 8.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = css(PAL.bulb);
      ctx.fill();
    }
  });
  const litKey = bake(scene, 'garland:lit', 18, 20, (ctx) => {
    ctx.beginPath();
    ctx.ellipse(9, 10, 6, 7.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = css(PAL.honey);
    ctx.fill();
  });
  c.add(scene.add.image(-tw / 2, -pad, key).setOrigin(0, 0));
  bulbs.forEach((b, i) => {
    if (i % 2) return;
    const lit = scene.add.image(b.x - tw / 2, b.y - pad + 13, litKey).setAlpha(0);
    c.add(lit);
    scene.tweens.add({ targets: lit, alpha: 0.9, duration: 900 + (i % 3) * 300, delay: i * 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  });
  return c;
}

/** A banana leaf, base at the left. */
function leafKey(scene: Phaser.Scene) {
  const w = 96;
  const h = 40;
  return bake(scene, 'deco:leaf', w, h, (ctx) => {
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(4, h / 2);
      ctx.bezierCurveTo(24, 2, 70, 2, w - 4, h / 2 - 3);
      ctx.bezierCurveTo(70, h - 4, 26, h - 2, 4, h / 2);
      ctx.closePath();
    };
    path();
    ctx.fillStyle = css(PAL.leaf);
    ctx.fill();
    ctx.strokeStyle = css(PAL.leafDeep);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, h / 2);
    ctx.quadraticCurveTo(w / 2, h / 2 - 3, w - 10, h / 2 - 3);
    ctx.stroke();
    for (let i = 1; i <= 4; i++) {
      const vx = 14 + i * 16;
      ctx.beginPath();
      ctx.moveTo(vx, h / 2 - 1);
      ctx.lineTo(vx + 10, h / 2 - 11 + i);
      ctx.moveTo(vx, h / 2 - 1);
      ctx.lineTo(vx + 10, h / 2 + 9 - i);
      ctx.stroke();
    }
  });
}

/**
 * Two banana leaves fanning out from a point, for celebrations: they flank a ribbon's ends.
 * `side` -1 fans to the left, 1 to the right.
 */
export function sprigs(scene: Phaser.Scene, x: number, y: number, side: -1 | 1, scale = 1): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const key = leafKey(scene);
  const a = scene.add.image(0, 0, key).setOrigin(0.04, 0.5).setScale(scale).setAngle(-22);
  const b = scene.add.image(0, 4, key).setOrigin(0.04, 0.5).setScale(scale * 0.78).setAngle(16);
  c.add([b, a]);
  if (side < 0) c.setScale(-1, 1);
  return c;
}
