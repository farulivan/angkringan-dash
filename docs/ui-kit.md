# UI kit

Every screen's interface in Angkringan Dash, from the HUD and coaching tips to the menu panel and the night report, is built from one small kit: the tokens in `src/view/theme.ts`, the components in `src/view/ui.ts`, the menu panel in `src/view/menu.ts` and the decorations in `src/view/deco.ts`. A screen never draws its own chrome or picks its own colours, so everything looks like it came from the same set. `tests/ui-consistency.test.ts` enforces it.

Run the dev server and open `/?uikit` to see every token and component on one sheet.

## Look

Flat pastel shapes with no outlines, in the palette of the 3D stall, layered like cut paper. No gradients, no shine stripes, no blurred shadows, no glow behind chrome. A layer reads by its colour against the one under it and by one flat offset shadow.

The kit has one sewn edge: a dashed coral stitch, like the stall's cloth. A screen gets one, on its outermost large surface, which is a frame or the menu panel. Small parts (HUD plates, tips, rows, chips, bubbles) and anything inside a stitched surface stay plain, and a pick shows as a honey fill, never a ring. Kept that rare, the stitch still marks the one surface that holds the screen.

Ribbons and sticker tags lean a little. Text on cards and buttons stays level.

## Type

| Font | For | Weights |
| --- | --- | --- |
| Fredoka (`title()`) | Anything read at a glance: logo, titles, card titles, big numbers, button labels, floating numbers | 600 |
| Barlow (`label()`) | Anything read as text: rows, descriptions, captions, tips, tooltips, chips | 500 body, 600 labels, 700 values |

Sizes in game pixels at 1920×1080 (`TYPE`): logo 88, screen title 56, card title or big number 40, button 30, body 28, row 24. Nothing is smaller than **20**; `label()` warns in dev when something is.

Text on a card has no stroke and no shadow. Only text drawn straight over the 3D world (floating coins, table notes) gets an ink stroke, so it stays readable over a busy scene.

## Colour

`PAL` holds fills, `TXT` holds text colours, and `FX` holds the world's particles, rings and auras.

| Role | Tokens |
| --- | --- |
| Card face; wells, rows and tabs, from light to deep; keylines | `paper`; `well`, `paperDeep`, `tan`; `keyline` |
| The stitch | `stitch` |
| Text, and the outlines of icon art | `ink`, `inkSoft`, `inkFaint` |
| Secondary pills, the open tab, HUD buttons | `plum`, `plumDeep` |
| Dimmers and the flat shadow | `night` (always with alpha) |
| Money, goals, the main action, a pick | `honey`, `honeyDeep`, `honeySoft` |
| A good outcome | `mint`, `mintDeep`, `mintSoft` |
| The stall's own colour; anything that needs you or went wrong | `coral`, `coralDeep`, `coralSoft` |
| Neutral tags, tracks | `lilac`, `lilacDeep` |
| Decoration only | `sage` (ribbon stripes), `leaf`, `leafDeep`, `bulb`; `wood`, `woodLight`, `woodDeep` (the title's sign, in the benches' wood) |

Each accent means one thing. A honey chip is about money or a goal, a honey row or option is the one picked, a mint one is good news, and a coral one is bad news or a task. A new screen shouldn't use honey for something that isn't money or a pick just because it looks nice.

## Shape

- Radii: `SHAPE.sm` 12 (tags), `md` 20 (cards, rows), `lg` 32 (frames, the menu panel). Buttons and chips are pills.
- No outlines on chrome. `SHAPE.outline` (3 px) is only for the few marks drawn as lines. The logo is the one exception (see Decoration).
- One shadow: offset 0, 6 in `night`, no blur. Alpha 0.18 inside menus, 0.3 for anything straight over the world, where the shadow is its only edge.
- The stitch: 9 px dashes with 7 px gaps, 2.5 px wide, 14 px inside a frame's edge. A stitched plate repeats a middle strip one stitch long, so the dashes never stretch.
- Tilt: ribbons -2°, sticker tags 4°.

## Components

| Component | Use it for |
| --- | --- |
| `frame()` | Every centred screen: night intro, report, run end, language. Paper with the stitch inside its edge. Its title rides a ribbon across the top edge; put the pills on `frame.bottom` so they overlap the edge. |
| `MenuSheet` | The pause, the perk pick and the title's New run, How to play and Settings: a paper panel on the right with the stitch, icon tabs along the top, the open tab's name between two rules, its body, and up to two pills in the bottom corners. Q and E switch tabs, Enter presses the right-hand pill and Esc goes back. With one tab there is no tab bar, as on the title, where each button opens the panel on one tab. The Settings and How to play tabs live in `src/view/menuTabs.ts`, shared by the title and the pause. |
| `sheet()` | The panel under `MenuSheet`, for a screen that lays out its own. `placeRight()` gives its place and scale, which the title's buttons share so the panel opens where they stood. |
| `card(role)` | `world` over the stall (HUD plates, the perk pick's night card): paper with the world's shadow. `card` and `well` inside a frame or the panel: a filled well. `inset` for anything inside those: paper again. |
| `button()` | Every action: a pill with its icon in a round disc. `primary` (honey, plum disc) is the one thing to do next; `secondary` (plum, paper disc) for the rest. Over the 3D world, as on the title, the rest are `paper` instead, since plum sinks into the evening, and `world` gives them the world's shadow. `danger` and `soft` exist but are rare. A `ui_next` disc trails the label, and other icons lead. A `note` hangs a honey-soft tab under the pill for what the button acts on, as Continue shows the saved night, so the two read as one control; the tab takes presses too. |
| `iconButton()` | Rounded-square plum tiles: sound, pause, close. |
| `row()` | A line in a list: an icon in a round well, an optional count, a label, and a value, an arrow or a key's cap at the end. The picked row is honey. Settings, play modes, the pause's actions, perks. |
| `choice()` | Picking one of a few options: language, difficulty, text size. The picked one is honey with a tick. |
| `tabs()`, `keycap()` | The panel's icon tabs (tan, plum when open) and the caps that show their keys. Caps are left out on touch screens. |
| `sectionHead()` | A name between two rules, such as the open tab's. |
| `tag(tone)` | A sticker leaning 4° with a flat offset shadow in another colour, for a figure worth calling out: the night's total on the pause, a record, "New!". Honey for money, mint for good news, coral for a miss. Most facts are chips; keep tags rare. |
| `chip(tone)` | Small facts: the event, a count, a goal. `world` gives a chip straight over the 3D world the stronger shadow. |
| `pager()` | Page dots, for How to play. |
| `iconWell()` | Every icon on a card sits in a well, so flat glyphs and illustrated dishes share a frame. |
| `badge()` | Round marks: task numbers (coral), the "!" on a tip (honey), a tick (mint). |
| `Meter` | Progress: honey while climbing, mint once the goal is passed. |
| `Gauge` | Something in the world that runs down, floating over it: a picture on a paper disc, in a ring that empties. Honey while there's enough, coral once it needs you, a coral disc when nothing is left. The campfire has one. |
| `Bubble` | Speech bubbles over the world: tooltips, the coach's label, guest reviews. Tones `paper`, `good`, `bad`. |
| `tipCard()` | Coaching hints, How to play rows, new-guest rows. |
| `divider()` | Splitting a card: a keyline with a small honey diamond. |
| `slider()`, `toggle()` | Settings. |

Static chrome is baked into canvas textures or stretched nine-slices (`src/view/paint.ts`). Phaser 4's `Graphics` re-triangulates its shapes every frame, so the kit doesn't leave live `Graphics` objects on screen. Curved marks that grow on a phone, the order bubble and the speech bubbles' tails, are baked at twice their size so their edges stay smooth.

## Decoration

All of it comes from the stall, so the menus read as the same place as the game, and all of it is drawn flat:

- **Ribbon**: the cart's coral cloth banner, leaning 2°, its ends folded back into notched tails, with lurik pinstripes. It carries every frame title, and the name over a detail card in the menu panel or over the perk pick's night card.
- **Awning**: the tarp's coral and paper stripes with a scalloped edge.
- **Garland**: a string of warm bulbs, like the ones over the deck.
- **Sprigs**: banana leaves either side of the ribbon.
- **Logo** (`logo()`, built on `lettering()`): the name as sticker lettering, paper "Angkringan" over a larger honey "Dash", with the kettle beside it as a sticker too. It is the one thing in the UI with a thick ink edge, a block of ink under it and letters that lean their own way, because it stands straight over the stall and has to read against whatever is behind it. Only the title and the language screen use it.
- **Sign** (`sign()`): a board in the benches' wood on two cords, with the stall's name painted on it and its hours under that. It hangs under the logo on the title and sways a little. It takes no presses and has no pill shape, so nobody mistakes it for a menu button.

The awning, garland and sprigs are only for frames, at most two pieces per frame. The awning and garland are for big moments (night intro, night report, run end), and sprigs only for celebrations (a night cleared, a run won). Kawung stays on cloth in the 3D world and is never used in the UI.

## Screen sizes

Screens are laid out in the 1920x1080 design frame. Phaser's EXPAND mode keeps that frame whole and centred, and the canvas grows past it to fill the screen: a phone longer than 16:9 gets extra width, a 4:3 tablet extra height, and the 3D stall fills it. `src/view/size.ts` holds what the screen shows.

- The smallest text should show at 19 CSS pixels, the size that reads comfortably on a desktop monitor. `textScale()` says how much the UI has to grow on this screen to get there, times the Text size setting (Auto, Large at 1.2x, Larger at 1.4x). That comes to about 1.25 on a 13-inch laptop, 1.6 on an iPad mini and 2.5 on a phone. Text textures are drawn at that scale, up to 2x, so grown text stays sharp.
- Frames go through `fitPanel()`, which grows them by `textScale()` as far as the screen allows.
- The menu panel grows by `textScale()` as far as the height allows and takes at most 42% of the width, or half on a screen squarer than 16:10. The title's buttons stand in the same column at the same scale. When text is drawn 1.5x or larger, as on a phone, the title's logo moves over the stall so the buttons can grow. The perk pick's night card fits the room left of the panel and leaves out the road when that room is narrow, so its text stays as large as the panel's.
- During a night, `frameFor()` in `src/view3d/plan.ts` picks three numbers for each screen: how close the camera comes (up to 1.3x), the HUD's scale, and the scale of the marks over the world (hearts, order bubbles, plate tags, order slips, task numbers; up to 1.45x). It zooms in as far as it can while the stall, every stop on Rabbit's paths and every mark stay on screen and clear of the HUD. Marks stop growing before one table's would touch the next one's. When the screen has width to spare, it centres the cart and the tables. `tests/iso-ux.test.ts` checks the result at laptop, monitor, tablet, phone and TV sizes.
- The hint card takes the HUD's scale, so a tip never outgrows the HUD.
- UI pinned to an edge (the HUD plates, the menu panel, the credits, the tips) is placed against `safe()`, the visible area less any notch. `onResize()` places it again after a resize or a change to the Text size setting.
- Anything that covers the screen, such as `dimmer()` or the rain's tint, sizes itself to `visible()`.
- Pointers report screen positions. Subtract `screen.ox` and `screen.oy` before picking.

## Adding a screen

1. Call `fitScene(this)` at the top of `create()`. Start from `frame()` passed to `fitPanel()` for a centred screen, or from `MenuSheet` for a menu, and lay content out in `card`s, `well`s and `row`s inside it.
2. Use only `PAL`, `TXT` and `FX`, and only `label()` and `title()`. The consistency test fails on a colour literal or a font setting in a screen file.
3. Put every string in both `src/view/i18n/en.ts` and `id.ts`.
4. Check it next to the `?uikit` sheet. If the screen needs something the kit doesn't have, add it to the kit rather than to the screen.
