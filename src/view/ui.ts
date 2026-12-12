import Phaser from 'phaser';
import { PAL, SHAPE, TXT, TYPE, css, label, title } from './theme';
import { sfx } from './audio';
import { bindLang, resolve, type Text } from './i18n';
import { PLATES, bake, plate, roundShape, tintTo, type Plate, type PlateSpec } from './paint';
import { awning, garland, ribbon, sprigs, type Ribbon } from './deco';
import { rr } from './art';
import { onResize } from './screen';
import { visible } from './size';

/**
 * The UI kit's components. Screens are built only from these, so every card, button and tag in
 * the game looks like it belongs to the same set. The rules are in docs/ui-kit.md.
 */

type EventData = Phaser.Types.Input.EventData;

export { plate, PLATES, type Plate };

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

export type CardRole = 'world' | 'card' | 'well';

/** A card: `world` over the 3D stall (ink outline, flat shadow), `card` and `well` inside frames. */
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
 * The one container for modals and screens: a plum band round a paper face, its title on a
 * cloth ribbon across the top edge. Put the main button on `bottom` so it overlaps the edge.
 * Children are placed in screen coordinates.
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
  if (opts.garland) c.add(garland(scene, x, opts.awning ? top + 46 : top + 22, w - 120, 20));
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

/** A keyline with a small ember in the middle, to split a card. */
export function divider(scene: Phaser.Scene, x: number, y: number, w: number): Phaser.GameObjects.Image {
  const key = bake(scene, `divider:${Math.round(w)}`, w + 4, 14, (ctx) => {
    ctx.fillStyle = css(PAL.keyline);
    ctx.fillRect(2, 6, w / 2 - 12, 2);
    ctx.fillRect(2 + w / 2 + 12, 6, w / 2 - 12, 2);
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

export type Variant = 'primary' | 'secondary' | 'plum' | 'danger';

const VARIANTS: Record<Variant, { face: number; lip: number; text: string; glyph: number | null }> = {
  primary: { face: PAL.honey, lip: PAL.honeyDeep, text: TXT.ink, glyph: PAL.ink },
  secondary: { face: PAL.paper, lip: PAL.keyline, text: TXT.ink, glyph: PAL.ink },
  plum: { face: PAL.plum, lip: PAL.plumDeep, text: TXT.paper, glyph: null },
  danger: { face: PAL.coral, lip: PAL.coralDeep, text: TXT.ink, glyph: PAL.ink },
};

/** How far a button's lip shows under its face. */
const LIP = 6;

function buttonKey(scene: Phaser.Scene, v: Variant, w: number, h: number, state: 'up' | 'over' | 'down') {
  const pad = 2;
  const r = Math.min(SHAPE.md + 2, h / 2);
  return bake(scene, `btn:${v}:${w}x${h}:${state}`, w + pad * 2, h + LIP + pad * 2, (ctx) => {
    const s = VARIANTS[v];
    roundShape(ctx, pad, pad + LIP, w, h, r, s.lip, PAL.ink);
    const dy = state === 'down' ? LIP - 2 : 0;
    roundShape(ctx, pad, pad + dy, w, h, r, state === 'over' ? tintTo(s.face, 0.18) : s.face, PAL.ink);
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
}

export type Button = Phaser.GameObjects.Container & {
  setLabel: (t: string) => void;
  setEnabled: (on: boolean) => void;
  setVariant: (v: Variant, icon?: string) => void;
};

/**
 * The kit's button: a flat face with an ink outline over a lip in a deeper shade. The label is
 * display type and shrinks to fit when a translation runs long; a function label follows
 * language switches.
 */
export function button(scene: Phaser.Scene, x: number, y: number, text: Text, onClick: () => void, opts: ButtonOpts = {}): Button {
  const w = Math.round(opts.w ?? 320);
  const h = Math.round(opts.h ?? 80);
  let variant: Variant = opts.variant ?? 'primary';
  const c = scene.add.container(x, y) as Button;
  const pad = 2;
  const face = scene.add.image(0, 0, buttonKey(scene, variant, w, h, 'up'));
  face.setOrigin(0.5, (pad + h / 2) / (h + LIP + pad * 2));
  let enabled = true;
  let state: 'up' | 'over' | 'down' = 'up';
  const size = opts.size ?? TYPE.button;
  const t = title(scene, 0, -1, resolve(text), size, { color: VARIANTS[variant].text });
  c.add([face, t]);
  let icon: Phaser.GameObjects.Image | undefined;
  const setIcon = (key: string | undefined) => {
    icon?.destroy();
    icon = undefined;
    if (!key) return;
    icon = scene.add.image(0, -1, key);
    icon.setScale((size * 1.15) / Math.max(icon.width, icon.height));
    c.add(icon);
  };
  const paintIcon = () => {
    if (!icon) return;
    const glyph = VARIANTS[variant].glyph;
    if (icon.texture.key.startsWith('ui_') && glyph !== null) icon.setTint(glyph);
    else icon.clearTint();
  };
  const fit = () => {
    const room = w - 48 - (icon ? icon.displayWidth + 14 : 0);
    let px = size;
    t.setFontSize(px);
    while (t.width > room && px > TYPE.min) t.setFontSize((px -= 2));
  };
  const layout = () => {
    const dy = state === 'down' ? LIP - 2 : 0;
    t.y = dy - 1;
    if (!icon) {
      t.x = 0;
      return;
    }
    icon.y = t.y;
    const gap = 12;
    const total = icon.displayWidth + gap + t.width;
    // A forward arrow trails its label; every other icon leads.
    if (icon.texture.key === 'ui_next') {
      t.x = -total / 2 + t.width / 2;
      icon.x = t.x + t.width / 2 + gap + icon.displayWidth / 2;
    } else {
      icon.x = -total / 2 + icon.displayWidth / 2;
      t.x = icon.x + icon.displayWidth / 2 + gap + t.width / 2;
    }
  };
  const paint = () => {
    face.setTexture(buttonKey(scene, variant, w, h, state));
    t.setColor(VARIANTS[variant].text);
    paintIcon();
    layout();
  };
  setIcon(opts.icon);
  fit();
  paint();
  c.setSize(w, h + LIP);
  c.setInteractive({ useHandCursor: true });
  const swallow = opts.swallow !== false;
  c.on('pointerover', () => {
    if (!enabled) return;
    state = 'over';
    paint();
    scene.tweens.add({ targets: c, scale: 1.03, duration: 110, ease: 'Quad.easeOut' });
    sfx(scene, 'hover');
  });
  c.on('pointerout', () => {
    state = 'up';
    paint();
    scene.tweens.add({ targets: c, scale: 1, duration: 110 });
  });
  c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
    if (swallow) e.stopPropagation();
    if (!enabled) return;
    state = 'down';
    paint();
  });
  c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
    if (swallow) e.stopPropagation();
    if (!enabled) return;
    state = 'over';
    paint();
    sfx(scene, 'click');
    onClick();
  });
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

export type IconButton = Phaser.GameObjects.Container & { setIcon: (key: string) => void };

/** A round plum button with a paper glyph: sound, pause, close. */
/**
 * A round icon button. `hit` is the half-width of the square that takes presses, when it should
 * be larger than the button itself (a fingertip needs more room than a cursor).
 */
export function iconButton(scene: Phaser.Scene, x: number, y: number, iconKey: string, onClick: () => void, opts: { r?: number; hit?: number } = {}): IconButton {
  const r = opts.r ?? 30;
  const hit = Math.max(r, opts.hit ?? r);
  const c = scene.add.container(x, y) as IconButton;
  const lip = 4;
  const key = bake(scene, `iconbtn:${r}`, r * 2 + 4, r * 2 + 4 + lip, (ctx) => {
    for (const [dy, fill] of [
      [lip, PAL.plumDeep],
      [0, PAL.plum],
    ] as const) {
      ctx.beginPath();
      ctx.arc(r + 2, r + 2 + dy, r, 0, Math.PI * 2);
      ctx.fillStyle = css(fill);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r + 2, r + 2 + dy, r - SHAPE.outline / 2, 0, Math.PI * 2);
      ctx.lineWidth = SHAPE.outline;
      ctx.strokeStyle = css(PAL.ink);
      ctx.stroke();
    }
  });
  const g = scene.add.image(0, 0, key).setOrigin(0.5, (r + 2) / (r * 2 + 4 + lip));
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
 * One way to pick between options (language, difficulty, mode): a row of buttons where the
 * picked one is honey with a tick.
 */
export function choice<T extends string>(
  scene: Phaser.Scene,
  x: number,
  y: number,
  options: ChoiceOption<T>[],
  value: T,
  onChange: (id: T) => void,
  opts: { w?: number; h?: number; gap?: number; size?: number } = {},
): Choice<T> {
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
    }, { w, h: opts.h ?? 72, size: opts.size ?? 28, variant: 'secondary', icon: o.icon });
    c.add(b);
    return b;
  });
  c.select = (id: T) => {
    c.value = id;
    options.forEach((o, i) => buttons[i].setVariant(o.id === id ? 'primary' : 'secondary', o.id === id ? 'ui_check' : o.icon));
  };
  c.select(value);
  return c;
}

export type Tile = Phaser.GameObjects.Container & { setSelected: (on: boolean) => void; tileW: number; tileH: number };

/**
 * A selectable card (perks, modes, dishes): paper with a keyline; picked, it gets a honey outline
 * and a tick badge. Children are added at the tile's centre.
 */
export function tile(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: { onClick?: () => void; selected?: boolean; role?: 'card' | 'world' } = {}): Tile {
  const c = scene.add.container(x, y) as Tile;
  c.tileW = w;
  c.tileH = h;
  const base = card(scene, 0, 0, w, h, opts.role ?? 'card');
  const ring = plate(scene, 0, 0, w + 6, h + 6, { face: PAL.honeySoft, outline: PAL.honey, lw: 5, r: SHAPE.md + 3 }).setVisible(false);
  const tick = badge(scene, w / 2 - 12, -h / 2 + 12, '', { tone: 'mint', r: 20, icon: 'ui_check' }).setVisible(false);
  c.add([ring, base, tick]);
  // The picked tile's face goes honey-soft, under its content.
  const face = plate(scene, 0, 0, w - 8, h - 8, { face: PAL.honeySoft, r: SHAPE.md - 3 }).setVisible(false);
  c.addAt(face, 2);
  c.setSelected = (on: boolean) => {
    ring.setVisible(on);
    face.setVisible(on);
    tick.setVisible(on);
    c.bringToTop(tick);
  };
  c.setSelected(!!opts.selected);
  if (opts.onClick) {
    c.setSize(w, h);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', () => scene.tweens.add({ targets: c, scale: 1.02, duration: 120 }));
    c.on('pointerout', () => scene.tweens.add({ targets: c, scale: 1, duration: 120 }));
    c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => e.stopPropagation());
    c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: EventData) => {
      e.stopPropagation();
      sfx(scene, 'click');
      opts.onClick?.();
    });
  }
  return c;
}

// ---------------------------------------------------------------------------
// Tags and marks
// ---------------------------------------------------------------------------

export type ChipTone = 'lilac' | 'honey' | 'mint' | 'coral' | 'paper' | 'well';

const CHIP: Record<ChipTone, { face: number; text: string }> = {
  lilac: { face: PAL.lilac, text: TXT.ink },
  honey: { face: PAL.honeySoft, text: TXT.ink },
  mint: { face: PAL.mintSoft, text: TXT.mint },
  coral: { face: PAL.coralSoft, text: TXT.coral },
  paper: { face: PAL.paper, text: TXT.ink },
  well: { face: PAL.well, text: TXT.ink },
};

export type Chip = Phaser.GameObjects.Container & { chipW: number; chipH: number; setText: (s: string) => void };

/**
 * A small pill: an event, a stat, a tag. Its tone says what it means (honey money, mint good,
 * coral bad, lilac neutral). `outline` for chips that sit straight over the world.
 */
export function chip(scene: Phaser.Scene, x: number, y: number, text: Text, opts: { icon?: string; tone?: ChipTone; size?: number; outline?: boolean; weight?: '500' | '600' | '700' } = {}): Chip {
  const c = scene.add.container(x, y) as Chip;
  const size = Math.max(TYPE.min, opts.size ?? 22);
  const tone = CHIP[opts.tone ?? 'lilac'];
  const h = Math.round(size * 1.75);
  const bg = plate(scene, 0, 0, 100, h, { face: tone.face, r: h / 2, ...(opts.outline ? { outline: PAL.ink, shadow: true } : {}) });
  const t = label(scene, 0, -1, resolve(text), size, { color: tone.text, weight: opts.weight ?? '600' });
  const iconSize = size * 1.3;
  const img = opts.icon ? scene.add.image(0, -1, opts.icon) : null;
  if (img) {
    img.setScale(iconSize / Math.max(img.width, img.height));
    if (opts.icon!.startsWith('ui_')) img.setTint(PAL.ink);
  }
  c.add(bg);
  if (img) c.add(img);
  c.add(t);
  const layout = () => {
    const iconW = img ? iconSize + 8 : 0;
    const w = Math.round(t.width + iconW + size * 1.3);
    bg.fit(w, h);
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
  layout();
  if (typeof text === 'function') bindLang(c, () => c.setText(text()));
  return c;
}

/**
 * Every icon on a card sits in a well, so flat glyphs and illustrated dishes share one frame.
 * `face` is the well's colour: `well` on paper, `paper` on a well.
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
  img.setScale((d * (opts.fill ?? 0.72)) / Math.max(img.width, img.height));
  if (key.startsWith('ui_')) img.setTint(PAL.ink);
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
  const key = bake(scene, `badge:${tone}:${r}`, r * 2 + 4, r * 2 + 4 + SHAPE.shadowY / 2, (ctx) => {
    ctx.beginPath();
    ctx.arc(r + 2, r + 2 + SHAPE.shadowY / 2, r, 0, Math.PI * 2);
    ctx.fillStyle = css(PAL.night);
    ctx.globalAlpha = SHAPE.shadowAlpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(r + 2, r + 2, r - SHAPE.outline / 2, 0, Math.PI * 2);
    ctx.fillStyle = css(fill);
    ctx.fill();
    ctx.lineWidth = SHAPE.outline;
    ctx.strokeStyle = css(PAL.ink);
    ctx.stroke();
  });
  c.add(scene.add.image(0, 0, key).setOrigin(0.5, (r + 2) / (r * 2 + 4 + SHAPE.shadowY / 2)));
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
  return bake(scene, 'pin:portrait', r * 2 + 6, r * 2 + 18, (ctx) => {
    const cx = r + 3;
    const cy = r + 3;
    const path = () => {
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.5, Math.PI * 0.62, Math.PI * 0.38 + Math.PI * 2, false);
      ctx.lineTo(cx, cy + r + 11);
      ctx.closePath();
    };
    path();
    ctx.fillStyle = css(PAL.paper);
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = SHAPE.outline;
    ctx.strokeStyle = css(PAL.ink);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5.5, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = css(PAL.coral);
    ctx.stroke();
  });
}

/** Where a pin's round part is centred, as an origin for `pinKey`'s image. */
export const pinOrigin = 29 / 70;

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
    const track = plate(scene, 0, 0, w, h, { face: opts.track ?? PAL.well, r: h / 2 });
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

// ---------------------------------------------------------------------------
// Bubbles and tips
// ---------------------------------------------------------------------------

export type BubbleTone = 'paper' | 'good' | 'bad';

const BUBBLE_FACE: Record<BubbleTone, number> = { paper: PAL.paper, good: PAL.mintSoft, bad: PAL.coralSoft };
/** Room between a bubble's edge and its text. */
const BUBBLE_PAD = { x: 22, y: 12 };

/** The tail under a bubble, drawn to cover the plate's outline where it joins. */
function tailKey(scene: Phaser.Scene, face: number) {
  return bake(scene, `bubbletail:${face}`, 30, 18, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.lineTo(15, 15);
    ctx.lineTo(27, 0);
    ctx.fillStyle = css(face);
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = SHAPE.outline;
    ctx.strokeStyle = css(PAL.ink);
    ctx.stroke();
    ctx.fillStyle = css(face);
    ctx.fillRect(4.5, 0, 21, 2);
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
    const mk = (tone: BubbleTone) => plate(scene, 0, 0, 100, 44, { ...PLATES.world, face: BUBBLE_FACE[tone], r: SHAPE.md }).setVisible(tone === 'paper');
    this.bg = { paper: mk('paper'), good: mk('good'), bad: mk('bad') };
    const tail = (tone: BubbleTone) => scene.add.image(0, 0, tailKey(scene, BUBBLE_FACE[tone])).setOrigin(0.5, 0).setVisible(tone === 'paper' && opts.tail !== false);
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
      this.tails[k].setPosition(0, -15 - SHAPE.outline + 1).setVisible(k === tone);
    }
    return this;
  }
}

export type TipCard = Phaser.GameObjects.Container & { cardW: number; cardH: number; setContent: (icon: string, text: string) => void };

/**
 * A tip: a card with a "!" badge on its corner, a picture in a well and a line or two of text.
 * Used for coaching hints over the world (`role: 'world'`) and for rows inside frames.
 */
export function tipCard(scene: Phaser.Scene, x: number, y: number, icon: string, text: Text, opts: { width: number; role?: 'world' | 'card'; size?: number; heading?: Text; mark?: boolean } = { width: 600 }): TipCard {
  const c = scene.add.container(x, y) as TipCard;
  const role = opts.role ?? 'card';
  const size = opts.size ?? 24;
  const well = 64;
  const padX = 20;
  const bg = card(scene, 0, 0, opts.width, 100, role);
  const wellC = iconWell(scene, 0, 0, icon, well, { face: role === 'world' ? PAL.well : PAL.well, shape: 'square' });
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
    const h = Math.max(well + 24, textH + 28);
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
    img.setTexture(key).clearTint();
    img.setScale((well * 0.72) / Math.max(img.width, img.height));
    if (key.startsWith('ui_')) img.setTint(PAL.ink);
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

/** A round knob: paper with an ink outline. */
function knobKey(scene: Phaser.Scene, r: number) {
  return bake(scene, `knob:${r}`, r * 2 + 4, r * 2 + 8, (ctx) => {
    ctx.beginPath();
    ctx.arc(r + 2, r + 5, r, 0, Math.PI * 2);
    ctx.fillStyle = css(PAL.night);
    ctx.globalAlpha = SHAPE.shadowAlpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(r + 2, r + 2, r - SHAPE.outline / 2, 0, Math.PI * 2);
    ctx.fillStyle = css(PAL.paper);
    ctx.fill();
    ctx.lineWidth = SHAPE.outline;
    ctx.strokeStyle = css(PAL.ink);
    ctx.stroke();
  });
}

/** Horizontal 0..1 slider. */
export function slider(scene: Phaser.Scene, x: number, y: number, w: number, value: number, onChange: (v: number) => void) {
  const c = scene.add.container(x, y);
  const meter = new Meter(scene, 0, 0, w, 20, { track: PAL.paper });
  const ring = plate(scene, 0, 0, w, 20, { face: PAL.paper, outline: PAL.inkFaint, lw: SHAPE.keyline, r: 10 });
  const knob = scene.add.image(0, 0, knobKey(scene, 18)).setOrigin(0.5, 20 / 44);
  let v = value;
  const draw = () => {
    meter.set(v, false);
    knob.x = -w / 2 + w * v;
  };
  c.add([ring, meter.container, knob]);
  draw();
  c.setSize(w + 40, 56);
  c.setInteractive({ useHandCursor: true });
  let dragging = false;
  const set = (p: Phaser.Input.Pointer) => {
    // In the slider's own space, so it works inside a moved or scaled modal.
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

/** On/off switch: mint when on. */
export function toggle(scene: Phaser.Scene, x: number, y: number, value: boolean, onChange: (v: boolean) => void) {
  const c = scene.add.container(x, y);
  const off = plate(scene, 0, 0, 76, 42, { face: PAL.keyline, outline: PAL.ink, r: 21 });
  const on_ = plate(scene, 0, 0, 76, 42, { face: PAL.mint, outline: PAL.ink, r: 21 });
  const knob = scene.add.image(0, 0, knobKey(scene, 15)).setOrigin(0.5, 17 / 38);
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
