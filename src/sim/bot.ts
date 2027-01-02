import { tableSpot } from './layout';
import { LONG_LINE, type Group, type ShiftSim, type Target } from './shift';
import type { PerkId, UpgradeDef } from './content';
import type { Run } from './run';

/** A walk this long, in centimetres, weighs as much as one point of urgency. */
const WALK_PER_URGENCY = 400;
/** The bot thinks of the campfire once this little of it is left. */
const FEED_AT = 0.35;

/**
 * A simple greedy player used for balancing. It reacts every `reaction` seconds,
 * plans one hero task at a time, and seats guests with a basic mood heuristic.
 * The balance report plays it at three speeds: 0.45 s is quicker than anyone keeps
 * up for a whole night, 1 s is a practised player, and 2 s plays about as fast as a
 * person does, so the goals are read for that one. Three stars on the last nights are
 * read for the 1 s one as well. With `feedsFire` off it lets the campfire go out, which shows
 * what the fire is worth.
 */
export class Bot {
  private cooldown = 0;

  constructor(
    private sim: ShiftSim,
    private reaction = 0.45,
    private useMoods = true,
    private feedsFire = true,
  ) {}

  update(dt: number) {
    this.cooldown -= dt;
    if (this.cooldown > 0) return;
    this.cooldown = this.reaction;
    this.trySeat();
    this.planHero();
  }

  private trySeat() {
    const sim = this.sim;
    for (const gid of sim.queue) {
      const g = sim.groups.get(gid)!;
      let best = -1;
      let bestScore = -Infinity;
      for (const t of sim.layout.tables) {
        if (!sim.canSeat(gid, t.id)) continue;
        let score = -(t.seats - g.size) * 2;
        if (this.useMoods) {
          for (const nid of t.near) {
            const n = sim.groupAtTable(nid);
            if (!n) continue;
            if (g.mood === 'grumpy' && n.mood === 'sunny') score += 3;
            if (g.mood === 'grumpy' && n.mood !== 'grumpy') score -= 1.5;
            if (g.mood !== 'grumpy' && n.mood === 'grumpy') score -= 2;
            if (g.mood === 'sunny' && n.mood === 'grumpy') score += 3;
          }
        }
        // The warm seats go to whoever runs out of patience first.
        if (sim.isWarm(t.id)) score += g.trait === 'rushed' || g.trait === 'critic' || g.mood === 'grumpy' ? 1.5 : 0.6;
        if (score > bestScore) {
          bestScore = score;
          best = t.id;
        }
      }
      if (best >= 0) {
        sim.seat(gid, best);
        return;
      }
    }
  }

  private planHero() {
    const sim = this.sim;
    const h = sim.hero;
    if (h.task || h.queue.length) return;
    const free = sim.freeHands();
    const candidates: { target: Target; urgency: number; dist: number }[] = [];
    const { walkways, tables, kitchen, tub, fire } = sim.layout;
    const distTo = (p: { x: number; y: number }) => walkways.routeLength(h.node, walkways.nodeAt(p));

    const seated = [...sim.groups.values()].filter((g) => g.tableId !== null && g.state !== 'leaving');
    const byTable = (g: Group) => ({ kind: 'table', tableId: g.tableId! }) as Target;

    for (const g of seated) {
      const spot = tableSpot(tables[g.tableId!]);
      // Impatient guests (and big tippers) jump the line.
      const vip = g.trait === 'rushed' || g.trait === 'critic' || g.trait === 'star' ? 1 : 0;
      const urgency = 6 - g.patience + vip;
      if (g.state === 'waitingFood' && h.hands.some((it) => it.kind === 'dish' && it.groupId === g.id)) {
        candidates.push({ target: byTable(g), urgency: urgency + 3, dist: distTo(spot) });
      } else if (g.state === 'paying') {
        candidates.push({ target: byTable(g), urgency: urgency + 2, dist: distTo(spot) });
      } else if (g.state === 'ordering') {
        candidates.push({ target: byTable(g), urgency: urgency + 1, dist: distTo(spot) });
      }
    }

    const wantedReady = sim.ready.filter((d) => {
      const g = sim.groups.get(d.groupId);
      return g?.state === 'waitingFood';
    });
    if (h.tickets.length || (free > 0 && wantedReady.length)) {
      candidates.push({ target: { kind: 'kitchen' }, urgency: 2 + h.tickets.length, dist: distTo(kitchen) });
    }

    const holdingDirty = h.hands.some((it) => it.kind === 'dirty');
    if (holdingDirty) {
      candidates.push({ target: { kind: 'tub' }, urgency: sim.canClear() ? 0.5 : 4, dist: distTo(tub) });
    }
    if (sim.canClear()) {
      for (const t of sim.tables) {
        if (t.dirty && t.groupId === null) {
          candidates.push({ target: { kind: 'table', tableId: t.id }, urgency: sim.queue.length ? 2.5 : 1, dist: distTo(tableSpot(tables[t.id])) });
        }
      }
    }

    if (fire && this.feedsFire && free > 0 && sim.fuel < FEED_AT) {
      candidates.push({ target: { kind: 'fire' }, urgency: sim.fuel <= 0 ? 4.5 : 2 + 3 * (1 - sim.fuel / FEED_AT), dist: distTo(fire.spot) });
    }

    if (!candidates.length) return;
    candidates.sort((a, b) => b.urgency - b.dist / WALK_PER_URGENCY - (a.urgency - a.dist / WALK_PER_URGENCY));
    sim.enqueue(candidates[0].target);
  }
}

/**
 * How the balance report picks a perk after each night. `balanced` builds a table after a night
 * with a long line or a group that left angry, the way a player reacts to guests left standing.
 * `tablesFirst` and `noTables` are the two extremes, so the report shows neither one runs away
 * with the game.
 */
export type PerkPolicy = 'balanced' | 'tablesFirst' | 'noTables';

/**
 * Everything but tables, most useful first, the way a sensible player ranks them: what every place
 * shares, then Town Park's own and the Pine Forest's. The forest's stand in order of the coins each
 * one adds to a night for the 2 s bot.
 */
const PRIORITY: PerkId[] = [
  'sandals', 'tray', 'burner',
  'radio', 'fan', 'peanuts', 'bell', 'tipjar', 'stools', 'lights', 'tea', 'busker', 'cat',
  'songs', 'kentongan', 'basket', 'photo', 'snack', 'sarong', 'lanterns', 'ginger', 'hearth', 'firewood',
];

export function pickPerk(run: Run, offer: UpgradeDef[], policy: PerkPolicy): UpgradeDef | undefined {
  const table = offer.find((u) => u.id === 'table');
  const last = run.results[run.night];
  const crowded = !last || (last.lineWait ?? 0) > LONG_LINE || last.lost > 0;
  if (table && (policy === 'tablesFirst' || (policy === 'balanced' && crowded))) return table;
  const rest = offer.filter((u) => u !== table).sort((a, b) => PRIORITY.indexOf(a.id) - PRIORITY.indexOf(b.id));
  return rest[0] ?? (policy === 'noTables' ? undefined : table);
}
