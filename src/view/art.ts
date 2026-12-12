import Phaser from 'phaser';
import { PAL, css } from './theme';

/**
 * Procedural textures drawn with Canvas 2D at boot: soft particles and small UI shapes (hearts,
 * coins, speech bubbles). Icons are SVG art under public/assets/art (see assets.ts), and the
 * world itself is 3D (see src/view3d). The drawing helpers are shared with the 3D kit's textures.
 */

export type Ctx = CanvasRenderingContext2D;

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

  make(scene, 'puff', 64, 64, (ctx) => {
    ctx.fillStyle = radial(ctx, 32, 32, 32, [
      [0, 'rgba(255,255,255,0.85)'],
      [0.6, 'rgba(255,255,255,0.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    ctx.fillRect(0, 0, 64, 64);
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

  // --- Small UI shapes: flat fills with the kit's ink outline, no gloss ---------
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

  // Request bubble above a head (tail at the bottom) and beside a seated group (tail on the left).
  const bubble = (key: string, w: number, h: number, body: [number, number, number, number], tail: [number, number][]) =>
    make(scene, key, w, h, (ctx) => {
      const [bx, by, bw, bh] = body;
      const path = () => {
        rr(ctx, bx, by, bw, bh, 24);
        ctx.moveTo(tail[0][0], tail[0][1]);
        for (const [x, y] of tail.slice(1)) ctx.lineTo(x, y);
        ctx.closePath();
      };
      ctx.save();
      ctx.translate(0, 5);
      ctx.beginPath();
      path();
      ctx.fillStyle = css(PAL.night);
      ctx.globalAlpha = 0.22;
      ctx.fill();
      ctx.restore();
      // Tail first, then the body over its base, then one outline round both.
      ctx.beginPath();
      ctx.moveTo(tail[0][0], tail[0][1]);
      for (const [x, y] of tail.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = css(PAL.paper);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = ink;
      ctx.stroke();
      rr(ctx, bx, by, bw, bh, 24);
      ctx.fillStyle = css(PAL.paper);
      ctx.fill();
      ctx.stroke();
      // Cover the outline where the tail meets the body.
      ctx.beginPath();
      ctx.moveTo(tail[0][0], tail[0][1]);
      for (const [x, y] of tail.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      rr(ctx, bx + 1.5, by + 1.5, bw - 3, bh - 3, 22.5);
      ctx.fillStyle = css(PAL.paper);
      ctx.fill();
      ctx.restore();
    });
  bubble('bubble', 108, 98, [5, 3, 98, 72], [
    [40, 72],
    [52, 92],
    [64, 72],
  ]);
  bubble('bubbleL', 112, 92, [18, 3, 88, 70], [
    [30, 46],
    [4, 76],
    [48, 62],
  ]);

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
