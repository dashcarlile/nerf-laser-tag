// When a made power-up kicks in by itself. Watches the players each moment of a game and says who has earned what. No DOM or Bluetooth here.
// n: [label, usual, lowest, highest]. timed: nobody in particular set it off, so the power-up says who gets it.
export const WHEN = {
  tap: { label: "Only when I give it" },
  tags: { label: "After a number of tags", n: ["Tags", 3, 1, 20], say: n => `every ${n} tag${n === 1 ? "" : "s"}` },
  streak: { label: "Tags in a row without going down", n: ["Tags in a row", 3, 2, 20], say: n => `${n} tags in a row` },
  downs: { label: "After going down (comeback)", n: ["Times down", 2, 1, 20], say: n => `every ${n} time${n === 1 ? "" : "s"} down` },
  low: { label: "When health gets low", n: ["Health % or less", 30, 5, 90], say: n => `health at ${n}% or less` },
  time: { label: "At a set time in the game", n: ["Seconds after start", 60, 1, 3600], timed: true, say: n => `${n} seconds in` },
  every: { label: "Again and again on a timer", n: ["Every how many seconds", 60, 10, 3600], timed: true, say: n => `every ${n} seconds` },
  left: { label: "Near the end of the game", n: ["Seconds left", 30, 5, 600], timed: true, say: n => `last ${n} seconds` },
};
export const WHO = { all: "Everyone", last: "Whoever is losing", first: "Whoever is winning", random: "A random player" };

export class Rules {
  constructor(powers, modeId, rand = Math.random) {
    this.rand = rand; this.waiting = [];   // earned but not started: the player is down or already has a power-up
    this.list = powers.filter(p => p.when !== "tap" && WHEN[p.when] && (p.game === "any" || p.game === modeId)).map(p => ({ p, count: 0, seen: new Map() }));
  }
  // game: { players, elapsed, secs, ranked() }. free(player): can start one now. Returns [{ player, power, why }]
  check(game, free) {
    for (const r of this.list) {
      const { when, n, who } = r.p, why = WHEN[when].say(n);
      if (WHEN[when].timed) {
        const count = when === "every" ? Math.floor(game.elapsed / n) : +(when === "time" ? game.elapsed >= n : game.secs - game.elapsed <= n);
        if (count > r.count) for (const x of this.pick(who, game)) this.earn(x, r.p, why);
        r.count = Math.max(r.count, count);
      } else for (const x of game.players) {
        const s = r.seen.get(x.id) ?? { count: 0, from: 0, deaths: 0, low: false };
        r.seen.set(x.id, s);
        if (when === "low") {
          const low = !x.down && !x.out && x.hp > 0 && x.maxHP > 0 && 100 * x.hp / x.maxHP <= n;
          if (low && !s.low) this.earn(x, r.p, why);
          s.low = low;
          continue;
        }
        if (when === "streak" && x.deaths > s.deaths) { s.deaths = x.deaths; s.from = x.kills; s.count = 0; }
        const count = Math.floor((when === "downs" ? x.deaths : x.kills - s.from) / n);
        if (count > s.count) this.earn(x, r.p, why);
        s.count = Math.max(s.count, count);
      }
    }
    const out = [];
    this.waiting = this.waiting.filter(w => {
      if (w.player.out) return false;
      if (out.some(o => o.player === w.player) || !free(w.player)) return true;
      out.push(w); return false;
    });
    return out;
  }
  earn(player, power, why) { if (!this.waiting.some(w => w.player === player && w.power === power)) this.waiting.push({ player, power, why }); }
  pick(who, game) {
    const inPlay = game.ranked().filter(p => !p.out);
    if (who === "all" || !inPlay.length) return inPlay;
    return [who === "first" ? inPlay[0] : who === "last" ? inPlay.at(-1) : inPlay[Math.floor(this.rand() * inPlay.length)]];
  }
}
