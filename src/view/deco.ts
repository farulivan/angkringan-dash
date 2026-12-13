import Phaser from 'phaser';
import { FONT_DISPLAY, PAL, SHAPE, TXT, css, label, title } from './theme';
import { bake, flatShadow, roundShape, tintTo, type Ctx } from './paint';
import { bindLang, resolve, type Text } from './i18n';
import { rr } from './art';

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

// ---------------------------------------------------------------------------
// The logo and the stall's sign
// ---------------------------------------------------------------------------

/** One line of the logo's lettering: its words, its size, and its face's three flat tones. */
export interface LetterLine {
  text: string;
  size: number;
  /** How far the line's centre sits right of the lettering's centre. */
  dx?: number;
  /** The face, its lit top edge, and the shade along its bottom. */
  face: number;
  light: number;
  shade: number;
}

/** Where a line of lettering landed: `x` its centre, `top` and `base` its cap top and baseline, `bottom` under its extrusion. */
export interface LineBox {
  x: number;
  w: number;
  top: number;
  base: number;
  bottom: number;
}

export type Lettering = Phaser.GameObjects.Image & { lines: LineBox[] };

/** The lettering is drawn at twice its size, so it stays sharp when a large screen scales it up. */
const LETTER_RES = 2;
/** Each letter's lean in degrees and its lift as a share of its size: a hand-painted wobble. */
const LEAN = [-3, 2.5, -1.5, 3, -2.5, 1.5, -3.5, 2, -1, 3.5];
const LIFT = [0, -0.035, 0.02, -0.02, 0.035, -0.01, 0.025, -0.03, 0.01, -0.02];

/**
 * Sticker lettering for the game's name, drawn straight over the 3D stall: chunky letters that
 * each lean a little their own way, in one thick ink edge that runs on into a solid block below
 * them, over the world's flat shadow. The face is flat in three tones: a lit top edge, the face
 * and a shade along the bottom. Each line tucks up under the one above, whose descenders stay in
 * front.
 *
 * Its own space has `x` from the centre and `y` from the first line's cap top; `lines` says where
 * each line landed in it.
 */
export function lettering(scene: Phaser.Scene, x: number, y: number, lines: LetterLine[]): Lettering {
  const font = (size: number) => `700 ${size}px ${FONT_DISPLAY}`;
  const m = document.createElement('canvas').getContext('2d') as Ctx;
  type Glyph = { ch: string; x: number; w: number; a: number; dy: number };
  const laid: { line: LetterLine; glyphs: Glyph[]; box: LineBox; edge: number; depth: number }[] = [];
  let base = 0;
  let prevDesc = 0;
  let k = 0;
  lines.forEach((line, i) => {
    m.font = font(line.size);
    const full = m.measureText(line.text);
    const asc = full.actualBoundingBoxAscent;
    const desc = full.actualBoundingBoxDescent;
    const w = full.width;
    const dx = line.dx ?? 0;
    const edge = line.size * 0.09;
    const depth = line.size * 0.08;
    // A line tucks up under the one before: its caps start just under that line's descenders, so
    // the two edges run together and the descenders, drawn in front, only touch its letters' tops.
    base = i === 0 ? asc : base + prevDesc + asc + edge - 2;
    const glyphs = [...line.text].map((ch, j) => {
      const g = {
        ch,
        x: dx - w / 2 + m.measureText(line.text.slice(0, j)).width,
        w: m.measureText(ch).width,
        a: (LEAN[k % LEAN.length] * Math.PI) / 180,
        dy: LIFT[k % LIFT.length] * line.size,
      };
      if (ch !== ' ') k++;
      return g;
    });
    laid.push({ line, glyphs, edge, depth, box: { x: dx, w, top: base - asc, base, bottom: base + desc + depth + edge } });
    prevDesc = desc;
  });
  const pad = Math.max(...laid.map((l) => l.edge + l.line.size * 0.1));
  const drop = (l: (typeof laid)[number]) => l.depth + l.line.size * 0.07;
  const minX = Math.min(...laid.map((l) => l.box.x - l.box.w / 2)) - pad;
  const maxX = Math.max(...laid.map((l) => l.box.x + l.box.w / 2)) + pad;
  const top = -pad;
  const bottom = Math.max(...laid.map((l) => l.box.bottom + drop(l))) + pad;
  const tw = Math.ceil((maxX - minX) * LETTER_RES);
  const th = Math.ceil((bottom - top) * LETTER_RES);
  const key = `letters:${lines.map((l) => `${l.text}/${l.size}/${l.dx ?? 0}/${l.face}`).join('|')}`;
  bake(scene, key, tw, th, (ctx) => {
    // Every layer is drawn in the lettering's own space at LETTER_RES.
    const toSpace = (c: Ctx) => {
      c.setTransform(LETTER_RES, 0, 0, LETTER_RES, -minX * LETTER_RES, -top * LETTER_RES);
      c.lineJoin = 'round';
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
    };
    const layer = () => {
      const cv = document.createElement('canvas');
      cv.width = tw;
      cv.height = th;
      const c = cv.getContext('2d') as Ctx;
      toSpace(c);
      return c;
    };
    const stamp = (into: Ctx, c: Ctx) => {
      into.save();
      into.setTransform(1, 0, 0, 1, 0, 0);
      into.drawImage(c.canvas, 0, 0);
      into.restore();
    };
    // Each letter turns about a point a third of the way up from its baseline.
    const paint = (c: Ctx, l: (typeof laid)[number], dx: number, dy: number, lw = 0) => {
      c.font = font(l.line.size);
      const pivot = l.line.size * 0.35;
      for (const g of l.glyphs) {
        if (g.ch === ' ') continue;
        c.save();
        c.translate(g.x + g.w / 2 + dx, l.box.base - pivot + g.dy + dy);
        c.rotate(g.a);
        if (lw > 0) {
          c.lineWidth = lw;
          c.strokeText(g.ch, -g.w / 2, pivot);
        }
        c.fillText(g.ch, -g.w / 2, pivot);
        c.restore();
      }
    };
    toSpace(ctx);
    // The world's flat shadow, from one opaque layer so overlapping letters don't darken it twice.
    const shadow = layer();
    shadow.fillStyle = shadow.strokeStyle = css(PAL.night);
    for (const l of laid) paint(shadow, l, 0, drop(l), l.edge * 2);
    ctx.globalAlpha = SHAPE.worldShadowAlpha;
    stamp(ctx, shadow);
    ctx.globalAlpha = 1;
    for (const l of [...laid].reverse()) {
      // The ink edge, run on down into a solid block.
      ctx.fillStyle = ctx.strokeStyle = css(PAL.ink);
      for (let d = l.depth; d > 0; d -= 0.5) paint(ctx, l, 0, d, l.edge * 2);
      paint(ctx, l, 0, 0, l.edge * 2);
      // The face: the shade, the face lifted off it, then the lit top edge.
      const face = layer();
      face.fillStyle = css(l.line.shade);
      paint(face, l, 0, 0);
      face.globalCompositeOperation = 'source-atop';
      face.fillStyle = css(l.line.face);
      paint(face, l, 0, -l.line.size * 0.07);
      const lit = layer();
      lit.fillStyle = css(l.line.light);
      paint(lit, l, 0, 0);
      lit.globalCompositeOperation = 'destination-out';
      paint(lit, l, 0, l.line.size * 0.05);
      stamp(face, lit);
      stamp(ctx, face);
    }
  });
  const img = scene.add.image(x, y, key) as Lettering;
  img.setScale(1 / LETTER_RES).setOrigin((-minX * LETTER_RES) / tw, (-top * LETTER_RES) / th);
  img.lines = laid.map((l) => l.box);
  return img;
}

/**
 * A texture's art as a sticker that matches the lettering: its silhouette grown by `edge` in ink,
 * run on down `depth` into a block, over the world's flat shadow. The art's own soft shadow is
 * left out of the silhouette. `h` is its height in game pixels.
 */
function stickerKey(scene: Phaser.Scene, src: string, h: number, edge: number, depth: number): { key: string; w: number; ox: number; oy: number } {
  const img = scene.textures.get(src).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = (img.width / img.height) * h;
  const pad = edge + 2;
  const drop = depth + h * 0.06;
  const tw = Math.ceil((w + pad * 2) * LETTER_RES);
  const th = Math.ceil((h + pad * 2 + drop) * LETTER_RES);
  const key = bake(scene, `sticker:${src}:${h}:${edge}`, tw, th, (ctx) => {
    const canvas = () => {
      const cv = document.createElement('canvas');
      cv.width = tw;
      cv.height = th;
      return cv.getContext('2d') as Ctx;
    };
    // The art's solid part, as a mask in one colour.
    const solid = (color: number) => {
      const m = canvas();
      m.drawImage(img, pad * LETTER_RES, pad * LETTER_RES, w * LETTER_RES, h * LETTER_RES);
      const data = m.getImageData(0, 0, tw, th);
      const c = color;
      for (let i = 0; i < data.data.length; i += 4) {
        const on = data.data[i + 3] >= 128;
        data.data[i] = (c >> 16) & 255;
        data.data[i + 1] = (c >> 8) & 255;
        data.data[i + 2] = c & 255;
        data.data[i + 3] = on ? 255 : 0;
      }
      m.putImageData(data, 0, 0);
      // Grown by the edge: the mask stamped round a circle.
      const grown = canvas();
      const r = edge * LETTER_RES;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) grown.drawImage(m.canvas, Math.cos(a) * r, Math.sin(a) * r);
      grown.drawImage(m.canvas, 0, 0);
      return grown.canvas;
    };
    const ink = solid(PAL.ink);
    ctx.globalAlpha = SHAPE.worldShadowAlpha;
    ctx.drawImage(solid(PAL.night), 0, drop * LETTER_RES);
    ctx.globalAlpha = 1;
    for (let d = depth; d > 0; d -= 0.5) ctx.drawImage(ink, 0, d * LETTER_RES);
    ctx.drawImage(ink, 0, 0);
    ctx.drawImage(img, pad * LETTER_RES, pad * LETTER_RES, w * LETTER_RES, h * LETTER_RES);
  });
  return { key, w, ox: (pad * LETTER_RES + (w * LETTER_RES) / 2) / tw, oy: (pad * LETTER_RES + (h * LETTER_RES) / 2) / th };
}

export type Logo = Phaser.GameObjects.Container & { logoW: number; logoH: number; hang: { x: number; y: number; w: number } };

/**
 * The game's name: "Angkringan" in paper over a larger honey "Dash", with the stall's kettle on
 * the boil beside the second, standing in front of the letters. Its origin is its top centre,
 * and it shrinks to fit `maxW`. `hang` is the last line's centre, baseline and width, for a sign
 * to hang from.
 */
export function logo(scene: Phaser.Scene, x: number, y: number, words: readonly string[], maxW: number): Logo {
  const c = scene.add.container(x, y) as Logo;
  // The kettle stands left of the last line, a sticker like the letters, and the two are centred
  // together.
  const kh = 104;
  const k = stickerKey(scene, 'logo', kh, 118 * 0.09, 118 * 0.08);
  const kettle = scene.add.image(0, 0, k.key).setScale(1 / LETTER_RES).setOrigin(k.ox, k.oy);
  const kw = k.w;
  const gap = 2;
  const shift = (kw + gap) / 2;
  const [first, ...rest] = words;
  const lines: LetterLine[] = [
    { text: first, size: 92, face: PAL.paper, light: PAL.paper, shade: PAL.keyline },
    ...rest.map((text) => ({ text, size: 118, dx: shift, face: PAL.honey, light: PAL.honeySoft, shade: tintTo(PAL.honey, -0.1) })),
  ];
  const letters = lettering(scene, 0, 0, lines);
  const last = letters.lines[letters.lines.length - 1];
  // On the last line's baseline, its spout reaching over the edge of the next letter.
  kettle.setPosition(last.x - last.w / 2 - gap - kw / 2 - 2, last.base - kh / 2 + 6);
  scene.tweens.add({ targets: kettle, y: '-=4', angle: { from: -2, to: 2 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const steam = scene.add.particles(kettle.x + kw * 0.42, kettle.y - kh * 0.4, 'puff', {
    x: { min: -4, max: 4 },
    speedY: { min: -36, max: -22 },
    speedX: { min: -6, max: 6 },
    lifespan: 1200,
    scale: { start: 0.18, end: 0.5 },
    alpha: { start: 0.45, end: 0 },
    frequency: 300,
  });
  // The kettle in front of the letters, its steam curling up between them.
  c.add([letters, steam, kettle]);
  const left = Math.min(...letters.lines.map((l) => l.x - l.w / 2), kettle.x - kw / 2);
  const right = Math.max(...letters.lines.map((l) => l.x + l.w / 2));
  // Shrink it all if a long name would run past maxW.
  const fit = Math.min(1, maxW / (2 * Math.max(-left, right)));
  c.setScale(fit);
  c.logoW = (right - left) * fit;
  c.logoH = last.bottom * fit;
  c.hang = { x: last.x * fit, y: last.base * fit, w: last.w * fit };
  return c;
}

export type Sign = Phaser.GameObjects.Container & { signW: number; signH: number };

/**
 * A wooden sign on two cords, like a stall's name board: the name painted in paper with a short
 * line in the bulbs' warm yellow under it. It hangs from its origin, the cords' top, and sways a
 * little. It takes no presses and looks nothing like the kit's pills, so nobody mistakes it for a
 * button.
 */
export function sign(scene: Phaser.Scene, x: number, y: number, name: Text, line: Text, opts: { cord?: number; tie?: number } = {}): Sign {
  const c = scene.add.container(x, y) as Sign;
  const cord = opts.cord ?? 44;
  const big = title(scene, 0, 0, resolve(name), 36, { color: TXT.paper });
  const small = label(scene, 0, 0, resolve(line), 20, { color: css(PAL.bulb), weight: '600' });
  const board = scene.add.image(0, 0, '__DEFAULT').setOrigin(0.5, 0);
  c.add([board, big, small]);
  const layout = () => {
    const w = Math.max(280, Math.round(Math.max(big.width, small.width) + 88));
    const h = Math.round(big.height + small.height + 30);
    const lip = 7;
    const sy = SHAPE.shadowY;
    const tw = w + 4;
    const th = cord + h + lip + sy + 4;
    const cx = w / 2 + 2;
    const tie = Math.min(w / 2 - 34, opts.tie ?? Infinity);
    const key = bake(scene, `sign:${w}x${h}:${cord}:${tie}`, tw, th, (ctx) => {
      const y0 = cord;
      const plank = () => rr(ctx, 2, y0, w, h, 12);
      // The cords, from the top down to an eyelet on each end.
      ctx.strokeStyle = css(PAL.ink);
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * tie, 0);
        ctx.lineTo(cx + s * tie, y0 + 12);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(0, lip);
      flatShadow(ctx, plank, SHAPE.worldShadowAlpha);
      ctx.restore();
      // The board's thickness under its face, then the face and its lit top edge.
      ctx.save();
      ctx.translate(0, lip);
      plank();
      ctx.fillStyle = css(PAL.woodDeep);
      ctx.fill();
      ctx.restore();
      plank();
      ctx.fillStyle = css(PAL.wood);
      ctx.fill();
      ctx.save();
      plank();
      ctx.clip();
      ctx.fillStyle = css(PAL.woodLight);
      ctx.fillRect(0, y0, tw, 4);
      // The grain: long, faint waves along the board, and a knot near one end.
      ctx.strokeStyle = css(PAL.woodDeep);
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      for (const [fy, phase] of [[0.22, 0], [0.5, 1.3], [0.8, 2.4]] as const) {
        ctx.beginPath();
        for (let px = 6; px <= w - 2; px += 8) {
          const py = y0 + h * fy + Math.sin(px / 46 + phase) * 2.2;
          if (px === 6) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(w * 0.82, y0 + h * 0.66, 8, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // The eyelets the cords tie through.
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + s * tie, y0 + 12, 5, 0, Math.PI * 2);
        ctx.fillStyle = css(PAL.woodDeep);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + s * tie, y0 + 12, 2, 0, Math.PI * 2);
        ctx.fillStyle = css(PAL.woodLight);
        ctx.fill();
      }
    });
    board.setTexture(key);
    const mid = cord + h / 2 + 2;
    big.setPosition(0, mid - small.height / 2 - 1);
    small.setPosition(0, mid + big.height / 2 - 1);
    c.signW = w;
    c.signH = cord + h + lip;
  };
  layout();
  if (typeof name === 'function' || typeof line === 'function') {
    bindLang(c, () => {
      big.setText(resolve(name));
      small.setText(resolve(line));
      layout();
    });
  }
  // It sways a little on its cords.
  scene.tweens.add({ targets: c, angle: { from: -1.2, to: 1.2 }, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return c;
}
