import Phaser from 'phaser';
import { bindLang, resolve, type Text } from './i18n';

export { H, W } from './size';

/**
 * The UI kit's tokens. Every colour, font and size the 2D layer uses comes from here, so the
 * screens read as one design. See docs/ui-kit.md for the rules.
 */

/** Barlow for anything read as text: rows, descriptions, captions, tips, chips. */
export const FONT_BODY = 'Barlow, "Segoe UI", "Helvetica Neue", Arial, sans-serif';
/** Fredoka for anything read at a glance: logo, titles, big numbers, button labels. */
export const FONT_DISPLAY = 'Fredoka, "Trebuchet MS", "Segoe UI", sans-serif';

/**
 * The pastel palette, as fill colours. One meaning per accent: honey is money, goals and the main
 * action; mint is a good outcome; coral is the stall's own colour and anything that needs you or
 * went wrong; lilac and plum are neutral chrome.
 */
export const PAL = {
  /** Card face. */
  paper: 0xfff8ee,
  /** Inset rows, slots and tracks on paper. */
  well: 0xf5ebdd,
  /** Inner keylines and dividers on paper. */
  keyline: 0xe3d3bf,
  /** Text and the outline round anything that sits over the 3D world. */
  ink: 0x4a3b5c,
  inkSoft: 0x7d6d90,
  inkFaint: 0xa497b3,
  /** Frames, dark buttons, HUD icon buttons. */
  plum: 0x5f4e7a,
  plumDeep: 0x3e3152,
  /** Dimmers and the one flat shadow, always with alpha. */
  night: 0x2c2140,
  honey: 0xf2c46d,
  honeyDeep: 0xc58a2f,
  honeySoft: 0xfcedcc,
  mint: 0x8fd3a6,
  mintDeep: 0x3f8f63,
  mintSoft: 0xe1f4e6,
  coral: 0xec8c80,
  coralDeep: 0xb65a52,
  coralSoft: 0xfce3de,
  lilac: 0xebe4f6,
  lilacDeep: 0x8a77a6,
  /** The sage of the lurik runners on the tables, for the ribbon's woven stripes. */
  sage: 0x86b9a5,
  /** The banana leaves of the decorations, as on the plants by the stall. */
  leaf: 0x8fc79c,
  leafDeep: 0x6ca47f,
  /** Warm bulbs of the garland. */
  bulb: 0xffe3a3,
} as const;

export type Tone = keyof typeof PAL;

/** A palette colour as a CSS string, for text and canvas drawing. */
export function css(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** Text colours. */
export const TXT = {
  ink: css(PAL.ink),
  soft: css(PAL.inkSoft),
  faint: css(PAL.inkFaint),
  paper: css(PAL.paper),
  honey: css(PAL.honeyDeep),
  mint: css(PAL.mintDeep),
  coral: css(PAL.coralDeep),
  lilac: css(PAL.lilacDeep),
};

/**
 * Text drawn straight over the 3D world (floating numbers, table notes): the light tones, since an
 * ink stroke carries the edge. The deep text colours would vanish into their own stroke.
 */
export const FLOAT = {
  honey: css(PAL.honey),
  mint: css(PAL.mint),
  coral: css(PAL.coral),
  paper: css(PAL.paper),
};

/** Shapes: three radii, one outline weight over the world, one flat shadow. */
export const SHAPE = {
  sm: 12,
  md: 20,
  lg: 32,
  outline: 3,
  keyline: 2,
  shadowY: 6,
  shadowAlpha: 0.22,
};

/** Type scale, in game pixels at 1920×1080. Nothing smaller than `min`. */
export const TYPE = {
  logo: 88,
  screen: 56,
  card: 40,
  button: 30,
  body: 28,
  row: 24,
  min: 20,
};

/**
 * Colours that belong to the world rather than the chrome: particles, rings and auras over the
 * 3D stall. Kept here so no scene carries its own colour literals.
 */
export const FX = {
  steam: 0xffffff,
  smoke: 0x9d93b3,
  washBubbles: [0xe6f4ff, 0xffffff, 0xd8ecff],
  fireflies: [0xfff1b8, 0xffd9b8, 0xd8fff0],
  burst: [0xffd166, 0xff9eb8, 0x9fe3ef, 0xffffff],
  confetti: [0xf2c46d, 0xf3b4c1, 0xa9d4c2, 0xc7b8e8, 0xec8c80],
  crumbs: [0xf2c063, 0xd98a3a, 0xfff4e0],
  ripple: 0xffe2a8,
  /** The celebrity's golden ring on the floor, and the table auras. */
  starRing: '#ffd23f',
  auraSunny: '#ffd98a',
  auraGrumpy: '#6f5f9e',
  floorMint: '#8fe0b0',
  floorHoney: '#ffd27a',
  /** A served table's tick. */
  tick: 0x4fae7c,
  /** The kettle's glow on the title. */
  ember: 0xff9a4a,
};

export const DEPTH = {
  sky: 0,
  /** Strings of bulbs over the street. */
  lights: 8,
  floor: 10,
  floorDecal: 25,
  aura: 30,
  /** Actors add their y to this so lower things draw in front. */
  world: 100,
  light: 2400,
  /** Additive glows, above the light map so light sources aren't darkened, and batched together. */
  emissive: 2410,
  weather: 2450,
  vignette: 2500,
  groupUi: 3000,
  markers: 3100,
  fx: 3500,
  coach: 3800,
  hud: 5000,
  overlay: 6000,
};

export interface TextOpts {
  color?: string;
  weight?: '500' | '600' | '700';
  /** Body text is Barlow; `display` is Fredoka, for titles, numbers and buttons. */
  font?: 'body' | 'display';
  /** Only for text drawn straight over the 3D world, which needs an ink edge to stay readable. */
  stroke?: string;
  strokeW?: number;
  align?: 'left' | 'center' | 'right';
  wrap?: number;
  lineSpacing?: number;
}

/**
 * A text object in the kit's type. Pass a function for `text` and the label rewrites itself
 * when the player switches language.
 */
export function label(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: Text,
  size: number,
  opts: TextOpts = {},
): Phaser.GameObjects.Text {
  if (import.meta.env.DEV && size < TYPE.min) console.warn(`[ui] text at ${size}px is under the ${TYPE.min}px minimum: "${resolve(text)}"`);
  const display = opts.font === 'display';
  const t = scene.add.text(x, y, resolve(text), {
    fontFamily: display ? FONT_DISPLAY : FONT_BODY,
    fontSize: `${size}px`,
    fontStyle: opts.weight ?? (display ? '600' : '600'),
    color: opts.color ?? TXT.ink,
    stroke: opts.stroke,
    strokeThickness: opts.strokeW ?? (opts.stroke ? Math.max(3, size / 7) : 0),
    align: opts.align ?? 'center',
    wordWrap: opts.wrap ? { width: opts.wrap, useAdvancedWrap: true } : undefined,
    lineSpacing: opts.lineSpacing ?? 0,
  });
  t.setOrigin(opts.align === 'left' ? 0 : opts.align === 'right' ? 1 : 0.5, 0.5);
  if (typeof text === 'function') bindLang(t, () => t.setText(text()));
  return t;
}

/** Display text (Fredoka 600): titles, big numbers. */
export function title(scene: Phaser.Scene, x: number, y: number, text: Text, size: number, opts: Omit<TextOpts, 'font'> = {}) {
  return label(scene, x, y, text, size, { ...opts, font: 'display', weight: opts.weight ?? '600' });
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
