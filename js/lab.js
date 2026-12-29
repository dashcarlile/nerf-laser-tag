// Blaster Lab: find out what a real blaster can do, how wide its beam is, and whether it can hit targets on a TV.
import { WHEN, WHO } from "./rules.js?v=44";
import { POWERS, KINDS, Power, settings, cleanPower, DEFAULT_SOUNDS } from "./powers.js?v=44";
import { PHONE_SOUNDS, MOMENTS } from "./blaster.js?v=44";
export const FEET = [0, 1, 2, 3, 5], PER_STEP = 4;

// Matches shots with the hits they caused. The two reports come from different blasters, so either can arrive first.
export class Shots {
  constructor() { this.shots = []; this.hits = []; }
  shot(pid, t) { this.shots.push({ pid, t }); }
  hit(lane, pid, t) { this.hits.push({ lane, pid, t }); }
  settle(now) {   // shots old enough to judge, each with the targets that felt it
    const done = this.shots.filter(s => now - s.t >= 450);
    this.shots = this.shots.filter(s => now - s.t < 450);
    return done.map(s => {
      const mine = this.hits.filter(h => h.pid === s.pid && h.t >= s.t - 200 && h.t <= s.t + 450);
      this.hits = this.hits.filter(h => !mine.includes(h) && h.t > now - 2000);
      return { ...s, lanes: [...new Set(mine.map(h => h.lane))].sort() };
    });
  }
}

export class BeamTest {
  constructor() { this.step = 0; this.rows = FEET.map(feet => ({ feet, shots: 0, hits: 0 })); }
  get done() { return this.step >= FEET.length; }
  get row() { return this.rows[this.step]; }
  add(hit) { if (this.done) return false; this.row.shots++; if (hit) this.row.hits++; if (this.row.shots >= PER_STEP) { this.step++; return true; } return false; }
  verdict() {
    if (!this.rows[0].hits) return "No hits even when aimed straight at the dome. Check that the dome is uncovered and shooting is on, then run it again.";
    const wide = this.rows.filter(r => r.hits).pop().feet, clear = this.rows.find(r => r.feet > wide)?.feet;
    return clear ? `Shots still counted ${wide ? `${wide} ft off target` : "only when aimed at the dome"}, and stopped by ${clear} ft. Put two targets about ${clear * 2} ft apart to tell them apart.`
      : `Shots still counted ${wide} ft off target, so the beam is wide (or bouncing off the walls) at this distance.`;
  }
}

export class DuckRound {   // times in ms
  constructor(lanes, now, secs = 60, rand = Math.random) { Object.assign(this, { lanes, rand, end: now + secs * 1000, next: now + 3000, bird: null, ducks: 0, score: 0, friends: 0, msg: "Get ready" }); }
  tick(now) {
    if (this.bird && now > this.bird.until + (this.bird.dead ? 0 : 500)) {   // half a second of grace for a slow TV picture
      if (!this.bird.dead && !this.bird.friend) this.msg = "It got away";
      this.bird = null; this.next = now + 500 + this.rand() * 1200;
    }
    if (!this.bird && now >= this.next && now < this.end - 2500) {
      const friend = this.rand() < .2;
      this.bird = { lane: Math.floor(this.rand() * this.lanes), friend, until: now + 2500, dead: false };
      this.msg = friend ? "Hold your fire" : "Shoot!";
      if (!friend) this.ducks++;
    }
    return now >= this.end;
  }
  hit(lane, now) {
    const b = this.bird;
    if (!b || b.dead || b.lane !== lane) return false;
    b.dead = true; b.until = now + 700;
    if (b.friend) { this.friends++; this.score--; this.msg = "Don't shoot the farmer!"; } else { this.score++; this.msg = "Got it!"; }
    return true;
  }
}

const NAMES = { 0x30: d => `Hit by player ${d[2]}: ${d[4]} health left`, 0x31: d => `Ammo is now ${d[1]}`, 0x32: d => `Fired. ${d[2]} shots left`, 0x3E: () => "Knocked out", 0x3F: () => "Back in the game", 0x49: () => "Trigger pulled", 0x52: () => "Reloaded" };
const LEVELS = [["full", 1], ["half", .5], ["low", .1]];
const ART = {
  duck: `<svg viewBox="0 0 120 90" role="img" aria-label="Duck"><path d="M18 52q-10-6-14-16 16 4 24 6 14-10 34-6 4-22 22-22 16 0 18 16l16 6-16 6q-2 10-10 14-4 26-36 26-30 0-38-30z" fill="#ffd23f"/><path d="M102 30l16 6-16 6z" fill="#ff6a1f"/><path d="M36 50q18-10 32 2-10 16-32-2z" fill="#d99a00"/><circle cx="88" cy="27" r="4" fill="#15191d"/></svg>`,
  friend: `<svg viewBox="0 0 120 90" role="img" aria-label="Farmer, do not shoot"><path d="M28 90q2-32 32-32t32 32z" fill="#4aa8ff"/><circle cx="60" cy="40" r="19" fill="#f2c9a0"/><path d="M26 28h68l-8-7H76L72 5H48l-4 16H34z" fill="#c98a3a"/><circle cx="53" cy="40" r="2.5"/><circle cx="67" cy="40" r="2.5"/><path d="M52 49q8 6 16 0" fill="none" stroke="#15191d" stroke-width="2"/></svg>`,
};

// Default purpose of each built-in sound, from David's ear-verified catalog (research/sound-map.md).
// A user's own typed note for an index overrides the default. Indices above 40 repeat earlier sounds.
const SOUND_LABELS = {
  0: "Beep, 1 sec", 1: 'Letter "A"', 2: 'Letter "B"', 3: 'Letter "C"', 4: 'Letter "D"',
  5: 'Number "0"', 6: 'Number "1"', 7: 'Number "2"', 8: 'Number "3"', 9: 'Number "4"', 10: 'Number "5"',
  11: 'Number "6"', 12: 'Number "7"', 13: 'Number "8"', 14: 'Number "9"', 15: 'Number "10"',
  16: "Beep, 4 sec", 17: "Hurting / dying", 18: "Pickup ring", 19: "Super short beep", 20: "Short beep",
  21: "Short buzz zap", 22: "Game start / end", 23: "Electric zap",
  24: "Pack 0 blast", 25: "Pack 1 blast", 26: "Pack 2 blast", 27: "Pack 3 blast", 28: "Pack 4 blast",
  29: "Recharge / respawn", 30: "Recharge / respawn", 31: "3-round power burst", 32: "3-round burst",
  33: "3-round larger blast", 34: "Machine gun blast", 35: "3-4 round blast", 36: "Damage alarm",
  37: "Charge blast", 38: "Start / respawn / reload", 39: "Start / respawn / reload", 40: "Start / respawn / reload",
};
// The one Gun sound list: every sound built into the blaster, weapon-like ones first.
export const SOUND_GROUPS = [
  ["Blasts", [34, 32, 35, 33, 31, 37, 23, 21, 24, 25, 26, 27, 28]],
  ["Effects", [17, 18, 22, 29, 30, 36, 38, 39, 40]],
  ["Beeps", [0, 16, 19, 20]],
  ["Spoken letters and numbers", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]],
];

export function makeLab({ phone, blasters, store, esc, beep, gun, say, keep, reload, games = [], leave, modes = [] }) {
  const el = document.getElementById("lab"), scr = document.getElementById("range"), $ = q => el.querySelector(q);
  let hand = 0, firing = false, busy = false, log = [], pending = null, shots = new Shots(), beam = null, duck = null, targets = [], timer = 0, last = "", wantLanes = 1;
  let power = null, powTimer = 0, restart = false;
  let flashCol = 0, flashN = 3, flashing = false, wstep = -1;
  let hearOn = "gun", draft = null, powMsg = "", setMsg = "", sure = 0;   // the power-up being made, and messages beside the buttons
  const live = new Set();   // blasters switched into play. Normally just the one in your hand, so the others can't take stray hits
  let remote = false, pick = 0, pickTimer = 0;   // "pick a game with the blaster": trigger = next, pause (or reload) = choose
  const PICKLIST = modes.length ? modes : ["Free-for-All", "Team Battle", "Tag", "Zombie Outbreak"];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Guided test: one thing at a time. Tap the button, look at the blaster, say Worked or Nope.
  const STEPS = [
    { k: "Trigger", how: "Pull the trigger on the blaster. The box above should say the trigger was pulled.", label: "Turn shooting on", run: () => setFiring(true) },
    { k: "Team Red", how: "The light on top should turn red.", label: "Set Red", run: () => me()?.setTeam(0) },
    { k: "Team Blue", how: "The light on top should turn blue.", label: "Set Blue", run: () => me()?.setTeam(1) },
    { k: "Team Violet", how: "The light on top should turn violet.", label: "Set Violet", run: () => me()?.setTeam(2) },
    { k: "Color flash", how: "The light should blink a few times, then stop.", label: "Flash 3 times", run: () => { flashCol = 0; flashN = 3; return flashColor(); } },
    { k: "Health light", how: "The + light on the back should shift toward red.", label: "Set health low", run: async () => { await setFiring(true); const b = me(); b?.send([0x39, Math.max(1, Math.round((b.maxHP || 10) * .1))]); } },
    { k: "Ammo light", how: "The lightning-bolt light on the back should shift toward red.", label: "Set ammo low", run: async () => { await setFiring(true); const b = me(); b?.send([0x3B, Math.max(1, Math.round((b.maxAmmo || 10) * .1))]); } },
    { k: "Built-in sound", how: "You should hear a sound straight from the blaster.", label: "Play a sound", run: async () => { await setFiring(true); me()?.send([0x4E, 34, 1]); } },
    { k: "Phone sound", how: "A sound should play from THIS phone, not the blaster.", label: "Play phone sound", run: () => gun("ray") },
  ];
  const found = store.get("lab", {});
  for (let i = 0; i < 8; i++) delete found[`Light ${i}`];   // old yes/no answers that never recorded the color
  const soundNotes = store.get("soundnotes", {});   // { index: "what it is" }, built up by listening
  const soundName = i => `${soundNotes[i] ?? SOUND_LABELS[i]} (${i})`;
  const soundList = on => SOUND_GROUPS.map(([g, ids]) => `<optgroup label="${g}">${ids.map(i => `<option value="${i}" ${String(i) === String(on ?? "") ? "selected" : ""}>${esc(soundName(i))}</option>`).join("")}</optgroup>`).join("");
  const mine = () => store.get("powerups", []);
  const gameName = id => id === "any" ? "Any game" : games.find(([k]) => k === id)?.[1] ?? "A game that's gone";
  const opts = (list, on) => list.map(([k, n]) => `<option value="${k}" ${String(k) === String(on) ? "selected" : ""}>${esc(n)}</option>`).join("");
  const cutText = g => `${g} ms`;
  const soundBits = (at, x, rep = true) => `<label class="gsnd">Then play <select ${at("sound2")}><option value="">Nothing else</option>${soundList(x.sound2)}</select></label>
      ${rep ? `<label class="gsnd">Repeat <select ${at("rep")}><option value="">No, once per shot</option><option value="1" ${x.rep ? "selected" : ""}>Yes, while firing</option></select></label>` : ""}
      <label class="gsnd cut">Cut length: <b>${cutText(x.gap || 110)}</b> <input type="range" ${at("gap")} min="40" max="1500" step="10" value="${x.gap || 110}"></label>`;
  const describe = x => `${KINDS[x.kind]}${x.kind === "charge" ? "" : `, ${x.secs} seconds`}. ${x.when === "tap" ? "Only when you give it, in any game." : `${gameName(x.game)}: ${WHEN[x.when].say(x.n)}${WHEN[x.when].timed ? `, goes to ${WHO[x.who].toLowerCase()}` : ""}.`}`;
  function maker() {
    if (!draft) return `<div class="row"><button data-do="pnew">＋ Make a power-up</button></div>`;
    const x = draft, w = WHEN[x.when];
    return `<div class="bay maker">
      <label class="gsnd">Name <input type="text" data-d="name" maxlength="20" value="${esc(x.name)}" placeholder="e.g. Hornet"></label>
      <label class="gsnd">What it does <select data-d="kind">${opts(Object.entries(KINDS), x.kind)}</select></label>
      <label class="gsnd">Sound <select data-d="sound"><option value="">The usual one</option>${soundList(x.sound)}</select></label>
      ${soundBits(f => `data-d="${f}"`, x, x.kind !== "charge")}
      <div class="row"><button class="quiet" data-do="phear" >▶\uFE0E Hear it</button></div>
      ${x.kind === "charge" ? "" : `<label class="gsnd">Seconds it lasts <input type="number" data-d="secs" min="3" max="60" value="${esc(x.secs)}"></label><label class="gsnd">Sound when it runs out <select data-d="endSound"><option value="">None</option>${soundList(x.endSound)}</select></label>`}
      <label class="gsnd">Damage per hit <select data-d="dmg">${opts([[0, x.kind === "charge" ? "Usual (10)" : "The blaster's own"], ...Array.from({ length: 10 }, (_, i) => [i + 1, String(i + 1)])], x.dmg)}</select></label>
      <label class="gsnd">When it kicks in <select data-d="when">${opts(Object.entries(WHEN).map(([k, v]) => [k, v.label]), x.when)}</select></label>
      ${w.n ? `<label class="gsnd">${w.n[0]} <input type="number" data-d="n" min="${w.n[2]}" max="${w.n[3]}" value="${esc(x.n)}"></label><label class="gsnd">In which game <select data-d="game">${opts([["any", "Any game"], ...games], x.game)}</select></label>` : ""}
      ${w.timed ? `<label class="gsnd">Who gets it <select data-d="who">${opts(Object.entries(WHO), x.who)}</select></label>` : ""}
      <div class="row"><button data-do="psave">Save</button><button class="quiet" data-do="pcancel">Cancel</button></div></div>`;
  }
  const me = () => blasters[hand];
  const toPhone = () => hearOn === "phone" || !me()?.up || !!me().phone;   // where previews play
  const save = () => store.set("lab", found);
  const mark = k => /^(no|nothing|no change)$/i.test(found[k]) ? " ✕" : found[k] ? " ✓" : "";

  // ---------- page ----------
  function render() {
    if (hand >= blasters.length) hand = 0;
    const b = me(), btn = (k, label, extra = "") => `<button class="quiet" data-try="${k}" data-label="${label}" ${b?.up ? "" : "disabled"} ${extra}>${label}${mark(label)}</button>`;
    const spares = blasters.filter(x => x.up && x !== b).length;   // connected blasters that can be propped up as targets
    el.innerHTML = `<div class="row"><h2>Blaster Lab</h2><button class="quiet" data-do="leave">Back to lobby</button></div>
      ${blasters.length ? `<div class="row"><label>Blaster in your hand <select data-pick="hand" ${busy ? "disabled" : ""}>${blasters.map((x, i) => `<option value="${i}" ${i === hand ? "selected" : ""}>${esc(x.name)}${x.up ? "" : " (not connected)"}</option>`).join("")}</select></label>
      <button data-do="fire" ${busy ? "disabled" : ""}>${busy ? "Setting up…" : firing ? "Turn shooting off" : "Turn shooting on"}</button></div>` : `<p class="note">No blaster connected. You can still make sounds here and hear them on this phone.</p>`}
      <div class="labbox"><p class="help">What the blasters are saying</p><ul id="lablog" class="feed"></ul></div>
      <div id="ask" class="note" role="status" hidden></div>
      <label class="gsnd">Hear sounds on <select data-pick="hearon"><option value="gun" ${b?.up ? "" : "disabled"}>${b?.up ? `${esc(b.name)}'s blaster` : "A blaster (none connected)"}</option><option value="phone" ${toPhone() ? "selected" : ""}>This phone</option></select></label>${toPhone() ? `<p class="help">The phone plays stand-ins that are close, not the blaster's real recordings.</p>` : ""}
      ${b ? `<h2>Gun sound</h2>
      <div class="bay">
        <label class="gsnd">What ${esc(b.name)}'s blaster plays when it fires <select data-pick="gunsound"><option value="">Its own sound</option>${soundList(b.sound)}</select></label>
        ${b.sound === "" ? "" : soundBits(f => `data-pick="${f}"`, b)}
        <div class="wave" id="labwave">${"<i></i>".repeat(13)}</div>
        <button class="hbtn pri" data-do="hear" ${b.sound !== "" ? "" : "disabled"}>▶\uFE0E Hear it</button>
        <p class="help">${b.phone ? `Muted right now: the phone is playing "${PHONE_SOUNDS[b.phone]}" instead. Set Phone sounds, at the bottom, to None.` : "Pick one and it plays. Cut length is how much you hear before the next sound starts: with Repeat on, short is a fast rattle and long is slow pulses. Saved for this blaster and used in every game."}</p>
      </div>` : ""}
      <h2>Game sounds</h2>
      <div class="bay">${Object.entries(MOMENTS).map(([k, n]) => `<label class="gsnd">${n} <select data-moment="${k}"><option value="">The blaster's own</option>${soundList(store.get("moments", {})[k])}</select></label>`).join("")}
        <p class="help">Pick one and it plays. Every blaster uses these, in every game. If you end a game yourself, it still ends quietly.</p>
      </div>
      <h2>Guided test — one at a time</h2>
      ${wstep < 0 ? `<p class="help">Switch the blaster on with the trigger held, add it in the lobby, then run these one by one. Each step: tap the button, look at the blaster, tap Worked or Nope.</p>
        <div class="row"><button data-do="wstart" ${b?.up ? "" : "disabled"}>${b?.up ? "Start guided test" : "Connect a blaster first"}</button></div>`
      : wstep >= STEPS.length ? `<p class="note">All done. Your answers are saved under "What we found" at the bottom — tap Copy results to send them to me.</p>
        <div class="row"><button class="quiet" data-do="wstart">Run again</button></div>`
      : `<div class="note"><p><b>Step ${wstep + 1} of ${STEPS.length}: ${esc(STEPS[wstep].k)}</b></p><p>${esc(STEPS[wstep].how)}</p>
        <div class="row"><button data-do="wdo" ${b?.up ? "" : "disabled"}>${esc(STEPS[wstep].label)}</button></div>
        <div class="row"><button class="quiet" data-do="wyes">Worked ✓</button><button class="quiet" data-do="wno">Nope ✕</button><button class="quiet" data-do="wskip">Skip</button></div>
        <div class="row"><button class="quiet" data-do="wback" ${wstep === 0 ? "disabled" : ""}>Back</button></div></div>`}
      <h2>Team colors</h2><p class="help">Or test anything on its own, below. The blasters know three colors; each stays until you change it.</p>
      <div class="row">${["Red", "Blue", "Violet"].map((n, i) => btn(`team:${i}`, n)).join("")}</div>
      <h2>Flash a color</h2><p class="help">Blinks a color on the blaster a set number of times, driven from the phone. Tests whether we can make light patterns — for "you're it", low health, a countdown, and so on.</p>
      <div class="row"><label>Color <select data-pick="flashcol">${["Red", "Blue", "Violet"].map((n, i) => `<option value="${i}" ${i === flashCol ? "selected" : ""}>${n}</option>`).join("")}</select></label><label>Times <input type="number" data-pick="flashn" min="1" max="10" value="${flashN}"></label><button data-do="flash" ${b?.up && !flashing ? "" : "disabled"}>${flashing ? "Flashing…" : "Flash"}</button></div>
      <h2>Which light is which?</h2><p class="help">Look at the back of the blaster, facing you. The plus sign is health and the lightning bolt is ammo. Both should go from green to red as they run down. Each button turns shooting on, sets one of them, then asks what you see.</p>
      <div class="row">${LEVELS.map(([n]) => btn(`hp:${n}`, `Health ${n}`)).join("")}</div>
      <div class="row">${LEVELS.map(([n]) => btn(`ammo:${n}`, `Ammo ${n}`)).join("")}</div>
      <h2>Pick a game with the blaster</h2><p class="help">Set up a round without looking at the screen. Tap Start, then use the blaster in your hand: pull the TRIGGER to flip to the next game, and pause about 3 seconds (or press reload) to choose it. The phone reads each one out loud — the blaster can't say names, so you need to hear the phone.</p>
      <div class="row"><button data-do="remote" ${me()?.up ? "" : "disabled"}>${remote ? "Stop" : "Start picking"}</button>${remote ? `<span class="pill" id="rpick">${esc(PICKLIST[pick])}</span>` : ""}</div>
      <h2>Power-ups</h2><p id="pow" class="callout" role="status">${power ? esc(power.text(Date.now())) : ""}</p>
      <p class="help">Tap one to try it on the blaster in your hand. In a game, the ones you make kick in by themselves when you said, and you can hand any of them out with "Give power-up" under the scoreboard. If one does nothing here, change "Apply" and try again.</p>
      <div class="row"><label>Seconds (built-in ones) <input type="number" data-pick="secs" min="5" max="20" value="${store.get("labsecs", 15)}"></label><label>Apply <select data-pick="restart"><option value="">In the middle of play</option><option value="1" ${restart ? "selected" : ""}>With a quick restart</option></select></label></div>
      <div id="powers">${Object.entries(POWERS).map(([k, p]) => `<div><button data-pow="${k}" ${b?.up && b.attr && !power && !busy ? "" : "disabled"}>${p.name}</button><p class="help">${p.help}${k === "blast" ? " Sound Lab only: real blasters ignored the phone's area hits when we tested." : ""}</p></div>`).join("")}${mine().map(x => `<div><button data-pow="${x.id}" ${b?.up && b.attr && !power && !busy ? "" : "disabled"}>${esc(x.name)}</button><p class="help">${esc(describe(x))}</p><div class="row"><button class="quiet" data-pedit="${x.id}">Edit</button><button class="quiet" data-pdel="${x.id}">Delete</button></div></div>`).join("")}</div>
      ${powMsg ? `<p class="note" role="status">${esc(powMsg)}</p>` : ""}${maker()}
      <h2>How wide is the beam?</h2><p class="help">Prop another blaster up with its dome facing you. You shoot ${PER_STEP} times at the dome, then ${PER_STEP} times at each spot farther to the left.</p>
      <div class="row"><label>Distance in feet <input type="number" data-pick="dist" min="3" max="60" value="${store.get("labdist", 10)}"></label><label>Blaster switch <select data-pick="mode">${["Indoor", "Outdoor"].map(x => `<option ${x === store.get("labmode", "Indoor") ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      <button data-do="beam" ${blasters.filter(x => x.up).length < 2 ? "disabled" : ""}>${blasters.filter(x => x.up).length < 2 ? "Needs 2 connected blasters" : "Start beam test"}</button></div>
      <h2>TV target (Duck Hunt)</h2><p class="help">Mirror this phone to your TV and turn it sideways. Prop a blaster under the screen where each duck shows, dome facing you, and add it in the lobby so it's connected. You hold one blaster and shoot; the propped ones are the targets. Shoot the ducks, not the farmer.</p>
      <p class="note">${spares === 0 ? "No target blaster connected, so this can only test your timing. Prop another blaster under the screen and add it in the lobby to aim for real." : spares === 1 ? "1 target connected: aim at one duck for real. Connect one more for a left and a right duck." : "Enough targets connected: prop one under the LEFT duck and one under the RIGHT, then aim at the correct side."}</p>
      <div class="row"><label>Ducks <select data-pick="lanes">${[1, 2].map(n => `<option value="${n}" ${n === wantLanes ? "selected" : ""} ${n === 2 && spares < 2 ? "disabled" : ""}>${n === 1 ? "1 duck" : "Left and right ducks (needs 2 targets)"}</option>`).join("")}</select></label><button data-do="duck" ${b?.up ? "" : "disabled"}>Start TV target</button></div>
      <h2>Your settings</h2><p class="help">Everything saves by itself on this phone. Copy it to keep a backup or move it to another phone.</p>
      <div class="row"><button class="quiet" data-do="undo" ${store.undoable ? "" : "disabled"}>↶ Undo${store.undoable ? `: ${esc(store.undoable)}` : ""}</button><button class="quiet" data-do="reset">${Date.now() - sure < 5000 ? "Tap again to reset" : "Reset to defaults"}</button></div>
      <p class="help">Reset clears sounds, loadouts, volume and mission settings. It keeps names, teams, scores and the power-ups you made.</p>
      <textarea id="setbox" rows="3" aria-label="Settings to copy or load" placeholder="Paste copied settings here, then tap Load"></textarea>
      <div class="row"><button class="quiet" data-do="setcopy">Copy settings</button><button class="quiet" data-do="setload">Load settings</button></div>
      ${setMsg ? `<p class="note" role="status">${esc(setMsg)}</p>` : ""}
      <h2>What we found</h2><textarea id="labout" readonly rows="8" aria-label="Lab results">${esc(report())}</textarea>
      <div class="row"><button class="quiet" data-do="copy">Copy results</button><button class="quiet" data-do="clear">Clear results</button></div>
      ${b ? `<h2>Phone sounds</h2>
      <div class="bay">
        <label class="gsnd">What this phone plays when ${esc(b.name)}'s blaster fires <select data-pick="phonesound"><option value="">None</option>${Object.entries(PHONE_SOUNDS).map(([k, n]) => `<option value="${k}" ${k === b.phone ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <p class="help">Replaces the gun sound and mutes the blaster. Set it back to None to hear the blaster again. "Sound and announcer" at the top must be on.</p>
      </div>` : ""}`;
    drawLog(); drawAsk();
  }
  const report = () => {
    const base = Object.entries(found).map(([k, v]) => `${k}: ${v}`);
    const notes = Object.entries(soundNotes).sort((a, b) => a[0] - b[0]).map(([i, v]) => `Sound ${i}: ${v}`);
    return [...base, ...notes].join("\n") || "Nothing yet. Try a button above.";
  };
  const drawLog = () => { const l = $("#lablog"); if (l) l.innerHTML = log.map(x => `<li>${esc(x)}</li>`).join("") || "<li>Pull a trigger to check the connection.</li>"; };
  function drawAsk() {
    const a = $("#ask"); if (!a) return; a.hidden = !pending; if (!pending) return;
    a.style.top = `${(document.querySelector("header")?.offsetHeight ?? 0) + 8}px`;   // stick below the page header, not behind it
    const color = /^(Flash|Health|Ammo)/.test(pending);
    const opts = color ? ["Green", "Yellow", "Red", "Blue", "Violet", "Other"] : ["It changed"];
    a.innerHTML = `<div class="row"><p style="flex:1"><b>${esc(pending)}</b>: ${color ? "what color is it now?" : "what happened?"} <span class="help">Tap one, or skip.</span></p><button class="quiet askx" data-do="skip" aria-label="Skip">✕</button></div>
      <div class="row">${opts.map(o => `<button class="quiet" data-ans="${o}">${o}</button>`).join("")}<button class="quiet" data-ans="No change">No change</button></div>`;
  }
  const tell = t => { log.unshift(t); log.length = Math.min(log.length, 6); drawLog(); };
  const labPulse = ms => { const w = $("#labwave"); if (!w) return; w.classList.add("play"); clearTimeout(labPulse.t); labPulse.t = setTimeout(() => w?.classList.remove("play"), ms); };   // bounce the equalizer while a sound plays

  // ---------- blasters ----------
  async function setFiring(on, all = false) {   // all: also arm the other blasters, for tests that need targets
    if (busy) return;
    all ||= !!power;
    const want = on ? blasters.filter(b => b.up && (all || b === me())) : [];
    const start = want.filter(b => !live.has(b)), stop = blasters.filter(b => b.up && !want.includes(b) && (live.has(b) || (!on && firing)));
    if (on === firing && !start.length && !stop.length) return;
    busy = true;   // before finish(), which would otherwise re-arm the blaster
    if (!on) power?.finish();
    render();
    await Promise.all([...stop.map(b => { live.delete(b); return b.quietStop(); }), ...start.map(async b => {
      await b.setup({ pid: blasters.indexOf(b) + 1, team: 2, lives: 255, secs: 3600, cooldown: 1, others: [] }); await b.start(); live.add(b);
    })]);
    firing = on; busy = false; render();
  }
  async function attempt(k, label) {
    const b = me(), [what, n] = k.split(":"), i = +n;
    if (what === "team") return b.setTeam(i);
    if (what !== "over") await setFiring(true);
    pending = label; drawAsk();
    const share = LEVELS.find(([x]) => x === n)?.[1], part = max => Math.max(1, Math.round(max * share));
    if (what === "begin") { await b.stop(); await b.start(); return; }
    if (what === "over") { if (!firing) { await setFiring(true); pending = label; drawAsk(); } return setFiring(false); }
    if (what === "reload") return tell("Now press the reload button");
    b.send({ hp: [0x39, part(b.maxHP)], ammo: [0x3B, part(b.maxAmmo)], empty: [0x3B, 0], pack: [0x43, i], base: [0x58], fake: [0x5A, 99, 1, 2, 0, 0], sound: [0x4E, 1, 1] }[what]);
    if (what === "pack" || what === "empty") tell("Now pull the trigger");
  }
  async function empower(id) {
    const x = mine().find(x => x.id === id), kind = x?.kind ?? id, b = me(), name = x?.name ?? POWERS[kind]?.name;
    if (!name || !b?.attr || power) return;
    pending = null;
    await setFiring(true, true);
    if (power || !firing) return;
    if (restart) await b.stop();
    power = new Power(kind, b, blasters, x?.secs ?? store.get("labsecs", 15), Date.now(), { say, sound: k => x?.sound ?? DEFAULT_SOUNDS[k], send: (x, bytes) => {
      x.send(bytes);
      if (bytes[0] === 0x36 && x.boosted) x.ask([0x35]).then(a => { const ok = a && bytes.slice(1, 8).every((v, i) => a[i + 1] === v); found[`${name} settings`] = ok ? "accepted" : a ? "refused" : "no answer"; tell(`${x.name}: new settings ${found[`${name} settings`]}`); save(); });
      if (bytes[0] === 0x36 && restart) x.stop().then(() => x.start());
    }, end: text => { clearInterval(powTimer); power = null; found[name] = text; pending = `${name} (felt different)`; save(); beep(400, 300); render(); if (firing) setFiring(true); } }, { name, dmg: x?.dmg, gap: x?.gap, sound2: x?.sound2, rep: x?.rep, endSound: x?.endSound, custom: !!x });
    if (restart && !b.boosted) await b.start();
    powTimer = setInterval(() => { power?.tick(Date.now()); const p = $("#pow"); if (p && power) p.textContent = power.text(Date.now()); }, 30);
    render();
  }
  function choosePick() {
    clearTimeout(pickTimer);
    if (!remote) return;
    say(`${PICKLIST[pick]} chosen`); beep(1200, 200); me()?.send([0x4E, 22, 1]); tell(`Chose ${PICKLIST[pick]}`);
    remote = false; render();
  }
  function heard(b, d) {
    const c = d[0], t = Date.now();
    power?.heard(b, d, t);
    if (remote && b === me()) {
      if (c === 0x49) {   // trigger: flip to the next game (reliable — the reload button often doesn't report)
        pick = (pick + 1) % PICKLIST.length; const p = $("#rpick"); if (p) p.textContent = PICKLIST[pick];
        say(PICKLIST[pick]); tell(`Trigger → ${PICKLIST[pick]}`);
        clearTimeout(pickTimer); pickTimer = setTimeout(choosePick, 3000);   // pause 3s to choose it
        return;
      }
      if (c === 0x52) { choosePick(); return; }   // reload chooses now, if your gun reports it
    }
    if (NAMES[c]) tell(`${b.name}: ${NAMES[c](d)}`);
    if (c === 0x30 && d[2] === 99) { found["Fake hit"] = "yes"; pending = null; save(); render(); }
    const lane = targets.indexOf(b);
    if (c === 0x32 && firing) {
      if (d[2] <= 3 && !power) b.send([0x3B, b.maxAmmo]);
      if (power?.b !== b || b.phone) b.playSound(gun);
      if (b === me()) { shots.shot(b.pid, t); if (duck && !targets.length && duck.hit(0, t)) struck(); }
    }
    if (c === 0x30 && lane >= 0) {
      b.send([0x39, b.maxHP]);
      if (d[2] === me()?.pid) { shots.hit(lane, d[2], t); if (duck?.hit(lane, t)) struck(); }
    }
    if (c === 0x3E && lane >= 0) last = "Target knocked out. Wait for its beeps to finish.";
  }
  const struck = () => { beep(duck.bird.friend ? 200 : 1200, 200); drawRange(); };

  // ---------- big screen ----------
  async function open(kind) {
    hand = Math.max(0, hand);
    const spare = blasters.filter(b => b.up && b !== me());
    targets = spare.slice(0, kind === "beam" ? 1 : wantLanes);
    await setFiring(false); await setFiring(true, true);
    shots = new Shots(); last = ""; pending = null; clearInterval(timer);
    if (kind === "beam") { beam = new BeamTest(); duck = null; call(); } else { duck = new DuckRound(Math.max(1, targets.length), Date.now()); beam = null; tally = { shots: 0, both: 0, wrong: 0 }; }
    scr.hidden = false; drawRange(); timer = setInterval(tick, 100);
  }
  let tally = {};
  const call = () => say(beam.step ? `Aim ${beam.row.feet} ${beam.row.feet === 1 ? "foot" : "feet"} to the left` : "Aim at the dome");
  function tick() {
    const now = Date.now();
    for (const s of shots.settle(now)) {
      if (beam && !beam.done) {
        const row = beam.row, moved = beam.add(s.lanes.length > 0);
        last = s.lanes.length ? "Hit" : "Miss"; beep(s.lanes.length ? 1200 : 250, 120);
        if (moved && !beam.done) call();
        if (beam.done) { finish(`Beam at ${store.get("labdist", 10)} ft (${store.get("labmode", "Indoor")})`, beam.rows.map(r => `${r.feet} ft off ${r.hits}/${r.shots}`).join(", "), beam.verdict()); return; }
      } else if (duck) {
        tally.shots++;
        if (s.lanes.length > 1) { tally.both++; last = "Both targets felt that shot"; }
        else if (targets.length) last = s.lanes.length ? (targets.length > 1 ? `${s.lanes[0] ? "Right" : "Left"} target felt it` : "Target felt it") : "Shot missed the target";
      }
    }
    if (duck?.tick(now)) return finish(`TV target (${targets.length || "timing only, no"} target${targets.length === 1 ? "" : "s"})`,
      `${duck.score} points, ${duck.ducks} ducks, ${tally.shots} shots, farmer hit ${duck.friends}${targets.length > 1 ? `, both targets felt ${tally.both}` : ""}`, `You scored ${duck.score} from ${duck.ducks} ducks`);
    drawRange();
  }
  let ending = "";
  function finish(k, v, text) { clearInterval(timer); found[k] = v; save(); ending = text; say(text); drawRange(); }
  function shut() { clearInterval(timer); scr.hidden = true; beam = duck = null; ending = ""; targets = []; setFiring(false).then(render); }
  function drawRange() {
    let html;
    if (ending) html = `<div class="rmid"><h2>${esc(ending)}</h2>${beam ? `<table><tr><th>Aimed off by</th><th>Hits</th></tr>${beam.rows.map(r => `<tr><td>${r.feet ? r.feet + " ft" : "Dome"}</td><td>${r.hits} of ${r.shots}</td></tr>`).join("")}</table>` : ""}</div>`;
    else if (beam) html = `<div class="rmid"><p>Shot ${beam.row.shots + 1} of ${PER_STEP}</p><h2>${beam.step ? `Aim ${beam.row.feet} ft left of the dome` : "Aim at the dome"}</h2><p class="rlast">${esc(last || "Fire when ready")}</p></div>`;
    else if (duck) {
      const b = duck.bird, up = b && (b.dead || Date.now() < b.until);
      html = `<div class="rtop"><b>${duck.score}</b><span>${esc(duck.msg)}</span><b>${Math.max(0, Math.ceil((duck.end - Date.now()) / 1000))}</b></div>
        <div class="lanes">${Array.from({ length: duck.lanes }, (_, i) => `<div class="lane"><div class="bird ${up && b.lane === i ? (b.dead ? "dead" : "up") : ""}">${b?.lane === i ? ART[b.friend ? "friend" : "duck"] : ""}</div><div class="spot">${targets[i] ? `${esc(targets[i].name)}'s blaster goes here` : "Timing only"}</div></div>`).join("")}</div><p class="rlast">${esc(last)}</p>`;
    }
    if (!scr.firstChild) scr.innerHTML = `<div class="rbody"></div><button class="quiet" data-do="shut"></button>`;   // the button stays put so a tap is never lost
    if (html !== drawRange.old) scr.firstChild.innerHTML = drawRange.old = html;
    scr.lastChild.textContent = ending ? "Done" : "Stop";
  }

  document.addEventListener("click", async e => {
    const t = e.target.closest("[data-try],[data-do],[data-pow],[data-ans],[data-pedit],[data-pdel]"); if (!t || !(el.contains(t) || scr.contains(t))) return;
    if (t.dataset.pow) return empower(t.dataset.pow);
    if (t.dataset.try) return attempt(t.dataset.try, t.dataset.label);
    const d = t.dataset.do;
    if (d || t.dataset.pedit || t.dataset.pdel) powMsg = setMsg = "";
    if (t.dataset.pedit) { draft = { ...mine().find(x => x.id === t.dataset.pedit) }; render(); $(".maker")?.scrollIntoView({ block: "center" }); return; }
    if (t.dataset.pdel) { const x = mine().find(x => x.id === t.dataset.pdel); store.set("powerups", mine().filter(y => y !== x && y.id !== x.id), `deleted ${x.name}`); if (draft?.id === x.id) draft = null; powMsg = `Deleted ${x.name}. To bring it back, tap Undo under Your settings.`; return render(); }
    if (d === "pnew") { draft = { id: "p" + Date.now().toString(36), name: "", kind: "machine", secs: 10, dmg: 0, sound: null, sound2: null, endSound: null, rep: true, gap: 90, when: "streak", n: 3, game: "any", who: "all" }; render(); return; }
    if (d === "pcancel") { draft = null; return render(); }
    if (d === "psave") {
      const x = cleanPower(draft); if (!x) { powMsg = "Give it a name first."; return render(); }
      const list = mine(), i = list.findIndex(y => y.id === x.id); if (i < 0) list.push(x); else list[i] = x;
      store.set("powerups", list, `saved ${x.name}`); draft = null; powMsg = `Saved ${x.name}.`; return render();
    }
    if (d === "undo") { const w = store.undo(); refresh(); setMsg = w ? `Undone: ${w}.` : ""; return render(); }
    if (d === "reset") {
      if (Date.now() - sure > 5000) { sure = Date.now(); return render(); }
      sure = 0; store.reset(); refresh(true); setMsg = "Back to defaults. Undo brings your settings back."; return render();
    }
    if (d === "setcopy") {
      const s = store.copy(); let ok = true; try { await navigator.clipboard.writeText(s); } catch { ok = false; }
      setMsg = ok ? "Copied. Paste it into Notes or a message to keep it." : "Select the text in the box and copy it."; render(); $("#setbox").value = s; return;
    }
    if (d === "setload") {
      const s = $("#setbox").value; try { const n = store.load(s); refresh(); setMsg = `Loaded ${n} setting${n === 1 ? "" : "s"}. Undo puts the old ones back.`; } catch (e) { setMsg = e.message; }
      return render();
    }
    if (d === "leave") { clearTimeout(pickTimer); clearTimeout(hear.t); phone.stop(); remote = false; await setFiring(false); el.innerHTML = ""; return leave(); }
    if (d === "shut") return shut();
    if (d === "fire") return setFiring(!firing);
    if (d === "beam" || d === "duck") { t.disabled = true; return open(d); }
    if (d === "wstart") { wstep = 0; return render(); }
    if (d === "wdo") return STEPS[wstep]?.run();
    if (d === "wyes" || d === "wno") { found[`Test: ${STEPS[wstep].k}`] = d === "wyes" ? "worked" : "nope"; save(); wstep++; return render(); }
    if (d === "wskip") { wstep++; return render(); }
    if (d === "wback") { wstep = Math.max(0, wstep - 1); return render(); }
    if (d === "remote") { remote = !remote; pick = 0; clearTimeout(pickTimer); if (remote) say(`Pull the trigger to flip games, then pause to choose. ${PICKLIST[0]}`); return render(); }
    if (d === "flash") return flashColor();
    if (d === "hear") return hear();
    if (d === "phear" && draft) return hear({ ...draft, sound: draft.sound == null || draft.sound === "" ? DEFAULT_SOUNDS[draft.kind] : draft.sound, gap: +draft.gap, rep: !!draft.rep && draft.kind !== "charge" });
    if (t.dataset.ans) { found[pending] = t.dataset.ans; pending = null; save(); return render(); }
    if (d === "skip") pending = null;
    if (d === "clear") { for (const k in found) delete found[k]; save(); }
    if (d === "copy") { const o = $("#labout"); o.select(); try { await navigator.clipboard.writeText(o.value); } catch { document.execCommand("copy"); } t.textContent = "Copied"; return; }
    render();
  });
  function refresh(all) { for (const k in soundNotes) delete soundNotes[k]; Object.assign(soundNotes, store.get("soundnotes", {})); draft = null; reload(all); }
  async function hear(x = me()) {   // x: a power-up being made, or the blaster's own choice
    const b = me(); if (!x || x.sound === "") return;
    pending = null; drawAsk(); clearTimeout(hear.t); phone.stop();
    const two = x.sound2 != null && x.sound2 !== "", ms = x.rep ? 3000 : 900 + (two ? x.gap || 110 : 0), last = x.kind && x.kind !== "charge" && x.endSound !== "" ? x.endSound : null;
    labPulse(ms);
    if (toPhone()) return phone.play({ ...x, last }, ms);   // straight from the tap, or phones block it
    if (!firing || !live.has(b)) await setFiring(true);
    b.cutSound(); b.play(x, ms);
    if (last != null) hear.t = setTimeout(() => { if (firing && me() === b && !toPhone() && !power) { b.cutSound(); b.send([0x4E, +last, 1]); } }, ms);
    tell(`${b.name}: ${soundName(x.sound)}${two ? `, then ${soundName(x.sound2)}` : ""}`);
  }
  async function flashColor() {   // blink a color on and off by toggling team color (a confirmed command), from the phone
    const b = me(); if (!b?.up || flashing) return;
    const alt = flashCol === 2 ? 0 : 2;   // a contrasting color to blink against
    flashing = true; render();
    for (let i = 0; i < flashN; i++) { b.setTeam(flashCol); await sleep(260); b.setTeam(alt); await sleep(200); }
    b.setTeam(flashCol);
    flashing = false; tell(`Flashed ${["Red", "Blue", "Violet"][flashCol]} ${flashN} time${flashN === 1 ? "" : "s"}`); render();
  }
  el.addEventListener("input", e => { const f = e.target.dataset.d; if (f && draft) draft[f] = e.target.value;
    if (e.target.type === "range") e.target.closest("label").querySelector("b").textContent = cutText(+e.target.value); });
  el.addEventListener("change", e => {
    const f = e.target.dataset.d;
    if (f) { if (draft && (f === "when" || f === "kind")) { if (f === "when") draft.n = WHEN[draft.when].n?.[1] ?? 0; render(); } return; }
    const k = e.target.dataset.pick, v = e.target.value, m = e.target.dataset.moment;
    if (m) { const all = { ...store.get("moments", {}) }; if (v === "") delete all[m]; else all[m] = +v; store.set("moments", all); return hear({ sound: v }); }
    if (k === "hearon") { hearOn = v; phone.stop(); me()?.cutSound(); render(); }
    if (k === "hand") { hand = +v; render(); if (firing) setFiring(true); }   // arms the new one and stands the old one down
    if (k === "phonesound" && me()) { me().setPhone(v); keep(me()); render(); if (v) gun(v); }
    if (["sound2", "rep", "gap"].includes(k) && me()) {
      const b = me(), alone = k === "gap" && b.sound2 === "" && !b.rep;   // with one sound played once there's nothing to cut, so sliding turns Repeat on
      b[k] = k === "gap" ? +v : k === "rep" ? !!v : v; if (alone) b.rep = true; if (!b.gap) b.gap = 110;
      keep(b); render(); hear();
    }
    if (k === "gunsound" && me()) { me().sound = v; keep(me()); render(); hear(); }
    if (k === "flashcol") flashCol = +v;
    if (k === "flashn") flashN = Math.min(10, Math.max(1, +v || 3));
    if (k === "lanes") wantLanes = +v;
    if (k === "dist") store.set("labdist", Math.min(60, Math.max(3, +v || 10)));
    if (k === "secs") store.set("labsecs", Math.min(20, Math.max(5, +v || 15)));
    if (k === "restart") restart = !!v;
    if (k === "mode") store.set("labmode", v);
  });
  return { open() { firing = false; live.clear(); if (!me()?.up) hand = Math.max(0, blasters.findIndex(b => b.up)); render(); if (me()?.up) setFiring(true); }, heard, linked: b => { if (b.up && b.boosted && power?.b !== b) { b.boosted = false; b.send(settings(b.attr)); } if (!b.up) live.delete(b); else if (firing && b === me()) setFiring(true, !scr.hidden); if (scr.hidden && !busy) render(); }, get shooter() { return me(); }, get holding() { return power?.stage === "charging"; } };
}
