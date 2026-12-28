// Talks to Nerf Laser Ops Pro blasters over Bluetooth LE.
// Protocol and connection handling adapted from Laser-OPenS (MIT, https://github.com/okman-git/Laser-OPenS).
// On purpose there are no 0x46 / 0x56 / 0x57 commands: those can change a blaster's stored settings. Temporary changes (0x36) are only made in powers.js.
const SVC = "073e1435-85d1-455c-97cd-0b8262f20eac";
const NOTIFY = "073e1382-85d1-455c-97cd-0b8262f20eac";
const WRITE = "073e1383-85d1-455c-97cd-0b8262f20eac";
const TYPES = ["AlphaPoint", "DeltaBurst", "Sidearm", "Sniper", "Uzi"];
const BATTERY = { 0: [550, 829], 1: [566, 843] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const timeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("The blaster did not answer")), ms))]);

export const hasBluetooth = () => !!navigator.bluetooth;
// showAll: some iPhone browsers miss the service filter, so the page also offers an unfiltered list
export const chooseBlaster = showAll => navigator.bluetooth.requestDevice(showAll
  ? { acceptAllDevices: true, optionalServices: [SVC] }
  : { filters: [{ services: [SVC] }, { namePrefix: "Nerf" }], optionalServices: [SVC] });

export const MOMENTS = { start: "Game starts", end: "Game ends", hit: "Getting hit", down: "Knocked out", back: "Respawn" };   // moments that can have their own sound on every blaster
export const PHONE_SOUNDS = { ray: "Ray gun", shotgun: "Shotgun", quack: "Quack" };   // made by us, not from Nerf's app

// Blasters this browser was already allowed to use, or null if it doesn't keep track
export const knownBlasters = async () => navigator.bluetooth?.getDevices ? navigator.bluetooth.getDevices() : null;
export const nearby = (dev, ms = 10000) => new Promise((yes, no) => {   // some browsers can only connect once they have heard from the blaster
  if (!dev.watchAdvertisements) return no(new Error("Not found"));
  const stop = new AbortController(), t = setTimeout(() => { stop.abort(); no(new Error("Not found")); }, ms);
  dev.addEventListener("advertisementreceived", () => { clearTimeout(t); stop.abort(); yes(); }, { once: true });
  dev.watchAdvertisements({ signal: stop.signal }).catch(e => { clearTimeout(t); no(e); });
});

export class Blaster {
  constructor(dev, on) {   // on: { report(b, bytes), link(b, up) }
    Object.assign(this, { dev, on, id: dev?.id, up: false, want: true, q: Promise.resolve(), waiters: [],
      type: null, maxHP: 10, maxAmmo: 10, battery: null, volume: 31, sound: "", sound2: "", rep: false, phone: "", gap: 0, holdEnd: 0, pid: 0, base: {}, seen: {} });
    this.onValue = e => { const v = e.target.value; this.receive(new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice()); };
    dev?.addEventListener("gattserverdisconnected", () => {
      if (!this.up) return;
      this.up = false; this.on.link(this, false); this.reconnect();
    });
  }
  get typeName() { return TYPES[this.type] ?? "Blaster"; }
  async open() {
    const server = await timeout(this.dev.gatt.connect(), 15000);
    const s = await server.getPrimaryService(SVC);
    const n = await s.getCharacteristic(NOTIFY);
    this.w = await s.getCharacteristic(WRITE);
    if (this.n) this.n.removeEventListener("characteristicvaluechanged", this.onValue);
    this.n = n;
    n.addEventListener("characteristicvaluechanged", this.onValue);
    await n.startNotifications();
    this.up = true;
    this.setVolume(this.volume);
  }
  async connect() { await this.open(); await this.info(); }
  async reconnect() {
    if (this.trying) return;
    this.trying = true;
    while (this.want && !this.up) {
      try { await this.open(); if (this.battery == null) await this.info(); this.on.link(this, true); } catch { await sleep(3000); }
    }
    this.trying = false;
  }
  close() { this.want = false; this.up = false; try { this.dev?.gatt.disconnect(); } catch {} }
  write(bytes) {
    const data = new Uint8Array(bytes);
    return this.w.writeValueWithoutResponse ? this.w.writeValueWithoutResponse(data) : this.w.writeValue(data);
  }
  send(bytes) {
    return this.q = this.q.then(async () => {
      if (!this.up) return;
      try { await this.write(bytes); } catch (e) { console.warn("write failed", e); }
      await sleep(40);
    });
  }
  ask(bytes, check, ms = 2000) {   // resolves with the reply, or null if there is none
    return new Promise(res => {
      const w = { code: bytes[0], check, res: d => { clearTimeout(t); res(d); } };
      const t = setTimeout(() => { this.waiters = this.waiters.filter(x => x !== w); res(null); }, ms);
      this.waiters.push(w); this.send(bytes);
    });
  }
  receive(d) {
    const i = this.waiters.findIndex(w => w.code === d[0] && (!w.check || w.check(d)));
    if (i >= 0) this.waiters.splice(i, 1)[0].res(d);
    this.on.report(this, d);
  }
  async info() {
    const a = await this.ask([0x35]);
    if (a?.length >= 13) { this.type = a[6]; this.maxHP = a[7]; this.maxAmmo = a[2]; this.pack = a[1]; this.attr = [...a]; }
    const b = await this.ask([0x51]);
    if (b) { const [lo, hi] = BATTERY[this.type] ?? BATTERY[0]; this.battery = Math.round(100 * Math.min(1, Math.max(0, (((b[1] << 8) | b[2]) - lo) / (hi - lo)))); }
  }
  setVolume(v) { this.volume = v; return this.send([0x5B, this.phone ? 0 : v]); }   // a phone sound replaces the blaster's, so mute it
  setPhone(v) { this.phone = v; return this.setVolume(this.volume); }
  playSound(phone) {   // on every shot and for the Lab's preview: the phone sound if there is one, else the chosen gun sound ("" = its own)
    if (this.phone) return phone(this.phone);
    if (Date.now() < (this.hushShots ?? 0)) return;
    return this.play(this);
  }
  play({ sound, sound2, gap, rep }, ms = 400) {   // one sound or two in a row, once or repeating for `ms`. gap: ms from the start of one to the start of the next
    const list = [sound, sound2].filter(x => x != null && x !== "").map(Number);
    if (!list.length) return;
    if (rep) return this.hold(list, gap || 110, ms);   // runs on while shots keep coming
    clearTimeout(this.next);
    if (list[1] != null) this.next = setTimeout(() => this.send([0x4E, list[1], 1]), gap || 110);
    return this.send([0x4E, list[0], 1]);   // the 1 cuts off whatever the blaster is already playing
  }
  async hold(list, gap, ms) {   // start the next sound every `gap` ms, so a short one turns into one held noise
    this.holdEnd = Math.max(this.holdEnd, Date.now() + ms);
    this.held = { list, gap };
    if (this.holding) return;
    this.holding = true;
    for (let i = 0; this.up && Date.now() < this.holdEnd && !this.phone; i++) {
      await this.send([0x4E, this.held.list[i % this.held.list.length], 1]);   // sending takes 40 ms itself
      await sleep(Math.max(0, this.held.gap - 40));
    }
    this.holding = false;
  }
  cutSound() { this.holdEnd = 0; clearTimeout(this.next); }   // drop any sound still to come
  setTeam(t) { return this.send([0x3D, t]); }
  stop() { this.cutSound(); return this.send([0x42]); }
  quietStop() {   // muted long enough to swallow the end-of-game sound
    this.send([0x5B, 0]); clearTimeout(this.hush);
    this.hush = setTimeout(() => { this.hush = null; this.setVolume(this.volume); }, 4000);
    return this.stop();
  }
  start() {
    if (this.hush) { clearTimeout(this.hush); this.hush = null; this.setVolume(this.volume); }
    return this.send([0x41, 0, 0]);
  }
  async stats(pids) {   // hits taken from / tagged out by each player, counted since power-on
    const out = {};
    for (const p of pids) {
      const r = await this.ask([0x54, p], d => d[4] === p);
      out[p] = r ? { h: (r[1] << 8) | r[2], e: r[3] } : null;
    }
    return out;
  }
  async setup({ pid, team, lives, secs, cooldown, others }) {
    this.pid = pid;
    await this.send([0x49, pid, team]);
    this.base = await this.stats(others); this.seen = {};
    await this.send([0x4A, 0, cooldown, lives, secs >> 8, secs & 255, 0, 0, 0, 0, 0, 0]);
  }
  saw(pid, k) { (this.seen[pid] ||= { h: 0, e: 0 })[k]++; }
  async missed(others) {   // what happened while out of range: [{ pid, h, e }], plus the current state
    const list = [];
    for (const pid of others) {
      const now = (await this.stats([pid]))[pid], base = this.base[pid], seen = this.seen[pid] ||= { h: 0, e: 0 };
      if (!now || !base) continue;
      const h = Math.max(0, now.h - base.h - seen.h), e = Math.max(0, now.e - base.e - seen.e);
      seen.h += h; seen.e += e;
      if (h || e) list.push({ pid, h, e });
    }
    const u = await this.ask([0x40]), s = await this.ask([0x47]);
    return { list, state: u && { deaths: u[1], ammo: u[2], hp: u[3], lives: u[5] }, shots: s && ((s[1] << 8) | s[2]) };
  }
}

// Practice bot that speaks the same messages, for trying games without hardware.
let bots = 0;
export class Bot extends Blaster {
  constructor(on) {
    super(null, on);
    this.id = "bot" + ++bots; this.bot = true;
    this.s = { hp: 10, ammo: 10, deaths: 0, left: 255, on: false, shots: 0, by: {}, team: 2, pid: 0, cool: 5, run: 0, set: [0, 10, 2, 2, 1, 0, 10, 1, 0, 0, 0, 10] };
  }
  async open() { await sleep(150); this.up = true; }
  emit(a) { const now = Date.now(); this.at = Math.max(now + 15, (this.at || 0) + 3); setTimeout(() => this.up && this.receive(new Uint8Array(a)), this.at - now); }
  async write(b) {
    const s = this.s;
    switch (b[0]) {
      case 0x35: return this.emit([0x35, ...s.set]);
      case 0x36: s.set = [...b].slice(1); return;
      case 0x51: return this.emit([0x51, 3, 0x20]);
      case 0x49: s.pid = b[1]; s.team = b[2]; return;
      case 0x3D: s.team = b[1]; return;
      case 0x4A: s.cool = b[2]; s.left = b[3]; return;
      case 0x41: Object.assign(s, { on: true, hp: 10, ammo: 10, deaths: 0, shots: 0, run: s.run + 1 }); return;
      case 0x42: s.on = false; return;
      case 0x39: s.hp = b[1]; return;
      case 0x3B: s.ammo = b[1]; return;
      case 0x5A: if (this.playing) this.struck({ pid: b[1], team: b[2], set: [0, 0, b[3]] }); return;
      case 0x40: return this.emit([0x40, s.deaths, s.ammo, s.hp, 10, s.left, 0, 0, 0, 0, 0, 0]);
      case 0x47: return this.emit([0x47, s.shots >> 8, s.shots & 255]);
      case 0x54: { const c = s.by[b[1]] || { h: 0, e: 0 }; return this.emit([0x54, c.h >> 8, c.h & 255, c.e, b[1]]); }
    }
  }
  get playing() { return this.s.on && this.s.hp > 0; }
  shoot(victim) {
    const s = this.s;
    if (!this.playing) return;
    if (!s.ammo) { s.ammo = 10; this.emit([0x52]); this.emit([0x31, 10]); return; }
    s.ammo--; s.shots++; this.emit([0x49]); this.emit([0x32, s.set[2], s.ammo]);
    if (victim?.playing && Math.random() < 0.7) victim.struck(s);
  }
  struck(by) {
    const s = this.s, c = s.by[by.pid] ||= { h: 0, e: 0 }, heal = s.team !== 2 && s.team === by.team, dmg = by.set?.[2] ?? 2;
    c.h++; s.hp = heal ? Math.min(10, s.hp + dmg) : Math.max(0, s.hp - dmg);
    this.emit([0x30, by.team, by.pid, dmg, s.hp]);
    if (s.hp) return;
    c.e++; s.deaths++; if (s.left !== 255) s.left--;
    this.emit([0x3E, s.deaths, s.left]);
    const run = s.run;
    if (s.left) setTimeout(() => { if (s.on && s.run === run) { s.hp = 10; s.ammo = 10; this.emit([0x3F]); } }, s.cool * 1000);
  }
}
