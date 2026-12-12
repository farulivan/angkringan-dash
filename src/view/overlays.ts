import Phaser from 'phaser';
import { DEPTH, H, TXT, W, label } from './theme';
import { button, card, chip, choice, dimmer, frame, iconButton, slider, tipCard, toggle, type Frame, type FrameOpts } from './ui';
import { settings, updateSettings, type Settings } from './settings';
import { fitPanel } from './screen';
import { sfx } from './audio';
import { LANGS, bindLang, lang, setLang, stringsFor, t, type Lang, type Text } from './i18n';
import { TRAITS } from '../sim/content';

export interface Modal {
  container: Phaser.GameObjects.Container;
  frame: Frame;
  /** Top edge of the frame. */
  top: number;
  /** Where content can start, below the ribbon. */
  body: number;
  /** Bottom edge of the frame, where the main button sits. */
  bottom: number;
  close: () => void;
}

/**
 * The kit's modal: a dimmer and a frame with its title on the ribbon. Click outside or the round
 * close button to close it, unless it's not closable.
 */
export function modal(scene: Phaser.Scene, w: number, h: number, title: Text, onClose?: () => void, opts: { closable?: boolean } & Omit<FrameOpts, 'title'> = {}): Modal {
  const c = scene.add.container(0, 0).setDepth(DEPTH.overlay + 10);
  const dim = dimmer(scene, 0.6);
  const f = frame(scene, W / 2, H / 2, w, h, { ...opts, title });
  c.add([dim, f.container]);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    scene.tweens.add({ targets: c, alpha: 0, duration: 160, onComplete: () => c.destroy() });
    onClose?.();
  };
  if (opts.closable !== false) {
    c.add(iconButton(scene, f.right - 40, f.top + 40, 'ui_close', close, { r: 24 }));
    dim.on('pointerup', close);
  }
  fitPanel(scene, c, f);
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 180 });
  return { container: c, frame: f, top: f.top, body: f.body, bottom: f.bottom, close };
}

export function openSettings(scene: Phaser.Scene, onClose?: () => void) {
  const m = modal(scene, 1000, 684, () => t().settings.title, onClose);
  const c = m.container;
  const s = settings();
  // Names on the left; every control keeps to one right edge, inside the well's padding.
  const wellW = 880;
  const pad = 36;
  const rowX = W / 2 - wellW / 2 + pad;
  const right = W / 2 + wellW / 2 - pad;
  const top = m.body + 4;
  const rows = 6;
  const step = 84;
  c.add(card(scene, W / 2, top + (rows * step) / 2 - 6, wellW, rows * step + 16, 'well'));
  let y = top + step / 2 - 6;
  const name = (text: () => string) => c.add(label(scene, rowX, y, text, 28, { align: 'left', weight: '600' }));

  // Each language is named in itself, so the switch reads even to someone who picked the wrong one.
  name(() => t().settings.language);
  c.add(choice(scene, right - 243, y, LANGS.map((l) => ({ id: l, text: stringsFor(l).langName })), lang(), (l: Lang) => setLang(l), { w: 236, h: 60, gap: 14, size: 24 }));
  y += step;
  // Larger text than the screen alone asks for, for a TV across the room or for tired eyes. The
  // whole UI re-lays itself at once, this panel included.
  name(() => t().settings.textSize);
  const sizes = (['0', '1', '2'] as const).map((id) => ({ id, text: () => t().settings.textSizes[Number(id)] }));
  const pickSize = (v: '0' | '1' | '2') => updateSettings({ textSize: Number(v) as Settings['textSize'] });
  c.add(choice(scene, right - 267, y, sizes, String(s.textSize) as '0' | '1' | '2', pickSize, { w: 170, h: 60, gap: 12, size: 24 }));
  y += step;
  name(() => t().settings.music);
  c.add(slider(scene, right - 150, y, 300, s.music, (v) => updateSettings({ music: v, musicBeforeMute: undefined })));
  y += step;
  name(() => t().settings.sfx);
  let lastPing = 0;
  c.add(
    slider(scene, right - 150, y, 300, s.sfx, (v) => {
      updateSettings({ sfx: v, sfxBeforeMute: undefined });
      if (scene.time.now - lastPing > 120) {
        lastPing = scene.time.now;
        sfx(scene, 'pop');
      }
    }),
  );
  y += step;
  name(() => t().settings.shake);
  c.add(toggle(scene, right - 38, y, s.shake, (v) => updateSettings({ shake: v })));
  y += step;
  name(() => t().settings.hints);
  c.add(toggle(scene, right - 38, y, s.hints, (v) => updateSettings({ hints: v })));

  // iPhones can't take a page fullscreen (adding the game to the home screen does it instead),
  // so the button only shows where the browser can.
  const canFull = scene.scale.fullscreen.available;
  if (canFull) {
    // Label for what the button switches to. Read on every press, since the switch is asynchronous.
    let goingFull = !scene.scale.isFullscreen;
    const fs = button(scene, W / 2 - 160, m.bottom, () => (goingFull ? t().settings.fullscreen : t().settings.window), () => {
      if (scene.scale.isFullscreen) scene.scale.stopFullscreen();
      else scene.scale.startFullscreen();
      goingFull = !goingFull;
      fs.setLabel(goingFull ? t().settings.fullscreen : t().settings.window);
    }, { w: 290, h: 76, size: 28, variant: 'secondary', icon: 'ui_fullscreen' });
    c.add(fs);
  }
  c.add(button(scene, canFull ? W / 2 + 160 : W / 2, m.bottom, () => t().settings.done, m.close, { w: 290, h: 76, size: 28, icon: 'ui_check' }));
  return m;
}

/** The rules as tip cards in two columns, used from the title screen. */
export function openHowToPlay(scene: Phaser.Scene, onClose?: () => void) {
  const rows: [string, () => string][] = [
    ['ui_guests', () => t().howTo.seat],
    ['menuIcon', () => t().howTo.order],
    ['ticket', () => t().howTo.cook],
    ['dish_bakmigodhog', () => t().howTo.serve],
    ['dirty', () => t().howTo.wash],
    ['mood_sunny', () => t().howTo.sunny],
    ['mood_grumpy', () => t().howTo.grumpy],
    ['flame', () => t().howTo.streak],
  ];
  const colW = 620;
  const gap = 24;
  const cards = rows.map(([icon, text]) => tipCard(scene, 0, 0, icon, text, { width: colW, size: 22, mark: false }));
  // The frame fits the grid: four rows, the traits under them, the button on the bottom edge.
  const gridH = [0, 1, 2, 3].reduce((sum, r) => sum + Math.max(cards[r * 2].cardH, cards[r * 2 + 1].cardH) + 18, 0);
  const m = modal(scene, 1400, Math.min(980, 71 + gridH + 150), () => t().howTo.title, onClose);
  const c = m.container;
  // Two columns, each row as tall as its taller card, so the grid stays even.
  const place = () => {
    let y = m.body + 4;
    for (let r = 0; r < 4; r++) {
      const pair = [cards[r * 2], cards[r * 2 + 1]];
      const h = Math.max(...pair.map((p) => p.cardH));
      pair.forEach((p, i) => p.setPosition(W / 2 + (i === 0 ? -1 : 1) * (colW / 2 + gap / 2), y + h / 2));
      y += h + 18;
    }
    return y;
  };
  let end = 0;
  cards.forEach((p) => c.add(p));

  // Who to watch for: the guest traits as chips.
  const traits = [TRAITS.rushed, TRAITS.chatty, TRAITS.star];
  const row = scene.add.container(0, 0);
  c.add(row);
  const watch = label(scene, 0, 0, () => t().howTo.watchFor, 24, { color: TXT.soft, weight: '600', align: 'left' });
  const chips = traits.map((tr) => chip(scene, 0, 0, () => t().trait[tr.id].name, { icon: tr.icon, tone: 'lilac', size: 22 }));
  row.add([watch, ...chips]);
  const layoutRow = () => {
    const y = Math.min(end + 18, m.bottom - 74);
    let x = W / 2 - (watch.width + chips.reduce((s, ch) => s + ch.chipW + 12, 0) + 6) / 2;
    watch.setPosition(x, y);
    x += watch.width + 18;
    for (const ch of chips) {
      ch.setPosition(x + ch.chipW / 2, y);
      x += ch.chipW + 12;
    }
  };
  // The cards re-wrap when the language changes (their own listeners run first), so the grid
  // and the trait row are laid out again after them.
  bindLang(row, () => {
    end = place();
    layoutRow();
  });
  c.add(button(scene, W / 2, m.bottom, () => t().howTo.gotIt, m.close, { w: 300, h: 76, icon: 'ui_check' }));
  return m;
}

