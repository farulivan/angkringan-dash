/**
 * English strings. The Indonesian table in `id.ts` has the same shape, so a key missing from
 * either one fails the type check. Food that loses its meaning in English keeps its Indonesian
 * name in both tables (Nasi Kucing, Kopi Joss, Teh Nasgitel).
 */

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const en = {
  /** The language's own name, as the language switch shows it. */
  langName: 'English',

  brand: {
    /** The game's name. */
    name: 'Angkringan Dash',
    /** The two lines of the title logo. */
    logo: ['Angkringan', 'Dash'],
    /** The angkringan Rabbit works at, painted on the cart's banner. */
    stall: 'Sareh Dahar',
    /** Under the stall's name on the title's hanging sign. */
    hours: 'Open till late',
  },

  boot: {
    loading: 'Lighting the charcoal…',
    error: 'Something went wrong starting the game. Please reload the page.',
    crashed: 'Something went wrong. Reload the page to carry on. Your run is saved at the start of every night.',
    contextLost: 'The graphics stopped working. Reload the page to carry on. Your run is saved at the start of every night.',
    noWebgl: "This browser can't draw the game's 3D stall. Try the latest Chrome, Edge, Firefox or Safari, and make sure hardware acceleration is on.",
    reload: 'Reload',
  },

  language: {
    prompt: 'Choose your language',
    later: 'You can change it later in Settings.',
  },

  title: {
    play: 'Play',
    continue: 'Continue',
    back: 'Back',
    newRun: 'New run',
    open: 'Open the stall',
    howToPlay: 'How to play',
    settings: 'Settings',
    bestRun: (nights: string, total: number, stars: string, coins: string) => `Best run: ${nights}/${total} nights · ${stars} stars · ${coins} coins`,
    endlessRecord: (n: number, nights: string) => `Endless record: ${nights} ${plural(n, 'night', 'nights')}`,
    noRecords: 'Seat guests, keep moods sunny, earn coins.',
    credits: 'Sounds: Kenney.nl (CC0)  ·  Fonts: Fredoka, Barlow (OFL)  ·  Art & music: made for Angkringan Dash',
  },

  newRun: {
    title: 'New run',
    classic: 'Classic',
    classicDesc: (n: number) => `${n} nights that start gentle and slowly get busier. Retry a night as often as you like.`,
    endless: 'Endless',
    endlessDesc: 'Nights keep getting busier. One failed night ends the run.',
    replaces: 'Starting a new run replaces the one you saved.',
    difficulty: 'Difficulty',
    start: 'Start',
  },

  difficulty: {
    relaxed: { name: 'Relaxed', desc: 'Guests are 25% more patient and goals are 15% lower.' },
    normal: { name: 'Normal', desc: 'The angkringan the way it was meant to be.' },
  },

  settings: {
    title: 'Settings',
    music: 'Music',
    sfx: 'Sound effects',
    shake: 'Screen shake',
    hints: 'Tutorial tips',
    language: 'Language',
    textSize: 'Text size',
    textSizes: ['Auto', 'Large', 'Larger'],
    fullscreen: 'Fullscreen',
    window: 'Window',
    done: 'Done',
  },

  howTo: {
    title: 'How to run the stall',
    seat: 'Drag a group from the line onto a free table with enough seats (or click the group, then the table).',
    order: 'A menu bubble means they are ready to order. Click their table to take it.',
    cook: 'Click the stall to hand the order to Panda. When the plate is up, click the stall (or the plate) to grab it.',
    serve: 'Click the table to serve. When the coin bubble shows, click again to collect the bill.',
    wash: 'Carry dirty dishes to the wash station. Rabbit has two hands, so plan your trips.',
    sunny: 'Sunny guests calm nearby tables. Seat a grumpy group beside a sunny one and they cheer up for bonus coins.',
    grumpy: 'Grumpy guests stress the tables around them. If a group storms off, its neighbors get upset too.',
    streak: 'Serve guests promptly (while their bubble ring is gold) to build a tip streak. Keep someone waiting and it resets.',
    watchFor: 'Watch for:',
    gotIt: 'Got it',
  },

  hud: {
    night: (n: number) => `Night ${n}`,
    nightOf: (n: number, total: number) => `Night ${n} of ${total}`,
    tutorial: 'Tutorial',
    tipStreak: 'tip streak',
    guestsLeft: (n: string) => `${n} to come`,
    streakChip: (mult: string, n: number) => `x${mult} · tip streak ${n}`,
  },

  world: {
    seatHere: (n: number) => `Seat here · ${n} ${plural(n, 'seat', 'seats')}`,
  },

  intro: {
    goals: 'Star goals',
    night: (n: number) => `Night ${n}`,
    nightEndless: (n: number) => `Endless · Night ${n}`,
    summary: (groups: number, tables: number) => `${groups} groups tonight · ${tables} tables · one star clears the night`,
    menu: "Tonight's menu",
    newTag: 'NEW',
    newGuests: (name: string) => `New guests: ${name}.`,
    firstNight: 'Drag guests to a table, then click tables, the stall and the wash station to send Rabbit there.',
    open: 'Open the stall!',
    tutorial: 'Tutorial',
    tutorialDesc: 'Three guests come one at a time, and nobody is in a hurry. Follow the arrow to learn each step of a night at the stall.',
    startTutorial: 'Start the tutorial',
    skipTutorial: 'Skip the tutorial',
  },

  pause: {
    title: 'Paused',
    status: (night: string, coins: string) => `${night} · ${coins} coins so far`,
    resume: 'Resume',
    settings: 'Settings',
    restart: 'Restart night',
    quit: 'Quit to main menu',
    saved: 'Your run is saved. Continue picks up at the start of this night.',
  },

  results: {
    perfect: 'Perfect night!',
    complete: 'Night complete!',
    quiet: 'The angkringan goes quiet…',
    short: 'Not quite enough…',
    goal: (goal: string) => `/ ${goal} goal`,
    food: 'Food',
    tips: 'Tips',
    streakBonus: 'Streak bonus',
    cheerBonus: 'Cheer bonus',
    snacks: 'Take-home snacks',
    served: 'Groups served',
    cheered: 'Cheered up',
    stormed: 'Stormed off',
    bestStreak: 'Best streak',
    choosePerk: 'Choose a perk',
    finish: 'Finish the run',
    seeRun: 'See your run',
    tryAgain: 'Try again',
    endRun: 'End run',
    tutorialDone: 'Tutorial complete!',
    startNight: (n: number) => `Start night ${n}`,
  },

  road: {
    title: (n: number) => `Your ${n} nights`,
    endless: 'Your nights so far',
    tag: (n: number, parts: string[]) => `Night ${n}: ${parts.join(' · ')}`,
    grumpy: 'grumpy guests arrive',
  },

  report: {
    tonight: 'Coins tonight',
    summary: 'Takings',
    guests: 'Guests',
    passed: (goal: string) => `Goal of ${goal} reached`,
    missed: (short: string, goal: string) => `${short} short of the ${goal} goal`,
    bestSeller: 'Best seller',
    sold: (n: number) => `${n} sold`,
    noSales: 'Nothing sold tonight',
    at: (time: string, coins: string) => `${time} · ${coins} coins`,
    stormKey: 'A group stormed off',
    stormAt: (time: string) => `${time} · a group stormed off`,
    /** Over the decor tonight's stars brought. */
    decorNew: 'New for your stall',
    /** Over the next piece of decor, with how many stars it still takes. */
    decorNext: (n: number) => (n === 1 ? 'One more star for' : `${n} more stars for`),
    /** Beside the perk button, after a night when the line backed up and a table is left to build. */
    longLine: 'The line was long tonight. A New Table would seat guests sooner.',
  },

  review: {
    delighted: ['Best night out in ages!', 'Fast, warm and friendly. Perfect.'],
    happy: ['Lovely food, thank you!', 'Nice and cosy here.', 'That hit the spot.'],
    okay: ['Good food, a bit of a wait.', 'Not bad at all.', 'Busy one tonight.'],
    weary: ['That took forever…', 'A bit quicker next time?'],
    stormed: ['Too slow, sorry.'],
    /** Lines a guest says about themself: as "I" when they came alone, as "we" for their group. */
    solo: {
      delighted: ["I'll be back tomorrow!"],
      weary: ['I nearly gave up.'],
      stormed: ["I'm leaving!", "Never mind, I'll eat elsewhere."],
    },
    group: {
      delighted: ["We'll be back tomorrow!"],
      weary: ['We nearly gave up.'],
      stormed: ["We're leaving!", "Never mind, we'll eat elsewhere."],
    },
    dish: {
      sate: 'The satay is perfect!',
      jagungBakar: 'Sweet, smoky corn. Lovely!',
      nasiKucing: 'Small rice packs, big smiles.',
      gorengan: 'Crispy fritters, just right.',
      rotiBakar: 'That toast was golden!',
      bakmiGodhog: 'Warm noodle soup, so good.',
      bakmiGoreng: 'Those fried noodles!',
      kopiJoss: 'Charcoal coffee, what a kick!',
      jadahTempe: 'Sticky rice and sweet tempe go so well!',
      mendoan: 'Tempe fritters, straight from the wok!',
      ubiBakar: 'Soft, smoky and as sweet as honey!',
      miOngklok: 'Noodles with satay on top? Genius!',
      wedangRonde: 'Chewy rice balls in hot ginger. Bliss!',
      wedangUwuh: 'A whole spice garden in one glass!',
    },
  },

  hints: {
    welcome: 'Follow the arrow to serve your first guests.',
    arrive: (solo: boolean) => `${solo ? 'A guest is' : 'Guests are'} here! Drag them from the line onto a free table.`,
    grumpy: 'Grumpy guests stress the tables around them. Seat them next to sunny guests to cheer them up!',
    sunny: 'Sunny guests calm everyone next to them, in line and at nearby tables.',
    trait: (name: string, desc: string) => `${name}: ${desc}`,
    order: 'A menu bubble means they want to order. Click their table.',
    ticket: 'Got the order! Click the stall to hand it to Panda.',
    ready: "Food's up! Click the plate (or the stall) to pick it up, then click their table.",
    pay: 'A coin bubble means they finished eating. Click the table to collect the bill.',
    bus: 'Dirty dishes go to the wash station. Tables must be clear before new guests sit.',
    storm: 'When a group storms off, the tables around them get upset too. Keep an eye on the hearts!',
    hands: 'Rabbit can only carry so much. Drop dishes at the wash station or serve what you hold.',
    streak: 'Prompt service builds your tip streak. Serve guests while their bubble ring is still gold!',
    chain: 'Tip: click several things in a row and Rabbit does them in order. Click a number to cancel it.',
    walkedBy: "The line was full, so that group will come back when there's room, a little less patient. Seat guests sooner, or pick a New Table before the next night.",
    warm: 'Tables round the campfire stay warm, so guests there are patient for longer.',
    fireLow: 'The fire is burning low. Click it and Rabbit puts a log on. It takes a free hand.',
    fireOut: 'The fire is out, so every guest is cold and loses patience faster. Click it to light it again.',
  },

  float: {
    goalReached: 'Goal reached!',
    stormedOff: 'Stormed off!',
    lineFull: 'Line full!',
    backAgain: 'Back again!',
    sawPhoto: 'Saw the photo!',
    cheeredUp: (bonus: number) => `Cheered up! +${bonus}`,
    handsFull: 'Hands full!',
    tooManyTasks: 'Too many tasks!',
    prompt: (mult: string) => `Prompt! x${mult}`,
    streakLost: (n: number) => `Streak lost (${n})`,
    tipped: (n: number) => `+${n} tip`,
    tookHome: (n: number) => `+${n} snacks`,
    includes: (tip: number, streak: number) => `incl. ${[tip > 0 ? `${tip} tip` : '', streak > 0 ? `${streak} streak` : ''].filter(Boolean).join(' + ')}`,
    tableBusy: 'Table is busy',
    clearFirst: 'Clear the table first',
    needsSeats: (n: number) => `Needs ${n} seats`,
    fireOut: 'The fire is out!',
  },

  preview: {
    sunny: 'Sunny: calms neighbors',
    grumpy: 'Grumpy: stresses neighbors',
    stressed: 'stressed by a neighbor',
    soothed: 'soothed by a neighbor',
    party: (n: number) => (n === 1 ? 'Table for one' : `Party of ${n}`),
    // English says "they" for one guest as well, so only the Indonesian reads `solo`.
    willCheer: (_solo: boolean) => 'Sunny neighbors will cheer them up',
    willStress: (_solo: boolean) => 'They will stress the neighbors',
    goodSpot: (_solo: boolean) => 'Good spot: they will calm the grumpy table',
    grumpyNear: 'Grumpy neighbor nearby',
    sunnyNear: 'Nice, sunny neighbors',
    warm: 'warm by the fire',
  },

  /** What a click does, in the tooltip over whatever the pointer is on. */
  verb: {
    takeOrder: 'Take their order',
    serve: (dish: string) => `Serve ${dish}`,
    bill: 'Collect the bill',
    clear: 'Clear the table',
    wash: 'Wash the dishes',
    handIn: 'Hand the orders to Panda',
    pickUp: 'Pick up the plates',
    pickUpDish: (dish: string) => `Pick up ${dish}`,
    waitingFor: (dish: string) => `Waiting for ${dish}`,
    drag: 'Drag to a table',
    feedFire: 'Put a log on the fire',
    lightFire: 'Light the fire again',
  },

  coach: {
    serve: 'Click their table to serve',
    bill: 'Collect the bill',
    order: 'Take their order',
    ticket: 'Hand the order to Panda',
    grab: 'Grab the plate',
    wash: 'Wash the dishes',
    clear: 'Clear the table',
    freeTable: 'Now click a free table',
    drag: 'Drag them to a table',
  },

  upgrade: {
    cleared: (n: number) => `Night ${n} cleared!`,
    pick: 'Pick one perk for tomorrow',
    totalCoins: (coins: string) => `${coins} coins so far`,
    totalStars: (stars: number) => `${stars} ${plural(stars, 'star', 'stars')} so far`,
    maxed: 'Your stall is fully upgraded!',
    maxedSub: 'No perks left to take. Keep the charcoal burning.',
    nextNight: 'Next night',
    newDish: (names: string[]) => `new on the menu: ${names.join(', ')}`,
    newGuests: (names: string[]) => `new guests: ${names.join(', ')}`,
    yourPerks: 'Your perks',
    owned: (n: number, max: number) => `You have ${n} of ${max}`,
    fresh: 'New!',
  },

  runEnd: {
    endlessOver: 'Endless run over',
    won: 'Everyone loved your angkringan!',
    lost: 'The stall closed early',
    keptBurning: (n: number) => `You kept the charcoal burning for ${n} ${plural(n, 'night', 'nights')}.`,
    allCleared: (n: number, relaxed: boolean) => `All ${n} nights cleared${relaxed ? ' (Relaxed)' : ''}.`,
    cleared: (n: number, total: number) => `You cleared ${n} of ${total} nights.`,
    ofStars: (max: number) => `of ${max} stars`,
    coinsEarned: 'coins earned',
    newBest: 'New personal best!',
    chart: 'Coins per night',
    chartAt: (n: number, coins: string, goal: string) => `Night ${n} · ${coins} coins · goal ${goal}`,
    goalKey: 'Goal',
    yourRun: 'Your run',
    served: 'Groups served',
    cheered: 'Grumpy guests cheered up',
    stormed: 'Groups that stormed off',
    bestStreak: 'Best tip streak',
    perks: 'Perks',
    playAgain: 'Play again',
    title: 'Main menu',
  },

  dish: {
    sate: 'Satay',
    jagungBakar: 'Grilled Corn',
    nasiKucing: 'Nasi Kucing',
    gorengan: 'Fritters',
    rotiBakar: 'Toast',
    bakmiGodhog: 'Noodle Soup',
    bakmiGoreng: 'Fried Noodles',
    kopiJoss: 'Kopi Joss',
    jadahTempe: 'Jadah Tempe',
    mendoan: 'Tempe Fritters',
    ubiBakar: 'Sweet Potato',
    miOngklok: 'Ongklok Noodles',
    wedangRonde: 'Wedang Ronde',
    wedangUwuh: 'Wedang Uwuh',
  },

  trait: {
    none: { name: 'Regular', desc: '' },
    rushed: { name: 'In a Hurry', desc: 'Runs out of patience fast and eats quickly, but tips big.' },
    chatty: { name: 'Chatty', desc: 'Very patient, but slow to order and slow to finish. Ties up a table.' },
    star: {
      name: 'Celebrity',
      desc: 'Always sunny, with double the cheer for the tables around them and double tips. If they storm off, every table gets upset.',
    },
    critic: { name: 'Food Critic', desc: 'Very impatient, but pays triple and tips double.' },
  },

  perk: {
    table: { name: 'New Table', desc: 'One more table and its benches, so one more group can sit down straight away.' },
    sandals: { name: 'Bouncy Sandals', desc: 'Rabbit walks 20% faster.' },
    tray: { name: 'Bamboo Tray', desc: 'Carry one more plate.' },
    burner: { name: 'Extra Grill', desc: 'Panda cooks one more dish at a time.' },
    fan: { name: 'Electric Fan', desc: 'A little fan keeps the charcoal roaring, so dishes cook 25% faster.' },
    radio: { name: 'Old Radio', desc: 'Old songs on the radio keep every guest patient 15% longer.' },
    tipjar: { name: 'Tip Box', desc: 'Tips are worth 15% more.' },
    tea: { name: 'Teh Nasgitel', desc: 'Hot, sweet and strong. Grumpy guests bother the tables around them half as much.' },
    busker: { name: 'Street Musician', desc: 'Sunny guests spread twice the cheer.' },
    stools: { name: 'Queue Stools', desc: 'Guests waiting in line lose patience 40% slower.' },
    peanuts: { name: 'Free Boiled Peanuts', desc: 'Guests waiting for their food lose patience 35% slower.' },
    bell: { name: 'Service Bell', desc: 'Taking an order or serving food restores an extra three quarters of a heart.' },
    cat: {
      name: 'Stall Cat',
      desc: "Everyone loves the stall's cat. Guests count as promptly served for 25% longer, and your streak can climb 2 steps higher.",
    },
    lights: { name: 'String Lights', desc: 'Strings of warm bulbs over the tables. A bright stall draws more cheerful guests.' },
    firewood: { name: 'Dry Firewood', desc: 'The campfire burns 35% longer on each log.' },
    hearth: { name: 'Stone Fire Ring', desc: 'River stones hold the heat, so the campfire warms every table, the far ones too.' },
    sarong: { name: 'Warm Sarongs', desc: 'Guests down to their last heart wrap up in a sarong and get 2 hearts back, once per group.' },
    ginger: { name: 'Ginger Drink', desc: 'A hot cup for everyone who sits down. They lose patience 65% slower until you take their order.' },
    photo: { name: 'Photo Spot', desc: 'A group that pays with 4 or more hearts stops for a photo, and the next group arrives cheerful. Once every 30 seconds at most.' },
    snack: { name: 'Take-Home Snacks', desc: 'A group that pays with 3 or more hearts buys snacks to take home, 1 coin for each guest.' },
    basket: { name: 'Back Basket', desc: "Dirty dishes from up to 4 tables go in the basket on Rabbit's back, so both hands stay free." },
    kentongan: { name: 'Bamboo Drum', desc: 'Panda beats the drum when a dish is ready, and the group waiting for it gets a heart back.' },
    lanterns: { name: 'Trail Lanterns', desc: 'Lanterns light up the line. Guests waiting there lose patience 40% slower.' },
    songs: { name: 'Campfire Songs', desc: 'A guest sings by the campfire. While it burns, guests at warm tables stay patient longer and the grumpy ones cheer up.' },
  },

  /** Decor the run's stars bring, by `DecorId`. */
  decor: {
    snakePlant: { name: 'Snake Plant' },
    banana: { name: 'Banana Plant' },
    flowers: { name: 'Potted Flowers' },
    birdcage: { name: 'Perkutut Birdcage' },
    becak: { name: "A Regular's Becak" },
    shopLights: { name: 'Shops Open Late' },
    flags: { name: 'Decoration Flag' },
  },

  event: {
    clear: { name: 'Clear Skies', desc: 'A calm, ordinary night at the angkringan.' },
    drizzle: { name: 'Drizzle', desc: 'More grumpy guests, but tips are 25% bigger.' },
    newYear: { name: "New Year's Eve", desc: '30% more guests, and more of them are sunny.' },
    critic: { name: 'Food Critic in Town', desc: 'An impatient owl critic is coming. Serve them fast for a huge payout.' },
    dampCharcoal: { name: 'Damp Charcoal', desc: 'The charcoal burns low, so cooking takes 25% longer tonight.' },
    moon: { name: 'Full Moon', desc: 'Everyone feels mellow. Patience lasts 15% longer.' },
    rush: { name: 'Rush Hour', desc: 'Guests arrive in waves with quiet spells between. Tips are 15% bigger.' },
    tour: { name: 'Tour Bus', desc: 'Lots of big groups tonight. The goal is a bit higher.' },
    celebrity: { name: 'Star Sighting', desc: 'A celebrity is coming. Keep them happy and every table cheers up.' },
  },
};

export type Strings = typeof en;
