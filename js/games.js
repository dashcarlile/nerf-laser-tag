import { dirOf, angle } from "./look.js?v=47";
// Rules engine: no Bluetooth and no page code in here, so every game can be tested without blasters.
// To add a mini game, add an entry to MODES. Hooks: setup, hit, kill, respawn, tick, winner.

export const TEAMS = ["Red", "Blue", "Green", "Yellow"];
export const NO_LIMIT = 255;
// Choices that only show for games where they matter
export const canFight = m => !m.solo && !m.test && !m.topUp && !m.oneShot;   // hits wear down health and knock people out
export const canAmmo = m => !m.solo && !m.test && !m.oneShot;
export const HITS = [1, 2, 3, 4, 5, 6, 8, 10, 15];   // health, as hits from an ordinary blaster
export const WAITS = [0, 1, 3, 5, 10, 15, 25];   // beeps before coming back. The blaster adds about 5 seconds. 0: no wait, the phone keeps the health and score
export const NADES = 2, HIT = 2, SAFE = 2;   // usual grenades, usual damage per hit, and seconds a player can't be hit after a tag with no wait
// One hit in a game with no wait. Says what it did: "safe" (ignored), "heal", "hit" or "tag"
export function takeHit(g, v, pid, hw, dmg, now) {
  const s = g.byPid(pid); if (!s || s === v || v.out) return "safe";
  if (v.hw !== SOLO && hw === v.hw) { v.hp = Math.min(v.maxHP, v.hp + dmg); g.hit(v.id, pid, v.hp, hw); return "heal"; }
  if (now < (v.safeUntil ?? 0) || (g.mode.teams && s.team === v.team)) return "safe";
  v.hp = Math.max(0, v.hp - dmg); g.hit(v.id, pid, v.hp, hw);
  if (v.hp) return "hit";
  tagNow(g, v, pid, now); return "tag";
}
export function tagNow(g, v, pid, now) { g.kill(v.id, null, pid); v.safeUntil = now + SAFE; if (!v.out) g.respawn(v.id); }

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
  target: { name: "Target Practice", tag: "Solo: shoot a propped-up blaster", min: 2, unit: "blasters", mins: 1, cooldown: 1, solo: true, topUp: true,   // topUp: health is refilled after every hit, so nobody goes down
    how: "One person, two or more blasters. The first blaster in the list is yours. Prop the others up as targets with the red dome facing you. Each hit is 10 points. Targets never run out of health, so keep shooting.",
    setup(g) { g.players.forEach((p, i) => g.role(p, i ? "Target" : "Shooter", i ? BLUE : RED)); },
    hit(g, s) { if (s.role === "Shooter") g.add(s, 10); },
    winner(g) { const s = g.players[0]; return { title: `${s.name} scored ${s.score}`, ids: [s.id] }; } },
  draw: { name: "Quick Draw", tag: "Solo: how fast can you fire?", min: 1, mins: 5, rounds: 5, solo: true,
    how: "Works with one blaster. Wait for the beep and FIRE!, then shoot as fast as you can. Five rounds, and faster shots score more. Shooting early costs 10. It times your trigger, not your aim.",
    setup(g) { g.round = 0; for (const p of g.players) p.best = null; nextDraw(g); },
    tick(g) {
      if (g.signalAt == null) { if (g.elapsed >= g.readyAt) { g.signalAt = g.now; g.banner = "FIRE!"; g.fx.signal?.(); } }
      else if (g.now - g.signalAt > 5) endDraw(g);
    },
    shot(g, p, t) {
      if (t < g.quietUntil || g.fired.has(p.id)) return;
      if (g.signalAt == null) { g.add(p, -10); g.fx.feed?.(`${p.name} fired too early`); g.readyAt = Math.ceil(g.now) + 2 + Math.floor(g.rng() * 5); g.quietUntil = t + 1; return; }
      const s = Math.max(0, t - g.signalAt);
      g.fired.add(p.id); p.best = Math.min(p.best ?? Infinity, s);
      g.add(p, Math.max(5, Math.round(100 - s * 50))); g.fx.feed?.(`Round ${g.round + 1}: ${p.name} ${s.toFixed(2)} seconds`);
      if (g.fired.size === g.players.length) endDraw(g);
    },
    winner(g) {
      const w = topScore(g), b = Math.min(...g.players.map(p => p.best ?? Infinity));
      return { title: g.players.length > 1 ? winners(w).title : b < Infinity ? `Best draw: ${b.toFixed(2)} seconds` : "No shots fired", ids: w.map(p => p.id) };
    } },
  dronehunt: { name: "Drone Hunt", tag: "Solo: turn around and hunt them down", min: 1, mins: 2, cooldown: 1, solo: true, arena: true,
    how: "Drones come at you from every side. Hold the phone up like a window and turn around to find them: the world stays put while you move. Put the crosshair on one and pull the trigger. If a drone reaches you, you lose a heart, and five hearts is all you get. The dots at the bottom right show where they are. You can also tap the screen to fire.",
    setup(g) { Object.assign(g, { downed: 0, combo: 0, bestCombo: 0, shield: 5, hurtAt: -9, look: { yaw: 0, pitch: 0 }, drones: [], booms: [], made: 0, nextAt: 1 }); g.aimed = t => droneInSight(g, t); },
    frame(g) {
      for (const d of g.drones.filter(d => g.now >= d.born + d.life)) {
        g.drones.splice(g.drones.indexOf(d), 1); g.shield--; g.combo = 0; g.hurtAt = g.now; g.fx.signal?.(); g.fx.feed?.("A drone got you");
        if (g.shield <= 0) return g.finish("The drones got you");
      }
      if (g.now >= g.nextAt && g.drones.length < Math.min(5, 1 + Math.floor(g.downed / 3))) spawnDrone(g);
    },
    shot(g, p, t) {
      const d = droneInSight(g, t);
      if (!d) { g.combo = 0; g.add(p, -2); return; }
      const s = droneAt(d, t);
      g.drones.splice(g.drones.indexOf(d), 1); g.booms = [...g.booms.slice(-5), { id: d.id, yaw: s.yaw, pitch: s.pitch, size: hitSize(s.far) }];
      g.downed++; g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo); g.nextAt = Math.min(g.nextAt, t + .6);
      g.add(p, 10 + Math.round(s.far * 5) + Math.min(10, (g.combo - 1) * 2));   // more for catching it far away
      g.fx.feed?.(`Drone down, ${g.combo}× streak`);
    },
    winner(g) { const s = g.players[0]; return { title: `${s.name} downed ${g.downed} drone${g.downed === 1 ? "" : "s"}`, ids: [s.id] }; } },
  western: { name: "Western Showdown", tag: "Count your paces, turn and draw", min: 2, max: 2, mins: 15, cooldown: 1, live: true, oneShot: true,   // oneShot: any hit knocks the other blaster out
    extra: { paces: 10, paceSecs: 1, wins: 3 },
    how: "A duel for the first two blasters in the list. Stand back to back and take one step for each number called. Between rounds, a countdown gives you time to get back together. After the last pace there's a pause, then a beep and DRAW! Turn and fire: one shot kills and wins the round. Fire early and your rival gets the round.",
    setup(g) { g.players.forEach((p, i) => g.role(p, "", i ? BLUE : RED)); g.round = 0; newDuel(g, "Back to back."); },
    tick(g) {
      if (g.stage === "rest" && g.players.some(p => p.down)) { g.at = Math.max(g.at, g.elapsed + 6); g.banner = "Wait"; return; }   // a knocked-out blaster needs a few seconds to come back
      if (g.stage === "rest" && g.again) {   // between rounds: count down, then start the paces over from 1
        const left = g.at - g.elapsed;
        if (left > 0) { g.banner = left <= 5 ? String(left) : "Back to back"; if (left <= 5) g.fx.say?.(g.banner); return; }
      }
      if (g.elapsed < g.at) return;
      if (g.stage === "rest") {
        g.stage = "walk"; g.pace = 0; g.fx.ready?.();
        if (g.again) { g.banner = "Walk!"; g.fx.say?.(g.banner); g.at = g.elapsed + 1; return; }
      }
      if (g.stage === "walk") {
        if (g.pace < g.set.paces) { g.pace++; g.banner = String(g.pace); g.fx.say?.(g.banner); g.at = g.elapsed + g.set.paceSecs; }
        else { g.stage = "hold"; g.banner = "Steady"; g.at = g.elapsed + 1 + Math.floor(g.rng() * 4); }
      } else if (g.stage === "hold") { g.stage = "draw"; g.banner = "DRAW!"; g.drawAt = g.now; g.at = g.elapsed + 15; g.fx.signal?.(); }
      else if (g.stage === "draw") newDuel(g, "Nobody hit. Go again.", true);
    },
    shot(g, p) {
      if (g.stage !== "walk" && g.stage !== "hold") return;
      winDuel(g, g.players.find(x => x !== p), `${p.name} fired early!`);
    },
    hit(g, s) { if (g.stage === "draw") winDuel(g, s, `Hit in ${Math.max(0, g.now - g.drawAt).toFixed(1)} seconds.`); } },
  tag: { name: "Tag", tag: "You're It! One hit passes it on", min: 2, mins: 5, live: true, topUp: true,
    how: "Whoever is It turns red and everyone else is blue. If you're It, hit anyone once to make them It. No tag-backs for 3 seconds. You earn 1 point for every second you're not It.",
    setup(g) { for (const p of g.players) g.role(p, "", BLUE); g.safeUntil = 0; makeIt(g, pick(g, g.players)); },
    hit(g, s, v) {
      if (s.role !== "It" || (v === g.lastIt && g.now < g.safeUntil)) return;
      g.role(s, "", BLUE); g.lastIt = s; g.safeUntil = g.now + 3; makeIt(g, v);
    },
    tick(g) { for (const p of g.players) if (p.role !== "It") g.add(p, 1); } },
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
  potato: { name: "Hot Potato", tag: "Pass the bomb before it blows", min: 3, mins: 15, bombs: 2, live: true, topUp: true,   // topUp: hits only pass the bomb, they never knock a blaster out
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

function newDuel(g, text, again) { g.stage = "rest"; g.again = again; g.banner = again ? "Back to back" : "Ready"; g.at = g.elapsed + (again ? 9 : 5); g.say(`${text} Round ${g.round + 1}.`); }
function winDuel(g, p, why) {
  p.score++; g.round++;
  if (p.score >= g.set.wins) { g.fx.feed?.(why); return g.finish(`${p.score} rounds won`); }
  newDuel(g, `${why} ${p.name} takes it.`, true);
}
function spawnDrone(g) {
  const hard = Math.min(1, g.downed / 20), r = g.rng, first = !g.made;
  g.drones.push({ id: ++g.made, born: g.now, life: (first ? 14 : 11 - hard * 4) + r() * 2, yaw: first ? r() * 80 - 40 : r() * 360, pitch: r() * 32 - 2,   // the first one is in front, the rest anywhere
    drift: (r() - .5) * (6 + hard * 10), sway: 3 + r() * 6, speed: .8 + r() * .8, phase: r() * 6 });
  g.nextAt = g.now + 2.5 - hard * 1.3;
}
// Where a drone is at a moment. far: 1 when it appears, 0 when it reaches the player
export function droneAt(d, t) {
  const s = Math.max(0, t - d.born), a = s * d.speed + d.phase;
  return { yaw: d.yaw + d.drift * s + d.sway * Math.sin(a), pitch: d.pitch + d.sway * .5 * Math.sin(a * 1.7), far: Math.max(0, 1 - s / d.life) };
}
export const hitSize = far => 5 + (1 - far) * 8;   // degrees from its middle that still count
function droneInSight(g, t) {
  const look = dirOf(g.look.yaw, g.look.pitch); let best = null, by = 0;
  for (const d of g.drones) { const s = droneAt(d, t), over = hitSize(s.far) - angle(look, dirOf(s.yaw, s.pitch)); if (over >= by) { best = d; by = over; } }
  return best;
}
function makeIt(g, p) { g.role(p, "It", RED); g.say(`${p.name} is It!`); g.fx.signal?.(); }
function nextDraw(g) { g.signalAt = null; g.fired = new Set(); g.banner = "Wait"; g.quietUntil = g.now + 1; g.readyAt = Math.ceil(g.now) + 3 + Math.floor(g.rng() * 5); }
function endDraw(g) { if (++g.round >= g.mode.rounds) g.finish("Five rounds done"); else nextDraw(g); }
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
    Object.assign(this, { modeId, set: settings, fx, rng, elapsed: 0, now: 0, banner: "", over: false, reason: "", frenzy: false });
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
  shot(id, now) { if (!this.over) { this.now = Math.max(this.now, now); this.mode.shot?.(this, this.byId(id), now); } }
  tick(elapsed) {   // call often: rules run once per whole second
    this.now = Math.max(this.now, elapsed);
    if (!this.over) this.mode.frame?.(this);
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
