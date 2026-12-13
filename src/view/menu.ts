import Phaser from 'phaser';
import { DEPTH } from './theme';
import { button, sectionHead, sheet, tabs, type Button, type Sheet, type Tabs, type Variant } from './ui';
import { bindLang, type Text } from './i18n';

/**
 * The tabbed menu the title, the pause and the perk pick share: a paper panel on the right with
 * icon tabs along the top (none when there's one tab), the open tab's name between two rules, its
 * body, and up to two pills in the bottom corners (back on the left, the main action on the right).
 * Q and E switch tabs, Enter presses the main pill and Esc goes back.
 */

/** The panel's content width at design size, and the room kept clear inside its edges. */
export const MENU = { w: 720, pad: 40 };

export interface MenuPill {
  text: Text;
  icon?: string;
  onClick: () => void;
  variant?: Variant;
  w?: number;
}

export interface TabBody {
  /** Add the tab's content here, in panel coordinates: x runs 0 to `MENU.w`. */
  c: Phaser.GameObjects.Container;
  /** The body's box: between the tab's name and the pills, inside the side padding. */
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** The body's width, `right - left`. */
  w: number;
  /** The height the corner pills sit at, for a tab that puts something else there (page dots). */
  pillY: number;
  /** The pills in the bottom corners, while this tab is open. */
  pills: (left?: MenuPill, right?: MenuPill) => void;
  /** Lay this tab out again, after a pick changes what it shows. */
  rebuild: () => void;
}

export interface MenuTab {
  id: string;
  icon: string;
  head: Text;
  build: (b: TabBody) => void;
}

export interface MenuOpts {
  tabs: MenuTab[];
  start?: string;
  /** Draws whatever heads the panel (the title's logo) and returns where it ends. */
  header?: (c: Phaser.GameObjects.Container, w: number) => number;
  /** Esc, and the left pill when a tab asks for "back". */
  onBack?: () => void;
  depth?: number;
  /** The most of the screen's width the panel may take (see `sheet`). */
  share?: number;
  /** The main pill, bottom right, on every tab that doesn't put its own there (the pause's Resume). */
  main?: MenuPill;
  /** The body's height, for a panel that holds less than the title's tabs (`BODY_H`). */
  bodyH?: number;
}

/** The corner pills: their size, and how far their bottom edge sits inside the panel's. */
const PILL = { h: 76, w: 300, inset: 36 };
/** The tab's name: how far under the tabs it sits, and the gap from it to the body. */
const HEAD = { y: 24, gap: 40 };
/** The tab body's usual height, the same on every tab, so switching tabs doesn't move the pills. */
const BODY_H = 550;

export class MenuSheet {
  readonly sheet: Sheet;
  private tabsBar?: Tabs<string>;
  private body?: Phaser.GameObjects.Container;
  private pillL?: Button;
  private pillR?: Button;
  private current: string;
  private top: number;
  private pillY: number;

  constructor(
    private scene: Phaser.Scene,
    private opts: MenuOpts,
  ) {
    const depth = opts.depth ?? DEPTH.hud;
    // The header first, so the panel is exactly as tall as what it holds.
    const head = scene.add.container(0, 0);
    const headerEnd = opts.header ? opts.header(head, MENU.w) : 0;
    // With one tab there's nothing to switch to, so the bar is left out and the name moves up.
    const single = opts.tabs.length === 1;
    const tabsY = headerEnd + (opts.header ? 54 : 80);
    this.top = single ? headerEnd + 16 : tabsY + 42 + 26;
    this.pillY = this.top + HEAD.y + HEAD.gap + (opts.bodyH ?? BODY_H) + 16 + PILL.h / 2;
    this.sheet = sheet(scene, { w: MENU.w, h: this.pillY + PILL.h / 2 + PILL.inset, depth, share: opts.share });
    const c = this.sheet.content;
    c.add(head);
    this.current = opts.start ?? opts.tabs[0].id;
    if (!single) {
      this.tabsBar = tabs(scene, MENU.w / 2, tabsY, opts.tabs.map((t) => ({ id: t.id, icon: t.icon })), this.current, (id) => this.open(id));
      c.add(this.tabsBar);
    }
    this.build();
    // Every label re-lays itself when the language changes, so the open tab is laid out again.
    let first = true;
    bindLang(c, () => {
      if (first) first = false;
      else this.build();
    });

    const keys = scene.input.keyboard;
    const enter = () => this.pillR?.active && this.pillR.press();
    const esc = () => opts.onBack?.();
    keys?.on('keydown-ENTER', enter);
    keys?.on('keydown-ESC', esc);
    c.once('destroy', () => {
      keys?.off('keydown-ENTER', enter);
      keys?.off('keydown-ESC', esc);
    });

    for (const o of [this.sheet.bg, c]) {
      o.setAlpha(0);
      scene.tweens.add({ targets: o, alpha: 1, duration: 260 });
    }
  }

  /** Switch to a tab, as pressing it does. */
  open(id: string) {
    if (!this.opts.tabs.some((t) => t.id === id)) return;
    this.current = id;
    this.tabsBar?.select(id);
    this.build();
  }

  destroy() {
    this.sheet.destroy();
  }

  /** A pill in a bottom corner: left (-1) is secondary by default, right (1) primary. */
  private pill(p: MenuPill, side: -1 | 1) {
    const w = p.w ?? PILL.w;
    const x = side < 0 ? MENU.pad + w / 2 : MENU.w - MENU.pad - w / 2;
    const btn = button(this.scene, x, this.pillY, p.text, p.onClick, { w, h: PILL.h, icon: p.icon, variant: p.variant ?? (side > 0 ? 'primary' : 'secondary') });
    this.sheet.content.add(btn);
    return btn;
  }

  private build() {
    const scene = this.scene;
    const c = this.sheet.content;
    this.body?.destroy();
    this.pillL?.destroy();
    this.pillR?.destroy();
    this.pillL = this.pillR = undefined;
    const tab = this.opts.tabs.find((t) => t.id === this.current) ?? this.opts.tabs[0];
    const body = scene.add.container(0, 0);
    this.body = body;
    c.add(body);
    const headY = this.top + HEAD.y;
    body.add(sectionHead(scene, MENU.w / 2, headY, MENU.w - MENU.pad * 2, tab.head));
    const pillY = this.pillY;
    const b: TabBody = {
      c: body,
      top: headY + HEAD.gap,
      bottom: pillY - PILL.h / 2 - 16,
      left: MENU.pad,
      right: MENU.w - MENU.pad,
      w: MENU.w - MENU.pad * 2,
      pillY,
      pills: (left, right) => {
        this.pillL?.destroy();
        this.pillR?.destroy();
        this.pillL = left ? this.pill(left, -1) : undefined;
        this.pillR = right ? this.pill(right, 1) : undefined;
      },
      rebuild: () => this.build(),
    };
    tab.build(b);
    if (!this.pillR && this.opts.main) this.pillR = this.pill(this.opts.main, 1);
    body.setAlpha(0).setY(10);
    scene.tweens.add({ targets: body, alpha: 1, y: 0, duration: 180, ease: 'Quad.easeOut' });
  }
}
