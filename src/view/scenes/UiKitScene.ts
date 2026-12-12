import Phaser from 'phaser';
import { DEPTH, PAL, TXT, TYPE, W, label, title } from '../theme';
import { Bubble, Meter, badge, button, card, chip, choice, dimmer, divider, frame, iconButton, iconWell, slider, tile, tipCard, toggle } from '../ui';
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
    const swatches: (keyof typeof PAL)[] = ['paper', 'well', 'keyline', 'ink', 'inkSoft', 'inkFaint', 'plum', 'night', 'honey', 'honeySoft', 'mint', 'mintSoft', 'coral', 'coralSoft', 'lilac', 'sage', 'leaf'];
    swatches.forEach((k, i) => {
      const x = L + 150 + i * 92;
      root.add(card(this, x, y, 64, 40, 'world', { face: PAL[k], r: 10, shadow: false }));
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
    const vs = ['primary', 'secondary', 'plum', 'danger'] as const;
    vs.forEach((v, i) => root.add(button(this, L + 290 + i * 300, y, v === 'primary' ? 'Buka warung' : v, () => undefined, { w: 270, h: 72, variant: v, icon: v === 'primary' ? 'ui_play' : undefined })));
    root.add(iconButton(this, L + 1480, y, 'ui_pause', () => undefined));
    root.add(iconButton(this, L + 1550, y, 'ui_sound', () => undefined));
    y += 92;
    root.add(choice(this, L + 430, y, [{ id: 'a', text: 'Santai' }, { id: 'b', text: 'Normal' }], 'b', () => undefined, { w: 250, h: 66 }));
    root.add(slider(this, L + 900, y, 260, 0.6, () => undefined));
    root.add(toggle(this, L + 1120, y, true, () => undefined));
    root.add(toggle(this, L + 1220, y, false, () => undefined));
    const m = new Meter(this, L + 1450, y, 240, 20);
    m.set(0.62, false);
    root.add(m.container);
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
    root.add(label(this, L, y, 'Inside frames', 24, { align: 'left', color: TXT.soft, wrap: 140 }));
    const t1 = tile(this, L + 330, y + 20, 300, 140);
    t1.add(iconWell(this, -90, 0, 'perk_bell', 80));
    t1.add(title(this, 30, 0, 'Bell', 30));
    const t2 = tile(this, L + 660, y + 20, 300, 140, { selected: true });
    t2.add(iconWell(this, -90, 0, 'perk_tea', 80, { face: PAL.paper }));
    t2.add(title(this, 30, 0, 'Teh', 30));
    root.add([t1, t2]);
    root.add(tipCard(this, L + 1160, y + 20, 'trait_rushed', 'Runs out of patience fast and eats quickly, but tips big.', { width: 560, heading: 'New guests: In a hurry' }));
    root.add(ribbon(this, L + 1640, y + 20, 'Ribbon', { size: 36 }));
    y += 120;

    // The road.
    const run = Run.fromSave({ v: 2, seed: 1, rng: 1, mode: 'classic', difficulty: 'normal', night: 6, perks: [], results: [null, ...[1, 2, 3, 2, 1].map((s) => ({ coins: 400, goal: 300, passed: true, stars: s, served: 10, lost: 0, cheered: 1, guests: 20, bestStreak: 3, earned: { food: 1, tips: 1, streak: 1, cheer: 1 } }))], modifier: 'clear', modifierNight: 6, lastModifier: null });
    if (run) {
      const road = new NightRoad(this, W / 2 + 60, y + 10, run, { width: 1560, current: 6, focus: 7 });
      root.add(road.container);
    }
  }
}
