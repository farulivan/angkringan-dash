import * as THREE from 'three';
import { radial, rr, seeded, shade } from '../view/art';

/**
 * Angkringan Dash's 3D palette: pastel night at a Javanese angkringan. Colours are light and low in
 * chroma so the scene stays calm; the few stronger accents (coral, honey) are kept for the cart's
 * tarp, Rabbit and things to click. Darks are soft plum rather than black, so shadows and details
 * never punch holes in the frame. Materials are the angkringan's own: bamboo, teak, clay roof
 * tiles, banana leaf, enamelware and soot-darkened aluminium kettles.
 */
export const PAL = {
  ink: '#4a3b5c',
  inkDeep: '#30263f',
  cream: '#fff5e6',
  paper: '#fcf6ec',
  /** The stall's lacquer, also Rabbit's colour. */
  coral: '#ec8c80',
  coralDark: '#c9716b',
  honey: '#f2d08e',
  honeyDeep: '#dcae69',
  roofDark: '#7487be',
  woodLight: '#f0dcc1',
  wood: '#cfac88',
  woodMid: '#be9774',
  woodDark: '#9a7663',
  woodDeep: '#7a6058',
  deck: '#c6a387',
  street: '#6f6a86',
  tile: '#c9d0de',
  sage: '#a9d4c2',
  sageDark: '#86b9a5',
  periwinkle: '#a2b3e2',
  butter: '#f8e3a3',
  peach: '#f7c4a6',
  rose: '#f3b4c1',
  lilac: '#c7b8e8',
  apricot: '#f6b07f',
  steel: '#adb2c3',
  charcoal: '#5d5672',
  porcelain: '#fffaf3',
  leaf: '#8fc79c',
  leafDark: '#6ca47f',
  bamboo: '#ead7a0',
  bambooDark: '#c9b071',
  /** Clay roof tiles (genteng), dimmed for night. */
  terracotta: '#c98f7f',
  terracottaDark: '#a8746b',
  /** Banana leaf, for food wrapping and the banana plant. */
  banana: '#9fd08f',
  bananaDark: '#79b36f',
  /** Brown paper around nasi kucing. */
  wrap: '#ecd3a6',
  /** Aluminium kettles and the soot that charcoal leaves on them. */
  alu: '#c8cbd8',
  soot: '#54496a',
  /** Sogan, the brown and cream of classic Central Javanese batik, in pastel. */
  sogan: '#a88470',
  soganLight: '#f1e2c8',
  ember: '#ff9a5c',
} as const;

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function texture(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * Top-down deck planks, tiling in both directions. 1024 px covers 4 m, planks run along U.
 * Low contrast on purpose: the floor fills most of the frame, so it has to stay quiet.
 */
export function planksTexture(): THREE.CanvasTexture {
  const S = 1024;
  const rows = 16;
  const rowH = S / rows;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const rand = seeded(17);
  ctx.fillStyle = shade(PAL.deck, 0.8);
  ctx.fillRect(0, 0, S, S);
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    let x = -rand() * 400;
    while (x < S) {
      const len = 300 + rand() * 420;
      const tone = 0.95 + rand() * 0.1;
      const grain: [number, number][] = Array.from({ length: 2 }, () => [y + 10 + rand() * (rowH - 20), (rand() - 0.5) * 5]);
      // Draw each plank three times so planks crossing the edge wrap seamlessly.
      for (const off of [-S, 0, S]) {
        const x0 = x + off;
        if (x0 > S || x0 + len < 0) continue;
        ctx.fillStyle = shade(PAL.deck, tone);
        ctx.fillRect(x0 + 1.5, y + 1.5, len - 3, rowH - 3);
        ctx.fillStyle = 'rgba(255,244,228,0.10)';
        ctx.fillRect(x0 + 1.5, y + 1.5, len - 3, 5);
        ctx.strokeStyle = 'rgba(120,88,70,0.10)';
        ctx.lineWidth = 1.4;
        for (const [gy, bend] of grain) {
          ctx.beginPath();
          ctx.moveTo(x0 + 12, gy);
          ctx.bezierCurveTo(x0 + len * 0.3, gy - bend, x0 + len * 0.7, gy + bend, x0 + len - 12, gy);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(110,80,68,0.22)';
        for (const nx of [x0 + 12, x0 + len - 12]) {
          ctx.beginPath();
          ctx.arc(nx, y + rowH * 0.5, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      x += len;
    }
  }
  return texture(c, true);
}

/**
 * Hexagonal paving blocks, the standard Indonesian sidewalk, tiling in both directions. 1024 px
 * covers 3 m. Rows are squashed by about 1% so an even number of them wraps seamlessly.
 */
export function pavingTexture(): THREE.CanvasTexture {
  const S = 1024;
  const cols = 12;
  const rows = 14;
  const w = S / cols;
  const h = S / rows;
  const r = w / Math.sqrt(3);
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const rand = seeded(9);
  ctx.fillStyle = shade(PAL.street, 0.7);
  ctx.fillRect(0, 0, S, S);
  const hex = (cx: number, cy: number, rad: number) => {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + (k * Math.PI) / 3;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad * (h / (1.5 * r));
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
  };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const cx = i * w + (j % 2) * (w / 2);
      const cy = j * h;
      const tone = 0.93 + rand() * 0.12;
      // A few warmer blocks, the way a sidewalk gets patched over the years.
      const base = rand() < 0.08 ? '#857a8c' : PAL.street;
      for (const ox of [-S, 0, S]) {
        for (const oy of [-S, 0, S]) {
          const x = cx + ox;
          const y = cy + oy;
          if (x < -w || x > S + w || y < -h || y > S + h) continue;
          ctx.fillStyle = shade(base, tone);
          hex(x, y, r * 0.9);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,248,255,0.07)';
          hex(x - r * 0.08, y - r * 0.1, r * 0.62);
          ctx.fill();
        }
      }
    }
  }
  return texture(c, true);
}

/**
 * Patterned cement tiles (tegel) for the staff area behind the cart, 1024 px covering 2.4 m
 * (30 cm tiles). Each tile carries a quarter circle at every corner and a small diamond in the
 * middle, so four tiles meet in a full medallion, the way old Javanese house floors do. Kept low
 * in contrast: the floor marks the back of house, it isn't something to look at.
 */
export function tilesTexture(): THREE.CanvasTexture {
  const S = 1024;
  const n = 8;
  const t = S / n;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const rand = seeded(23);
  ctx.fillStyle = '#c9c4d2';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = i * t;
      const y = j * t;
      const tone = 1 + (rand() - 0.5) * 0.03;
      ctx.save();
      rr(ctx, x + 2, y + 2, t - 4, t - 4, 4);
      ctx.clip();
      ctx.fillStyle = shade('#dcd8e2', tone);
      ctx.fillRect(x, y, t, t);
      ctx.fillStyle = shade('#c8cfe2', tone);
      for (const [cx, cy] of [[x, y], [x + t, y], [x, y + t], [x + t, y + t]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, t * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = shade('#e6d9d2', tone);
      for (const [cx, cy] of [[x, y], [x + t, y], [x, y + t], [x + t, y + t]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, t * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(x + t / 2, y + t * 0.36);
      ctx.lineTo(x + t * 0.64, y + t / 2);
      ctx.lineTo(x + t / 2, y + t * 0.64);
      ctx.lineTo(x + t * 0.36, y + t / 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  return texture(c, true);
}

/**
 * The forest floor: long pine needles lying every which way, in pairs, tiling in both directions.
 * 1024 px covers 3 m. Rust brown and low in contrast, so guests and greenery stand out on it.
 */
export function needlesTexture(): THREE.CanvasTexture {
  const S = 1024;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const rand = seeded(53);
  ctx.fillStyle = '#a57d6f';
  ctx.fillRect(0, 0, S, S);
  const tones = ['#bb9280', '#8d665f', '#c8a38c', '#97706a', '#b18470'];
  ctx.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const a = rand() * Math.PI * 2;
    const len = 34 + rand() * 30;
    const spread = 0.12 + rand() * 0.2;
    ctx.strokeStyle = tones[Math.floor(rand() * tones.length)];
    ctx.globalAlpha = 0.28 + rand() * 0.3;
    ctx.lineWidth = 1.6 + rand() * 1.2;
    // Drawn again past each edge it crosses, so the tiles meet without a seam.
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        if (x + ox < -70 || x + ox > S + 70 || y + oy < -70 || y + oy > S + 70) continue;
        ctx.beginPath();
        for (const t of [a, a + spread]) {
          ctx.moveTo(x + ox, y + oy);
          ctx.lineTo(x + ox + Math.cos(t) * len, y + oy + Math.sin(t) * len);
        }
        ctx.stroke();
      }
    }
  }
  return texture(c, true);
}

/**
 * Pine bark: long flakes with cracks running up between them, tiling round the trunk and up it.
 * 256 px covers half a metre round and 512 px a metre up. Nearly white, so a trunk's colour comes
 * from its vertices.
 */
export function barkTexture(): THREE.CanvasTexture {
  const [w, h] = [256, 512];
  const cols = 7;
  const cw = w / cols;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  const rand = seeded(61);
  ctx.fillStyle = '#b5a4a6';
  ctx.fillRect(0, 0, w, h);
  /** A flake: a long sliver from (x, y0) to (x + lean, y1), widest in the middle, drawn again past each edge it crosses. */
  const flake = (x: number, y0: number, y1: number, half: number, lean: number, bulge: number, color: string) => {
    ctx.fillStyle = color;
    const at = (t: number) => y0 + (y1 - y0) * t;
    for (const ox of [-w, 0, w]) {
      for (const oy of [-h, 0, h]) {
        const [cx, d] = [x + ox, oy];
        ctx.beginPath();
        ctx.moveTo(cx, at(0) + d);
        ctx.bezierCurveTo(cx - half * bulge, at(0.12) + d, cx - half * 1.1 + lean * 0.4, at(0.4) + d, cx - half + lean * 0.7, at(0.7) + d);
        ctx.quadraticCurveTo(cx - half * 0.7 + lean, at(0.94) + d, cx + lean, at(1) + d);
        ctx.quadraticCurveTo(cx + half * 0.8 + lean, at(0.9) + d, cx + half + lean * 0.7, at(0.62) + d);
        ctx.bezierCurveTo(cx + half * 1.15 + lean * 0.3, at(0.34) + d, cx + half * bulge, at(0.1) + d, cx, at(0) + d);
        ctx.fill();
      }
    }
  };
  for (let i = 0; i < cols; i++) {
    let y = rand() * h;
    const end = y + h;
    while (y < end - 40) {
      const len = Math.min(end - y, 96 + rand() * 120);
      const x = (i + 0.5) * cw + (rand() - 0.5) * 9;
      const half = cw * (0.44 + rand() * 0.1);
      const lean = (rand() - 0.5) * 12;
      const bulge = 0.7 + rand() * 0.5;
      const tone = 0.93 + rand() * 0.07;
      flake(x, y - 10, y + len + 10, half, lean, bulge, shade('#dccfcb', tone));
      // Its face, narrower and a little to the light.
      flake(x - 1.5, y - 2, y + len - 4, half * 0.72, lean, bulge, shade('#f2e8e2', tone));
      if (rand() < 0.75) flake(x + half * 0.12, y + len * 0.2, y + len * 0.72, half * 0.34, lean * 0.4, bulge, shade('#fcf6f0', tone));
      y += len;
    }
  }
  return texture(c, true);
}

/**
 * The cart's cloth banner (spanduk): cream cotton with woven lurik bands along the top and bottom
 * edges, the kind of stall the name says first, and the stall's own name under it.
 */
export function bannerTexture(kind: string, name: string): THREE.CanvasTexture {
  const c = canvas(1024, 384);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff6e8';
  ctx.fillRect(0, 0, 1024, 384);
  const bands: [string, number][] = [[PAL.coralDark, 16], ['#fff6e8', 5], [PAL.honeyDeep, 5], ['#fff6e8', 5], [PAL.sageDark, 4]];
  for (const top of [true, false]) {
    let y = top ? 0 : 384;
    for (const [col, hgt] of bands) {
      ctx.fillStyle = col;
      ctx.fillRect(0, top ? y : y - hgt, 1024, hgt);
      y += top ? hgt : -hgt;
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#b4545a';
  ctx.font = '700 150px Fredoka, "Trebuchet MS", sans-serif';
  ctx.fillText(kind, 512, 166);
  ctx.fillStyle = PAL.ink;
  ctx.font = '600 58px Fredoka, "Trebuchet MS", sans-serif';
  ctx.fillText(name, 512, 286);
  ctx.fillStyle = PAL.honeyDeep;
  for (const x of [512 - ctx.measureText(name).width / 2 - 40, 512 + ctx.measureText(name).width / 2 + 40]) {
    ctx.beginPath();
    ctx.arc(x, 288, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  return texture(c);
}

/** The trail signpost's boards from the top down: which way each points, its paint, its word and its picture. */
export const TRAIL_SIGNS = [
  { to: 1, paint: '#ffe9b4', word: 'PUNCAK', picture: 'M4 52 L26 14 L37 31 L44 22 L62 52 Z M26 14 L26 1 L40 6 L28 11' },
  { to: -1, paint: '#ffd2d9', word: 'KOTA', picture: 'M4 52 V27 L17 15 L30 27 V52 Z M34 52 V12 H58 V52 Z M14 33 H20 V40 H14 Z M40 19 H45 V25 H40 Z M48 19 H53 V25 H48 Z M40 31 H45 V37 H40 Z M48 31 H53 V37 H48 Z' },
  { to: 1, paint: '#cfdcff', word: 'KEMAH', picture: 'M2 52 L31 6 L28 2 L33 5 L38 2 L35 6 L64 52 Z M33 20 L46 52 H20 Z' },
] as const;
/** A board's length over its height. */
export const SIGN_SHAPE = 3.9;

/**
 * The fronts of the trail signpost's boards, one under the other: brushed paint with the wood's
 * grain showing through, worn bare along the edges, and a picture beside each word for anyone who
 * can't read it.
 */
export function trailSignTexture(): THREE.CanvasTexture {
  const H = 256;
  const W = Math.round(H * SIGN_SHAPE);
  const c = canvas(W, H * TRAIL_SIGNS.length);
  const ctx = c.getContext('2d')!;
  const rng = seeded(61);
  const ink = '#4f3f63';
  TRAIL_SIGNS.forEach(({ to, paint, word, picture }, row) => {
    const top = row * H;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, W, H);
    ctx.clip();
    ctx.fillStyle = paint;
    ctx.fillRect(0, top, W, H);
    // Brush strokes along the board, some lighter and some darker, over the grain.
    for (let i = 0; i < 90; i++) {
      const y = top + rng() * H;
      ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(112,76,84,0.07)';
      ctx.lineWidth = 2 + rng() * 9;
      ctx.beginPath();
      const x = rng() * W;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 130, y + (rng() - 0.5) * 9, x + 160 + rng() * 300, y + (rng() - 0.5) * 9);
      ctx.stroke();
    }
    // Where hands and weather have taken the paint off: along both long edges, and the sawn end.
    for (let i = 0; i < 70; i++) {
      const x = rng() * W;
      const y = top + (rng() < 0.5 ? rng() ** 2 * 20 : H - rng() ** 2 * 20);
      ctx.fillStyle = rng() < 0.6 ? '#d9b691' : '#c69f7d';
      ctx.beginPath();
      ctx.ellipse(x, y, 8 + rng() * 34, 2 + rng() * 6, (rng() - 0.5) * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.font = '700 158px Fredoka, "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // The picture and the word together, centred on the board short of its point.
    const size = 158;
    const gap = 34;
    const wide = ctx.measureText(word).width;
    const x = (W - to * 74 - (size + gap + wide)) / 2;
    ctx.fillText(word, x + size + gap, top + H / 2 + 10);
    ctx.translate(x, top + H / 2 - size * 0.43);
    ctx.scale(size / 66, size / 66);
    ctx.fill(new Path2D(picture), 'evenodd');
    ctx.restore();
  });
  return texture(c);
}

/** How much of a tent's cloth each picture of `tentShadowsTexture` covers, across and up from the ground, in metres. */
export const TENT_CLOTH = { w: 1.3, h: 1.05 };

/**
 * Lantern light coming through a tent's cloth, three pictures side by side: with a deer and a hot
 * drink in front of the lantern, with two friends telling stories, and with nobody.
 */
export function tentShadowsTexture(): THREE.CanvasTexture {
  const [W, H] = [336, 272];
  const c = canvas(W * 3, H);
  const ctx = c.getContext('2d')!;
  const TAU = Math.PI * 2;
  const blob = (x: number, y: number, rx: number, ry = rx, turn = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fill();
  };
  const line = (w: number, ...pts: [number, number][]) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) {
      const last = i === pts.length - 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], last ? pts[i + 1][0] : (pts[i][0] + pts[i + 1][0]) / 2, last ? pts[i + 1][1] : (pts[i][1] + pts[i + 1][1]) / 2);
    }
    ctx.stroke();
  };
  const deer = () => {
    blob(-0.03, 0.2, 0.17, 0.2);
    blob(-0.03, 0.47, 0.155, 0.145);
    for (const s of [-1, 1]) {
      const at = (x: number) => s * x - 0.03;
      blob(at(0.2), 0.53, 0.085, 0.04, s * 0.45);
      line(0.022, [at(0.07), 0.58], [at(0.12), 0.69], [at(0.075), 0.8]);
      line(0.018, [at(0.1), 0.67], [at(0.17), 0.7], [at(0.18), 0.775]);
    }
    line(0.06, [0.08, 0.23], [0.2, 0.15], [0.26, 0.3]);
    ctx.beginPath();
    ctx.moveTo(0.19, 0.44);
    ctx.lineTo(0.335, 0.44);
    ctx.lineTo(0.31, 0.315);
    ctx.lineTo(0.215, 0.315);
    ctx.fill();
    line(0.018, [0.325, 0.42], [0.42, 0.4], [0.31, 0.34]);
  };
  const friends = () => {
    blob(-0.2, 0.2, 0.17, 0.2);
    blob(-0.19, 0.49, 0.155, 0.145);
    for (const s of [-1, 1]) blob(-0.19 + s * 0.115, 0.605, 0.052);
    blob(0.15, 0.18, 0.14, 0.17);
    blob(0.13, 0.42, 0.13, 0.122);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0.13 + s * 0.02, 0.52);
      ctx.lineTo(0.13 + s * 0.095, 0.63);
      ctx.lineTo(0.13 + s * 0.12, 0.48);
      ctx.fill();
    }
    line(0.11, [0.26, 0.1], [0.46, 0.24], [0.38, 0.5], [0.3, 0.47]);
  };
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(i * W, 0, W, H);
    ctx.clip();
    ctx.fillStyle = radial(ctx, (i + 0.5) * W, H * 0.46, W * 0.62, [[0, '#e6d2a4'], [0.24, '#dcb67c'], [0.6, '#a87a54'], [1, '#5a4040']]);
    ctx.fillRect(i * W, 0, W, H);
    // Drawn out of sight to the left, so all that lands on the cloth is its soft shadow.
    ctx.shadowOffsetX = W * 5;
    ctx.shadowBlur = 7;
    ctx.shadowColor = '#332230';
    ctx.translate((i + 0.5 - 5) * W, H);
    ctx.scale(W / TENT_CLOTH.w, -H / TENT_CLOTH.h);
    ctx.lineCap = 'round';
    [deer, friends][i]?.();
    if (!i) {
      ctx.shadowColor = 'rgba(51,34,48,0.5)';
      for (const x of [0.235, 0.29]) line(0.017, [x, 0.48], [x + 0.04, 0.53], [x - 0.03, 0.59], [x + 0.015, 0.66]);
    }
    ctx.restore();
  }
  return texture(c);
}

/**
 * A woven pandan mat (tikar), the angkringan's overflow seating, used as the queue runner. Straw
 * with two soft colour bands; 512 px covers 1 m along and across.
 */
export function tikarTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const cell = 16;
  const bands = (v: number) => {
    const b = (v / S) * 8;
    if (b > 1 && b < 1.6) return PAL.rose;
    if (b > 6.4 && b < 7) return PAL.sage;
    return '#ecdcb2';
  };
  for (let y = 0; y < S; y += cell) {
    for (let x = 0; x < S; x += cell) {
      const over = ((x + y) / cell) % 2 === 0;
      ctx.fillStyle = shade(bands(y), over ? 1.03 : 0.93);
      ctx.fillRect(x, y, cell, cell);
      ctx.fillStyle = over ? 'rgba(255,250,235,0.22)' : 'rgba(120,96,70,0.10)';
      if (over) ctx.fillRect(x + 2, y + 3, cell - 4, 3);
      else ctx.fillRect(x + 3, y + 2, 3, cell - 4);
    }
  }
  return texture(c, true);
}

/**
 * Woven bamboo wall (gedek): split-bamboo strips in a 2/2 twill, which gives the diagonal steps
 * of the real thing. 512 px covers 0.8 m.
 */
export function gedekTexture(): THREE.CanvasTexture {
  const S = 512;
  const cell = 16;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const rand = seeded(31);
  ctx.fillStyle = shade(PAL.bambooDark, 0.8);
  ctx.fillRect(0, 0, S, S);
  for (let j = 0; j < S / cell; j++) {
    for (let i = 0; i < S / cell; i++) {
      const across = (i + j) % 4 < 2;
      const tone = 0.9 + rand() * 0.14;
      ctx.fillStyle = shade(PAL.bamboo, across ? tone : tone * 0.9);
      if (across) ctx.fillRect(i * cell, j * cell + 1.5, cell, cell - 3);
      else ctx.fillRect(i * cell + 1.5, j * cell, cell - 3, cell);
      ctx.fillStyle = 'rgba(255,250,230,0.18)';
      if (across) ctx.fillRect(i * cell, j * cell + 3, cell, 2);
      else ctx.fillRect(i * cell + 3, j * cell, 2, cell);
    }
  }
  return texture(c, true);
}

/** Soft round shadow for contact shadows under actors and props. Plum, never black. */
export function blobTexture(): THREE.CanvasTexture {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(48,32,72,0.62)');
  g.addColorStop(0.55, 'rgba(48,32,72,0.32)');
  g.addColorStop(1, 'rgba(48,32,72,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A ring for the floor under the player, so Rabbit is easy to find in a busy room. */
export function ringTexture(): THREE.CanvasTexture {
  const c = canvas(256, 256);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 70, 128, 128, 126);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

let mist: THREE.CanvasTexture | null = null;

/**
 * Soft clouds in grey, tiling both ways. Two of these sliding over each other make drifting mist.
 * One is drawn and kept, because the valley, the air and the forest floor all use it.
 */
export function mistTexture(): THREE.CanvasTexture {
  if (mist) return mist;
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const rand = seeded(83);
  ctx.fillStyle = '#5a5a5a';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 150; i++) {
    const [x, y, r] = [rand() * S, rand() * S, 14 + rand() * 44];
    const tone = i % 2 ? 255 : 0;
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const [cx, cy] = [x + ox, y + oy];
        if (cx < -r || cx > S + r || cy < -r || cy > S + r) continue;
        ctx.fillStyle = radial(ctx, cx, cy, r, [[0, `rgba(${tone},${tone},${tone},0.34)`], [0.5, `rgba(${tone},${tone},${tone},0.17)`], [1, `rgba(${tone},${tone},${tone},0)`]]);
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  }
  mist = new THREE.CanvasTexture(c);
  mist.wrapS = mist.wrapT = THREE.RepeatWrapping;
  return mist;
}

/** Soft additive pool of light on the floor. */
export function poolTexture(): THREE.CanvasTexture {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

let blob: THREE.MeshBasicMaterial | null = null;

/** Shared material for contact-shadow decals. */
export function blobMaterial(): THREE.MeshBasicMaterial {
  if (!blob) {
    blob = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, toneMapped: false });
    blob.polygonOffset = true;
    blob.polygonOffsetFactor = -2;
    blob.userData.shared = true;
  }
  return blob;
}

/** A flat contact shadow lying on the floor, sized in metres. */
export function blobShadow(w: number, d: number, opacity = 1): THREE.Mesh {
  const mat = opacity === 1 ? blobMaterial() : blobMaterial().clone();
  if (opacity !== 1) mat.opacity = opacity;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.005;
  m.renderOrder = 1;
  return m;
}
