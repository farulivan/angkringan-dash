# Angkringan Dash

A cozy time-management game set at an angkringan, the Javanese street stall that sells rice packets, satay and hot drinks from a pushcart late into the night. You play Rabbit at Sareh Dahar, one such stall: seat animal guests, take their orders to Panda, serve, collect the bill and wash up, night after night. The game is in English and Bahasa Indonesia.

![Rabbit working a busy night at the Sareh Dahar angkringan](docs/screenshot.jpg)

## Features

- **Moods spread.** Sunny guests calm the tables next to them. Grumpy guests make their neighbors lose patience faster. Seat a grumpy group beside a sunny one and they cheer up for bonus coins. If a group storms off, the tables around them get upset too. Where you seat people is a small puzzle.
- **Prompt service pays.** Take an order, serve a plate or collect a bill while the gold ring around the guest's bubble is still running, and your tip streak climbs (up to ×1.6 on tips, ×1.8 with the Stall Cat perk). Keep someone waiting and it resets. Quiet spells don't count against you.
- **Guests with personalities.** *In a Hurry* guests are impatient but tip big. *Chatty* guests are patient but tie up a table. A *Celebrity* spreads double cheer and tips double, and the *Food Critic* is very impatient but pays triple.
- **Roguelite nights.** Pick one of three perks after each night (14 perks, some stack). The stall opens with two tables, and New Table is one of the three until all six are built. A group that finds the line full turns back and comes back once there's room, a heart short of full, so a stall short of seats keeps people waiting. After a night when the line backed up, the night report suggests a New Table. From night 3 every night rolls an event, with the harder ones held back until later in a run: Drizzle, Full Moon, Damp Charcoal, New Year's Eve, Star Sighting, Rush Hour, Tour Bus, Food Critic, or a calm Clear Skies.
- **A stall that grows.** A run starts from the cart, two tables and one bare bulb. Every perk adds something you can see in the stall, from teapots on the tables and stools for the line to a tip box, a radio corner, a goat busker and the stall cat, and on its first night it pops in with its name. Decor comes as the run earns stars: plants, potted flowers, a perkutut in its cage, a regular's becak, the shops across the street open late and decoration flags along the line. The night report shows the piece the night's stars brought, or how many stars the next one takes, and each piece pops in on the night after.
- **Stars.** One star clears a night. Three stars come easily on the first nights and take real skill by the last.
- **A long, gentle climb.** A classic run is 15 nights, after a short tutorial that new players get first. The early nights are small and forgiving, and each night brings one more group, a little sooner and a little less patient, and now and then something new: a dish, grumpy guests, then guests with a personality. You can retry a night as often as you like. Endless starts at night 1 and keeps getting busier until you fail a night. Both come in Relaxed and Normal.
- **Phones, tablets and laptops.** The stall fills the screen whatever its shape, and the camera comes as close as the screen allows. Text, the HUD, menus and the marks over guests and tables grow until they read comfortably, and the Text size setting goes larger still, for a TV across the room. On a phone the pause and sound buttons are easier to hit. Added to the home screen, it opens without the browser's bars, and on Android fullscreen and sideways.
- **Two languages.** The game asks for English or Bahasa Indonesia on first launch, and Settings switches between them at any time, even mid-night. Food that loses its meaning in English keeps its Indonesian name in both (Nasi Kucing, Kopi Joss, Teh Nasgitel).
- **Quality of life.** A tutorial that walks you through every step, a tooltip that says what a click will do, a task queue you can cancel by clicking its number, auto-pause when the window loses focus, a run that saves at the start and end of every night, and settings for language, text size, music, sound, screen shake and hints.

## How to play

1. Drag a group from the line onto a free table with enough seats (or click the group, then the table).
2. Menu bubble: click the table to take the order.
3. Click the stall to hand the order to Panda. When the plate shows up on the counter, click the stall (or the plate) to pick it up.
4. Click the table to serve. Coin bubble: click again to get paid.
5. Carry dirty dishes to the wash station. Rabbit has two hands.

On a phone or tablet, tap wherever these steps say click. You can queue up to six clicks. The numbered markers show the order, and clicking a number cancels that task.

| Key | Action |
| --- | --- |
| Right-click or `Esc` | Drop the selected group |
| `Esc` or `P` | Pause |
| `Esc` on the title | Close the open panel |
| `Q` and `E` | Switch tabs in the menu |
| `Enter` | The main button (Continue or Play on the title, Start, Resume, Next night) |
| `1`, `2`, `3` | Take a perk |

## Getting started

Requires Node.js 22.12 or newer and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev           # http://localhost:5173
pnpm test          # rules tests and bot balance checks
pnpm balance       # the same tests, printing the bot's balance report
pnpm typecheck
pnpm lint          # oxlint
pnpm check         # types, lint and tests
pnpm build         # static build in dist/
pnpm preview       # serve dist/ locally
```

The stall's second place, the Pine Forest, is being tested, and nothing in the game leads there yet. Adding `?place=forest` to the address plays it, on the live site and in development: start a new run from the title. In development, `&night=8` starts that run on night 8, with the perks a bot picked on the way there.

The build uses relative paths, so `dist/` plays from any folder or static host. For itch.io, zip the contents of `dist/` (with `index.html` at the top of the zip) and upload it as an HTML5 game with a 16:9 viewport.

## Hosting

`wrangler.jsonc` puts the game at https://angkringan.farulivan.com as a Cloudflare Worker that serves only files, the ones in `dist/`. `public/_headers` sets the caching: the game's code in `bundle/` has names made from its contents, so browsers keep it for a year, while `index.html` and the art, sound and fonts in `assets/` are checked for a newer copy on every visit.

Cloudflare builds and deploys every merge to `main` by itself. The build is set up once in the dashboard, under the Worker's **Settings → Build**:

| Setting         | Value                                                            |
| --------------- | ---------------------------------------------------------------- |
| Git branch      | `main`                                                           |
| Build command   | `corepack pnpm install --frozen-lockfile && corepack pnpm build` |
| Deploy command  | `./node_modules/.bin/wrangler deploy`                            |
| Preview command | `./node_modules/.bin/wrangler preview`                           |
| Build variable  | `SKIP_DEPENDENCY_INSTALL` = `1`                                  |

Cloudflare's builder comes with an older pnpm than the one `package.json` pins, so the variable turns its own install off and the build command fetches the pinned pnpm through Corepack. With **Enable Preview Builds** on, every pull request also gets a public address of its own on `workers.dev`.

To serve a build locally the way Cloudflare will, headers included: `pnpm build && pnpm exec wrangler dev`.

## Checks

GitHub Actions (`.github/workflows/ci.yml`) runs `pnpm check` and `pnpm build` on every pull request and on `main` after each merge. On a pull request, dependency review also fails any new or upgraded package with a known vulnerability of moderate severity or worse.

Dependabot (`.github/dependabot.yml`) opens update pull requests once a month, only for releases at least a week old, and right away for a security fix. pnpm runs no install scripts here and refuses a release published with less proof of origin than the ones before it (`pnpm-workspace.yaml`).

These are set in the repository's settings on GitHub, not in any file:

| Setting                         | Value                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Merging                         | merge commits only, titled after the pull request; the branch is deleted once merged                    |
| Rule on `main`                  | changes only through a pull request whose Check and Dependency review pass; no force-push, no deletion  |
| Actions                         | GitHub's own actions only, pinned to a commit; a pull request from a fork waits for approval            |
| Dependabot                      | alerts, security updates and malware alerts                                                             |
| Code scanning                   | CodeQL, default setup                                                                                   |
| Secret scanning                 | on, with push protection: a push that contains a key or a token is refused                              |
| Private vulnerability reporting | on, as [`SECURITY.md`](SECURITY.md) explains                                                            |

The owner can still merge a pull request past a failing check, for an emergency such as an outage of GitHub Actions, but nobody can push to `main` directly.

## Project structure

```
src/
  main.ts              Loads the font and starts Phaser.
  sim/                 Pure TypeScript game rules. No Phaser imports.
    content.ts         Dishes, guest traits, perks, events, difficulty, tuning: what every place shares.
    places/            Where the stall can stand. town.ts has the nights, menu, perks, decor and guests of Town Park, townLayout.ts its floor plan in centimetres and the routes guests walk. forest.ts and forestLayout.ts are the Pine Forest's.
    layout.ts          What a floor plan is made of: tables and benches, the line, the campfire, the stops on the way out, the walkway graph.
    shift.ts           One night: guests, patience, mood contagion, streak, kitchen, the campfire, Rabbit's task queue.
    run.ts             Classic/endless runs, perks, events, save/restore. Everything derives from one seed.
    stall.ts           What a run has built: its tables, how far each perk has gone, the decor its stars earned.
    rng.ts             Seeded PRNG whose state saves with the run.
    bot.ts             Greedy player used by the balance test.
  view/                Phaser 4 rendering, input and audio.
    assets.ts          Manifest of every file the game loads.
    art.ts             Textures drawn in code: soft particles, hearts, coins, speech bubbles.
    diorama.ts         The stall on an ordinary evening, behind the title and the screens between nights.
    devStall.ts        What the address picks: ?place=forest for a new run, on the live site too. In development also ?night= for a new run, ?stall= for a given stall and its perks, ?event= for tonight's event, ?reveal= for the reveal of a perk or a piece of decor.
    campfire.ts        The campfire on screen: its flames, its gauge, and Rabbit putting a log on.
    campSound.ts       What the camp sounds like all night: the fire, the spring, crickets, wind and chimes.
    campPerks.ts       The forest's perks in use: a ginger drink for everyone who sits down, sarongs for cold guests, the basket on Rabbit's back, Panda's drum, and the songs by the fire.
    wayOut.ts          Guests leaving the forest in file, with a photo or a box of snacks on the way.
    weather.ts         Rain and fireworks for the Drizzle and New Year's Eve events.
    i18n/              English and Indonesian strings, and the live language switch.
    hud.ts, fx.ts      Top bar, hint banner, floating text, coins, particles.
    ui.ts, deco.ts     The UI kit: buttons, rows, tabs, tags, panels, and the ribbon and awning.
    menu.ts            The tabbed menu panel the pause, the perk pick and the title's buttons open.
    menuTabs.ts        The Settings and How to play tabs, on the title and in the pause.
    size.ts, screen.ts The design frame, what the screen shows around it, and UI pinned to its edges.
    theme.ts           Resolution, palette, font stack and draw depths.
    audio.ts           Sound effect volumes and pitch variation.
    synth.ts           Sounds worked out in code: the forest's effects, its camp's loops, and the strings in its music.
    music/             Background music, generated live with WebAudio: the player and the stings, the instruments in band.ts, and a tune for each place.
    settings.ts        Player settings (localStorage).
    save.ts            Records and the run in progress (localStorage).
    fatal.ts           The screen for a crash, lost graphics or a browser without WebGL 2.
    scenes/            Boot, Language (first launch), Title, Shift (gameplay), Upgrade (perk pick), RunEnd.
  view3d/              The 3D stall the nights are played in (three.js), drawn under Phaser's canvas.
    world.ts           The stall on screen: puts up the place, then animates it, Rabbit and the guests.
    mist.ts            The mist in the clearing on a misty night, drawn over the finished picture from its depth.
    places/            What each place looks like, built from its floor plan and what the run has built.
    site.ts            The steps every place shares: the cart, the tables, setting things down on the floor plan.
    reveal.ts          Pops in tonight's new perk or decor piece by piece.
    plan.ts            The camera, shared heights and the click boxes. No DOM, so tests can load it.
    picking.ts         Turns a click into a target: a ray against boxes, then a careful snap.
    portraits.ts       Guests' 3D heads and the decor rendered to textures, for the tags over waiting plates and the night report.
    actors/            Characters, built from rounded shapes in code. species.ts has each animal's head, parts.ts the ears, horns and tails that go on it, outfits.ts what everyone wears, and gear.ts the packs, headlamps, neckerchiefs and berets of the event nights. spacing.ts keeps guests who walk the same way a step apart.
    env/               Everything else, built the same way: the cart, the furniture, the food, perks and decor. dishes.ts has what's served, forest.ts the Pine Forest's plants and stones, camp.ts its tents, trail and spring, campPerks.ts and stops.ts its perks, forestDecor.ts, jeep.ts and tentLights.ts its decor, cold.ts, torches.ts and headlamps.ts what its events add, flames.ts and motes.ts anything that burns or glows, wicker.ts anything woven, valley.ts the view from the ridge.
tests/shift.test.ts    Rules tests, and what every place has to have.
tests/forest-perks.test.ts  What each of the Pine Forest's own perks does to a night.
tests/balance/         The bot's balance report, a file for each place and speed so they play side by side.
tests/iso-ux.test.ts   Layout checks for the diagonal camera: each screen's framing, click sizes, HUD clearance and overlapping marks, from phones to TVs.
tests/ui-consistency.test.ts  Screens take every colour and font from the UI kit.
tests/routes.test.ts   Guests walk in, out of line, back from a full line and away from their tables round the furniture, the decor, the perks and each other.
tests/spacing.test.ts  Guests leaving the same way keep apart, and nobody waits for good.
tests/sounds.test.ts   No sound made in code clips, clicks or jumps where it loops.
```

The simulation runs at a fixed 60 Hz step and never touches Phaser. The view reads its state each frame and turns its events into sound and effects. That split is what makes the bot balance test possible. A frame can run none, one or two steps, so the view draws Rabbit between the last two, as far as the clock is into the next one, and Rabbit walks smoothly at any refresh rate.

## Text

Every word the player reads is in `src/view/i18n/en.ts` and `src/view/i18n/id.ts`, keyed the same way, so a string missing from either file fails the type check. The sim has no text at all: dishes, perks, events and traits are looked up by id. The Indonesian is written from the meaning of each English line, addresses the player as "kamu", and keeps the words Indonesian players already use in English (perk, streak, tips).

A label or chip built from a function (`chip(scene, x, y, () => t().hud.tipStreak, …)`) rewrites itself when the language changes, which is how Settings can switch languages without restarting a night.

## Art

The stall and everyone in it are 3D, built in code (see below). The flat art is the UI's: dish, perk and event icons, emotes and buttons, as SVG under `public/assets/art` grouped as `food`, `ui`, `perk`, `event` and `fx`. Soft particles, hearts, coins and speech bubbles are drawn in code in `src/view/art.ts`.

Texture keys match the file names, and `src/view/assets.ts` lists them all. To change a piece, open the SVG in Figma or Inkscape, edit it, keep the canvas size (positions in the code assume it) and reload. To use a PNG instead, load it under the same key in `queueAssets` in `src/view/assets.ts`.

The world is 3D. The stall, furniture, dishes and characters are built in code from rounded shapes in `src/view3d`, with no model files. Parts that share a finish share one material, scenery is merged into a few meshes, and each character is one skinned mesh per finish, so a full house stays at a few hundred draw calls. Light comes from a lavender sky, a soft moon that casts the shadows, and warm point lights: at the cart, the tables and the lamp post in Town Park, and at the cart, the campfire, the trail's lamp and its lanterns in the Pine Forest. Phaser draws the HUD, bubbles and menus on a transparent canvas on top, placed with the camera's projection.

A guest is an animal's head on the body everyone shares, in an outfit from the place's list. When the top or the hat is close to the colour of the fur, the guest wears another outfit from that list, so nobody blends into their clothes (`guestOutfit` in `src/view3d/actors/outfits.ts`).

The Pine Forest's leaves and grass share one material that sways with the wind, and its floor is one mesh with a painted map of where it's worn, mossy or in shade. The valley under the ridge is a small model of its own, about twice as far from the camera as the clearing. Its light is painted into its colours, and no lamp in the clearing reaches it. Plants and stones are scattered from fixed seeds, clear of every route Rabbit and the guests take.

The forest's own events show in the clearing or on the guests. On a misty night the mist reaches up to the tabletops and only the hilltops stand out of the valley. On a Cold Snap frost covers everything the campfire doesn't warm, and guests outside its warmth breathe out small clouds. When the fire goes out, the frost closes in on it. On a Campfire Night the logs stand in a cone and three torches light the edges. Hikers wear headlamps and carry packs, and scouts come in uniform.

The screens around the nights (title, language, perks, run end) show the stall on an ordinary evening, from `src/view/diorama.ts`: guests eating, a group in line, and Rabbit serving one table in a loop. The perk pick and the run's end show the stall as the run has built it, and the title and language screens show it with every perk. The face on the tag over a waiting plate is that guest's 3D head, rendered to a texture the first time it's needed, and the night report pictures a piece of decor by rendering its model the same way (`src/view3d/portraits.ts`).

## Music and sound

The music is generated live in `src/view/music`, and each place has its own tune. Town Park's is a lo-fi loop in D major pentatonic with a pad, a kalimba-style melody, bass and soft percussion. The Pine Forest's is slower, with a bamboo flute over a zither and a gong. The flute's phrases are written out, several for each part of the song, and it picks another one every time round. A guitar plays along while Campfire Songs has somebody singing. In both tunes bass, shaker and drums fade in as the stall gets busier, and both are in D, so the stings that open a night and win one fit either: a rising run up the D major chord that rings out like a bell, and a higher one that lands on a soft Dmaj9. The music runs on Phaser's AudioContext, so it starts on the first click like the sound effects.

Most sound effects are CC0 files listed in `CREDITS.md`. The ones only the Pine Forest needs are worked out in code by `src/view/synth.ts` as its first night loads: a log landing, the fire going out and catching again, the bamboo drum, the camera, a drink being poured. So is what goes on there all night, which `src/view/campSound.ts` plays: water, crickets, wind in the pines and the campfire. The fire is as loud as its flames are tall and crackles less as they sink, so you can hear it burning down.

## Balance

`pnpm balance` plays 30 classic runs in each place, from night 1 to the end, with three bots: a fast one (0.45 s reaction), a steady one (1 s) and one that plays about as fast as a person does (2 s). Each run goes the way a player's would: tonight's event, the three perks the run offers after each night, and one the bot picks. It builds a table when guests waited long in line or left angry the night before, and otherwise takes the most useful perk on offer, by a fixed ranking. For every night the report prints coin percentiles, win rate, star spread, guests lost, groups that turned back from a full line, how long groups waited in line, how many tables the stall had and how long the night ran. Then it prints the night a run's stars reach each decoration's threshold, and wins by night for a bot that builds every table first and one that never builds any.

Town Park's goals are read for the 2 s bot. It clears nights 1 to 5 every time, then a little less often, down to about three runs in four on the last night. It takes three stars on night 1 almost every time and less and less often after it, until only its best runs get them: 4 in 90 over the last three nights. From night 11 the three-star coins are also read for the 1 s bot, which takes three stars on about half of nights 10 to 13 and a third of the last two. The faster bots clear nearly every night, and the fastest still takes three stars on most of them. At 2 s, a stall that never builds a table clears fewer of the nights from night 10 on than one that builds every table first. At the faster speeds both do about as well.

In the Pine Forest each line also says how many logs the campfire got and how often it went out, and the 2 s bot plays a second time without ever feeding it. Its nights are a step harder than Town Park's. The 2 s bot clears the first seven every time and the last one in 19 runs of 30, against 22 in Town Park. Without a log all night it still clears nights 1 to 3 every time, then about every other night 9, and 15 of the last 90. A stall there starts with one grill where Town Park's has two, and the hill's own dishes take longer to cook, so Extra Grill is worth having.

Re-run the report after changing anything in `content.ts`, `layout.ts` or `places/`.

## Saved data

Everything lives in `localStorage`: `angkringandash:settings` (including the language), `angkringandash:best` (records), `angkringandash:run` (run in progress) and `angkringandash:seen` (one-time flags, such as having finished the tutorial). Clearing site data resets the game and brings back the language picker.

## Tech stack

Phaser 4.2, three.js r187, TypeScript 7, Vite 8 and Vitest 5.

## Credits

Most sound effects are by Kenney, a few are by rubberduck, and the fonts are Fredoka and Barlow. All of them are free for commercial use. The game is built on Phaser and three.js. Sources and licenses are in [CREDITS.md](CREDITS.md).

## License

Copyright © 2026 Farul Ivan. All rights reserved. The source is public to read, not to reuse. See [LICENSE](LICENSE). Third-party assets keep their own licenses, listed in [CREDITS.md](CREDITS.md).
