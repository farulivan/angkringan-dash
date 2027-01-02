import Phaser from 'phaser';
import { PAL, SHAPE, css } from './theme';

/**
 * Procedural textures drawn with Canvas 2D at boot: soft particles and small UI shapes (hearts,
 * coins, speech bubbles). Icons are SVG art under public/assets/art (see assets.ts), and the
 * world itself is 3D (see src/view3d). The drawing helpers are shared with the 3D kit's textures.
 */

export type Ctx = CanvasRenderingContext2D;

/** The request bubble is baked this many times its drawn size, and shown scaled down by as much. */
export const BUBBLE_RES = 2;

/** A photo on paper: its size, the picture in it, `y` from its middle, and how many times its drawn size it's baked. */
export const PRINT = { w: 92, h: 104, view: { w: 76, h: 72, y: -8 }, res: 3 };

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, w, h);
  draw(ctx);
  tex.refresh();
}

export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function radial(ctx: Ctx, cx: number, cy: number, r: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function vgrad(ctx: Ctx, y0: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Seeded so a procedural texture comes out the same every boot. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

function heartPath(ctx: Ctx, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.36);
  ctx.bezierCurveTo(cx - s * 0.08, cy + s * 0.28, cx - s * 0.52, cy + s * 0.04, cx - s * 0.5, cy - s * 0.18);
  ctx.bezierCurveTo(cx - s * 0.48, cy - s * 0.44, cx - s * 0.18, cy - s * 0.5, cx, cy - s * 0.26);
  ctx.bezierCurveTo(cx + s * 0.18, cy - s * 0.5, cx + s * 0.48, cy - s * 0.44, cx + s * 0.5, cy - s * 0.18);
  ctx.bezierCurveTo(cx + s * 0.52, cy + s * 0.04, cx + s * 0.08, cy + s * 0.28, cx, cy + s * 0.36);
  ctx.closePath();
}

export function buildTextures(scene: Phaser.Scene) {
  // --- Soft shapes -------------------------------------------------------------
  make(scene, 'glow', 256, 256, (ctx) => {
    ctx.fillStyle = radial(ctx, 128, 128, 128, [
      [0, 'rgba(255,255,255,1)'],
      [0.3, 'rgba(255,255,255,0.5)'],
      [0.65, 'rgba(255,255,255,0.12)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    ctx.fillRect(0, 0, 256, 256);
  });

  make(scene, 'spark', 24, 24, (ctx) => {
    ctx.fillStyle = radial(ctx, 12, 12, 12, [
      [0, 'rgba(255,255,255,1)'],
      [0.4, 'rgba(255,255,255,0.6)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    ctx.fillRect(0, 0, 24, 24);
  });

  // A four-pointed glint, for light catching brass.
  make(scene, 'glint', 48, 48, (ctx) => {
    ctx.fillStyle = '#ffffff';
    for (const [w, h] of [[3.2, 23], [23, 3.2]]) {
      ctx.beginPath();
      ctx.moveTo(24, 24 - h);
      ctx.quadraticCurveTo(24 + w * 0.3, 24 - w * 0.3, 24 + w, 24);
      ctx.quadraticCurveTo(24 + w * 0.3, 24 + w * 0.3, 24, 24 + h);
      ctx.quadraticCurveTo(24 - w * 0.3, 24 + w * 0.3, 24 - w, 24);
      ctx.quadraticCurveTo(24 - w * 0.3, 24 - w * 0.3, 24, 24 - h);
      ctx.fill();
    }
    ctx.fillStyle = radial(ctx, 24, 24, 9, [
      [0, 'rgba(255,255,255,1)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    ctx.fillRect(0, 0, 48, 48);
  });

  make(scene, 'puff', 64, 64, (ctx) => {
    ctx.fillStyle = radial(ctx, 32, 32, 32, [
      [0, 'rgba(255,255,255,0.85)'],
      [0.6, 'rgba(255,255,255,0.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    ctx.fillRect(0, 0, 64, 64);
  });

  // A curl of steam, the way a cartoon draws it: a white wisp with a faint lilac edge, so it still
  // reads over a pale table top where a soft puff would vanish. Fades out at both ends.
  make(scene, 'curl', 28, 60, (ctx) => {
    const wisp = () => {
      ctx.beginPath();
      ctx.moveTo(15, 56);
      ctx.bezierCurveTo(5, 45, 23, 33, 14, 22);
      ctx.bezierCurveTo(8, 14, 17, 8, 14, 3);
    };
    ctx.lineCap = 'round';
    ctx.strokeStyle = vgrad(ctx, 0, 60, [[0, 'rgba(150,130,200,0)'], [0.35, 'rgba(150,130,200,0.5)'], [1, 'rgba(150,130,200,0.15)']]);
    ctx.lineWidth = 9;
    wisp();
    ctx.stroke();
    ctx.strokeStyle = vgrad(ctx, 0, 60, [[0, 'rgba(255,255,255,0)'], [0.35, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0.35)']]);
    ctx.lineWidth = 5;
    wisp();
    ctx.stroke();
  });

  make(scene, 'dot', 16, 16, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(8, 8, 7, 0, Math.PI * 2);
    ctx.fill();
  });

  make(scene, 'confetti', 14, 8, (ctx) => {
    ctx.fillStyle = '#fff';
    rr(ctx, 0, 0, 14, 8, 2);
    ctx.fill();
  });

  make(scene, 'raindrop', 6, 34, (ctx) => {
    ctx.fillStyle = vgrad(ctx, 0, 34, [[0, 'rgba(190,220,255,0)'], [1, 'rgba(210,235,255,0.75)']]);
    rr(ctx, 1, 0, 4, 34, 2);
    ctx.fill();
  });

  // --- Small icons: flat fills with an ink outline, like the SVG icon art -------
  const ink = css(PAL.ink);
  make(scene, 'heart', 40, 36, (ctx) => {
    heartPath(ctx, 20, 18, 32);
    ctx.fillStyle = css(PAL.coral);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.fillStyle = css(PAL.paper);
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.ellipse(13, 12, 3.5, 2.5, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  // A music note, white so a tint colours it, in one ink outline: the stroke goes down first and
  // the fill over it, so the head, stem and flag join without lines between them.
  make(scene, 'note', 34, 44, (ctx) => {
    const shape = () => {
      ctx.beginPath();
      ctx.ellipse(12, 34, 8.5, 6.2, -0.45, 0, Math.PI * 2);
      ctx.rect(17.6, 7, 3.6, 27);
      ctx.moveTo(19, 6);
      ctx.bezierCurveTo(24, 9, 31, 12, 28.5, 24);
      ctx.bezierCurveTo(27.5, 18, 24, 15.5, 19, 14);
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = ink;
    shape();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    shape();
    ctx.fill();
  });

  make(scene, 'heartEmpty', 40, 36, (ctx) => {
    heartPath(ctx, 20, 18, 32);
    ctx.fillStyle = css(PAL.keyline);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink;
    ctx.stroke();
  });

  make(scene, 'coin', 52, 52, (ctx) => {
    ctx.beginPath();
    ctx.arc(26, 26, 22.5, 0, Math.PI * 2);
    ctx.fillStyle = css(PAL.honey);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(26, 26, 15, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = css(PAL.honeyDeep);
    ctx.stroke();
    // Square hole, like old market coins.
    rr(ctx, 20, 20, 12, 12, 2.5);
    ctx.fillStyle = css(PAL.honeyDeep);
    ctx.fill();
  });

  // The request bubble beside a seated group: one outline, the body and its tail together, the tail
  // swept out of the lower-left corner with a rounded tip. Baked at BUBBLE_RES so it stays smooth
  // when the marks are drawn large on a phone.
  {
    const R = BUBBLE_RES;
    const [x0, y0, x1, y1, r] = [18, 3, 106, 73, 24];
    const path = (ctx: Ctx) => {
      ctx.beginPath();
      ctx.moveTo(x0 + r, y0);
      ctx.lineTo(x1 - r, y0);
      ctx.arcTo(x1, y0, x1, y0 + r, r);
      ctx.lineTo(x1, y1 - r);
      ctx.arcTo(x1, y1, x1 - r, y1, r);
      ctx.lineTo(52, y1);
      ctx.quadraticCurveTo(28, y1 + 1, 9, 79);
      ctx.quadraticCurveTo(5, 80, 7, 76);
      ctx.quadraticCurveTo(x0 + 1, 64, x0, 46);
      ctx.lineTo(x0, y0 + r);
      ctx.arcTo(x0, y0, x0 + r, y0, r);
      ctx.closePath();
    };
    make(scene, 'bubbleL', 112 * R, 92 * R, (ctx) => {
      ctx.scale(R, R);
      ctx.lineJoin = 'round';
      ctx.save();
      ctx.translate(0, 5);
      path(ctx);
      ctx.fillStyle = css(PAL.night);
      ctx.globalAlpha = SHAPE.worldShadowAlpha;
      ctx.fill();
      ctx.restore();
      // One flat paper shape; no outline, like the rest of the kit.
      path(ctx);
      ctx.fillStyle = css(PAL.paper);
      ctx.fill();
    });
  }

  {
    // A photo of guests at the forest's photo spot: the view behind them, and the paper that goes
    // over their faces with a window cut in it.
    const { w, h, view, res } = PRINT;
    const [pw, ph] = [w + 12, h + 16];
    const middle = (ctx: Ctx) => {
      ctx.scale(res, res);
      ctx.translate(pw / 2, ph / 2);
    };
    make(scene, 'printView', pw * res, ph * res, (ctx) => {
      middle(ctx);
      // The paper's shadow goes down first, so it darkens neither the picture nor the faces.
      ctx.globalAlpha = SHAPE.worldShadowAlpha;
      ctx.fillStyle = css(PAL.night);
      rr(ctx, -w / 2, -h / 2 + 5, w, h, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
      const [x, y] = [-view.w / 2, view.y - view.h / 2];
      ctx.fillStyle = vgrad(ctx, y, y + view.h, [[0, '#8d86cc'], [0.6, '#c3a3cf'], [1, '#e6b3bf']]);
      ctx.fillRect(x - 1, y - 1, view.w + 2, view.h + 2);
      const rand = seeded(29);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(255,236,190,${0.45 + rand() * 0.5})`;
        ctx.beginPath();
        ctx.arc(x + rand() * view.w, y + view.h * (0.1 + rand() * 0.75), 0.5 + rand() * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#f7a9bd';
      ctx.lineWidth = 5;
      heartPath(ctx, 0, view.y + 3, 66);
      ctx.stroke();
      ctx.strokeStyle = '#ffe1e6';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([0.1, 6]);
      ctx.lineCap = 'round';
      ctx.stroke();
    });
    make(scene, 'print', pw * res, ph * res, (ctx) => {
      middle(ctx);
      ctx.fillStyle = css(PAL.paper);
      rr(ctx, -w / 2, -h / 2, w, h, 7);
      ctx.fill();
      ctx.clearRect(-view.w / 2, view.y - view.h / 2, view.w, view.h);
      // A heart under the picture, as on the perk's icon.
      heartPath(ctx, 0, h / 2 - 10, 13);
      ctx.fillStyle = '#ff8fb4';
      ctx.fill();
    });
  }

  make(scene, 'menuIcon', 50, 58, (ctx) => {
    rr(ctx, 4.5, 4.5, 41, 49, 7);
    ctx.fillStyle = css(PAL.coral);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.stroke();
    rr(ctx, 10, 12, 30, 36, 4);
    ctx.fillStyle = css(PAL.paper);
    ctx.fill();
    ctx.fillStyle = css(PAL.inkFaint);
    for (let i = 0; i < 4; i++) {
      rr(ctx, 14, 18 + i * 7.5, i % 2 ? 16 : 22, 3, 1.5);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(25, 8, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = css(PAL.honey);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ink;
    ctx.stroke();
  });
}
