import Phaser from 'phaser';
import { DEPTH, PAL, TXT, TYPE, W, label, title } from '../theme';
import { Bubble, Gauge, Meter, badge, button, card, chip, choice, dimmer, divider, frame, iconButton, iconWell, pager, row, sectionHead, slider, tabs, tag, tipCard, toggle } from '../ui';
import { fitScene } from '../screen';
import { ribbon } from '../deco';
import { Diorama } from '../diorama';
import { NightRoad } from '../road';
import { Run } from '../../sim/run';

/**
 * DEV only (`?uikit`): every token and component of the UI kit on one sheet, for reviewing the
 * design as a whole. Not reachable in a build.
 */
export class UiKitScene extends Phaser.Scene {
  constructor() {
    super('UiKit');
  }

  create() {
    fitScene(this);
    new Diorama(this);
    dimmer(this, 0.5).setDepth(DEPTH.overlay - 1);
    const root = this.add.container(0, 0).setDepth(DEPTH.overlay);
    const f = frame(this, W / 2, 556, 1840, 980, { title: 'UI kit', awning: true });
    root.add(f.container);
    const L = f.left + 50;
    let y = f.body + 10;

    // Colour tokens.
    root.add(label(this, L, y, 'Colour', 24, { align: 'left', color: TXT.soft }));
    const swatches: (keyof typeof PAL)[] = ['paper', 'well', 'paperDeep', 'keyline', 'tan', 'ink', 'inkSoft', 'plum', 'night', 'honey', 'honeySoft', 'mint', 'mintSoft', 'coral', 'coralSoft', 'stitch', 'lilac'];
    swatches.forEach((k, i) => {
      const x = L + 150 + i * 92;
      root.add(card(this, x, y, 64, 40, 'well', { face: PAL[k], r: 10 }));
      root.add(label(this, x, y + 38, k, 20, { color: TXT.faint, weight: '500' }));
    });
    y += 84;

    // Type.
    root.add(label(this, L, y, 'Type', 24, { align: 'left', color: TXT.soft }));
    root.add(title(this, L + 150, y, 'Fredoka titles 56', TYPE.screen, { align: 'left' }));
    root.add(title(this, L + 700, y, 'Numbers 1.234', TYPE.card, { align: 'left' }));
    root.add(label(this, L + 1080, y - 14, 'Barlow body 28: seat guests, keep moods sunny.', TYPE.body, { align: 'left', weight: '500' }));
    root.add(label(this, L + 1080, y + 20, 'Barlow row 24 · caption 20 minimum', TYPE.row, { align: 'left', color: TXT.soft, weight: '500' }));
    y += 80;

    // Buttons and controls.
    root.add(label(this, L, y, 'Actions', 24, { align: 'left', color: TXT.soft }));
    const vs = ['primary', 'secondary', 'danger', 'soft'] as const;
    vs.forEach((v, i) => root.add(button(this, L + 290 + i * 300, y, v === 'primary' ? 'Buka warung' : v, () => undefined, { w: 270, h: 72, variant: v, icon: v === 'primary' ? 'ui_play' : v === 'secondary' ? 'ui_home' : undefined })));
    root.add(iconButton(this, L + 1480, y, 'ui_pause', () => undefined));
    root.add(iconButton(this, L + 1550, y, 'ui_sound', () => undefined));
    y += 92;
    root.add(choice(this, L + 430, y, [{ id: 'a', text: 'Santai' }, { id: 'b', text: 'Normal' }], 'b', () => undefined, { w: 250, h: 66 }));
    root.add(slider(this, L + 900, y, 260, 0.6, () => undefined));
    root.add(toggle(this, L + 1120, y, true, () => undefined));
    root.add(toggle(this, L + 1220, y, false, () => undefined));
    const m = new Meter(this, L + 1410, y, 220, 20);
    m.set(0.62, false);
    root.add(m.container);
    [0.8, 0.25, 0].forEach((left, i) => {
      const g = new Gauge(this, L + 1580 + i * 66, y, 'campfire');
      g.set(left, left < 0.3);
      root.add(g.container);
    });
    y += 86;

    // Tags and marks.
    root.add(label(this, L, y, 'Tags', 24, { align: 'left', color: TXT.soft }));
    let cx = L + 150;
    const tones = [
      ['lilac', 'Malam Tahun Baru', 'event_newyear'],
      ['honey', '520', 'star'],
      ['mint', 'Baru', undefined],
      ['coral', 'Kurang 40', undefined],
      ['well', 'x1,4 · streak tip 6', 'flame'],
    ] as const;
    for (const [tone, text, icon] of tones) {
      const c = chip(this, 0, y, text, { tone, icon, size: 22 });
      c.x = cx + c.chipW / 2;
      cx += c.chipW + 18;
      root.add(c);
    }
    root.add(badge(this, cx + 30, y, '2', { tone: 'coral' }));
    root.add(badge(this, cx + 90, y, '!', { tone: 'honey', r: 18 }));
    root.add(badge(this, cx + 140, y, '', { tone: 'mint', r: 18, icon: 'ui_check' }));
    root.add(iconWell(this, cx + 210, y, 'dish_sate', 64));
    root.add(iconWell(this, cx + 290, y, 'ui_table', 64, { shape: 'square' }));
    root.add(divider(this, cx + 470, y, 220));
    y += 96;

    // Bubbles, tips, tiles.
    root.add(label(this, L, y, 'Over the world', 24, { align: 'left', color: TXT.soft, wrap: 140 }));
    const b1 = new Bubble(this).set('Seat here · 4 seats', 'paper');
    b1.container.setPosition(L + 300, y + 30);
    const b2 = new Bubble(this).set('Good spot: they cheer up the grumpy table', 'good');
    b2.container.setPosition(L + 670, y + 30);
    const b3 = new Bubble(this).set('Clear the table first', 'bad');
    b3.container.setPosition(L + 1030, y + 30);
    root.add([b1.container, b2.container, b3.container]);
    root.add(tipCard(this, L + 1510, y + 6, 'menuIcon', 'A menu bubble means they want to order. Click their table.', { width: 520, role: 'world' }));
    y += 126;
    root.add(label(this, L, y, 'Menu panel', 24, { align: 'left', color: TXT.soft, wrap: 140 }));
    root.add(tabs(this, L + 360, y + 4, [{ id: 'play', icon: 'ui_play' }, { id: 'help', icon: 'ui_help' }, { id: 'set', icon: 'ui_settings' }], 'play', () => undefined, { size: 72 }));
    root.add(sectionHead(this, L + 360, y + 76, 420, 'Pick a perk', { size: 26 }));
    root.add(row(this, L + 920, y - 4, 'Teh Nasgitel', { w: 520, h: 64, icon: 'perk_tea', count: '×1', value: '60', valueIcon: 'coin', selected: true }));
    root.add(row(this, L + 920, y + 70, 'Kipas Bambu', { w: 520, h: 64, icon: 'perk_fan', count: '×2', chevron: true }));
    root.add(tag(this, L + 1330, y - 4, '600', { icon: 'coin' }));
    root.add(tag(this, L + 1490, y - 4, 'Baru!', { tone: 'mint', size: 24 }));
    root.add(pager(this, L + 1620, y + 70, 3, 1, () => undefined));
    root.add(ribbon(this, L + 1180, y + 150, 'Ribbon', { size: 36 }));
    y += 210;

    // The road.
    const run = Run.fromSave({ v: 3, seed: 1, rng: 1, mode: 'classic', difficulty: 'normal', night: 6, perks: [], results: [null, ...[1, 2, 3, 2, 1].map((s) => ({ coins: 400, goal: 300, passed: true, stars: s, served: 10, lost: 0, cheered: 1, guests: 20, bestStreak: 3, earned: { food: 1, tips: 1, streak: 1, cheer: 1 } }))], modifier: 'clear', modifierNight: 6, lastModifier: null });
    if (run) {
      const road = new NightRoad(this, W / 2 + 60, y + 10, run, { width: 1560, current: 6, focus: 7 });
      root.add(road.container);
    }
  }
}
