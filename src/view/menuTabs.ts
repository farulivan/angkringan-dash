/** The two tabs the title's menu and the pause share: the settings, and how to play. */
import Phaser from 'phaser';
import { PAL, TXT, label } from './theme';
import { chip, choice, pager, row, slider, tipCard, toggle } from './ui';
import { MENU, type MenuTab } from './menu';
import { settings, updateSettings, type Settings } from './settings';
import { sfx } from './audio';
import { LANGS, lang, setLang, stringsFor, t, type Lang } from './i18n';
import { TRAITS } from '../sim/content';

/** The settings as a menu tab: one row per setting, its control at the row's end. */
export function settingsTab(scene: Phaser.Scene): MenuTab {
  return {
    id: 'settings',
    icon: 'ui_settings',
    head: () => t().settings.title,
    build: (b) => {
      const s = settings();
      const rowH = 72;
      const gap = 12;
      let y = b.top + rowH / 2;
      const x = MENU.w / 2;
      const add = (name: () => string, control: (right: number, y: number) => Phaser.GameObjects.GameObject) => {
        const r = row(scene, x, y, name, { w: b.w, h: rowH, size: 26 });
        b.c.add(r);
        b.c.add(control(b.right - 14, y));
        y += rowH + gap;
      };
      // Each language is named in itself, so the switch reads even to someone who picked the wrong one.
      add(() => t().settings.language, (right, cy) => {
        const w = 212;
        return choice(scene, right - w - 5, cy, LANGS.map((l) => ({ id: l, text: stringsFor(l).langName })), lang(), (l: Lang) => setLang(l), { w, h: 54, gap: 10, size: 22, idle: 'paper' });
      });
      // Larger text than the screen alone asks for, for a TV across the room or for tired eyes.
      add(() => t().settings.textSize, (right, cy) => {
        const w = 140;
        const sizes = (['0', '1', '2'] as const).map((id) => ({ id, text: () => t().settings.textSizes[Number(id)] }));
        return choice(scene, right - w * 1.5 - 8, cy, sizes, String(s.textSize) as '0' | '1' | '2', (v) => updateSettings({ textSize: Number(v) as Settings['textSize'] }), { w, h: 54, gap: 8, size: 22, idle: 'paper' });
      });
      add(() => t().settings.music, (right, cy) => slider(scene, right - 150, cy, 280, s.music, (v) => updateSettings({ music: v, musicBeforeMute: undefined }), { track: PAL.paper }));
      let lastPing = 0;
      add(() => t().settings.sfx, (right, cy) =>
        slider(scene, right - 150, cy, 280, s.sfx, (v) => {
          updateSettings({ sfx: v, sfxBeforeMute: undefined });
          if (scene.time.now - lastPing > 120) {
            lastPing = scene.time.now;
            sfx(scene, 'pop');
          }
        }, { track: PAL.paper }),
      );
      add(() => t().settings.shake, (right, cy) => toggle(scene, right - 40, cy, s.shake, (v) => updateSettings({ shake: v })));
      add(() => t().settings.hints, (right, cy) => toggle(scene, right - 40, cy, s.hints, (v) => updateSettings({ hints: v })));
      // iPhones can't take a page fullscreen (adding the game to the home screen does it instead),
      // so the pill only shows where the browser can. It names what it switches to.
      if (scene.scale.fullscreen.available) {
        b.pills({
          text: () => (scene.scale.isFullscreen ? t().settings.window : t().settings.fullscreen),
          icon: 'ui_fullscreen',
          w: 290,
          onClick: () => {
            if (scene.scale.isFullscreen) scene.scale.stopFullscreen();
            else scene.scale.startFullscreen();
            scene.time.delayedCall(250, () => b.rebuild());
          },
        });
      }
    },
  };
}

/** The rules as a menu tab: tips a page at a time, then who to watch for. */
export function howToTab(scene: Phaser.Scene): MenuTab {
  let page = 0;
  return {
    id: 'howto',
    icon: 'ui_help',
    head: () => t().howTo.title,
    build: (b) => {
      const rows: [string, string][] = [
        ['ui_guests', t().howTo.seat],
        ['menuIcon', t().howTo.order],
        ['ticket', t().howTo.cook],
        ['dish_bakmigodhog', t().howTo.serve],
        ['dirty', t().howTo.wash],
        ['mood_sunny', t().howTo.sunny],
        ['mood_grumpy', t().howTo.grumpy],
        ['flame', t().howTo.streak],
      ];
      const gap = 12;
      const cards = rows.map(([icon, text]) => tipCard(scene, MENU.w / 2, 0, icon, text, { width: b.w, size: 22, mark: false, role: 'sheet' }));
      // The traits row comes after the last tip. As many as fit go on a page; the page dots sit
      // where the pills would, since this tab has none.
      const traitsH = 52;
      const bottom = b.pillY - 34;
      const room = bottom - b.top;
      const heights = [...cards.map((cd) => cd.cardH), traitsH];
      const pages: number[][] = [[]];
      let used = 0;
      heights.forEach((h, i) => {
        if (used + h > room && pages[pages.length - 1].length) {
          pages.push([]);
          used = 0;
        }
        pages[pages.length - 1].push(i);
        used += h + gap;
      });
      page = Math.min(page, pages.length - 1);
      let y = b.top;
      cards.forEach((cd, i) => {
        if (!pages[page].includes(i)) {
          cd.destroy();
          return;
        }
        cd.setY(y + cd.cardH / 2);
        b.c.add(cd);
        y += cd.cardH + gap;
      });
      // Who to watch for: the guest traits as chips, after the last tip.
      if (pages[page].includes(cards.length)) {
        const traits = [TRAITS.rushed, TRAITS.chatty, TRAITS.star];
        const cy = y + traitsH / 2 - 4;
        const watch = label(scene, 0, cy, t().howTo.watchFor, 22, { color: TXT.soft, weight: '600', align: 'left' });
        const chips = traits.map((tr) => chip(scene, 0, cy, t().trait[tr.id].name, { icon: tr.icon, tone: 'lilac', size: 20 }));
        let x = b.left;
        watch.x = x;
        x += watch.width + 14;
        for (const ch of chips) {
          ch.x = x + ch.chipW / 2;
          x += ch.chipW + 10;
        }
        // Centred under the tips when the row fits, otherwise from the left edge.
        const shift = Math.max(0, (b.w - (x - 10 - b.left)) / 2);
        for (const o of [watch, ...chips]) o.x += shift;
        b.c.add([watch, ...chips]);
      }
      if (pages.length > 1) {
        b.c.add(pager(scene, MENU.w / 2, b.pillY, pages.length, page, (i) => {
          page = i;
          b.rebuild();
        }));
        const turn = (d: number) => () => {
          const next = Phaser.Math.Clamp(page + d, 0, pages.length - 1);
          if (next === page) return;
          page = next;
          b.rebuild();
        };
        const left = turn(-1);
        const right = turn(1);
        scene.input.keyboard?.on('keydown-LEFT', left);
        scene.input.keyboard?.on('keydown-RIGHT', right);
        b.c.once('destroy', () => {
          scene.input.keyboard?.off('keydown-LEFT', left);
          scene.input.keyboard?.off('keydown-RIGHT', right);
        });
      }
    },
  };
}
