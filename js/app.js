import { canFight, canAmmo, HITS, WAITS, NADES, HIT, SAFE, takeHit, tagNow, MODES, TEAMS, NO_LIMIT, Game } from "./games.js?v=47";
import { Blaster, Bot, chooseBlaster, hasBluetooth, knownBlasters, nearby } from "./blaster.js?v=47";
import { makeLab } from "./lab.js?v=47";
import { HANDICAPS, handicap, handicapHP, DEFAULT_SOUNDS, Power, powerList, MAXHP, DAMAGE, settings as settings36 } from "./powers.js?v=47";
import { makePhone } from "./phonesound.js?v=47";
import { makeArena } from "./arena.js?v=47";
import { Rules } from "./rules.js?v=47";
import { makeStore, clean } from "./settings.js?v=47";

const $ = id => document.getElementById(id);

// Mission grid look: an icon + colour per mode, grouped by how much they lean on the phone's Bluetooth link.
const MI = {
  cross:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
  flags:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 21V4M5 4h9l-2 3 2 3H5"/><path d="M19 21V9M19 9h-5"/></svg>',
  skull:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14z"/><circle cx="9" cy="11" r="1.6" fill="currentColor"/><circle cx="15" cy="11" r="1.6" fill="currentColor"/></svg>',
  bio:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 9V3M9.5 13.5 4 17M14.5 13.5 20 17"/></svg>',
  crown:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/></svg>',
  tag:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 12 12 3h8v8l-9 9z"/><circle cx="16" cy="8" r="1.6" fill="currentColor"/></svg>',
  shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2 20 5v6c0 5-3.5 8-8 11-4.5-3-8-6-8-11V5z"/><path d="m9 12 2 2 4-4"/></svg>',
  bolt:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  boss:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 7l3-3 2 3h6l2-3 3 3-2 4 2 3-4 4H8l-4-4 2-3z"/><circle cx="9.5" cy="11" r="1.4" fill="currentColor"/><circle cx="14.5" cy="11" r="1.4" fill="currentColor"/></svg>',
  target:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
  bomb:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><circle cx="11" cy="15" r="6"/><path d="M15 9l3-3M18 6l1 1M18 6l-1-1"/></svg>',
  drone:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><circle cx="5" cy="6" r="2.4"/><circle cx="19" cy="6" r="2.4"/><rect x="9" y="10" width="6" height="5" rx="1"/><path d="M5 8.4 9.5 12M19 8.4 14.5 12M10 15l-1.5 3M14 15l1.5 3"/></svg>',
};
const MC = { lms:["c0","skull"], telim:["c1","flags"], ffa:["orange","cross"], team:["c1","flags"], boss:["c0","boss"], race:["c3","tag"],
  dronehunt:["c1","drone"], test:["dim","cross"], target:["c2","target"], draw:["c3","bolt"],
  western:["orange","bolt"], tag:["solo","tag"], zombies:["c2","bio"], king:["c3","crown"], vip:["c1","shield"], contracts:["orange","target"], potato:["c0","bomb"] };
const TIERS = [
  ["Battles · work at a distance", ["lms", "telim", "ffa", "team", "boss", "race"]],
  ["Solo & practice", ["dronehunt", "draw", "target", "test"]],
  ["Live · keep the phone within ~30 ft", ["western", "tag", "zombies", "king", "vip", "contracts", "potato"]],
];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const store = makeStore(localStorage);
const TV = new URLSearchParams(location.search).has("tv");
const channel = window.BroadcastChannel ? new BroadcastChannel("nerf-laser-tag") : { postMessage() {} };
const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const TOUCH = matchMedia("(pointer: coarse)").matches || APPLE;

// ---------- scoreboard: drawn from a plain snapshot, so the TV window shows exactly the same thing ----------
function teamClass(p, s) { return s.teams ? `t${p.team}` : p.hw < 2 ? `t${p.hw}` : "solo"; }
function drawStage(s, el = $("stage")) {
  if (s.phase === "lobby") {
    el.innerHTML = `<div class="idle"><p class="modename">${esc(s.mode)}</p><h2>Get ready</h2><p>${esc(s.how)}</p><div class="chips">${s.players.map(p => `<span class="chip ${s.teams ? "t" + p.team : "solo"}">${esc(p.name)}</span>`).join("")}</div></div>`;
    return;
  }
  const done = s.phase === "result";
  const head = done
    ? `<div class="winner"><p class="modename">${esc(s.mode)} · ${esc(s.result.reason)}</p><h2>${esc(s.result.title)}</h2></div>`
    : `<div class="top"><p class="modename">${esc(s.mode)}${s.frenzy ? " · <b>Points ×2</b>" : ""}</p><div class="clock ${s.phase === "countdown" ? "count" : s.left <= 10 || s.frenzy || /^(FIRE|DRAW)!$/.test(s.clock) ? "hot" : ""}">${esc(s.clock)}</div>${s.callout ? `<p class="callout">${esc(s.callout)}</p>` : ""}</div>`;
  const teams = s.teamScores ? `<div class="teams">${s.teamScores.map(t => `<div class="team t${t.team}"><span>${TEAMS[t.team]}</span><b>${t.score}</b></div>`).join("")}</div>` : "";
  const rows = s.players.map((p, i) => {
    const status = p.out ? "Out" : !p.up ? "Out of range" : p.down ? "Down" : "";
    const hp = p.maxHP ? Math.round(100 * Math.max(0, p.hp ?? 0) / p.maxHP) : 0;
    return `<li class="${teamClass(p, s)} ${p.out && !done ? "isout" : ""} ${done && s.result.ids.includes(p.id) ? "won" : ""}">
      <span class="rank">${i + 1}</span>
      <div class="who"><b>${esc(p.name)}</b>${p.role ? `<em>${esc(p.role)}</em>` : ""}${p.targetName && !done ? `<em>Target: ${esc(p.targetName)}</em>` : ""}${status && !done ? `<i>${status}</i>` : ""}
        ${done ? "" : `<div class="hp" role="img" aria-label="Health ${hp}%"><div style="width:${hp}%"></div></div>`}</div>
      <div class="stats"><span><b>${p.kills}</b>tags</span><span><b>${p.deaths}</b>downs</span>${p.lives == null ? "" : `<span><b>${p.lives}</b>lives</span>`}<span><b>${p.shots ? Math.min(100, Math.round(100 * p.hits / p.shots)) + "%" : "–"}</b>aim</span></div>
      <span class="score">${p.score}</span></li>`;
  }).join("");
  el.innerHTML = head + teams + `<ol class="board">${rows}</ol>` + (s.awards?.length ? `<div class="awards">${s.awards.map(a => `<div><span>${a[0]}</span><b>${esc(a[1])}</b><small>${esc(a[2])}</small></div>`).join("")}</div>` : "")
    + (done ? "" : `<ul class="feed">${s.feed.map(f => `<li>${esc(f)}</li>`).join("")}</ul>`);
}

if (TV) {
  document.body.classList.add("tv");
  channel.onmessage = e => { if (e.data.stage) drawStage(e.data.stage); };
  channel.postMessage({ hello: true });
  $("stage").innerHTML = `<div class="idle"><h2>Scoreboard</h2><p>Waiting for the host window. Press F11 for full screen.</p></div>`;
} else host();

// ---------- host ----------
function host() {
  const blasters = [];
  let game = null, phase = "lobby", startAt = 0, count = 0, feed = [], skip = false, run = 0, lastBeep = 0, lock = null, result = null, best = null, lastDebrief = null;
  let modeId = store.get("mode", "ffa");
  if (!MODES[modeId]) modeId = "ffa";
  const settings = () => ({ ...{ mins: MODES[modeId].mins, lives: MODES[modeId].lives, target: MODES[modeId].target, bombs: MODES[modeId].bombs, cooldown: MODES[modeId].cooldown ?? 5, health: 0, nades: NADES, ammo: 0, count: 10, ...MODES[modeId].extra }, ...store.get("set:" + modeId, {}) });
  const others = b => game.players.filter(p => p.pid !== b.pid).map(p => p.pid);
  const blasterOf = p => blasters.find(b => b.id === p.id);
  const inGame = b => game?.byId(b.id);

  // sound and voice (made on this computer; only voices installed locally are used)
  let audio;
  function beep(f, ms = 120) {
    if (!$("sound").checked) return;
    if (!audio) return;
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f; o.connect(g).connect(audio.destination);
    g.gain.setValueAtTime(.2, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + ms / 1000);
    o.start(); o.stop(audio.currentTime + ms / 1000);
  }
  function wakeSound() {   // phones only allow sound that was first started by a tap
    if (!$("sound").checked) return;
    const A = window.AudioContext || window.webkitAudioContext;
    if (A) { audio ||= new A(); audio.resume?.(); }
    if (window.speechSynthesis && !wakeSound.done) { wakeSound.done = true; speechSynthesis.speak(new SpeechSynthesisUtterance(" ")); }
  }
  function gun(kind) {   // shots played by the phone instead of the blaster
    if (!audio || !$("sound").checked) return;
    const t = audio.currentTime, g = audio.createGain(), len = { ray: .3, shotgun: .5, quack: .25 }[kind];
    g.connect(audio.destination); g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    let o;
    if (kind === "shotgun") {
      const buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = buf.getChannelData(0), f = audio.createBiquadFilter();
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      o = audio.createBufferSource(); o.buffer = buf; f.type = "lowpass"; f.frequency.value = 1100; o.connect(f).connect(g);
    } else {
      o = audio.createOscillator(); o.type = "sawtooth"; o.connect(g);
      const [a, b] = kind === "ray" ? [1800, 120] : [420, 230];
      o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len);
    }
    o.start(t); o.stop(t + len);
  }
  async function keepAwake() { try { lock = await navigator.wakeLock?.request("screen"); } catch {} }
  document.addEventListener("click", wakeSound);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && (game || phase === "lab") && phase !== "result") keepAwake(); });
  function say(t) {
    if (!$("sound").checked || !window.speechSynthesis) return;
    const v = speechSynthesis.getVoices().filter(v => v.localService && v.lang.startsWith("en"))[0];
    if (!v) return;
    const u = new SpeechSynthesisUtterance(t); u.voice = v; u.rate = 1.1; speechSynthesis.speak(u);
  }
  const addFeed = t => { feed.unshift(t); feed.length = Math.min(feed.length, 8); };

  function snapshot() {
    const m = MODES[modeId];
    if (!game) return { phase: "lobby", mode: m.name, how: m.how, teams: !!m.teams, players: blasters.map(b => ({ name: b.name, team: b.team })) };
    const left = Math.max(0, game.secs - Math.floor((Date.now() - startAt) / 1000));
    return { phase, mode: m.name, teams: !!m.teams, frenzy: game.frenzy, left: phase === "live" ? left : 99,
      clock: phase === "setup" ? "Setting up" : phase === "countdown" ? String(count) : phase === "live" ? game.banner || clock(left) : "Counting up",
      callout: phase === "live" ? callout() : "", teamScores: m.teams ? game.teamScores() : null, feed, result, awards: phase === "result" ? awards() : null,
      players: game.ranked().map(p => ({ ...p, targetName: p.target && game.byId(p.target).name, lives: p.livesLeft === NO_LIMIT ? null : p.livesLeft })) };
  }
  function callout() {
    const p = game.players.find(p => ["It", "King", "Bomb"].includes(p.role));
    return p ? `${p.name} ${{ It: "is It!", King: "is King!", Bomb: "has the bomb!" }[p.role]}` : "";
  }
  function draw() { const s = snapshot(); drawStage(s); channel.postMessage({ stage: s }); arena.sync(); }
  channel.onmessage = e => { if (e.data.hello) draw(); };

  function awards() {
    if (game.mode.solo) return best ? [best] : [];
    const P = game.players, top = f => [...P].sort((a, b) => f(b) - f(a))[0], out = [];
    const k = top(p => p.kills); if (k.kills) out.push(["Most tags", k.name, `${k.kills} tags`]);
    const acc = P.filter(p => p.shots >= 5 && p.hits).sort((a, b) => b.hits / b.shots - a.hits / a.shots)[0];
    if (acc) out.push(["Sharpshooter", acc.name, `${Math.min(100, Math.round(100 * acc.hits / acc.shots))}% aim`]);
    const d = top(p => -p.deaths); out.push(["Hardest to tag", d.name, `${d.deaths} downs`]);
    const h = top(p => p.heals); if (h.heals) out.push(["Medic", h.name, `${h.heals} heals`]);
    return out;
  }

  // ---------- Drone Hunt arena (a live, animated view for the solo "arena" mode; the engine still owns the rules) ----------
  const arena = makeArena({ el: $("arena"), beep, clock, end: () => $("end").click(), state: () => ({ game, phase, count, t: phase === "live" ? (Date.now() - startAt) / 1000 : 0 }),
    fire() { const p = game.players[0]; p.shots++; gun("ray"); game.shot(p.id, (Date.now() - startAt) / 1000); } });   // tapping the screen fires too

  // The sound chosen for a moment in the game, instead of the blaster's own
  function moment(b, k) {
    const i = store.get("moments", {})[k]; if (i == null || !b?.up) return;
    if (k === "down") b.hushShots = Date.now() + 600;   // so a last shot doesn't cover it
    b.send([0x4E, i, 1]);
  }

  // ---------- blasters ----------
  const on = {
    report(b, d) {
      if (phase === "lab") return lab.heard(b, d);
      if (d[0] === 0x49 && phase === "lobby") note(`${b.name}'s trigger works. Blasters only fire once a game starts, so try Test Fire.`);
      const p = inGame(b);
      if (!p || (phase !== "live" && phase !== "ending")) return;
      const c = d[0];
      for (const pw of [...powers.values()]) pw.heard(b, d, Date.now());
      if (phase === "live") {
        if (c === 0x30) { b.saw(d[2], "h"); b.last = d[2];
          if (noWait()) { const r = takeHit(game, p, d[2], d[1], d[3] || HIT, (Date.now() - startAt) / 1000); if (p.out) b.quietStop(); else b.send([0x39, TOP_UP]); if (r === "tag") { beep(300, 250); moment(b, "down"); } else if (r === "hit") moment(b, "hit"); return draw(); }
          game.hit(b.id, d[2], d[4], d[1]); if (game.mode.topUp && d[4] > 0) { b.send([0x39, p.maxHP]); p.hp = p.maxHP; } if (d[4] > 0) moment(b, "hit"); }
        else if (c === 0x3E) { if (b.last) b.saw(b.last, "e"); game.kill(b.id, d.length > 2 && p.startLives !== NO_LIMIT ? d[2] : null, b.last); b.last = null; beep(300, 250); moment(b, "down"); }
        else if (c === 0x3F) { game.respawn(b.id); p.ammo = b.maxAmmo; const hp = startHP(b); if (hp) b.send([0x39, hp]); moment(b, "back"); }
        else if (c === 0x52) { const now = Date.now(); if (p.nades > 0 && b.lastReload && now - b.lastReload < 700) { b.lastReload = 0; throwNade(b, p); } else b.lastReload = now; }
      }
      if (c === 0x32) { p.ammo = d[2]; if (game.set.ammo && canAmmo(game.mode) && phase === "live" && d[2] <= 5) { b.send([0x3B, b.maxAmmo]); p.ammo = b.maxAmmo; } if (phase === "live") { if (!powers.has(b) || b.phone) b.playSound(gun); p.shots++; if (game.mode.arena) arena.aim(); game.shot(b.id, (Date.now() - startAt) / 1000); if (game.mode.test) addFeed(`${b.name} fired shot ${p.shots} (${p.ammo} ammo left)`); } }
      else if (c === 0x31) p.ammo = d[1];
    },
    async link(b, up) {
      if (phase === "lab") lab.linked(b);
      const p = inGame(b);
      if (p) p.up = up;
      if (up && b.boosted && !powers.has(b) && phase !== "lab") { b.boosted = false; b.send(loadout(b)); }   // its power-up ran out while it was away
      if (p && phase === "live") { addFeed(up ? `${b.name} is back in range` : `${b.name} is out of range (the blaster keeps counting)`); if (up) { await catchUp(b); if (phase === "live" && p.hw !== 2) b.setTeam(p.hw); } }
      lobby();
    },
  };
  async function catchUp(b) {
    const g = game, p = inGame(b);
    const r = await b.missed(others(b));
    if (game !== g || !p) return;
    for (const m of r.list) {
      for (let i = 0; i < m.h; i++) g.hit(b.id, m.pid, null, null, true);
      for (let i = 0; i < m.e; i++) g.kill(b.id, null, m.pid, true);
    }
    if (r.shots != null) p.shots = Math.max(p.shots, r.shots);
    if (r.state && phase === "live" && noWait()) b.send([0x39, TOP_UP]);
    else if (r.state && phase === "live") { p.hp = r.state.hp; p.ammo = r.state.ammo; p.down = r.state.hp === 0; }
  }
  function setup(b, saved) { const s = clean("b:" + b.id, saved); b.power = s.power; b.sound = s.sound; b.phone = s.phone; b.gap = s.gap ?? 0; b.sound2 = s.sound2 ?? ""; b.rep = !!s.rep; }
  function reload(all) {   // settings were undone, reset or loaded: use them now
    $("volume").value = store.get("volume", 31); $("sound").checked = store.get("sound", true);
    for (const b of blasters) {
      const saved = store.get("b:" + b.id, {});
      if (!b.bot || all) setup(b, saved);
      b.name = saved.name || b.name; b.team = saved.team ?? b.team;
      b.setVolume(store.get("volume", 31));
    }
    lobby();
  }
  // power-ups in a game: given by the host, or by the rules on the ones people made
  const powers = new Map();
  let rules = null, giveTo = "", givePow = "machine";
  const canPower = p => { const b = blasterOf(p); return phase === "live" && !!b?.up && !!b.attr && !p.down && !p.out && !powers.has(b); };
  function givePower(p, x, why) {
    if (!canPower(p)) return false;
    const b = blasterOf(p);
    addFeed(`⚡ ${b.name} got ${x.name}${why ? ` (${why})` : ""}`); beep(1300, 250);
    if (x.when) say(`${b.name}!`);
    powers.set(b, new Power(x.kind, b, blasters.filter(inGame), x.secs ?? 15, Date.now(), { say, sound: k => x.sound ?? DEFAULT_SOUNDS[k], send: (y, bytes) => y.send(bytes),
      end: () => { powers.delete(b); if (phase === "live") { addFeed(`${b.name}'s ${x.name} ran out`); lobby(); } } },
      { name: x.name, dmg: x.dmg, gap: x.gap, sound2: x.sound2, rep: x.rep, endSound: x.endSound, base: loadout(b), custom: !!x.when }));
    lobby(); return true;
  }
  const endPowers = () => { for (const pw of [...powers.values()]) pw.finish(); };
  setInterval(() => { for (const pw of [...powers.values()]) pw.tick(Date.now()); }, 30);
  function join(b) {
    const saved = store.get("b:" + b.id, {});
    const memo = store.get("guns", []).find(g => g.id === b.id);   // as it was before a refresh
    b.name = saved.name || memo?.name || (b.bot ? `Bot ${blasters.filter(x => x.bot).length + 1}` : `Player ${blasters.length + 1}`);
    b.team = saved.team ?? memo?.team ?? blasters.length % 2;
    setup(b, saved);
    b.volume = store.get("volume", 31);
    if (!b.bot) store.set("guns", [...store.get("guns", []).filter(g => g.id !== b.id), { id: b.id, name: b.name, team: b.team }]);
    blasters.push(b); lobby();
  }
  let finding = false;
  const missing = () => store.get("guns", []).filter(g => !blasters.some(b => b.id === g.id));
  async function reconnectGuns(asked) {   // after a refresh: relink the blasters used before, without the Bluetooth list
    const want = missing();
    if (finding || !want.length) return;
    finding = true; lobby();
    let found = 0, seen = null;
    try {
      seen = await knownBlasters();
      await Promise.all((seen ?? []).filter(d => want.some(g => g.id === d.id)).map(async dev => {
        const b = new Blaster(dev, on); b.volume = store.get("volume", 31);
        try { try { await b.connect(); } catch { await nearby(dev); await b.connect(); } } catch { b.close(); return; }
        if (blasters.some(x => x.id === b.id)) return;   // added by hand meanwhile
        found++; join(b); b.setVolume(b.volume);
      }));
    } catch {}
    finding = false; lobby();
    if (found) note("");
    else if (asked) note(seen?.length ? "Couldn't reach your guns. Check they're switched on with the trigger held, then try again or use Add blaster." : "This browser didn't remember your guns, so use Add blaster.");
  }
  async function addReal(showAll) {
    let dev;
    try { dev = await chooseBlaster(showAll); } catch (e) { if (e.name !== "NotFoundError") note(e.message); return; }
    const old = blasters.find(b => b.id === dev.id);
    if (old) { old.want = true; if (!old.up) old.reconnect(); return; }
    const b = new Blaster(dev, on); join(b);
    try { await b.connect(); note(""); } catch (e) { note(`${b.name}: ${e.message}. Still trying. Check it was switched on with the trigger held.`); b.reconnect(); }
    lobby();
  }
  async function addBot() { const b = new Bot(on); join(b); await b.connect(); lobby(); }
  const note = t => { $("note").textContent = t; $("note").hidden = !t; };

  setInterval(() => {   // bots pick someone worth shooting
    const all = blasters.filter(b => b.bot && b.playing && b.up);
    for (const b of all) {
      if (phase === "lab" && (b !== lab.shooter || lab.holding)) continue;
      if (Math.random() > .45 || (game?.mode.shot && !/^(FIRE|DRAW)!$/.test(game.banner))) continue;
      const foes = all.filter(x => x !== b && (b.s.team === 2 || b.s.team !== x.s.team));
      b.shoot(foes[Math.floor(Math.random() * foes.length)]);
    }
  }, 500);

  // ---------- lobby ----------
  const pick = document.createElement("div"); pick.id = "pick"; pick.append($("how"), $("settings"), $("start")); $("modes").append(pick);
  let shownMode = null;
  function lobby() {
    const m = MODES[modeId], s = settings(), ready = blasters.filter(b => b.up);
    document.body.dataset.phase = phase;
    if (!$("players").contains(document.activeElement) || document.activeElement.tagName !== "INPUT")
      $("players").innerHTML = blasters.map((b, i) => `<li class="${m.teams ? "t" + b.team : "solo"}">
        <input data-name="${i}" value="${esc(b.name)}" maxlength="16" aria-label="Player name">
        ${m.teams ? `<select data-team="${i}" aria-label="Team">${TEAMS.map((t, n) => `<option value="${n}" ${n === b.team ? "selected" : ""}>${t}</option>`).join("")}</select>` : ""}
        <select data-power="${i}" aria-label="Loadout" title="Weapon class, or a kid boost to give a younger player a stronger blaster">${HANDICAPS.map((h, n) => `<option value="${n}" ${n === (b.power || 0) ? "selected" : ""}>${h.name}</option>`).join("")}</select>
        <small>${b.bot ? "Practice bot" : b.typeName} · ${b.up ? "Connected" : "Connecting…"}${b.battery != null && !b.bot ? ` · Battery ${b.battery}%` : ""}</small>
        <button class="quiet" data-drop="${i}">Remove</button></li>`).join("") || `<li class="empty">No blasters yet. Add yours, or add a few bots to try it out.</li>`;
    $("recon").hidden = !finding && !missing().length; $("recon").disabled = finding; $("recon").textContent = finding ? "Looking for your guns…" : "Reconnect my guns";
    $("shuffle").hidden = !(m.teams && blasters.length > 1) && !(m.max && blasters.length > m.max);
    $("shuffle").textContent = m.max ? "Pick a random pair" : "Shuffle teams";
    const card = id => { const x = MODES[id]; if (!x) return ""; const [c, ic] = MC[id] || ["orange", "cross"];
      return `<button data-mode="${id}" aria-pressed="${id === modeId}" style="--c:var(--${c})"><span class="mi">${MI[ic] || MI.cross}</span>${x.live ? '<span class="rng">◎ in range</span>' : ""}<b>${x.name}</b><span>${x.tag}</span><small>${x.min}+ ${x.unit ?? (x.min > 1 ? "players" : "player")}</small></button>`; };
    const shown = new Set(TIERS.flatMap(([, ids]) => ids));
    if (shownMode !== modeId) {   // the chosen game opens its options right underneath
    shownMode = modeId; pick.remove();
    $("modes").innerHTML = TIERS.map(([label, ids]) => `<div class="tier" style="grid-column:1/-1">${label}</div>` + ids.map(card).join("")).join("")
      + Object.keys(MODES).filter(id => !shown.has(id)).map(card).join("");
    $("modes").querySelector("[aria-pressed=true]").after(pick);
    }
    $("how").textContent = m.how + (m.live ? " Stay within Bluetooth range of the phone." : "");
    const f = (k, l, min, max) => `<label>${l}<input type="number" data-set="${k}" value="${s[k]}" min="${min}" max="${max}"></label>`;
    const sel = (k, l, list) => `<label>${l}<select data-set="${k}">${(list.some(([n]) => n === s[k]) ? list : [...list, [s[k], k === "cooldown" ? `~${s[k] + 5} seconds` : s[k]]].sort((a, b) => a[0] - b[0])).map(([n, t]) => `<option value="${n}" ${n === s[k] ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
    if (!$("settings").contains(document.activeElement))
      $("settings").innerHTML = (canFight(m) ? sel("health", "Health", [[0, "Normal"], ...HITS.map(n => [n, `${n} hit${n > 1 ? "s" : ""}`])]) + sel("cooldown", "Respawn", WAITS.map(n => [n, n ? `~${n + 5} seconds` : "No wait"])) + sel("nades", "Grenades each", [0, 1, 2, 3, 4, 5].map(n => [n, n || "None"])) : "")
        + (canAmmo(m) ? sel("ammo", "Ammo", [[0, "Normal"], [1, "Unlimited"]]) : "") + f("mins", "Minutes", 1, 60) + (m.lives ? f("lives", "Lives", 1, 20) : "") + (m.target ? f("target", "Tags to win", 1, 50) : "") + (m.bombs ? f("bombs", "Bomb lives", 1, 10) : "") + (m.extra ? f("paces", "Paces", 1, 30) + f("paceSecs", "Seconds per pace", 1, 5) + f("wins", "Rounds to win", 1, 10) : "") + f("count", "Countdown (sec)", 0, 60) + (canFight(m) && s.cooldown === 0 ? `<p class="help">No wait: a knockout still counts, but you play right on and can't be hit for ${SAFE} seconds. The phone keeps score, so stay within about 30 feet of it.</p>` : "");
    const sides = new Set(ready.map(b => b.team)).size;
    const why = ready.length < m.min ? `Needs ${m.min} connected ${m.unit ?? "players"} (${ready.length} now)` : m.teams && sides < 2 ? "Put players on at least two teams" : "";
    $("start").disabled = !!why; $("start").textContent = why || `Start ${m.name}`;
    $("late").innerHTML = phase === "ending" ? blasters.filter(b => inGame(b) && !b.up).map(b => `<p>Bring ${esc(b.name)}'s blaster back in range to count its last hits.</p>`).join("") : "";
    $("skip").hidden = !$("late").innerHTML;
    $("rejoin").innerHTML = phase === "live" ? blasters.filter(b => inGame(b) && !b.bot).map(b => `<button class="quiet" data-rejoin="${blasters.indexOf(b)}">Restart ${esc(b.name)}</button>`).join("") + givers() : "";
    hall(); renderDebrief();
    if (phase === "lobby") draw();
  }
  function givers() {   // host controls under a live game
    if (game.mode.solo) return "";
    const on = game.players.filter(p => !p.out), to = on.find(p => p.id === giveTo) ?? on[0]; if (!to) return "";
    return `<div class="give"><select data-give="to" aria-label="Player">${on.map(p => `<option value="${esc(p.id)}" ${p === to ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select><select data-give="pow" aria-label="Power-up">${powerList(store.get("powerups", [])).map(x => `<option value="${x.id}" ${x.id === givePow ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select><button data-givenow>Give power-up</button></div>`;
  }
  function hall() {
    const h = Object.entries(store.get("hall", {})).sort((a, b) => b[1].wins - a[1].wins || b[1].tags - a[1].tags).slice(0, 10);
    $("hall").innerHTML = h.length ? `<table><tr><th>Player</th><th>Wins</th><th>Games</th><th>Tags</th></tr>${h.map(([n, x]) => `<tr><td>${esc(n)}</td><td>${x.wins}</td><td>${x.games}</td><td>${x.tags}</td></tr>`).join("")}</table>` : "<p>Finish a game to start the leaderboard. Bots aren't counted.</p>";
  }
  function renderDebrief() {
    const el = $("debrief"); if (!el) return;
    const snap = lastDebrief || store.get("debrief", null);
    if (!snap) { el.innerHTML = `<div class="idle"><h2>No missions yet</h2><p>Finish a game and its final scoreboard, awards and standouts land here to look back on.</p></div>`; return; }
    drawStage(snap, el);
  }

  // ---------- running a game ----------
  const GRENADE_DMG = 4;
  function throwNade(shooterB, s) {   // area attack: every enemy still in the game loses health at once
    if (s.nades <= 0) return;
    s.nades--;
    let hitCount = 0;
    for (const v of game.players) {
      if (v === s || v.down || v.out || !v.up || (noWait() && (Date.now() - startAt) / 1000 < (v.safeUntil ?? 0))) continue;
      if (game.mode.teams && v.team === s.team) continue;
      const vb = blasterOf(v), cur = v.hp ?? v.maxHP ?? 10, newHP = Math.max(0, cur - GRENADE_DMG);
      v.hp = newHP; s.hits++;
      if (noWait()) { if (!newHP) { tagNow(game, v, s.pid, (Date.now() - startAt) / 1000); if (v.out) vb?.quietStop(); } }
      else if (vb) { vb.last = s.pid; vb.send([0x39, newHP]); }   // 0 makes a real blaster report 0x3E (down), credited to the thrower via b.last
      hitCount++;
    }
    shooterB.send([0x4E, DEFAULT_SOUNDS.grenade, 1]);   // built-in explosion sound
    addFeed(`💣 ${s.name} threw a grenade — ${hitCount} hit${hitCount === 1 ? "" : "s"}!${s.nades ? "" : " (last one)"}`);
    beep(1500, 300); say(`${s.name}'s grenade!`); draw();
  }
  const TOP_UP = 25;   // plenty of health, so quick hits can't outrun the refill
  const noWait = () => !!game && canFight(game.mode) && game.set.cooldown === 0;   // the blasters are never knocked out: the phone keeps their health
  function fullHP(b) {   // the health a player starts with, or null for the blaster's own. Kid boosts still count on top of the game's choice
    const boost = (b.power && handicapHP(b.power)) || null, hits = game && canFight(game.mode) ? game.set.health : 0;
    return hits ? Math.min(60, Math.round(hits * HIT * (boost ?? 10) / 10)) : boost;
  }
  const startHP = b => game?.mode.topUp || noWait() ? TOP_UP : game?.mode.oneShot ? 1 : fullHP(b);   // what the blaster itself is told
  function loadout(b) {   // the player's loadout, plus what the game itself needs
    const own = handicap(b.attr, b.power || 0), m = game?.mode;
    return m?.oneShot ? settings36(own, { [MAXHP]: 10, [DAMAGE]: 10 }) : m && startHP(b) ? settings36(own, { [MAXHP]: startHP(b) }) : own;
  }
  async function arm(b, p, secs) {
    // 10 spare seconds: this page ends the game, and the blaster stops itself soon after if it is out of range
    await b.setup({ pid: p.pid, team: p.hw, lives: p.startLives === NO_LIMIT || noWait() ? NO_LIMIT : p.livesLeft, secs: secs + 10, cooldown: Math.max(1, game.set.cooldown), others: others(b) });
    if (b.attr) b.send(loadout(b));   // per-player power handicap: damage/maxHP/reload, re-applied each game (0x36, never saved to the blaster). HP itself is set just after start().
  }
  async function start() {
    if (MODES[modeId].arena) { arena.askMotion(); arena.begin(); }   // must come first: phones only allow motion straight from a tap
    const list = blasters.filter(b => b.up).slice(0, MODES[modeId].max), my = ++run;
    feed = []; result = null; skip = false; phase = "setup";
    game = new Game(modeId, list, settings(), {
      team: (p, hw) => { if (phase === "live") blasterOf(p)?.setTeam(hw); },
      stop: p => { if (phase === "live") blasterOf(p)?.quietStop(); }, say, feed: addFeed, signal: () => beep(1500, 350),
      ready: () => { if (game?.mode.oneShot && phase === "live") for (const b of blasters.filter(inGame)) b.send([0x39, 1]); } });   // 1 health before every draw, since coming back refills it: any hit then knocks them out, whatever the damage
    for (const b of list) { const p = inGame(b); b.boosted = false; p.maxHP = p.hp = (noWait() ? fullHP(b) : startHP(b)) ?? b.maxHP; p.ammo = b.maxAmmo; b.last = null; b.lastReload = 0; p.nades = canFight(game.mode) ? game.set.nades : 0; }
    lobby(); draw();
    await keepAwake();
    await Promise.all(list.map(b => arm(b, inGame(b), game.secs)));
    if (run !== my) return;
    phase = "countdown";
    for (count = settings().count; count > 0; count--) { draw(); beep(count <= 3 ? 1000 : 700); await sleep(1000); if (run !== my) return; }
    rules = new Rules(game.mode.solo ? [] : store.get("powerups", []), modeId);
    phase = "live"; startAt = Date.now(); beep(1400, 400); addFeed("Go!");
    if (list.some(b => inGame(b).nades)) addFeed("Double-tap reload to throw a grenade");
    list.forEach(b => b.start());
    list.forEach(b => { const hp = startHP(b); if (hp) b.send([0x39, hp]); moment(b, "start"); });   // set the boosted starting health after start, so the game-start reset doesn't wipe it
    lobby(); loop(my);
  }
  async function loop(my) {
    while (run === my && phase === "live") {
      game.tick((Date.now() - startAt) / 1000);
      const left = game.secs - game.elapsed;
      if (left <= 10 && left > 0 && left !== lastBeep) { lastBeep = left; beep(900, 80); }
      if (game.over) return end(my);
      for (const g of rules.check(game, canPower)) givePower(g.player, g.power, g.why);
      draw(); await sleep(200);
    }
  }
  async function end(my) {
    const quiet = game.reason === "Ended by host";   // you ended it, so skip the fanfare
    phase = "ending"; endPowers(); if (!quiet) beep(500, 600); lobby(); draw();
    const list = blasters.filter(inGame), done = new Set();
    while (done.size < list.length && !skip && run === my) {
      await Promise.all(list.filter(b => b.up && !done.has(b)).map(async b => { await (quiet ? b.quietStop() : b.stop()); if (!quiet) moment(b, "end"); await catchUp(b); if (b.up) done.add(b); }));
      if (done.size < list.length) { lobby(); await sleep(400); }
    }
    if (run !== my) return;
    result = game.result(); phase = "result"; if (!quiet) say(result.title);
    const hall = store.get("hall", {});
    for (const p of game.players) {
      if (game.mode.test || game.mode.solo || blasterOf(p)?.bot) continue;
      const h = hall[p.name] ||= { wins: 0, games: 0, tags: 0 };
      h.games++; h.tags += p.kills; if (result.ids.includes(p.id)) h.wins++;
    }
    if (game.mode.solo) {   // personal best, kept per game length
      const p = game.byId(result.ids[0]), key = `best:${modeId}:${game.set.mins}`, old = store.get(key, null);
      best = p.score <= 0 && !old ? null : !old || p.score > old.score ? ["New best", p.name, `${p.score} points`] : ["Score to beat", old.name, `${old.score} points`];
      if (best?.[0] === "New best" && !blasterOf(p)?.bot) store.set(key, { name: p.name, score: p.score });
    }
    store.set("hall", hall); lock?.release?.();
    lastDebrief = snapshot(); try { store.set("debrief", lastDebrief); } catch {}
    lobby(); draw();
  }
  function toLobby() { run++; phase = "lobby"; endPowers(); blasters.forEach(b => b.quietStop()); game = null; phase = "lobby"; window.speechSynthesis?.cancel(); lock?.release?.(); lobby(); }

  const lab = makeLab({ phone: makePhone(() => { const A = window.AudioContext || window.webkitAudioContext; if (A) { audio ||= new A(); audio.resume?.(); } return audio; }), blasters, store, esc, beep, gun, say, keep: b => keep(b), reload, games: Object.entries(MODES).filter(([, m]) => !m.solo).map(([id, m]) => [id, m.name]), leave: toLobby, modes: Object.values(MODES).map(m => m.name) });
  $("labbtn").onclick = () => { phase = "lab"; keepAwake(); lobby(); lab.open(); scrollTo(0, 0); };

  // ---------- controls ----------
  $("add").onclick = () => addReal(false); $("all").onclick = () => addReal(true); $("recon").onclick = () => reconnectGuns(true); $("bot").onclick = addBot; $("start").onclick = start;
  $("end").onclick = () => { if (phase === "live") game.finish("Ended by host"); else toLobby(); };
  $("skip").onclick = () => { skip = true; };
  $("again").onclick = () => { toLobby(); start(); };
  $("back").onclick = toLobby;
  $("tvbtn").onclick = () => TOUCH ? document.body.classList.add("tv", "solo-tv") : open("?tv", "nerf-tv", "width=1280,height=720");
  if (TOUCH) $("tvbtn").textContent = "Big scoreboard";
  $("stage").addEventListener("click", () => document.body.classList.remove("tv", "solo-tv"));
  $("shuffle").onclick = () => {
    if (MODES[modeId].max) { for (let i = blasters.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [blasters[i], blasters[j]] = [blasters[j], blasters[i]]; } return lobby(); }
    const n = Math.max(2, new Set(blasters.map(b => b.team)).size), mixed = blasters.map(b => [Math.random(), b]).sort((a, b) => a[0] - b[0]);
    mixed.forEach(([, b], i) => { b.team = i % n; keep(b); }); lobby();
  };
  const keep = b => { if (!b.bot) store.set("b:" + b.id, { name: b.name, team: b.team, power: b.power || 0, sound: b.sound, phone: b.phone, gap: b.gap || undefined, sound2: b.sound2 || undefined, rep: b.rep }); };
  document.addEventListener("click", async e => {
    const t = e.target.closest("[data-mode],[data-drop],[data-rejoin]"); if (!t) return;
    if (t.dataset.mode) { modeId = t.dataset.mode; store.set("mode", modeId); lobby(); $("modes").querySelector("[aria-pressed=true]").scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    else if (t.dataset.drop) { const b = blasters.splice(+t.dataset.drop, 1)[0]; b.close(); store.set("guns", store.get("guns", []).filter(g => g.id !== b.id)); }
    else if (phase === "live") {   // blaster was switched off and on again mid-game
      const b = blasters[+t.dataset.rejoin], p = inGame(b);
      if (!b.up || p.out) return;
      await arm(b, p, game.secs - game.elapsed); if (phase !== "live") return;
      await b.start(); const hp = startHP(b); if (hp) b.send([0x39, hp]); p.hp = p.maxHP; p.down = false; addFeed(`${b.name} is back in the game`);
    }
    lobby();
  });
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-givenow]") || phase !== "live") return;
    const to = $("rejoin").querySelector("[data-give=to]").value, pow = $("rejoin").querySelector("[data-give=pow]").value;
    const p = game.byId(to), x = powerList(store.get("powerups", [])).find(x => x.id === pow);
    if (p && x && !givePower(p, x)) { addFeed(`${p.name} can't take a power-up right now`); draw(); }
  });
  document.addEventListener("change", e => {
    const d = e.target.dataset, v = e.target.value;
    if (d.give) { if (d.give === "to") giveTo = v; else givePow = v; return; }
    if (d.name) { const b = blasters[+d.name]; b.name = v.trim() || b.name; keep(b); }
    else if (d.team) { const b = blasters[+d.team]; b.team = +v; keep(b); }
    else if (d.power) { const b = blasters[+d.power]; b.power = +v; keep(b); }
    else if (d.set) { const x = e.target; store.set("set:" + modeId, { ...store.get("set:" + modeId, {}), [d.set]: x.tagName === "SELECT" ? +v : Math.min(+x.max, Math.max(+x.min, Math.round(+v) || 0)) }); x.blur(); }
    else return;
    e.target.blur(); lobby();
  });
  $("volume").value = store.get("volume", 31);
  $("volume").onchange = e => { store.set("volume", +e.target.value); blasters.forEach(b => b.setVolume(+e.target.value)); };
  $("sound").checked = store.get("sound", true);
  $("sound").onchange = e => store.set("sound", e.target.checked);
  window.addEventListener("beforeunload", e => { if (phase === "live") e.preventDefault(); });
  if (!hasBluetooth()) { $("add").disabled = $("all").disabled = true; note(APPLE
    ? "Safari and Chrome on iPhone can't reach the blasters. Get the free app Bluefy from the App Store, then open this same address in it. Bots work here."
    : "This browser can't talk to the blasters. Open this page in Chrome or Edge on Windows or Android. Bots still work here."); }
  lobby(); reconnectGuns(false);
}
