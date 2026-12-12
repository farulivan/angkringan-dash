import Phaser from 'phaser';
import { BootScene } from './view/scenes/BootScene';
import { TitleScene } from './view/scenes/TitleScene';
import { ShiftScene } from './view/scenes/ShiftScene';
import { UpgradeScene } from './view/scenes/UpgradeScene';
import { RunEndScene } from './view/scenes/RunEndScene';
import { LanguageScene } from './view/scenes/LanguageScene';
import { H, W } from './view/theme';
import { t } from './view/i18n';
import { catchCrashes, hasWebGL2, onFatal, showFatal } from './view/fatal';

catchCrashes();

async function boot() {
  // Canvas text needs the fonts ready before the first frame: Barlow for text, Fredoka for titles.
  const faces = [
    new FontFace('Fredoka', 'url(assets/fonts/Fredoka.ttf)', { weight: '300 700' }),
    new FontFace('Barlow', 'url(assets/fonts/Barlow-Medium.ttf)', { weight: '500' }),
    new FontFace('Barlow', 'url(assets/fonts/Barlow-SemiBold.ttf)', { weight: '600' }),
    new FontFace('Barlow', 'url(assets/fonts/Barlow-Bold.ttf)', { weight: '700' }),
  ];
  await Promise.all(
    faces.map((f) =>
      f.load().then(
        (loaded) => document.fonts.add(loaded),
        // A missing font falls back to the system one.
        () => undefined,
      ),
    ),
  );

  // Without WebGL 2 the 3D stall can't be drawn, and reloading won't change that.
  if (!hasWebGL2()) {
    showFatal(t().boot.noWebgl, { reload: false });
    return;
  }

  const scenes: Phaser.Types.Scenes.SceneType[] = [BootScene, LanguageScene, TitleScene, ShiftScene, UpgradeScene, RunEndScene];
  // The UI kit's component sheet, for design reviews (`?uikit`). Loaded only by the dev server,
  // so it never ships in a build.
  if (import.meta.env.DEV) scenes.push((await import('./view/scenes/UiKitScene')).UiKitScene);

  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    width: W,
    height: H,
    // The 3D world draws on a canvas underneath, so Phaser's canvas must let it show through.
    transparent: true,
    scale: {
      // The design frame stays whole and the canvas grows past it to fill any screen shape: more
      // width on a long phone, more height on a 4:3 tablet. Scenes centre the frame (screen.ts).
      mode: Phaser.Scale.EXPAND,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      // Fullscreen takes the element holding both canvases, or the 3D world would be left behind.
      fullscreenTarget: 'game',
    },
    render: { antialias: true, roundPixels: false },
    input: { activePointers: 2 },
    scene: scenes,
  });

  // Mobile browsers change the visible area without a window resize (toolbars sliding away, a
  // rotation that settles late), so measure again whenever it changes.
  const remeasure = () => {
    game.scale.getParentBounds();
    game.scale.refresh();
  };
  window.visualViewport?.addEventListener('resize', remeasure);
  // If the page loses focus and the browser never says it came back, Phaser keeps its clock
  // capped and its audio suspended. A touch or click on the game means it has focus.
  window.addEventListener('pointerdown', () => {
    if (!game.loop.inFocus) game.events.emit(Phaser.Core.Events.FOCUS);
  });
  // On a phone, going fullscreen also turns the game sideways where the browser allows it.
  game.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, () => {
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    orientation?.lock?.('landscape').catch(() => undefined);
  });

  // Behind the fatal screen, stop the frames and the music (it runs on Phaser's AudioContext).
  onFatal(() => {
    game.loop.sleep();
    if ('context' in game.sound) void (game.sound as Phaser.Sound.WebAudioSoundManager).context.suspend();
  });

  document.getElementById('loading')?.remove();
  // Handy for poking at the game from the console while developing.
  if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
}

boot().catch((err) => {
  console.error(err);
  showFatal(t().boot.error);
});
