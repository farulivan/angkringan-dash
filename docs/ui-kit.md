# UI kit

Every screen's interface in Angkringan Dash, from the HUD and coaching tips to modals and the night report, is built from one small kit: the tokens in `src/view/theme.ts`, the components in `src/view/ui.ts` and the decorations in `src/view/deco.ts`. A screen never draws its own chrome or picks its own colours, so everything looks like it came from the same set. `tests/ui-consistency.test.ts` enforces it.

Run the dev server and open `/?uikit` to see every token and component on one sheet.

## Look

Flat shapes with an ink outline, in the pastel palette of the 3D stall. No gradients, no shine stripes, no blurred shadows, no glow behind chrome. Depth comes from one flat offset shadow and, on buttons, a lip in a deeper shade.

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
| Card face, inset well, keyline | `paper`, `well`, `keyline` |
| Text and outlines | `ink`, `inkSoft`, `inkFaint` |
| Frames, dark buttons | `plum`, `plumDeep` |
| Dimmers and the flat shadow | `night` (always with alpha) |
| Money, goals, the main action | `honey`, `honeyDeep`, `honeySoft` |
| A good outcome | `mint`, `mintDeep`, `mintSoft` |
| The stall's own colour; anything that needs you or went wrong | `coral`, `coralDeep`, `coralSoft` |
| Neutral tags, tracks | `lilac`, `lilacDeep` |
| Decoration only | `sage` (ribbon stripes), `leaf`, `leafDeep`, `bulb` |

Each accent means one thing. A honey chip is about money or a goal, a mint one is good news, and a coral one is bad news or a task. A new screen shouldn't use honey for something that isn't money just because it looks nice.

## Shape

- Radii: `SHAPE.sm` 12 (tags), `md` 20 (cards, buttons), `lg` 32 (frames). Chips are pills.
- Outlines: 3 px `ink` on anything that sits over the world; 2 px `keyline` on cards inside a frame.
- One shadow: offset 0, 6 in `night` at 0.22, no blur.

## Components

| Component | Use it for |
| --- | --- |
| `frame()` | Every modal and full screen. Plum band, paper face, keyline ring. Its title rides a ribbon across the top edge; put the main button on `frame.bottom` so it overlaps the edge. |
| `card(role)` | `world` over the stall (HUD plates), `card` and `well` inside a frame. |
| `button()` | Every action. `primary` (honey) is the one thing to do next; `secondary` (paper) for the rest; `plum` and `danger` exist but are rare. A `ui_next` arrow trails its label, and other icons lead. |
| `iconButton()` | Round plum buttons: sound, pause, close. |
| `choice()` | Picking one of a few options: language, difficulty. The picked one is honey with a tick. |
| `tile()` | Selectable cards: perks, run modes. Picked: honey outline, honey-soft face, mint tick. |
| `chip(tone)` | Small facts: the event, a count, a goal, "New". |
| `iconWell()` | Every icon on a card sits in a well, so flat glyphs and illustrated dishes share a frame. |
| `badge()` | Round marks: task numbers (coral), the "!" on a tip (honey), a tick (mint). |
| `Meter` | Progress: honey while climbing, mint once the goal is passed. |
| `Bubble` | Speech bubbles over the world: tooltips, the coach's label, guest reviews. Tones `paper`, `good`, `bad`. |
| `tipCard()` | Coaching hints, How to Play rows, new-guest rows. |
| `divider()` | Splitting a card: keyline with a small honey diamond. |
| `slider()`, `toggle()` | Settings. |

Static chrome is baked into canvas textures or stretched nine-slices (`src/view/paint.ts`). Phaser 4's `Graphics` re-triangulates its shapes every frame, so the kit doesn't leave live `Graphics` objects on screen.

## Decoration

All of it comes from the stall, so the menus read as the same place as the game:

- **Ribbon**: the cart's coral cloth banner with lurik pinstripes. It carries every frame title.
- **Awning**: the tarp's coral and paper stripes with a scalloped edge.
- **Garland**: a string of warm bulbs, like the ones over the deck.
- **Sprigs**: banana leaves either side of the ribbon.

Only frames carry decoration, never cards, and at most two pieces per frame. The awning and garland are for big moments (title, night intro, night report, run end), and sprigs only for celebrations (a night cleared, a run won). Kawung stays on cloth in the 3D world and is never used in the UI.

## Screen sizes

Screens are laid out in the 1920x1080 design frame. Phaser's EXPAND mode keeps that frame whole and centred, and the canvas grows past it to fill the screen: a phone longer than 16:9 gets extra width, a 4:3 tablet extra height, and the 3D stall fills it. `src/view/size.ts` holds what the screen shows.

- UI pinned to an edge (the HUD plates, the title column, the credits, the tips) is placed against `safe()`, the visible area less any notch, and placed again in `onResize()`.
- Anything that covers the screen, such as `dimmer()` or the rain's tint, sizes itself to `visible()`.
- Frames go through `fitPanel()`. On a phone a game pixel is under half a CSS pixel, so a panel grows by up to 1.3 as far as the screen allows, and the HUD grows by the same `uiScale()`. Desktops and tablets keep design size.
- Pointers report screen positions. Subtract `screen.ox` and `screen.oy` before picking.

## Adding a screen

1. Call `fitScene(this)` at the top of `create()`. Start from `frame()`, pass it to `fitPanel()`, and lay content out in `card`s and `well`s inside it.
2. Use only `PAL`, `TXT` and `FX`, and only `label()` and `title()`. The consistency test fails on a colour literal or a font setting in a screen file.
3. Put every string in both `src/view/i18n/en.ts` and `id.ts`.
4. Check it next to the `?uikit` sheet. If the screen needs something the kit doesn't have, add it to the kit rather than to the screen.
