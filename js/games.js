// Rules engine: no Bluetooth and no page code in here, so every game can be tested without blasters.
// To add a mini game, add an entry to MODES. Hooks: setup, hit, kill, respawn, tick, winner.

export const TEAMS = ["Red", "Blue", "Green", "Yellow"];
export const NO_LIMIT = 255;
const RED = 0, BLUE = 1, SOLO = 2;   // the only three colours the blasters themselves know

const pick = (g, list) => list[Math.floor(g.rng() * list.length)];
const alive = g => g.players.filter(p => !p.out);
const topScore = g => {
  const max = Math.max(...g.players.map(p => p.score));
  return g.players.filter(p => p.score === max);
};
const names = l => l.map(p => p.name).join(" & ");
const winners = l => ({ title: l.length > 1 ? `${names(l)} tie!` : `${l[0].name} wins!`, ids: l.map(p => p.id) });
const teamWinner = g => {
  const t = g.teamScores(), max = Math.max(...t.map(x => x.score)), top = t.filter(x => x.score === max);
  return { title: top.length > 1 ? `${top.map(x => TEAMS[x.team]).join(" & ")} tie!` : `${TEAMS[top[0].team]} team wins!`,
    ids: g.players.filter(p => top.some(x => x.team === p.team)).map(p => p.id) };
};
const lastSide = g => {   // ends the game when only one player or team still has lives
  const left = alive(g), sides = new Set(left.map(p => g.mode.teams ? p.team : p.id));
  if (sides.size <= 1) g.finish("Last one standing");
};
const classic = {
  hit(g, s) { g.add(s, 1); },
  kill(g, s, v) { if (s) g.add(s, 25); g.add(v, -5); },
};

export const MODES = {
  test: { name: "Test Fire", tag: "Check a blaster on your own", min: 1, mins: 5, test: true,
    how: "No scoring. Pull the trigger and each shot shows up on the scoreboard. With two blasters you can check hits too.",
    winner: g => ({ title: "Test finished", ids: g.players.map(p => p.id) }) },
  ffa: { name: "Free-for-All", tag: "Everyone for themselves", min: 2, mins: 5, frenzy: 30, ...classic,
    how: "Tag +25, hit +1, getting tagged −5. Points double in the last 30 seconds." },
  team: { name: "Team Battle", tag: "2 to 4 teams, highest total wins", min: 2, mins: 5, teams: true, frenzy: 30, ...classic,
    how: "Tag +25, hit +1, getting tagged −5. With two teams, shooting a teammate heals them. Points double in the last 30 seconds." },
  lms: { name: "Last One Standing", tag: "Run out of lives and you're out", min: 2, mins: 10, lives: 3, ...classic,
    how: "Everyone has limited lives. The last player with any left wins.",
    after: lastSide,
    winner: g => { const l = alive(g); return l.length === 1 ? winners(l) : winners(topScore(g)); } },
  telim: { name: "Team Elimination", tag: "Wipe out the other side", min: 2, mins: 10, lives: 3, teams: true, ...classic,
    how: "Limited lives. The last team with anyone standing wins.",
    after: lastSide,
    winner: g => {
      const t = [...new Set(alive(g).map(p => p.team))];
      return t.length === 1 ? { title: `${TEAMS[t[0]]} team wins!`, ids: g.players.filter(p => p.team === t[0]).map(p => p.id) } : teamWinner(g);
    } },
  race: { name: "Tag Race", tag: "First to the target wins", min: 2, mins: 15, target: 5,
    how: "Every tag is one point. First player to reach the target wins on the spot.",
    kill(g, s) { if (s) { g.add(s, 1); if (s.score >= g.set.target) g.finish("Target reached"); } } },
  zombies: { name: "Zombie Outbreak", tag: "Get tagged, join the horde", min: 3, mins: 5, live: true,
    how: "One player starts as a zombie (red). Humans (blue) who get tagged turn into zombies. Humans win if anyone survives. Humans earn 1 point a second, zombies 25 per infection.",
    setup(g) {
      for (const p of g.players) g.role(p, "Human", BLUE);
      const n = g.players.length >= 7 ? 2 : 1;
      for (let i = 0; i < n; i++) { const z = pick(g, g.players.filter(p => p.role === "Human")); g.role(z, "Zombie", RED); g.say(`${z.name} is a zombie!`); }
    },
    kill(g, s, v) {
      if (v.role !== "Human") return;
      if (s && s.role === "Zombie") g.add(s, 25);
      g.role(v, "Zombie", RED);
      const left = g.players.filter(p => p.role === "Human");
      g.say(`${v.name} is infected! ${left.length ? `${left.length} human${left.length > 1 ? "s" : ""} left.` : ""}`);
      if (!left.length) g.finish("Everyone is infected");
    },
    tick(g) { for (const p of g.players) if (p.role === "Human") g.add(p, 1); },
    winner(g) {
      const h = g.players.filter(p => p.role === "Human");
      return h.length ? { title: "Humans survive!", ids: h.map(p => p.id) } : { title: "Zombies win!", ids: topScore(g).map(p => p.id) };
    } },
  king: { name: "King of the Hill", tag: "Steal the crown and hold it", min: 3, mins: 5, live: true,
    how: "The King (red) earns 2 points a second. Everyone else (blue) hunts the King. Tag the King for +20 and the crown. The King gets +5 per tag.",
    setup(g) { for (const p of g.players) g.role(p, "Hunter", BLUE); crown(g, pick(g, g.players)); },
    kill(g, s, v) {
      if (v.role === "King") { g.role(v, "Hunter", BLUE); if (s && s !== v) g.add(s, 20); crown(g, s && s !== v ? s : pick(g, g.players.filter(p => p !== v))); }
      else if (s && s.role === "King") g.add(s, 5);
    },
    tick(g) { for (const p of g.players) if (p.role === "King" && p.up) g.add(p, 2); } },
  vip: { name: "Protect the VIP", tag: "Guard yours, hunt theirs", min: 4, mins: 8, teams: true, live: true,
    how: "Each team has one VIP. Tagging the enemy VIP is worth 50, anyone else 10. A new VIP is chosen after each one falls.",
    setup(g) { for (const t of g.teamList()) newVip(g, t); },
    kill(g, s, v) {
      if (s) g.add(s, v.role === "VIP" ? 50 : 10);
      if (v.role === "VIP") { g.say(`${TEAMS[v.team]} VIP is down!`); newVip(g, v.team, v); }
    } },
  contracts: { name: "Bounty Hunters", tag: "Only your target counts", min: 3, mins: 6, live: true,
    how: "The scoreboard shows everyone's target. Tagging your target is +30 and you get a new one. Tagging the wrong player is −10.",
    setup(g) { for (const p of g.players) newTarget(g, p); },
    hit(g, s, v) { if (s.target === v.id) g.add(s, 1); },
    kill(g, s, v) {
      if (!s || s === v) return;
      if (s.target === v.id) { g.add(s, 30); newTarget(g, s); g.say(`${s.name} collects the bounty on ${v.name}!`); } else g.add(s, -10);
    } },
  potato: { name: "Hot Potato", tag: "Pass the bomb before it blows", min: 3, mins: 15, bombs: 2, live: true,
    how: "One player (red) holds the bomb. Hit anyone to pass it. When it blows, the holder loses a life. No one can see the fuse. The last player left wins.",
    setup(g) { for (const p of g.players) { p.livesLeft = g.set.bombs; g.role(p, "", BLUE); } bomb(g, pick(g, g.players), true); },
    hit(g, s, v) { if (s.role === "Bomb" && !v.out) { g.role(s, "", BLUE); g.add(s, 5); bomb(g, v); } },
    tick(g) {
      if (g.elapsed < g.fuse) return;
      const p = g.players.find(x => x.role === "Bomb");
      g.role(p, "", BLUE); p.livesLeft--;
      g.say(`Boom! ${p.name} ${p.livesLeft > 0 ? "loses a life" : "is out"}!`);
      if (p.livesLeft <= 0) { p.out = true; g.fx.stop(p); }
      const left = alive(g);
      if (left.length <= 1) return g.finish("Last one standing");
      bomb(g, pick(g, left.filter(x => x !== p)), true);
    },
    winner: g => { const l = alive(g), m = Math.max(...l.map(p => p.livesLeft)); return winners(l.filter(p => p.livesLeft === m)); } },
  boss: { name: "Boss Battle", tag: "One boss against everyone", min: 3, mins: 8, lives: 3,
    how: "A random Boss (red) has one life for each raider, plus one. Raiders (blue) can heal each other by shooting teammates. If time runs out, the Boss wins.",
    setup(g) {
      const b = pick(g, g.players);
      for (const p of g.players) { g.role(p, p === b ? "Boss" : "Raider", p === b ? RED : BLUE); if (p === b) p.livesLeft = p.startLives = g.players.length; }
      g.say(`${b.name} is the Boss!`);
    },
    hit(g, s) { g.add(s, 1); },
    kill(g, s, v) { if (s) g.add(s, v.role === "Boss" ? 30 : 15); },
    after(g) {
      if (g.players.some(p => p.role === "Boss" && p.out)) g.finish("The Boss is defeated");
      else if (!alive(g).some(p => p.role === "Raider")) g.finish("The raiders are wiped out");
    },
    winner(g) {
      const b = g.players.find(p => p.role === "Boss");
      return b.out ? { title: "Raiders win!", ids: g.players.filter(p => p !== b).map(p => p.id) } : { title: `Boss ${b.name} wins!`, ids: [b.id] };
    } },
};

function crown(g, p) { g.role(p, "King", RED); g.say(`${p.name} is the King!`); }
function newVip(g, team, old) {
  if (old) old.role = "";
  const all = g.players.filter(p => p.team === team), v = pick(g, all.length > 1 ? all.filter(p => p !== old) : all);
  v.role = "VIP"; g.say(`${v.name} is the ${TEAMS[team]} VIP.`);
}
function newTarget(g, p) {
  const all = g.players.filter(x => x !== p), fresh = all.filter(x => x.id !== p.target);
  p.target = pick(g, fresh.length ? fresh : all).id;
}
function bomb(g, p, fresh) {
  g.role(p, "Bomb", RED);
  if (fresh) g.fuse = g.elapsed + 25 + Math.floor(g.rng() * 35);
  g.say(`${p.name} has the bomb!`);
}

export class Game {
  // fx: { team(p, colour), stop(p), say(text), feed(text) } are the engine's only effects on the outside world.
  constructor(modeId, players, settings, fx, rng = Math.random) {
    const m = this.mode = MODES[modeId];
    Object.assign(this, { modeId, set: settings, fx, rng, elapsed: 0, over: false, reason: "", frenzy: false });
    this.secs = settings.mins * 60;
    const limit = m.lives ? settings.lives : NO_LIMIT;
    this.players = players.map((p, i) => ({ id: p.id, name: p.name, pid: i + 1, team: m.teams ? p.team : null,
      score: 0, hits: 0, kills: 0, deaths: 0, heals: 0, shots: 0, hp: null, maxHP: null, ammo: null,
      up: true, down: false, out: false, role: "", target: null, livesLeft: limit, startLives: limit, lastHitBy: null, hw: SOLO }));
    if (m.teams) {
      const two = this.teamList().every(t => t < 2);   // more than two teams: the blasters can't show it, so we referee
      for (const p of this.players) p.hw = two ? p.team : SOLO;
    }
    m.setup?.(this);
  }
  byId(id) { return this.players.find(p => p.id === id); }
  byPid(pid) { return this.players.find(p => p.pid === pid); }
  teamList() { return [...new Set(this.players.map(p => p.team))].sort(); }
  teamScores() { return this.teamList().map(team => ({ team, score: this.players.filter(p => p.team === team).reduce((n, p) => n + p.score, 0) })); }
  add(p, n) { p.score += n * (this.frenzy ? 2 : 1); }
  say(t) { this.fx.say?.(t); this.fx.feed?.(t); }
  role(p, role, hw) { p.role = role; if (p.hw !== hw) { p.hw = hw; this.fx.team?.(p, hw); } }
  finish(reason) { if (!this.over) { this.over = true; this.reason = reason; } }

  // late = found in the blaster's own counters after it had been out of range
  hit(id, shooterPid, hp, shooterHw, late) {
    const v = this.byId(id), s = this.byPid(shooterPid);
    if (hp != null) v.hp = hp;
    if (!s || s === v) return;
    const heal = v.hw !== SOLO && (shooterHw ?? s.hw) === v.hw;
    if (heal) { s.heals++; return; }
    v.lastHitBy = shooterPid;
    if (this.mode.teams && s.team === v.team) return;
    s.hits++;
    if (!(this.over && this.mode.live)) this.mode.hit?.(this, s, v);
  }
  kill(id, lives, shooterPid, late) {
    const v = this.byId(id);
    let s = this.byPid(shooterPid ?? v.lastHitBy);
    if (s && (s === v || (this.mode.teams && s.team === v.team))) s = null;
    v.deaths++;
    if (!late) { v.hp = 0; v.down = true; }
    if (s) s.kills++;
    if (v.startLives !== NO_LIMIT) {
      v.livesLeft = lives ?? Math.max(0, v.startLives - v.deaths);
      if (v.livesLeft === 0) v.out = true;
    }
    this.fx.feed?.(`${s ? `${s.name} tagged ${v.name}` : `${v.name} is down`}${v.out ? `, and ${v.name} is out!` : ""}`);
    if (!(this.over && this.mode.live)) this.mode.kill?.(this, s, v);
    v.lastHitBy = null;
    this.mode.after?.(this);
  }
  respawn(id) {
    const p = this.byId(id);
    p.down = false; p.hp = p.maxHP;
    if (p.hw !== SOLO) this.fx.team?.(p, p.hw);   // in case a colour change was missed while down
  }
  tick(elapsed) {   // call often: rules run once per whole second
    while (!this.over && this.elapsed < Math.floor(elapsed)) {
      this.elapsed++;
      if (this.mode.frenzy && !this.frenzy && this.secs > 90 && this.secs - this.elapsed <= this.mode.frenzy) {
        this.frenzy = true; this.say("Final frenzy! Points are doubled!");
      }
      this.mode.tick?.(this);
      if (this.elapsed >= this.secs) this.finish("Time's up");
    }
  }
  result() { return { ...(this.mode.winner ? this.mode.winner(this) : this.mode.teams ? teamWinner(this) : winners(topScore(this))), reason: this.reason }; }
  ranked() { return [...this.players].sort((a, b) => (a.out - b.out) || b.score - a.score || b.kills - a.kills || a.deaths - b.deaths); }
}
