import { WHEN, WHO } from "./rules.js?v=48";
// Power-ups, for the Blaster Lab and for games.
// They change a blaster's settings with 0x36 only. 0x57, which would save them for good, is never sent.
export const POWERS = {
  machine: { name: "Machine gun", help: "Fastest firing, and the ammo keeps refilling until time runs out." },
  charge: { name: "Charge blast", help: "Hold your fire for 3 seconds. The next shot does 10 damage, then you're empty with a 5 second reload." },
  blast: { name: "Area blast", help: "For the time you set, anyone you hit also costs every other player health. Needs 3 blasters to see it work." },
  sweep: { name: "Shotgun sweep", help: "Starts on your first shot: 3 seconds of fastest firing. Swing it across a group." },
};
export const DAMAGE = 3, RELOAD = 4, RATE = 5, MAXHP = 7, AMMO = 2;   // byte positions in the 0x36 message
// attr is the blaster's own 13-byte answer to 0x35; the same layout is sent back with 0x36
export function settings(attr, changes = {}) {
  const out = [0x36, ...attr.slice(1, 13)];
  for (const [i, v] of Object.entries(changes)) out[i] = v;
  return out;
}

// Per-player loadout: a named set of blaster attributes, sent with 0x36 each game (never saved to the blaster).
// Weapon classes (Rifle/SMG/Sniper) change how the blaster feels; the kid boosts also add health for a fair fight.
export const HANDICAPS = [
  { name: "Normal" },
  { name: "Rifle", c: { [DAMAGE]: 3, [RATE]: 2, [RELOAD]: 3, [AMMO]: 12 } },        // balanced, a notch above stock
  { name: "SMG", c: { [DAMAGE]: 1, [RATE]: 4, [RELOAD]: 1, [AMMO]: 24 } },           // fast spray, weak per shot, big mag
  { name: "Sniper", c: { [DAMAGE]: 6, [RATE]: 0, [RELOAD]: 6, [AMMO]: 4 } },         // big hit, slow fire and reload, few shots
  { name: "Strong (kid boost)", c: { [DAMAGE]: 4, [MAXHP]: 15, [RELOAD]: 1 } },
  { name: "Super (kid boost)", c: { [DAMAGE]: 8, [MAXHP]: 25, [RELOAD]: 0, [RATE]: 4, [AMMO]: 20 } },
];
export const handicap = (attr, level) => settings(attr, HANDICAPS[level]?.c || {});   // always returns a 0x36, so level 0 resets to factory
export const handicapHP = level => HANDICAPS[level]?.c?.[MAXHP] ?? null;

// Default built-in sound for each weapon, from the hardware sound catalog. Overridable per weapon in the Lab.
export const DEFAULT_SOUNDS = { machine: 34, charge: 37, sweep: 35, blast: 23, grenade: 33 };

// Power-ups people make themselves: { id, name, kind, secs, dmg (0 = the blaster's own), sound (null = the usual one), sound2 (plays next, or null), endSound (plays when time runs out, or null), rep (repeats while firing), gap (ms from one sound to the next),
// game ("any" or a mode), when + n (see rules.js), who (for the timed ones) }.
export const KINDS = { machine: "Rapid fire, starts right away", sweep: "Rapid fire, starts on the first shot", charge: "Charge up, then one big shot" };
export function cleanPower(x) {
  const name = typeof x?.name === "string" ? x.name.trim().slice(0, 20) : "", num = (v, lo, hi, d) => v != null && v !== "" && Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d;
  if (!name || !Object.hasOwn(KINDS, x.kind) || !/^\w{1,20}$/.test(x.id)) return null;
  const when = Object.hasOwn(WHEN, x.when) ? x.when : "tap", n = WHEN[when].n;
  return { id: x.id, name, kind: x.kind, secs: num(x.secs, 3, 60, 10), dmg: num(x.dmg, 0, 10, 0), sound: num(x.sound, 0, 40, null), gap: num(x.gap, 40, 1500, 90), sound2: num(x.sound2, 0, 40, null), endSound: num(x.endSound, 0, 40, null), rep: x.rep !== false && x.rep !== "",
    game: /^\w{1,20}$/.test(x.game) ? x.game : "any", when, n: n ? num(x.n, n[2], n[3], n[1]) : 0, who: Object.hasOwn(WHO, x.who) ? x.who : "all" };
}
// Everything that can be given to a player. Area blast is left out of games: real blasters ignored the phone's hits when tested.
export const powerList = mine => [...Object.keys(KINDS).map(k => ({ id: k, kind: k, name: POWERS[k].name })), ...mine];

export class Power {   // cb: send(blaster, bytes), say(text), end(summary). o: { name, dmg, base (settings to go back to), custom }
  constructor(kind, b, all, secs, now, cb, o = {}) {
    Object.assign(this, { o, name: o.name ?? POWERS[kind].name, dmg: o.dmg ? { [DAMAGE]: o.dmg } : {}, kind, b, all, cb, secs, stage: "on", until: now + secs * 1000, quiet: now, shots: 0, pulls: 0, hits: 0, tagged: new Set(), splashed: new Map(), times: [], over: false, rattledAt: 0 });
    this.rattles = (kind === "machine" || kind === "sweep") && o.rep !== false; this.step = 0; this.nextAt = null;   // these fire continuously, so their sound is re-triggered from tick() for a steady rattle
    if (kind === "machine") this.change({ [RATE]: 4, ...this.dmg });
    if (kind === "sweep") { this.change({ [RATE]: 4, ...this.dmg }); this.stage = "ready"; this.until = now + 20000; }
    if (kind === "charge") { this.stage = "charging"; this.until = now + 30000; }
    cb.say(o.custom ? { machine: `${o.name}!`, charge: `${o.name}. Hold your fire to charge`, sweep: `${o.name} ready` }[kind] : { machine: "Machine gun!", charge: "Hold your fire to charge", blast: "Area blast!", sweep: "Sweep ready" }[kind]);
  }
  change(c) { this.b.boosted = Object.keys(c).length > 0 || (!!this.b.boosted && !this.b.up); this.cb.send(this.b, settings(this.o.base ?? this.b.attr, c)); }
  text(now) {
    const s = Math.max(0, Math.ceil((this.until - now) / 1000));
    if (this.stage === "charging") return `Charging… ${Math.max(0, Math.ceil((this.quiet + 3000 - now) / 1000))}`;
    return { ready: `${this.o.name ?? "Sweep"} ready. Fire to start`, charged: "CHARGED! Take your shot", empty: "Empty. Reload now" }[this.stage] ?? `${this.name}: ${s}`;
  }
  tick(now) {
    if (this.over) return;
    if (this.stage === "charging" && now - this.quiet >= 3000) {
      this.stage = "charged"; this.until = now + 30000; this.change({ [DAMAGE]: 10, [RELOAD]: 10, ...this.dmg }); this.cb.say("Charged!");
    }
    if (now >= (this.b.hushShots ?? 0) && this.rattles && this.shots > 0 && now - this.quiet < 400) {   // keep re-triggering the sound while firing, for one continuous rattle
      const snd = this.cb.sound?.(this.kind);
      if (snd != null && now - this.rattledAt >= (this.o.gap ?? 90)) { this.rattledAt = now; this.cb.send(this.b, [0x4E, this.o.sound2 != null && this.step++ % 2 ? this.o.sound2 : snd, 1]); }
    } else this.step = 0;
    if (this.nextAt != null && now >= this.nextAt) { this.nextAt = null; this.cb.send(this.b, [0x4E, this.o.sound2, 1]); }
    if (now >= this.until) this.finish(now);
  }
  heard(b, d, now) {
    if (this.over) return;
    const c = d[0], mine = b === this.b;
    if (mine && c === 0x49) this.pulls++;
    if (mine && c === 0x32) {
      const snd = this.cb.sound?.(this.kind);   // play the assigned built-in sound; rattling weapons play it from tick() instead, so it stays continuous
      if (snd != null && !this.rattles) { this.cb.send(b, [0x4E, snd, 1]); if (this.o.sound2 != null) this.nextAt = now + (this.o.gap ?? 90); }
      this.shots++; this.times.push(now); this.quiet = now;
      if (this.stage === "ready") { this.stage = "on"; this.until = now + (this.o.custom ? this.secs : 3) * 1000; }
      if (this.stage === "charged") { this.stage = "empty"; this.until = now + 15000; this.cb.send(b, [0x3B, 0]); }
      else if (this.kind !== "charge" && d[2] <= 6) this.cb.send(b, [0x3B, b.maxAmmo]);
    }
    if (mine && this.stage === "empty" && c === 0x31 && d[1] > 0) return this.finish();
    if (!mine && c === 0x30 && d[2] === this.b.pid) {
      if (now < (this.splashed.get(b) ?? 0)) { this.splashed.delete(b); this.tagged.add(b); return; }   // our own area damage, so don't spread it again
      this.hits++; this.tagged.add(b);
      if (this.kind === "blast") for (const x of this.all) if (x !== b && x !== this.b && x.up) { this.splashed.set(x, now + 1500); this.cb.send(x, [0x5A, this.b.pid, 2, 2, 0, 0]); }
    }
  }
  finish(ranOut) {   // ranOut: the time, if it ended by itself rather than with the game
    if (this.over) return;
    this.over = true;
    if (this.b.boosted) this.change({});
    if (ranOut && this.o.endSound != null) { this.b.hushShots = ranOut + 1000; this.cb.send(this.b, [0x4E, this.o.endSound, 1]); }   // the next shots stay quiet for a second so it can be heard
    const gaps = this.times.slice(1).map((t, i) => t - this.times[i]);
    this.cb.end(`${this.shots} shots from ${this.pulls} trigger pulls, ${this.hits} hits, ${this.tagged.size} players hit${gaps.length ? `, fastest gap ${Math.min(...gaps)} ms` : ""}`);
  }
}
