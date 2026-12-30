import * as THREE from 'three';
import { tabletop, type TableDef, type Vec } from '../../sim/layout';
import {
  BOH,
  DECOR,
  HELPER_TURN,
  PERK_SPOTS,
  POLES,
  QUEUE_MAT,
  QUEUE_ROPE,
  QUEUE_SPOTS,
  ROOM,
  STALL_AT,
  STOOL_ACROSS,
  TIP_BOX,
  WASH_AT,
  stoolSpot,
  stoolTurn,
} from '../../sim/places/townLayout';
import { M } from '../camera';
import { buildBirdcage, buildDecorationFlags, buildFlowerPots } from '../env/decor';
import { STREET_Y, buildDeck, buildStreet, buildTileFloor, lightPool } from '../env/ground';
import {
  BulbString,
  MAT_TOP,
  buildBananaPlant,
  buildBecak,
  buildCrates,
  buildFalloff,
  buildLampPost,
  buildMenuBoard,
  buildPlant,
  buildPole,
  buildQueueRunner,
  buildShopOpen,
  buildShopShut,
  buildShopfront,
  buildWashStation,
  buildWaterJugs,
} from '../env/props';
import { STALL } from '../env/stall';
import {
  buildBareBulb,
  buildBusker,
  buildDeskBell,
  buildDeskFan,
  buildHelperCorner,
  buildPeanutBasket,
  buildPostLamp,
  buildRadioCorner,
  buildShellDish,
  buildStallCat,
  buildStool,
  buildTeaSet,
  buildTipBox,
} from '../env/upgrades';
import { G, Kit } from '../geom';
import { nightRig, warmLight } from '../lighting';
import { PAL } from '../materials';
import { HEIGHT, at, buildCart, buildTables, groundAt, hangTrays, poolGlow, put, type Cart, type Site, type Things } from '../site';

const { lerp } = THREE.MathUtils;

/** The street, and the top of the line's mat on it, where the stools stand, in cm. */
const STREET = STREET_Y * 100;
const MAT = (STREET_Y + MAT_TOP) * 100;
/** The middle of the deck, in world metres. */
const CENTER = at(ROOM.w / 2, ROOM.d / 2);
/** How close Rabbit comes, in cm, before the stall cat wakes up and watches. */
const CAT_WAKES = 150;
/** The cat's bed is built life size; in the stall it stands larger, to be found at a glance. */
const CAT_SCALE = 1.2;

/**
 * Town Park: the cart on a wooden deck on an empty lot, the line on the street outside, and the
 * kampung's shops across the street behind both back edges.
 */
export function buildTown(site: Site): Things {
  lightTheNight(site);
  buildLot(site);
  buildShops(site);
  // The cart stands on the back-left wall, its counter facing the dining area.
  const cart = buildCart(site);
  const wash = buildBackOfHouse(site);
  buildDecor(site);
  const things: Things = { cart, wash, tables: [], teaSteam: [], shells: new Map(), radioNotes: [] };
  things.tables = buildTables(site, (def, table) => dressTable(site, things, def, table), (def) => lightTable(site, def));
  buildLine(site);
  buildPerks(site, things);
  buildLamps(site);
  buildCartPerks(site, things);
  return things;
}

/**
 * The night grows brighter as the stall earns its String Lights. Night 1 stays light enough to
 * read every guest and bubble; the warm pools under the bulbs do the rest.
 */
function lightTheNight({ scene, stage, opts, reveals }: Site) {
  const { hemi, moon } = nightRig(scene, stage.renderer, CENTER, stage.quality);
  const { lights } = opts.build.perks;
  const dims = [0.8, 0.92, 1];
  const dim = dims[lights] ?? 1;
  hemi.intensity *= dim;
  moon.intensity *= 0.5 + dim / 2;
  if (opts.rain) {
    hemi.color.set('#b4b8ea');
    hemi.intensity *= 0.92;
    scene.fog = new THREE.Fog('#454a6e', 30, 58);
  }
  if (opts.moon) moon.intensity *= 1.45;
  // On the lights' first night the stall opens as dim as the night before, and warms up as the
  // new bulbs come on.
  const was = dims[lights - 1] ?? dim;
  const full = { hemi: hemi.intensity, moon: moon.intensity };
  reveals.warm((k) => {
    hemi.intensity = full.hemi * lerp(was / dim, 1, k);
    moon.intensity = full.moon * lerp((0.5 + was / 2) / (0.5 + dim / 2), 1, k);
  });
}

/** The street, and on it the deck with its strip of staff tiles. */
function buildLot({ scene, statics }: Site) {
  const falloff = buildFalloff(15);
  falloff.position.set(CENTER.x, STREET_Y + 0.01, CENTER.z);
  scene.add(buildStreet(), falloff, buildDeck(ROOM.w * M, ROOM.d * M));
  statics.add(buildTileFloor(BOH.w * M, ROOM.d * M));
}

/**
 * Kampung shops across the street behind both back edges fill the top of the frame. They stay
 * shut until the stall is known well enough to keep the street up late, and on that first night
 * each window and door lights up in turn.
 */
function buildShops({ scene, statics, opts, reveals }: Site) {
  const lightsUp = reveals.isNew('shopLights');
  const open = opts.build.decor.includes('shopLights') && !lightsUp;
  const shops: [number, number, number, string, string, boolean][] = [
    [1.6, -1.1, 3.3, '#6f8590', PAL.rose, false],
    [4.6, -1.1, 3.8, '#86728d', PAL.sage, false],
    [7.5, -1.1, 3.1, '#6e7a9a', PAL.butter, false],
    [-1.1, 1.4, 3.6, '#7a7a96', PAL.peach, true],
    [-1.1, 4.2, 3.2, '#6c8288', PAL.lilac, true],
  ];
  shops.forEach(([x, z, h, wall, trim, side], i) => {
    const w = side ? 2.6 : 2.7;
    const place = (o: THREE.Object3D) => {
      o.position.set(x, STREET_Y, z);
      if (side) o.rotation.y = Math.PI / 2;
      return o;
    };
    statics.add(place(buildShopfront(w, h, wall)));
    if (!open && !lightsUp) {
      statics.add(place(buildShopShut(w, h, trim)));
      return;
    }
    const lit = buildShopOpen(w, h, trim, i);
    const frame = place(new THREE.Group());
    frame.add(lit.window, lit.door);
    scene.add(place(lit.spill));
    if (open) {
      statics.add(frame);
      return;
    }
    // On the night they light up, the shutters stand by themselves, to go as the window lights.
    const shut = place(buildShopShut(w, h, trim));
    scene.add(shut, frame);
    reveals.piece('shopLights', lit.window, { from: lit.windowAt, replaces: [shut] });
    reveals.piece('shopLights', lit.door, { from: lit.doorAt, with: [lit.spill] });
  });
}

/** The washing-up corner by the cart's back end, on the staff tiles. Storage fills the corner. */
function buildBackOfHouse({ scene, statics }: Site): THREE.Object3D {
  const wash = put(buildWashStation(), WASH_AT.x, WASH_AT.y);
  scene.add(wash);
  warmLight(scene, at(WASH_AT.x + 85, WASH_AT.y + 20, 190), '#e6ecff', 2.2, 3.5);
  const crates = put(buildCrates(), 50, 70);
  crates.rotation.y = 0.25;
  const crates2 = put(buildCrates(), 55, 215);
  crates2.rotation.y = -0.15;
  const jugs = put(buildWaterJugs(), 175, 34);
  jugs.rotation.y = Math.PI / 2;
  statics.add(crates, crates2, jugs);
  return wash;
}

/** Decor the run's stars have earned, besides the shops' lights and the flags along the rope. */
function buildDecor({ scene, statics, opts, reveals, ticks }: Site) {
  const decor = new Set(opts.build.decor);
  // A regular's becak parks on the street past the front-right edge, where nothing is ever clicked.
  if (decor.has('becak')) {
    const becak = put(buildBecak(), ROOM.w + 195, 590, STREET);
    becak.rotation.y = 0.15;
    reveals.keep('becak', becak, statics);
  }
  if (decor.has('banana')) {
    const banana = put(buildBananaPlant(1), DECOR.banana.x, DECOR.banana.y);
    banana.rotation.y = 0.4;
    reveals.keep('banana', banana, statics);
  }
  if (decor.has('snakePlant')) reveals.keep('snakePlant', put(buildPlant(1.05), DECOR.snakePlant.x, DECOR.snakePlant.y), statics);
  // Potted flowers on the street past the right edge, turned to show the camera all three.
  if (decor.has('flowers')) {
    const flowers = buildFlowerPots();
    put(flowers.object, DECOR.flowers.x, DECOR.flowers.y, groundAt(DECOR.flowers.x, DECOR.flowers.y));
    flowers.object.rotation.y = Math.PI / 4;
    flowers.object.name = 'decor:flowers';
    scene.add(flowers.object);
    reveals.piece('flowers', flowers.object);
    ticks.push((dt, now) => flowers.update(dt, now / 1000));
  }
  // The perkutut on the back strip, its cage hanging to the left of the stand as the camera
  // sees it, the bird facing the room.
  if (decor.has('birdcage')) {
    const bird = buildBirdcage();
    put(bird.object, DECOR.birdcage.x, DECOR.birdcage.y);
    bird.object.rotation.y = Math.PI / 4;
    bird.object.name = 'decor:birdcage';
    scene.add(bird.object);
    reveals.piece('birdcage', bird.object);
    ticks.push((dt, now) => bird.update(dt, now / 1000));
  }
}

/** Tea and peanuts, once the stall offers them, stand on every table, the ones built later too. */
function dressTable({ scene, opts, reveals }: Site, { teaSteam, shells }: Things, def: TableDef, table: THREE.Group) {
  const { perks } = opts.build;
  const top = tabletop(def.size);
  const h = HEIGHT.tableTop;
  if (perks.tea) {
    const tea = buildTeaSet(def.seats, top.tea.r * M);
    reveals.keep('tea', put(tea.object, def.x + top.tea.x, def.y + top.tea.y, h), table);
    teaSteam.push(tea.steam.add(at(def.x + top.tea.x, def.y + top.tea.y, h)));
  }
  if (perks.peanuts) {
    reveals.keep('peanuts', put(buildPeanutBasket(top.peanuts.r * M), def.x + top.peanuts.x, def.y + top.peanuts.y, h), table);
    // The shells pile up through the night, so the pile stays out of the table's batch.
    const dish = buildShellDish();
    reveals.keep('peanuts', put(dish.saucer, def.x + top.shells.x, def.y + top.shells.y, h), table);
    scene.add(put(dish.pile, def.x + top.shells.x, def.y + top.shells.y, h));
    shells.set(def.id, { show: dish.show, n: 0 });
  }
}

/**
 * The strings of lights, once there are any, put a warm pool over each table; before them, the
 * lone bulb lights the first two.
 */
function lightTable({ scene, opts, reveals }: Site, def: TableDef) {
  const { lights } = opts.build.perks;
  const bright = [0, 1.6, 1.9];
  if (lights) {
    const bulb = warmLight(scene, at(def.x, def.y, 230), '#ffd6b0', bright[lights], 4);
    reveals.warm((k) => (bulb.intensity = lerp(bright[lights - 1], bright[lights], k)));
  }
  const strength = [0.06, 0.14, 0.17];
  const pool = put(lightPool('#ffd6b0', 1.3, strength[lights]), def.x, def.y, 1.2);
  scene.add(pool);
  reveals.warm((k) => poolGlow(pool, '#ffd6b0', lerp(strength[lights - 1], strength[lights], k)));
}

/** The line: a woven mat on the street outside the front-left edge, the menu board at its end. */
function buildLine({ scene, statics, opts, reveals, ticks }: Site) {
  const posts = QUEUE_ROPE.posts.map((x) => (x - QUEUE_MAT.x) * M);
  const rope = (QUEUE_ROPE.y - QUEUE_MAT.y) * M;
  statics.add(put(buildQueueRunner(QUEUE_MAT.length * M, QUEUE_MAT.width * M, rope, posts), QUEUE_MAT.x, QUEUE_MAT.y, STREET));
  const board = put(buildMenuBoard(), DECOR.board.x, DECOR.board.y, STREET);
  board.rotation.y = Math.PI / 4;
  statics.add(board);
  // Decoration flags along the rope, one string between each pair of posts, each popping in on
  // its own.
  if (opts.build.decor.includes('flags')) {
    const flags = buildDecorationFlags(posts, rope);
    put(flags.object, QUEUE_MAT.x, QUEUE_MAT.y, STREET);
    flags.object.name = 'decor:flags';
    scene.add(flags.object);
    for (const s of flags.strings) reveals.piece('flags', s);
    ticks.push((dt, now) => flags.update(dt, now / 1000));
  }
  // Queue Stools: a row of stools ready at each place in line, each set down by hand.
  if (opts.build.perks.stools) {
    QUEUE_SPOTS.forEach((_, row) => {
      STOOL_ACROSS.forEach((__, i) => {
        const spot = stoolSpot(row, i);
        const stool = put(buildStool(), spot.x, spot.y, MAT);
        stool.rotation.y = stoolTurn(row, i);
        reveals.keep('stools', stool, statics);
      });
    });
  }
}

/** The perks with a place of their own round the deck. */
function buildPerks({ scene, opts, reveals, ticks }: Site, things: Things) {
  const { perks } = opts.build;
  // Tip Box: at the front edge of the deck, where every diner walks out.
  if (perks.tipjar) {
    const box = buildTipBox(perks.tipjar > 1);
    put(box.object, TIP_BOX.x, TIP_BOX.y);
    box.object.name = 'perk:tipjar';
    scene.add(box.object);
    reveals.piece('tipjar', box.object);
    things.tipBox = box;
    things.tipSlot = { x: TIP_BOX.x + box.slot.x * 100, y: TIP_BOX.y + box.slot.z * 100, h: box.slot.y * 100 };
    ticks.push((dt) => box.update(dt));
  }
  // Old Radio: a corner on the back strip, turned to face the camera.
  if (perks.radio) {
    const corner = buildRadioCorner(perks.radio > 1);
    const spot = PERK_SPOTS.radio;
    put(corner.object, spot.x, spot.y);
    corner.object.rotation.y = Math.PI / 4;
    corner.object.name = 'perk:radio';
    scene.add(corner.object);
    reveals.piece('radio', corner.object);
    corner.object.updateMatrixWorld(true);
    for (const p of corner.notesFrom) things.radioNotes.push(p.clone().applyMatrix4(corner.object.matrixWorld));
    ticks.push((_, now) => corner.update(now));
  }
  // Street Musician: on the street past the right edge, playing to the camera and a little
  // toward the tables.
  if (perks.busker) {
    const busker = buildBusker('goat');
    const spot = PERK_SPOTS.busker;
    put(busker.object, spot.x, spot.y, groundAt(spot.x, spot.y));
    busker.object.rotation.y = Math.PI / 4 - 0.3;
    busker.object.name = 'perk:busker';
    scene.add(busker.object);
    reveals.piece('busker', busker.object);
    busker.object.updateMatrixWorld(true);
    things.busker = busker;
    things.buskerNotes = busker.notesFrom.clone().applyMatrix4(busker.object.matrixWorld);
    ticks.push((dt, now) => busker.update(dt, now));
  }
  // The stall cat: asleep in its bed past the cart's far end, until Rabbit comes close.
  if (perks.cat) {
    const cat = buildStallCat();
    const spot = PERK_SPOTS.cat;
    put(cat.object, spot.x, spot.y);
    cat.object.rotation.y = Math.PI / 4;
    cat.object.scale.setScalar(CAT_SCALE);
    cat.object.name = 'perk:cat';
    scene.add(cat.object);
    reveals.piece('cat', cat.object);
    things.cat = cat;
    const look = new THREE.Vector3();
    ticks.push((dt, now, { hero }) => {
      const near = Math.hypot(hero.x - spot.x, hero.y - spot.y) < CAT_WAKES;
      cat.update(dt, now, near ? at(hero.x, hero.y, 95, look) : null);
    });
  }
  // Burner II: the helper at a clay stove on the staff tiles, facing the cart.
  if (perks.burner > 1) {
    const corner = buildHelperCorner('kancil');
    put(corner.object, PERK_SPOTS.helper.x, PERK_SPOTS.helper.y);
    corner.object.rotation.y = HELPER_TURN;
    corner.object.name = 'perk:burner';
    scene.add(corner.object);
    reveals.piece('burner', corner.object);
    corner.object.updateMatrixWorld(true);
    things.angloSmoke = corner.smokeFrom.clone().applyMatrix4(corner.object.matrixWorld);
    ticks.push((dt, now, { helperBusy }) => corner.update(dt, now, helperBusy));
  }
}

/**
 * A petromax on a bamboo pole by the entrance. Strings of bulbs come with the String Lights perk:
 * the first across the dining area, the second along the back. None runs along the back-left wall:
 * it would hang in front of the cart's banner.
 */
function buildLamps({ scene, statics, opts, reveals, ticks }: Site) {
  const { lights } = opts.build.perks;
  const lamp = buildLampPost();
  put(lamp.group, DECOR.lamp.x, DECOR.lamp.y, STREET);
  lamp.group.rotation.y = -Math.PI / 4;
  lamp.group.updateMatrixWorld(true);
  statics.add(lamp.group);
  warmLight(scene, lamp.group.localToWorld(lamp.light.clone()).add(new THREE.Vector3(0, 0.1, 0)), '#ffe2bf', 6, 7);
  if (!lights) {
    // Night 1's light: one bare bulb on a pole lashed out from the cart's front beam, over the
    // two first tables.
    const y = 650;
    const lone = buildBareBulb(at(STALL_AT.x + 92, y, 276), at(445, y, 262), at(STALL_AT.x - 12, y, 324));
    statics.add(lone.object);
    warmLight(scene, lone.bulb, '#ffd9a8', 4.2, 5.5);
    scene.add(put(lightPool('#ffd6b0', 2.3, 0.2), 455, y, 1.2));
    return;
  }
  const poleH = 4.3;
  const top = (p: Vec) => new THREE.Vector3(p.x * M, poleH - 0.1, p.y * M);
  const [back, right, left] = POLES;
  const fresh = lights > 1 ? [back] : [right, left];
  for (const p of lights > 1 ? POLES : [right, left]) {
    const pole = put(buildPole(poleH), p.x, p.y);
    if (fresh.includes(p)) reveals.keep('lights', pole, statics);
    else statics.add(pole);
  }
  const strings = [new BulbString(top(left), top(right), 0.75, 0.62, 3)];
  if (lights > 1) {
    // The second string runs along the back, above most frames. What the player sees of it is
    // a hurricane lamp on each of the line's rope posts, and the warm light they throw on the
    // mat. A point light of their own would cost every lit surface another light on a full
    // night, so the mat takes a pool, and the lamps' glow and the lamp post at the mat's end
    // do the rest.
    strings.push(new BulbString(top(back), top(right), 0.4, 0.6, 0));
    for (const x of QUEUE_ROPE.posts) reveals.keep('lights', put(buildPostLamp().object, QUEUE_MAT.x + x, QUEUE_ROPE.y, STREET), statics);
    const pool = put(lightPool('#ffd6b0', 2.4, 0.2), QUEUE_MAT.x + 330, QUEUE_MAT.y - 10, STREET + 3.2);
    scene.add(pool);
    reveals.warm((k) => poolGlow(pool, '#ffd6b0', 0.2 * k));
  }
  for (const s of strings) scene.add(s.group);
  ticks.push((_, now) => strings.forEach((s) => s.update(now)));
  reveals.bulbs(strings[strings.length - 1]);
}

/**
 * What the perks add to the cart, in the cart's own metres (+X toward the guests, Z along it).
 * Panda's head, the banner and the tarp hide most of the back of the cart from the camera, so
 * each thing stands where it shows: the fan behind the stove, facing the room across the coals,
 * the bell on the front edge where Rabbit hands in orders, the spare trays on the near post.
 */
function buildCartPerks(site: Site, things: Things) {
  const { opts, reveals, ticks } = site;
  const { perks } = opts.build;
  const { group }: Cart = things.cart;
  if (perks.fan) {
    // Behind the charcoal stove on a wooden box, so its head clears the kettles: it blows across
    // the coals toward the room, and the camera sees its face.
    const box = new Kit();
    box.add('toy', G.box(0.24, 0.16, 0.3, 0.014), PAL.woodMid, { y: 0.08 });
    for (const y of [0.035, 0.125]) box.add('toy', G.box(0.246, 0.024, 0.306, 0.006), PAL.woodDark, { y });
    const riser = box.build();
    riser.position.set(-0.2, STALL.counterY, 0.86);
    riser.name = 'perk:fan';
    const fan = buildDeskFan();
    fan.object.position.set(-0.2, STALL.counterY + 0.16, 0.86);
    fan.object.rotation.y = Math.PI / 2 - 0.25;
    fan.object.name = 'perk:fan';
    group.add(riser, fan.object);
    reveals.piece('fan', riser);
    reveals.piece('fan', fan.object);
    ticks.push((dt, now, { cooking }) => fan.update(dt, now, cooking));
  }
  if (perks.bell) {
    // On the front edge between the first two plates of the pass, in reach of Rabbit at the cart
    // and clear of Rabbit's ears from the camera.
    const bell = buildDeskBell();
    bell.object.position.set(0.68, STALL.counterY, -0.08);
    bell.object.name = 'perk:bell';
    group.add(bell.object);
    reveals.piece('bell', bell.object);
    things.bell = { ring: bell.ring, at: new THREE.Vector3(0.68, STALL.counterY + 0.12, -0.08).add(group.position) };
    ticks.push((dt) => bell.update(dt));
  }
  hangTrays(site, things.cart);
}
