import Phaser from 'phaser';
import { PAL, SHAPE, TXT, TYPE, css, label, title } from './theme';
import { sfx } from './audio';
import { bindLang, resolve, type Text } from './i18n';
import { PLATES, bake, flatShadow, plate, roundShape, tintTo, type Plate, type PlateSpec } from './paint';
import { awning, garland, ribbon, sprigs, type Ribbon } from './deco';
import { rr } from './art';
import { onResize } from './screen';
import { safe, textScale, visible } from './size';

/**
 * The UI kit's components. Screens are built only from these, so every card, button and tag in
 * the game looks like it belongs to the same set: flat paper layers with no outlines, one sewn
 * stitch per screen on its outermost frame, pills for actions. The rules are in docs/ui-kit.md.
 */

type EventData = Phaser.Types.Input.EventData;

export { plate, PLATES, type Plate };

/** A finger rather than a mouse: no keyboard hints, bigger presses. */
export const coarsePointer = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Show an icon at `px`, tinted when it is one of the kit's flat glyphs. */
function glyph(img: Phaser.GameObjects.Image, px: number, tint: number | null) {
  img.setScale(px / Math.max(img.width, img.height));
  if (img.texture.key.startsWith('ui_') && tint !== null) img.setTint(tint);
  else img.clearTint();
  return img;
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

export type CardRole = 'world' | 'card' | 'well' | 'inset';

/** A card: `world` over the 3D stall (paper with a shadow), `card` and `well` filled, inside frames and the menu panel, `inset` paper inside those. */
export function card(scene: Phaser.Scene, x: number, y: number, w: number, h: number, role: CardRole = 'card', over: Partial<PlateSpec> = {}): Plate {
  return plate(scene, x, y, w, h, { ...PLATES[role], ...over });
}

export interface FrameOpts {
  title?: Text;
  titleSize?: number;
  /** Hero moments only: the stall's striped valance along the top. */
  awning?: boolean;
  /** Hero moments only: a bulb string under the top edge. */
  garland?: boolean;
  /** Celebrations only: banana leaves at the ribbon's ends. */
  sprigs?: boolean;
}

export interface Frame {
  container: Phaser.GameObjects.Container;
  x: number;
  y: number;
  w: number;
  h: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Where content can start, below the title. */
  body: number;
  ribbon?: Ribbon;
}

/**
 * The one container for modals and screens: a paper card with the stall's coral stitch round it,
 * its title on a cloth ribbon across the top edge. Put the main button on `bottom` so it overlaps
 * the edge. Children are placed in screen coordinates.
 */
export function frame(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: FrameOpts = {}): Frame {
  const c = scene.add.container(0, 0);
  const top = y - h / 2;
  c.add(plate(scene, x, y, w, h, PLATES.frame));
  let ribbonY = top;
  if (opts.awning) {
    const a = awning(scene, x, top - 10, w + 28);
    c.add(a);
    ribbonY = top + a.displayHeight - 22;
  }
  if (opts.garland) c.add(garland(scene, x, opts.awning ? top + 46 : top + 26, w - 120, 20));
  let rib: Ribbon | undefined;
  let body = top + 40;
  if (opts.title !== undefined) {
    rib = ribbon(scene, x, ribbonY, opts.title, { size: opts.titleSize ?? 44, minW: 260 });
    if (opts.sprigs) {
      const reach = rib.ribbonW / 2 - 6;
      c.add(sprigs(scene, x - reach, ribbonY + 8, -1));
      c.add(sprigs(scene, x + reach, ribbonY + 8, 1));
    }
    c.add(rib);
    body = ribbonY + rib.ribbonH / 2 + 34;
  }
  return { container: c, x, y, w, h, top, bottom: y + h / 2, left: x - w / 2, right: x + w / 2, body, ribbon: rib };
}

/** A thin keyline with a small honey diamond in the middle, to split a card. */
export function divider(scene: Phaser.Scene, x: number, y: number, w: number): Phaser.GameObjects.Image {
  const key = bake(scene, `divider:${Math.round(w)}`, w + 4, 14, (ctx) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = SHAPE.keyline;
    ctx.strokeStyle = css(PAL.keyline);
    ctx.beginPath();
    ctx.moveTo(2 + w / 2 - 14, 7);
    ctx.lineTo(4, 7);
    ctx.moveTo(2 + w / 2 + 14, 7);
    ctx.lineTo(w, 7);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(2 + w / 2, 1);
    ctx.lineTo(2 + w / 2 + 6, 7);
    ctx.lineTo(2 + w / 2, 13);
    ctx.lineTo(2 + w / 2 - 6, 7);
    ctx.closePath();
    ctx.fillStyle = css(PAL.honey);
    ctx.fill();
  });
  return scene.add.image(x, y, key);
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

export type Variant = 'primary' | 'secondary' | 'plum' | 'danger' | 'soft' | 'paper';

/** Each button's face, its label, the disc its icon sits in, and the icon's tint. */
const VARIANTS: Record<Variant, { face: number; text: string; disc: number; glyph: number }> = {
  primary: { face: PAL.honey, text: TXT.ink, disc: PAL.plum, glyph: PAL.paper },
  secondary: { face: PAL.plum, text: TXT.paper, disc: PAL.paper, glyph: PAL.plum },
  plum: { face: PAL.plum, text: TXT.paper, disc: PAL.paper, glyph: PAL.plum },
  danger: { face: PAL.coralDeep, text: TXT.paper, disc: PAL.paper, glyph: PAL.coralDeep },
  soft: { face: PAL.paperDeep, text: TXT.ink, disc: PAL.paper, glyph: PAL.ink },
  /** An idle option on a tan row, where a tan tile would vanish, and the title's buttons over the evening stall. */
  paper: { face: PAL.paper, text: TXT.ink, disc: PAL.paperDeep, glyph: PAL.ink },
};

type Shape = 'pill' | 'tile';

function buttonKey(scene: Phaser.Scene, v: Variant, shape: Shape, w: number, h: number, over: boolean, world = false) {
  const pad = 2;
  const sy = 4;
  const r = shape === 'pill' ? h / 2 : Math.min(SHAPE.md, h / 2);
  return bake(scene, `btn:${v}:${shape}:${w}x${h}:${over ? 'o' : 'u'}${world ? ':w' : ''}`, w + pad * 2, h + sy + pad * 2, (ctx) => {
    const s = VARIANTS[v];
    flatShadow(ctx, () => rr(ctx, pad, pad, w, h, r), world ? SHAPE.worldShadowAlpha : SHAPE.shadowAlpha, PAL.night, 0, sy);
    roundShape(ctx, pad, pad, w, h, r, over ? tintTo(s.face, 0.16) : s.face);
  });
}

/** A button's note: honey's soft tone, square on top where the pill covers it, round below. */
function noteKey(scene: Phaser.Scene, w: number, h: number) {
  const pad = 2;
  const sy = SHAPE.shadowY;
  return bake(scene, `note:${w}x${h}`, w + pad * 2, h + sy + pad, (ctx) => {
    const r = SHAPE.md;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pad, 0);
      ctx.lineTo(pad + w, 0);
      ctx.arcTo(pad + w, h, pad, h, r);
      ctx.arcTo(pad, h, pad, 0, r);
      ctx.closePath();
    };
    flatShadow(ctx, path, SHAPE.worldShadowAlpha, PAL.night, 0, sy);
    path();
    ctx.fillStyle = css(PAL.honeySoft);
    ctx.fill();
  });
}

function discKey(scene: Phaser.Scene, color: number, d: number) {
  return bake(scene, `disc:${color}:${d}`, d + 2, d + 2, (ctx) => {
    ctx.beginPath();
    ctx.arc(d / 2 + 1, d / 2 + 1, d / 2, 0, Math.PI * 2);
    ctx.fillStyle = css(color);
    ctx.fill();
  });
}

export interface ButtonOpts {
  w?: number;
  h?: number;
  variant?: Variant;
  size?: number;
  icon?: string;
  /** Stop the click from reaching the scene's own pointer handlers. Defaults to true. */
  swallow?: boolean;
  /** `pill` (actions, the default) or `tile` (a rounded square, for picking one of a few). */
  shape?: Shape;
  /** Straight over the 3D world, with the world's stronger shadow (the title's buttons). */
  world?: boolean;
  /**
   * What the button acts on, on a tab tucked under the pill (the saved run Continue resumes), so
   * the two read as one control. The tab takes presses too.
   */
  note?: { text: Text; icon?: string };
}

export type Button = Phaser.GameObjects.Container & {
  /** How far a note's tab reaches below the pill; 0 without one. */
  noteH: number;
  setLabel: (t: string) => void;
  setEnabled: (on: boolean) => void;
  setVariant: (v: Variant, icon?: string) => void;
  /** Press it, as a click would (the Enter key on a sheet's main pill). */
  press: () => void;
};

/**
 * The kit's button: a flat pill with no outline. Its icon sits in a round disc at the start, or
 * at the end for the forward arrow, like a controller prompt. The label is display type and
 * shrinks to fit when a translation runs long; a function label follows language switches.
 * Tiles (`shape: 'tile'`) are rounded squares that show their icon inline, for picking an option.
 */
export function button(scene: Phaser.Scene, x: number, y: number, text: Text, onClick: () => void, opts: ButtonOpts = {}): Button {
  const w = Math.round(opts.w ?? 320);
  const h = Math.round(opts.h ?? 80);
  const shape: Shape = opts.shape ?? 'pill';
  let variant: Variant = opts.variant ?? 'primary';
  const c = scene.add.container(x, y) as Button;
  const pad = 2;
  const face = scene.add.image(0, 0, buttonKey(scene, variant, shape, w, h, false, opts.world));
  face.setOrigin(0.5, (pad + h / 2) / (h + 4 + pad * 2));
  let enabled = true;
  let over = false;
  const size = opts.size ?? TYPE.button;
  const t = title(scene, 0, -1, resolve(text), size, { color: VARIANTS[variant].text });
  c.add([face, t]);
  c.noteH = opts.note ? addNote(scene, c, w, h, opts.note) : 0;
  // Pills hold their icon in a disc; tiles show it inline.
  const d = shape === 'pill' ? Math.max(34, h - 18) : 0;
  let disc: Phaser.GameObjects.Image | undefined;
  let icon: Phaser.GameObjects.Image | undefined;
  const iconPx = () => (shape === 'pill' ? d * 0.56 : size * 1.05);
  const setIcon = (key: string | undefined) => {
    icon?.destroy();
    disc?.destroy();
    icon = disc = undefined;
    if (!key) return;
    if (shape === 'pill') {
      disc = scene.add.image(0, 0, discKey(scene, VARIANTS[variant].disc, d));
      c.add(disc);
    }
    icon = scene.add.image(0, 0, key);
    c.add(icon);
  };
  const paintIcon = () => {
    if (!icon) return;
    const s = VARIANTS[variant];
    disc?.setTexture(discKey(scene, s.disc, d));
    glyph(icon, iconPx(), shape === 'pill' ? s.glyph : PAL.ink);
  };
  const iconW = () => (!icon ? 0 : shape === 'pill' ? d : iconPx());
  const fit = () => {
    const room = w - (shape === 'pill' ? 44 : 32) - (icon ? iconW() + 12 : 0);
    let px = size;
    t.setFontSize(px);
    while (t.width > room && px > TYPE.min) t.setFontSize((px -= 2));
  };
  const layout = () => {
    t.y = -1;
    if (!icon) {
      t.x = 0;
      return;
    }
    icon.y = t.y + 1;
    // A forward arrow trails its label; every other icon leads.
    const trailing = icon.texture.key === 'ui_next';
    if (shape === 'pill') {
      const ix = trailing ? w / 2 - 9 - d / 2 : -w / 2 + 9 + d / 2;
      icon.x = ix;
      disc?.setPosition(ix, 0);
      // The label centres in the room the disc leaves.
      const from = trailing ? -w / 2 + 22 : ix + d / 2 + 10;
      const to = trailing ? ix - d / 2 - 10 : w / 2 - 22;
      t.x = (from + to) / 2;
    } else {
      const gap = 10;
      const total = iconW() + gap + t.width;
      icon.x = -total / 2 + iconW() / 2;
      t.x = icon.x + iconW() / 2 + gap + t.width / 2;
    }
  };
  const paint = () => {
    face.setTexture(buttonKey(scene, variant, shape, w, h, over, opts.world));
    t.setColor(VARIANTS[variant].text);
    paintIcon();
    layout();
  };
  setIcon(opts.icon);
  fit();
  paint();
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  const swallow = opts.swallow !== false;
  c.on('pointerover', () => {
    if (!enabled) return;
    over = true;
    paint();
    scene.tweens.add({ targets: c, scale: 1.03, duration: 110, ease: 'Quad.easeOut' });
    sfx(scene, 'hover');
  });
  c.on('pointerout', () => {
    over = false;
    paint();
    scene.tweens.add({ targets: c, scale: 1, duration: 110 });
  });
  c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
    if (swallow) e.stopPropagation();
    if (!enabled) return;
    scene.tweens.add({ targets: c, scale: 0.96, duration: 70 });
  });
  c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
    if (swallow) e.stopPropagation();
    if (!enabled) return;
    scene.tweens.add({ targets: c, scale: over ? 1.03 : 1, duration: 90 });
    sfx(scene, 'click');
    onClick();
  });
  c.press = () => {
    if (!enabled || !c.active) return;
    scene.tweens.add({ targets: c, scale: { from: 0.94, to: 1 }, duration: 160 });
    sfx(scene, 'click');
    onClick();
  };
  c.setLabel = (s: string) => {
    t.setText(s);
    fit();
    layout();
  };
  if (typeof text === 'function') bindLang(c, () => c.setLabel(text()));
  c.setEnabled = (on: boolean) => {
    enabled = on;
    c.setAlpha(on ? 1 : 0.45);
  };
  c.setVariant = (v: Variant, key?: string) => {
    variant = v;
    setIcon(key);
    fit();
    paint();
  };
  return c;
}

/** The note's room below the pill, and its type. */
const NOTE = { h: 52, size: 22, icon: 36 };

/**
 * A note's tab under a button's pill: as wide as the pill's straight run, its top hidden under the
 * pill, with an icon and a line of text below. Presses on it go to the button. Returns how far it
 * reaches below the pill.
 */
function addNote(scene: Phaser.Scene, c: Button, w: number, h: number, note: { text: Text; icon?: string }): number {
  const nw = Math.round(w - h);
  const nh = Math.round(h / 2 + NOTE.h);
  const tab = scene.add.image(0, 0, noteKey(scene, nw, nh)).setOrigin(0.5, 0);
  c.addAt(tab, 0);
  const cy = h / 2 + NOTE.h / 2;
  const line = label(scene, 0, cy, resolve(note.text), NOTE.size, { weight: '600' });
  const well = note.icon ? iconWell(scene, 0, cy, note.icon, NOTE.icon, { face: PAL.paper, fill: 0.74 }) : undefined;
  const layout = () => {
    const iw = well ? NOTE.icon + 10 : 0;
    const left = -(iw + line.width) / 2;
    well?.setPosition(left + NOTE.icon / 2, cy);
    line.setX(left + iw + line.width / 2);
  };
  if (well) c.add(well);
  c.add(line);
  layout();
  if (typeof note.text === 'function') {
    const text = note.text;
    bindLang(c, () => {
      line.setText(text());
      layout();
    });
  }
  // The tab is part of the button: hovering or pressing it does what the pill does.
  tab.setInteractive({ useHandCursor: true });
  for (const ev of ['pointerover', 'pointerout', 'pointerdown', 'pointerup']) tab.on(ev, (...args: unknown[]) => c.emit(ev, ...args));
  return NOTE.h;
}

export type IconButton = Phaser.GameObjects.Container & { setIcon: (key: string) => void };

/**
 * A rounded-square plum button with a paper glyph: sound, pause, close. `hit` is the half-width
 * of the square that takes presses, when it should be larger than the button itself (a fingertip
 * needs more room than a cursor).
 */
export function iconButton(scene: Phaser.Scene, x: number, y: number, iconKey: string, onClick: () => void, opts: { r?: number; hit?: number } = {}): IconButton {
  const r = opts.r ?? 30;
  const hit = Math.max(r, opts.hit ?? r);
  const c = scene.add.container(x, y) as IconButton;
  const s = r * 2;
  const sy = 4;
  const key = bake(scene, `iconbtn:${r}`, s + 4, s + 4 + sy, (ctx) => {
    flatShadow(ctx, () => rr(ctx, 2, 2, s, s, r * 0.46), SHAPE.worldShadowAlpha, PAL.night, 0, sy);
    roundShape(ctx, 2, 2, s, s, r * 0.46, PAL.plum);
  });
  const g = scene.add.image(0, 0, key).setOrigin(0.5, (r + 2) / (s + 4 + sy));
  const icon = scene.add.image(0, 0, iconKey);
  const fit = () => icon.setScale((r * 1.1) / Math.max(icon.width, icon.height));
  fit();
  c.add([g, icon]);
  c.setSize(hit * 2, hit * 2);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerover', () => scene.tweens.add({ targets: c, scale: 1.08, duration: 100 }));
  c.on('pointerout', () => scene.tweens.add({ targets: c, scale: 1, duration: 100 }));
  c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => e.stopPropagation());
  c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
    e.stopPropagation();
    sfx(scene, 'click');
    onClick();
  });
  c.setIcon = (k: string) => {
    icon.setTexture(k);
    fit();
  };
  return c;
}

export interface ChoiceOption<T extends string> {
  id: T;
  text: Text;
  icon?: string;
}

export type Choice<T extends string> = Phaser.GameObjects.Container & { value: T; select: (id: T) => void };

/**
 * One way to pick between options (language, difficulty, text size): a row of rounded tiles where
 * the picked one is honey.
 */
export function choice<T extends string>(
  scene: Phaser.Scene,
  x: number,
  y: number,
  options: ChoiceOption<T>[],
  value: T,
  onChange: (id: T) => void,
  opts: { w?: number; h?: number; gap?: number; size?: number; idle?: Variant } = {},
): Choice<T> {
  const idle = opts.idle ?? 'soft';
  const c = scene.add.container(0, 0) as Choice<T>;
  const w = opts.w ?? 260;
  const gap = opts.gap ?? 24;
  c.value = value;
  const buttons = options.map((o, i) => {
    const bx = x + (i - (options.length - 1) / 2) * (w + gap);
    const b = button(scene, bx, y, o.text, () => {
      if (c.value === o.id) return;
      c.select(o.id);
      onChange(o.id);
    }, { w, h: opts.h ?? 72, size: opts.size ?? 28, variant: idle, shape: 'tile', icon: o.icon });
    c.add(b);
    return b;
  });
  c.select = (id: T) => {
    c.value = id;
    options.forEach((o, i) => buttons[i].setVariant(o.id === id ? 'primary' : idle, o.icon));
  };
  c.select(value);
  return c;
}

// ---------------------------------------------------------------------------
// Rows, tabs and the menu panel
// ---------------------------------------------------------------------------

export interface RowOpts {
  w: number;
  h?: number;
  /** The picture in the round well at the start. */
  icon?: string;
  /** A small count after the icon ("×2"). */
  count?: Text;
  /** A value at the end, with its own icon before it (a price, a record). */
  value?: Text;
  valueIcon?: string;
  /** A forward arrow at the end, for a row that opens something. */
  chevron?: boolean;
  /** The key that picks this row, on a keycap at the end; left out on touch screens. */
  key?: string;
  selected?: boolean;
  disabled?: boolean;
  size?: number;
  onClick?: () => void;
}

export type Row = Phaser.GameObjects.Container & {
  rowW: number;
  rowH: number;
  setSelected: (on: boolean) => void;
  /** Where a control on the row's end should put its right edge. */
  endX: number;
};

/**
 * A list row, like an item in a shop: a tan rounded strip with an icon in a paper well, a label,
 * and a value, an arrow or a control at the end. The picked row is honey. Children are placed
 * round the row's centre.
 */
export function row(scene: Phaser.Scene, x: number, y: number, text: Text, opts: RowOpts): Row {
  const c = scene.add.container(x, y) as Row;
  const w = opts.w;
  const h = opts.h ?? 76;
  c.rowW = w;
  c.rowH = h;
  const base = plate(scene, 0, 0, w, h, { face: PAL.paperDeep, r: SHAPE.md });
  const hover = plate(scene, 0, 0, w, h, { face: tintTo(PAL.paperDeep, 0.35), r: SHAPE.md }).setVisible(false);
  const picked = plate(scene, 0, 0, w, h, { face: PAL.honey, r: SHAPE.md }).setVisible(false);
  c.add([base, hover, picked]);
  let x0 = -w / 2 + 12;
  if (opts.icon) {
    const d = h - 20;
    c.add(iconWell(scene, x0 + d / 2, 0, opts.icon, d, { face: PAL.paper, fill: 0.7 }));
    x0 += d + 14;
  } else {
    x0 += 10;
  }
  let count: Chip | undefined;
  if (opts.count !== undefined) {
    count = chip(scene, 0, 0, opts.count, { tone: 'tan', size: 20, weight: '700' });
    count.x = x0 + count.chipW / 2;
    c.add(count);
    x0 += count.chipW + 12;
  }
  const size = opts.size ?? 28;
  const name = title(scene, x0, -1, resolve(text), size, { align: 'left' });
  c.add(name);
  let end = w / 2 - 22;
  if (opts.chevron) {
    const arrow = glyph(scene.add.image(end - 12, 0, 'ui_next'), 26, PAL.inkSoft);
    c.add(arrow);
    end -= 40;
  }
  if (opts.key && !coarsePointer) {
    c.add(keycap(scene, end - 19, 0, opts.key));
    end -= 58;
  }
  if (opts.value !== undefined) {
    const v = title(scene, end, -1, resolve(opts.value), size, { align: 'right' });
    c.add(v);
    end -= v.width + 8;
    if (opts.valueIcon) {
      const vi = glyph(scene.add.image(end - 15, 0, opts.valueIcon), 30, PAL.ink);
      c.add(vi);
      end -= 38;
    }
  }
  c.endX = w / 2 - 18;
  // A long label shrinks to the room left, as buttons do.
  const fitName = () => {
    let px = size;
    name.setFontSize(px);
    while (name.width > end - x0 - 8 && px > TYPE.min) name.setFontSize((px -= 2));
  };
  fitName();
  if (typeof text === 'function') {
    bindLang(c, () => {
      name.setText(text());
      fitName();
    });
  }
  let on = false;
  c.setSelected = (s: boolean) => {
    on = s;
    picked.setVisible(s);
    base.setVisible(!s);
    hover.setVisible(false);
    count?.setTone(s ? 'honeyDeep' : 'tan');
  };
  c.setSelected(!!opts.selected);
  if (opts.disabled) c.setAlpha(0.5);
  if (opts.onClick && !opts.disabled) {
    c.setSize(w, h);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', () => {
      if (!on) hover.setVisible(true);
      sfx(scene, 'hover');
    });
    c.on('pointerout', () => hover.setVisible(false));
    c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
      e.stopPropagation();
      scene.tweens.add({ targets: c, scale: 0.98, duration: 70, yoyo: true });
    });
    c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
      e.stopPropagation();
      sfx(scene, 'click');
      opts.onClick?.();
    });
  }
  return c;
}

/** A keyboard key's cap: a small outlined pill with its letter, shown beside what it presses. */
export function keycap(scene: Phaser.Scene, x: number, y: number, key: string): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const w = 46;
  const h = 34;
  const k = bake(scene, `keycap:${w}x${h}`, w + 4, h + 4, (ctx) => {
    roundShape(ctx, 2, 2, w, h, h / 2, PAL.paper, PAL.plum, 2.5);
  });
  c.add([scene.add.image(0, 0, k), title(scene, 0, -1, key, 20, { color: TXT.ink })]);
  return c;
}

export interface TabItem<T extends string> {
  id: T;
  icon: string;
}

export type Tabs<T extends string> = Phaser.GameObjects.Container & { value: T; select: (id: T) => void };

/**
 * Icon tabs along the top of the menu panel: rounded squares with paper glyphs, tan when idle and plum
 * when open. With a keyboard, Q and E step through them and their caps sit at either end.
 */
export function tabs<T extends string>(scene: Phaser.Scene, x: number, y: number, items: TabItem<T>[], value: T, onChange: (id: T) => void, opts: { size?: number; gap?: number } = {}): Tabs<T> {
  const c = scene.add.container(0, 0) as Tabs<T>;
  const s = opts.size ?? 84;
  const gap = opts.gap ?? 20;
  const r = SHAPE.md;
  const key = (face: number) =>
    bake(scene, `tab:${s}:${face}`, s + 4, s + 8, (ctx) => {
      flatShadow(ctx, () => rr(ctx, 2, 2, s, s, r), SHAPE.shadowAlpha, PAL.night, 0, 4);
      roundShape(ctx, 2, 2, s, s, r, face);
    });
  const span = items.length * s + (items.length - 1) * gap;
  const tiles = items.map((it, i) => {
    const t = scene.add.container(x - span / 2 + s / 2 + i * (s + gap), y);
    const bg = scene.add.image(0, 0, key(PAL.tan)).setOrigin(0.5, (s / 2 + 2) / (s + 8));
    const icon = glyph(scene.add.image(0, 0, it.icon), s * 0.5, PAL.paper);
    t.add([bg, icon]);
    t.setSize(s, s).setInteractive({ useHandCursor: true });
    t.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => e.stopPropagation());
    t.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
      e.stopPropagation();
      go(it.id);
    });
    t.on('pointerover', () => c.value !== it.id && scene.tweens.add({ targets: t, scale: 1.05, duration: 100 }));
    t.on('pointerout', () => c.value !== it.id && scene.tweens.add({ targets: t, scale: 1, duration: 100 }));
    c.add(t);
    return { t, bg };
  });
  const go = (id: T) => {
    if (id === c.value) return;
    sfx(scene, 'click');
    c.select(id);
    onChange(id);
  };
  c.select = (id: T) => {
    c.value = id;
    items.forEach((it, i) => {
      const on = it.id === id;
      tiles[i].bg.setTexture(key(on ? PAL.plum : PAL.tan));
      scene.tweens.add({ targets: tiles[i].t, scale: on ? 1.08 : 1, y: on ? y - 4 : y, duration: 140, ease: 'Back.easeOut' });
    });
  };
  c.value = value;
  c.select(value);
  if (!coarsePointer && items.length > 1) {
    c.add(keycap(scene, x - span / 2 - 52, y, 'Q'));
    c.add(keycap(scene, x + span / 2 + 52, y, 'E'));
    const step = (d: number) => {
      const i = items.findIndex((it) => it.id === c.value);
      go(items[(i + d + items.length) % items.length].id);
    };
    const prev = () => c.active && c.visible && step(-1);
    const next = () => c.active && c.visible && step(1);
    scene.input.keyboard?.on('keydown-Q', prev);
    scene.input.keyboard?.on('keydown-E', next);
    c.once('destroy', () => {
      scene.input.keyboard?.off('keydown-Q', prev);
      scene.input.keyboard?.off('keydown-E', next);
    });
  }
  return c;
}

/** A section's name under the tabs, set between two thin keyline rules that run to `w`. */
export function sectionHead(scene: Phaser.Scene, x: number, y: number, w: number, text: Text, opts: { size?: number } = {}): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const size = opts.size ?? 30;
  const gap = 18;
  const t = title(scene, 0, -1, resolve(text), size);
  const ruleL = scene.add.rectangle(0, 0, 10, SHAPE.keyline + 1, PAL.keyline).setOrigin(0, 0.5);
  const ruleR = scene.add.rectangle(0, 0, 10, SHAPE.keyline + 1, PAL.keyline).setOrigin(1, 0.5);
  const fit = () => {
    let px = size;
    t.setFontSize(px);
    // Room for a short rule either side, at least.
    while (t.width > w - 2 * (gap + 32) && px > TYPE.min) t.setFontSize((px -= 2));
    const rw = Math.max(0, (w - t.width) / 2 - gap);
    ruleL.setPosition(-w / 2, 0).setSize(rw, ruleL.height);
    ruleR.setPosition(w / 2, 0).setSize(rw, ruleR.height);
  };
  fit();
  if (typeof text === 'function') {
    bindLang(c, () => {
      t.setText(text());
      fit();
    });
  }
  c.add([ruleL, ruleR, t]);
  return c;
}

export type Pager = Phaser.GameObjects.Container & { set: (i: number) => void };

/** Page dots: a ring for each page and a filled coral dot for this one. Press a dot to go there. */
export function pager(scene: Phaser.Scene, x: number, y: number, count: number, current: number, onChange: (i: number) => void): Pager {
  const c = scene.add.container(x, y) as Pager;
  const d = 20;
  const gap = 18;
  const ring = bake(scene, 'pager:ring', d + 4, d + 4, (ctx) => {
    ctx.beginPath();
    ctx.arc(d / 2 + 2, d / 2 + 2, d / 2 - 1.5, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = css(PAL.tan);
    ctx.stroke();
  });
  const dot = bake(scene, 'pager:dot', d + 4, d + 4, (ctx) => {
    ctx.beginPath();
    ctx.arc(d / 2 + 2, d / 2 + 2, d / 2, 0, Math.PI * 2);
    ctx.fillStyle = css(PAL.coral);
    ctx.fill();
  });
  const span = count * d + (count - 1) * gap;
  const dots = Array.from({ length: count }, (_, i) => {
    const img = scene.add.image(-span / 2 + d / 2 + i * (d + gap), 0, ring);
    // A fingertip's worth of room round each dot.
    const zone = scene.add.zone(img.x, 0, d + gap, 48).setInteractive({ useHandCursor: true });
    zone.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
      e.stopPropagation();
      if (i !== current) onChange(i);
    });
    c.add([img, zone]);
    return img;
  });
  c.set = (i: number) => {
    current = i;
    dots.forEach((img, k) => img.setTexture(k === i ? dot : ring));
  };
  c.set(current);
  return c;
}

export interface Sheet {
  /** The panel's paper, drawn at the same scale as the content. */
  bg: Phaser.GameObjects.Container;
  /** Content laid out at design size, `w` wide and `h` tall from (0, 0); it is scaled to fit. */
  content: Phaser.GameObjects.Container;
  w: number;
  h: number;
  /** The scale the content is drawn at, and the panel's left edge on screen, after each placement. */
  scale: number;
  left: number;
  /** Run after every placement (a resize or a Text size change). */
  onPlace: (fn: () => void) => void;
  destroy: () => void;
}

/** The gap kept between the menu panel and the screen's edges, at design size. */
const SHEET_MARGIN = 18;

/**
 * Where something `w` by `h` at design size sits along the screen's right edge, and its scale:
 * the menu panel's place, shared with the title's buttons so both stand in the same column.
 * It is drawn as large as text needs on this screen (`textScale`), as far as the height and
 * `share` of the width allow (by default 42%, or half on a squarer screen).
 */
export function placeRight(w: number, h: number, share?: number): { k: number; x: number; y: number } {
  const v = visible();
  const e = safe();
  // On a squarer screen (a tablet) it may take half the width, since the stall needs less.
  const room = share ?? ((v.right - v.left) / (v.bottom - v.top) < 1.6 ? 0.5 : 0.42);
  const fitH = (e.bottom - e.top) / (h + SHEET_MARGIN * 2);
  const fitW = Math.max(1, (room * (v.right - v.left)) / (w + SHEET_MARGIN));
  const k = Math.min(textScale(), fitH, fitW);
  return { k, x: e.right - (SHEET_MARGIN + w) * k, y: e.top + (e.bottom - e.top - h * k) / 2 };
}

/**
 * The menu panel: one paper card along the screen's right edge, with the frames' coral stitch as
 * its only sewn edge. Its content is laid out at design size, `w` by `h`, and the paper is exactly
 * that box. Both are placed and scaled by `placeRight`.
 */
export function sheet(scene: Phaser.Scene, opts: { w: number; h?: number; share?: number; depth?: number }): Sheet {
  const w = opts.w;
  const h = opts.h ?? 1080;
  const bg = scene.add.container(0, 0);
  const content = scene.add.container(0, 0);
  if (opts.depth !== undefined) {
    bg.setDepth(opts.depth);
    content.setDepth(opts.depth + 1);
  }
  const paper = plate(scene, w / 2, h / 2, w, h, PLATES.frame);
  // The paper catches presses, so nothing under the panel takes them.
  paper.setInteractive();
  paper.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => e.stopPropagation());
  bg.add(paper);
  const listeners: (() => void)[] = [];
  const s: Sheet = {
    bg,
    content,
    w,
    h,
    scale: 1,
    left: 0,
    onPlace: (fn) => listeners.push(fn),
    destroy: () => {
      bg.destroy();
      content.destroy();
    },
  };
  const place = () => {
    const { k, x, y } = placeRight(w, h, opts.share);
    content.setScale(k).setPosition(x, y);
    bg.setScale(k).setPosition(x, y);
    s.scale = k;
    s.left = x;
    listeners.forEach((fn) => fn());
  };
  place();
  onResize(scene, place, content);
  return s;
}

// ---------------------------------------------------------------------------
// Tags and marks
// ---------------------------------------------------------------------------

export type ChipTone = 'lilac' | 'honey' | 'mint' | 'coral' | 'paper' | 'well' | 'deep' | 'tan' | 'honeyDeep';

const CHIP: Record<ChipTone, { face: number; text: string }> = {
  lilac: { face: PAL.lilac, text: TXT.ink },
  honey: { face: PAL.honeySoft, text: TXT.ink },
  mint: { face: PAL.mintSoft, text: TXT.mint },
  coral: { face: PAL.coralSoft, text: TXT.coral },
  paper: { face: PAL.paper, text: TXT.ink },
  well: { face: PAL.well, text: TXT.ink },
  /** On paper sheets, where a paper chip would vanish. */
  deep: { face: PAL.paperDeep, text: TXT.ink },
  /** Counts on a row ("×2"). */
  tan: { face: PAL.tan, text: TXT.paper },
  honeyDeep: { face: PAL.honeyDeep, text: TXT.paper },
};

export type Chip = Phaser.GameObjects.Container & { chipW: number; chipH: number; setText: (s: string) => void; setTone: (t: ChipTone) => void };

/**
 * A small pill: an event, a stat, a tag. Its tone says what it means (honey money, mint good,
 * coral bad, lilac neutral). `world` for chips that sit straight over the 3D world: they get its
 * stronger shadow, since the kit draws no outlines.
 */
export function chip(scene: Phaser.Scene, x: number, y: number, text: Text, opts: { icon?: string; tone?: ChipTone; size?: number; world?: boolean; weight?: '500' | '600' | '700' } = {}): Chip {
  const c = scene.add.container(x, y) as Chip;
  const size = Math.max(TYPE.min, opts.size ?? 22);
  const h = Math.round(size * 1.75);
  const shadow = opts.world ? SHAPE.worldShadowAlpha : undefined;
  const bgs = new Map<ChipTone, Plate>();
  const bgFor = (tone: ChipTone) => {
    let p = bgs.get(tone);
    if (!p) {
      p = plate(scene, 0, 0, 100, h, { face: CHIP[tone].face, r: h / 2, shadow });
      c.addAt(p, 0);
      bgs.set(tone, p);
    }
    return p;
  };
  let tone: ChipTone = opts.tone ?? 'lilac';
  const t = label(scene, 0, -1, resolve(text), size, { color: CHIP[tone].text, weight: opts.weight ?? '600' });
  const iconSize = size * 1.3;
  const img = opts.icon ? scene.add.image(0, -1, opts.icon) : null;
  if (img) glyph(img, iconSize, PAL.ink);
  bgFor(tone);
  if (img) c.add(img);
  c.add(t);
  const layout = () => {
    const iconW = img ? iconSize + 8 : 0;
    const w = Math.round(t.width + iconW + size * 1.3);
    for (const [k, p] of bgs) p.fit(w, h).setVisible(k === tone);
    if (img) img.x = -w / 2 + size * 0.65 + iconSize / 2;
    t.x = -w / 2 + size * 0.65 + iconW + t.width / 2;
    c.setSize(w, h);
    c.chipW = w;
    c.chipH = h;
  };
  c.setText = (s: string) => {
    t.setText(s);
    layout();
  };
  c.setTone = (next: ChipTone) => {
    tone = next;
    bgFor(next);
    t.setColor(CHIP[next].text);
    layout();
  };
  layout();
  if (typeof text === 'function') bindLang(c, () => c.setText(text()));
  return c;
}

export type TagTone = 'honey' | 'mint' | 'coral';

const TAG: Record<TagTone, { face: number; shadow: number; text: string }> = {
  honey: { face: PAL.honey, shadow: PAL.coral, text: TXT.ink },
  mint: { face: PAL.mint, shadow: PAL.honey, text: TXT.ink },
  coral: { face: PAL.coral, shadow: PAL.plum, text: TXT.ink },
};

export type Tag = Phaser.GameObjects.Container & { tagW: number; tagH: number; setText: (s: string) => void };

/**
 * A sticker tag: a price tag with a punched hole, leaning a little, its flat shadow in another
 * colour. For a value worth a glance: coins, a star goal, "New!". Honey for money, mint for good
 * news, coral for a miss.
 */
export function tag(scene: Phaser.Scene, x: number, y: number, text: Text, opts: { icon?: string; tone?: TagTone; size?: number; tilt?: number } = {}): Tag {
  const c = scene.add.container(x, y) as Tag;
  const tone = TAG[opts.tone ?? 'honey'];
  const size = Math.max(TYPE.min, opts.size ?? 28);
  const h = Math.round(size * 1.7);
  const notch = Math.round(h * 0.36);
  const img = scene.add.image(0, 0, '__DEFAULT');
  const t = title(scene, 0, -2, resolve(text), size, { color: tone.text });
  const icon = opts.icon ? glyph(scene.add.image(0, -1, opts.icon), size * 1.15, PAL.ink) : null;
  c.add([img, t]);
  if (icon) c.add(icon);
  const layout = () => {
    const iconW = icon ? size * 1.15 + 8 : 0;
    const w = Math.round(notch + 14 + iconW + t.width + size * 0.7);
    const dx = 5;
    const dy = 6;
    const key = bake(scene, `tag:${opts.tone ?? 'honey'}:${w}x${h}`, w + dx + 4, h + dy + 4, (ctx) => {
      const path = () => {
        const r = 10;
        ctx.beginPath();
        ctx.moveTo(2 + notch, 2);
        ctx.lineTo(2 + w - r, 2);
        ctx.arcTo(2 + w, 2, 2 + w, 2 + r, r);
        ctx.lineTo(2 + w, 2 + h - r);
        ctx.arcTo(2 + w, 2 + h, 2 + w - r, 2 + h, r);
        ctx.lineTo(2 + notch, 2 + h);
        ctx.lineTo(2, 2 + h / 2);
        ctx.closePath();
      };
      flatShadow(ctx, path, 1, tone.shadow, dx, dy);
      path();
      ctx.fillStyle = css(tone.face);
      ctx.fill();
      // The punched hole, showing the paper behind.
      ctx.beginPath();
      ctx.arc(2 + notch * 0.72, 2 + h / 2, 5, 0, Math.PI * 2);
      ctx.fillStyle = css(PAL.paper);
      ctx.fill();
    });
    img.setTexture(key).setOrigin((2 + w / 2) / (w + dx + 4), (2 + h / 2) / (h + dy + 4));
    let cx = -w / 2 + notch + 10;
    if (icon) {
      icon.x = cx + (size * 1.15) / 2;
      cx += iconW;
    }
    t.x = cx + t.width / 2;
    c.tagW = w;
    c.tagH = h;
    c.setSize(w, h);
  };
  layout();
  c.setAngle(opts.tilt ?? SHAPE.tilt.tag);
  c.setText = (s: string) => {
    t.setText(s);
    layout();
  };
  if (typeof text === 'function') bindLang(c, () => c.setText(text()));
  return c;
}

/**
 * Every icon on a card sits in a well, so flat glyphs and illustrated dishes share one frame.
 * `face` is the well's colour: `well` on paper, `paper` on a well or a row.
 */
export function iconWell(scene: Phaser.Scene, x: number, y: number, key: string, d: number, opts: { face?: number; shape?: 'circle' | 'square'; fill?: number } = {}): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const face = opts.face ?? PAL.well;
  const square = opts.shape === 'square';
  const k = bake(scene, `well:${face}:${d}:${square ? 's' : 'c'}`, d, d, (ctx) => {
    if (square) {
      rr(ctx, 0, 0, d, d, SHAPE.md);
    } else {
      ctx.beginPath();
      ctx.arc(d / 2, d / 2, d / 2, 0, Math.PI * 2);
    }
    ctx.fillStyle = css(face);
    ctx.fill();
  });
  const img = scene.add.image(0, 0, key);
  glyph(img, d * (opts.fill ?? 0.72), PAL.ink);
  c.add([scene.add.image(0, 0, k), img]);
  c.setData('icon', img);
  return c;
}

export type Badge = Phaser.GameObjects.Container & { setText: (s: string) => void };

/** A round mark: task numbers (coral), the "!" on tips (honey), a tick (mint). */
export function badge(scene: Phaser.Scene, x: number, y: number, text: string, opts: { tone?: 'coral' | 'honey' | 'mint' | 'plum'; r?: number; icon?: string } = {}): Badge {
  const r = opts.r ?? 24;
  const tone = opts.tone ?? 'coral';
  const fill = { coral: PAL.coral, honey: PAL.honey, mint: PAL.mint, plum: PAL.plum }[tone];
  const c = scene.add.container(x, y) as Badge;
  const sy = 4;
  const key = bake(scene, `badge:${tone}:${r}`, r * 2 + 4, r * 2 + 4 + sy, (ctx) => {
    flatShadow(ctx, () => {
      ctx.beginPath();
      ctx.arc(r + 2, r + 2, r, 0, Math.PI * 2);
    }, SHAPE.worldShadowAlpha, PAL.night, 0, sy);
    ctx.beginPath();
    ctx.arc(r + 2, r + 2, r, 0, Math.PI * 2);
    ctx.fillStyle = css(fill);
    ctx.fill();
  });
  c.add(scene.add.image(0, 0, key).setOrigin(0.5, (r + 2) / (r * 2 + 4 + sy)));
  if (opts.icon) {
    const img = scene.add.image(0, 0, opts.icon);
    img.setScale((r * 1.1) / Math.max(img.width, img.height)).setTint(tone === 'plum' ? PAL.paper : PAL.ink);
    c.add(img);
  }
  const t = title(scene, 0, -1, text, Math.max(TYPE.min, Math.round(r * 1.1)), { color: tone === 'plum' ? TXT.paper : TXT.ink });
  c.add(t);
  c.setText = (s: string) => {
    t.setText(s);
  };
  c.setSize(r * 2, r * 2);
  return c;
}

/** A round pin with a tail, for a portrait over the world (whose plate is ready). Coral rim: it needs you. */
export function pinKey(scene: Phaser.Scene): string {
  const r = 26;
  return bake(scene, 'pin:portrait', r * 2 + 6, r * 2 + 22, (ctx) => {
    const cx = r + 3;
    const cy = r + 3;
    const path = () => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.62, Math.PI * 0.38 + Math.PI * 2, false);
      ctx.lineTo(cx, cy + r + 12);
      ctx.closePath();
    };
    flatShadow(ctx, path, SHAPE.worldShadowAlpha, PAL.night, 0, 4);
    path();
    ctx.fillStyle = css(PAL.paper);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5, 0, Math.PI * 2);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = css(PAL.coral);
    ctx.stroke();
  });
}

/** Where a pin's round part is centred, as an origin for `pinKey`'s image. */
export const pinOrigin = 29 / 74;

// ---------------------------------------------------------------------------
// Meters
// ---------------------------------------------------------------------------

/** A progress track: honey while it climbs, mint once its goal is passed. */
export class Meter {
  readonly container: Phaser.GameObjects.Container;
  private fill: Plate;
  private fillMint: Plate;
  private pct = -1;
  private passed = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly w: number,
    readonly h: number,
    opts: { track?: number } = {},
  ) {
    this.container = scene.add.container(x, y);
    const track = plate(scene, 0, 0, w, h, { face: opts.track ?? PAL.paperDeep, r: h / 2 });
    this.fill = plate(scene, 0, 0, h, h - 6, { face: PAL.honey, r: (h - 6) / 2 });
    this.fillMint = plate(scene, 0, 0, h, h - 6, { face: PAL.mint, r: (h - 6) / 2 }).setVisible(false);
    this.container.add([track, this.fill, this.fillMint]);
    this.set(0, false);
  }

  set(pct: number, passed: boolean) {
    const p = Phaser.Math.Clamp(pct, 0, 1);
    if (Math.abs(p - this.pct) < 0.0015 && passed === this.passed) return;
    this.pct = p;
    this.passed = passed;
    const inner = this.w - 6;
    const fw = Math.max(this.h - 6, inner * p);
    for (const f of [this.fill, this.fillMint]) {
      f.fit(fw, this.h - 6);
      f.x = -this.w / 2 + 3 + fw / 2;
    }
    this.fill.setVisible(p > 0 && !passed);
    this.fillMint.setVisible(p > 0 && passed);
  }
}

/** The gauge's shapes, as shares of its radius: the ring's middle and width, and the picture. */
const GAUGE = { ring: 0.78, w: 0.24, icon: 1.04 };

/**
 * A round gauge over the world: a paper disc with a picture on it, and a ring that runs down as
 * whatever it measures does. The ring is honey, or coral once it needs you. With nothing left the
 * disc turns coral too and the picture fades.
 */
export class Gauge {
  readonly container: Phaser.GameObjects.Container;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly full: Phaser.GameObjects.Image;
  private readonly empty: Phaser.GameObjects.Image;
  private readonly icon: Phaser.GameObjects.Image;
  private drawn = '';

  constructor(scene: Phaser.Scene, x: number, y: number, icon: string, readonly r = 26) {
    this.container = scene.add.container(x, y);
    // Baked at twice its size, like the order bubble, since it grows on a phone.
    const R = 2;
    const sy = 4;
    const disc = (face: number, track: number) => {
      const c = r + 2;
      const key = bake(scene, `gauge:${face}:${r}`, c * 2 * R, (c * 2 + sy) * R, (ctx) => {
        ctx.scale(R, R);
        const round = () => {
          ctx.beginPath();
          ctx.arc(c, c, r, 0, Math.PI * 2);
        };
        flatShadow(ctx, round, SHAPE.worldShadowAlpha, PAL.night, 0, sy);
        round();
        ctx.fillStyle = css(face);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(c, c, r * GAUGE.ring, 0, Math.PI * 2);
        ctx.strokeStyle = css(track);
        ctx.lineWidth = r * GAUGE.w;
        ctx.stroke();
      });
      return scene.add.image(0, 0, key).setScale(1 / R).setOrigin(0.5, c / (c * 2 + sy));
    };
    this.full = disc(PAL.paper, PAL.paperDeep);
    this.empty = disc(PAL.coralSoft, PAL.stitch);
    this.ring = scene.add.graphics();
    this.icon = fitImage(scene.add.image(0, 0, icon), r * GAUGE.icon);
    this.container.add([this.full, this.empty, this.ring, this.icon]);
    this.set(1);
  }

  /** Show this much left, from 1 to 0. */
  set(left: number, low = false) {
    // The ring is a live shape, so it's drawn again only once it has moved far enough to see.
    const n = Math.ceil(Phaser.Math.Clamp(left, 0, 1) * 120);
    const key = `${n}:${low}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.full.setVisible(n > 0);
    this.empty.setVisible(n === 0);
    this.icon.setAlpha(n > 0 ? 1 : 0.45);
    this.ring.clear();
    if (n === 0) return;
    const [at, w] = [this.r * GAUGE.ring, this.r * GAUGE.w];
    const color = low ? PAL.coral : PAL.honey;
    const end = -Math.PI / 2 + (Math.PI * 2 * n) / 120;
    this.ring.lineStyle(w, color, 1);
    this.ring.beginPath();
    this.ring.arc(0, 0, at, -Math.PI / 2, end, false);
    this.ring.strokePath();
    this.ring.fillStyle(color, 1);
    this.ring.fillCircle(0, -at, w / 2);
    this.ring.fillCircle(Math.cos(end) * at, Math.sin(end) * at, w / 2);
  }
}

// ---------------------------------------------------------------------------
// Bubbles and tips
// ---------------------------------------------------------------------------

export type BubbleTone = 'paper' | 'good' | 'bad';

const BUBBLE_FACE: Record<BubbleTone, number> = { paper: PAL.paper, good: PAL.mintSoft, bad: PAL.coralSoft };
/** Room between a bubble's edge and its text. */
const BUBBLE_PAD = { x: 22, y: 12 };

/** How many times its drawn size a bubble's tail is baked, so its curves stay smooth when scaled up. */
const TAIL_RES = 2;

/**
 * The tail under a bubble: curved sides meeting in a rounded tip, with its own shadow, drawn over
 * the plate's edge where it joins. Its shadow starts below the plate's, so the two never double up.
 */
function tailKey(scene: Phaser.Scene, face: number) {
  const sy = SHAPE.shadowY;
  const R = TAIL_RES;
  return bake(scene, `bubbletail:${face}`, 30 * R, (18 + sy) * R, (ctx) => {
    ctx.scale(R, R);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.quadraticCurveTo(10, 2, 13.4, 12.6);
      ctx.quadraticCurveTo(15, 16.4, 16.6, 12.6);
      ctx.quadraticCurveTo(20, 2, 28, 0);
      ctx.closePath();
    };
    flatShadow(ctx, path, SHAPE.worldShadowAlpha, PAL.night, 0, sy);
    ctx.clearRect(0, 0, 30, sy + 1);
    path();
    ctx.fillStyle = css(face);
    ctx.fill();
  });
}

/**
 * A speech bubble over the world: tooltips, the coach's label, guest reviews. Its position is
 * the tip of its tail. Fill it with `set`, or add your own content and call `size`.
 */
export class Bubble {
  readonly container: Phaser.GameObjects.Container;
  readonly text: Phaser.GameObjects.Text;
  private bg: Record<BubbleTone, Plate>;
  private tails: Record<BubbleTone, Phaser.GameObjects.Image>;
  private tone: BubbleTone = 'paper';
  w = 0;
  h = 0;

  constructor(scene: Phaser.Scene, opts: { size?: number; wrap?: number; tail?: boolean } = {}) {
    this.container = scene.add.container(0, 0);
    const mk = (tone: BubbleTone) => plate(scene, 0, 0, 100, 44, { face: BUBBLE_FACE[tone], r: SHAPE.md, shadow: SHAPE.worldShadowAlpha }).setVisible(tone === 'paper');
    this.bg = { paper: mk('paper'), good: mk('good'), bad: mk('bad') };
    const tail = (tone: BubbleTone) => scene.add.image(0, 0, tailKey(scene, BUBBLE_FACE[tone])).setOrigin(0.5, 0).setScale(1 / TAIL_RES).setVisible(tone === 'paper' && opts.tail !== false);
    this.tails = { paper: tail('paper'), good: tail('good'), bad: tail('bad') };
    if (opts.tail === false) for (const t of Object.values(this.tails)) t.setAlpha(0);
    this.text = label(scene, 0, 0, '', opts.size ?? 22, { color: TXT.ink, weight: '600', wrap: opts.wrap });
    this.container.add([...Object.values(this.bg), ...Object.values(this.tails), this.text]);
  }

  /** Set the text and tone, and size the bubble round it. */
  set(text: string, tone: BubbleTone = 'paper') {
    if (this.text.text !== text) this.text.setText(text);
    this.size(this.text.width + 2 * BUBBLE_PAD.x, Math.max(50, this.text.height + 2 * BUBBLE_PAD.y), tone);
    this.text.setPosition(0, -15 - this.h / 2);
    return this;
  }

  /** Size the bubble to a face of w×h above the tail's tip. */
  size(w: number, h: number, tone: BubbleTone = this.tone) {
    this.tone = tone;
    this.w = w;
    this.h = h;
    for (const k of Object.keys(this.bg) as BubbleTone[]) {
      this.bg[k].fit(w, h).setPosition(0, -15 - h / 2).setVisible(k === tone);
      this.tails[k].setPosition(0, -16).setVisible(k === tone);
    }
    return this;
  }
}

export type TipCard = Phaser.GameObjects.Container & { cardW: number; cardH: number; setContent: (icon: string, text: string) => void };

/**
 * A tip: a card with a "!" badge on its corner, a picture in a well and a line or two of text.
 * Used for coaching hints over the world (`role: 'world'`) and for rows inside frames and sheets.
 */
export function tipCard(scene: Phaser.Scene, x: number, y: number, icon: string, text: Text, opts: { width: number; role?: 'world' | 'card' | 'sheet'; size?: number; heading?: Text; mark?: boolean } = { width: 600 }): TipCard {
  const c = scene.add.container(x, y) as TipCard;
  const role = opts.role ?? 'card';
  const size = opts.size ?? 24;
  const well = 64;
  const padX = 22;
  // On a paper sheet a tip is a tan row, like the sheet's other rows.
  const bg = role === 'sheet' ? plate(scene, 0, 0, opts.width, 100, { face: PAL.paperDeep, r: SHAPE.md }) : card(scene, 0, 0, opts.width, 100, role);
  const wellC = iconWell(scene, 0, 0, icon, well, { face: role === 'sheet' ? PAL.paper : PAL.paperDeep, shape: 'square' });
  const textX = -opts.width / 2 + padX + well + 18;
  const wrap = opts.width - (padX + well + 18) - padX;
  const head = opts.heading !== undefined ? title(scene, textX, 0, opts.heading, size + 2, { align: 'left' }) : null;
  const body = label(scene, textX, 0, resolve(text), size, { align: 'left', weight: '500', wrap, lineSpacing: 2 });
  const mark = opts.mark !== false ? badge(scene, -opts.width / 2 + 6, 0, '!', { tone: 'honey', r: 17 }) : null;
  c.add([bg, wellC, body]);
  if (head) c.add(head);
  if (mark) c.add(mark);
  const layout = () => {
    const headH = head ? head.height + 2 : 0;
    const textH = headH + body.height;
    const h = Math.max(well + 28, textH + 32);
    bg.fit(opts.width, h);
    wellC.setPosition(-opts.width / 2 + padX + well / 2, 0);
    if (head) head.setPosition(textX, -textH / 2 + head.height / 2);
    body.setPosition(textX, -textH / 2 + headH + body.height / 2);
    if (mark) mark.setPosition(-opts.width / 2 + 4, -h / 2 + 4);
    c.cardW = opts.width;
    c.cardH = h;
    c.setSize(opts.width, h);
  };
  c.setContent = (key: string, s: string) => {
    const img = wellC.getData('icon') as Phaser.GameObjects.Image;
    img.setTexture(key);
    glyph(img, well * 0.72, PAL.ink);
    body.setText(s);
    layout();
  };
  layout();
  if (typeof text === 'function') {
    bindLang(c, () => {
      body.setText(text());
      layout();
    });
  }
  return c;
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

/** A round knob with a flat shadow. */
function knobKey(scene: Phaser.Scene, r: number, face: number) {
  return bake(scene, `knob:${r}:${face}`, r * 2 + 4, r * 2 + 8, (ctx) => {
    flatShadow(ctx, () => {
      ctx.beginPath();
      ctx.arc(r + 2, r + 2, r, 0, Math.PI * 2);
    }, SHAPE.worldShadowAlpha, PAL.night, 0, 3);
    ctx.beginPath();
    ctx.arc(r + 2, r + 2, r, 0, Math.PI * 2);
    ctx.fillStyle = css(face);
    ctx.fill();
    if (face === PAL.plum) {
      ctx.beginPath();
      ctx.arc(r + 2, r + 2, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = css(PAL.paper);
      ctx.fill();
    }
  });
}

/** Horizontal 0..1 slider: a honey fill on a tan track, with a plum knob. */
export function slider(scene: Phaser.Scene, x: number, y: number, w: number, value: number, onChange: (v: number) => void, opts: { track?: number } = {}) {
  const c = scene.add.container(x, y);
  const meter = new Meter(scene, 0, 0, w, 20, { track: opts.track ?? PAL.keyline });
  const knob = scene.add.image(0, 0, knobKey(scene, 18, PAL.plum)).setOrigin(0.5, 20 / 44);
  let v = value;
  const draw = () => {
    meter.set(v, false);
    knob.x = -w / 2 + w * v;
  };
  c.add([meter.container, knob]);
  draw();
  c.setSize(w + 40, 56);
  c.setInteractive({ useHandCursor: true });
  let dragging = false;
  const set = (p: Phaser.Input.Pointer) => {
    // In the slider's own space, so it works inside a moved or scaled panel.
    const local = c.getWorldTransformMatrix().applyInverse(p.worldX, p.worldY).x;
    v = Phaser.Math.Clamp((local + w / 2) / w, 0, 1);
    draw();
    onChange(v);
  };
  c.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
    e.stopPropagation();
    dragging = true;
    set(p);
  });
  const move = (p: Phaser.Input.Pointer) => {
    if (dragging && p.isDown) set(p);
  };
  const up = () => {
    if (dragging) sfx(scene, 'click', { volume: 0.6 });
    dragging = false;
  };
  scene.input.on('pointermove', move);
  scene.input.on('pointerup', up);
  c.once('destroy', () => {
    scene.input.off('pointermove', move);
    scene.input.off('pointerup', up);
  });
  return c;
}

/** On/off switch: mint when on, tan when off. */
export function toggle(scene: Phaser.Scene, x: number, y: number, value: boolean, onChange: (v: boolean) => void) {
  const c = scene.add.container(x, y);
  const off = plate(scene, 0, 0, 76, 42, { face: PAL.tan, r: 21 });
  const on_ = plate(scene, 0, 0, 76, 42, { face: PAL.mint, r: 21 });
  const knob = scene.add.image(0, 0, knobKey(scene, 15, PAL.paper)).setOrigin(0.5, 17 / 38);
  let on = value;
  const draw = () => {
    off.setVisible(!on);
    on_.setVisible(on);
    knob.x = on ? 17 : -17;
  };
  draw();
  c.add([off, on_, knob]);
  c.setSize(84, 50);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => e.stopPropagation());
  c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
    e.stopPropagation();
    on = !on;
    draw();
    sfx(scene, 'click');
    onChange(on);
  });
  return c;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Scale an image so its larger side is `px` pixels. */
export function fitImage(img: Phaser.GameObjects.Image, px: number) {
  return img.setScale(px / Math.max(img.width, img.height));
}

/**
 * The dimmer behind a modal: the night palette at a fixed strength over the whole screen, and it
 * catches clicks. It reaches well past the screen's edges, so it still covers everything inside a
 * panel that `fitPanel` has grown and moved.
 */
export function dimmer(scene: Phaser.Scene, alpha = 0.55) {
  const r = scene.add.rectangle(0, 0, 1, 1, PAL.night, alpha).setOrigin(0);
  const fill = () => {
    const v = visible();
    const w = v.right - v.left;
    const h = v.bottom - v.top;
    r.setPosition(v.left - w / 2, v.top - h / 2).setSize(w * 2, h * 2);
    r.input?.hitArea.setSize(r.width, r.height);
  };
  fill();
  r.setInteractive();
  onResize(scene, fill, r);
  return r;
}

/** Fade the camera out, then start another scene. */
export function goTo(scene: Phaser.Scene, key: string, data?: object) {
  scene.input.enabled = false;
  scene.cameras.main.fadeOut(280, 18, 10, 30);
  scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    scene.scene.start(key, data);
  });
}

