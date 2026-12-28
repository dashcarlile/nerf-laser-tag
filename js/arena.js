// Drone Hunt's screen: a world all around the player. Turning the phone turns the view; the rules live in games.js.
import { droneAt, hitSize } from "./games.js?v=42";
import { dirOf, dot, yawOf, pitchOf, turn, fromSensor, fromDrag } from "./look.js?v=42";

const rnd = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };   // the same city every time
const STARS = Array.from({ length: 140 }, (_, i) => [dirOf(rnd(i) * 360, 6 + rnd(i + 500) * 74), .6 + rnd(i + 900) * 1.4]);
const CITY = Array.from({ length: 60 }, (_, i) => ({ a: i * 6 + rnd(i + 50) * 2, w: 2.5 + rnd(i + 70) * 3, h: 2 + rnd(i + 90) ** 2 * 11 }));
const SIGNS = [["FRONT", 0], ["RIGHT", 90], ["BEHIND", 180], ["LEFT", 270]];

export function makeArena({ el, state, fire, end, beep, clock }) {   // state(): { game, phase, count, t }
  let cv, c, raf = 0, sensor = null, base = null, drag = { yaw: 0, pitch: 4 }, down = null, moved = false, blasts = [], seen = {}, W = 0, H = 0, F = 1, cam, liveSince = 0;
  const active = () => { const s = state(); return !!s.game?.mode.arena && ["setup", "countdown", "live", "ending"].includes(s.phase); };

  function onMotion(e) { if (e.alpha != null && e.beta != null) sensor = [e.alpha, e.beta, e.gamma]; }
  function askMotion() {   // iPhones only allow this straight from a tap
    const D = window.DeviceOrientationEvent; if (!D) return;
    const listen = () => window.addEventListener("deviceorientation", onMotion);
    if (D.requestPermission) D.requestPermission().then(r => { if (r === "granted") listen(); }).catch(() => {}); else listen();
  }
  function build() {
    if (cv) return;
    el.innerHTML = `<canvas></canvas><div id="ahud"></div><div id="amsg"></div><p id="ahint"></p><button class="quiet" id="aend">End</button>`;
    cv = el.querySelector("canvas"); c = cv.getContext("2d");
    el.querySelector("#aend").onclick = e => { e.stopPropagation(); end(); };
    el.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; moved = false; });
    el.addEventListener("pointermove", e => {
      if (!down) return;
      const dx = e.clientX - down[0], dy = e.clientY - down[1];
      if (!moved && Math.hypot(dx, dy) < 8) return;
      moved = true; down = [e.clientX, e.clientY];
      if (!sensor) { drag.yaw -= dx / F * 57.3; drag.pitch = Math.min(80, Math.max(-60, drag.pitch + dy / F * 57.3)); }
    });
    for (const n of ["pointerup", "pointercancel"]) window.addEventListener(n, () => { down = null; });
    el.addEventListener("click", () => { if (!moved) shoot(); });
  }
  function shoot() { if (state().phase === "live") { aim(); fire(); } }
  function aim() {   // where the crosshair points right now
    if (sensor) {
      const s = fromSensor(...sensor, screen.orientation?.angle ?? window.orientation ?? 0);
      if (base == null || state().phase !== "live") base = yawOf(Math.abs(s.ahead[2]) > .85 ? s.up : s.ahead);   // wherever you face at "go" is the front
      cam = { right: turn(s.right, base), up: turn(s.up, base), ahead: turn(s.ahead, base) };
    } else cam = fromDrag(drag.yaw, drag.pitch);
    const g = state().game; if (g) g.look = { yaw: yawOf(cam.ahead), pitch: pitchOf(cam.ahead) };
  }
  const put = v => { const z = dot(v, cam.ahead); return z < .08 ? null : [W / 2 + F * dot(v, cam.right) / z, H / 2 - F * dot(v, cam.up) / z]; };
  function path(dirs, close) {
    const p = dirs.map(put); if (close && p.some(x => !x)) return false;
    c.beginPath(); let pen = false;
    for (const q of p) { if (!q) { pen = false; continue; } pen ? c.lineTo(...q) : c.moveTo(...q); pen = true; }
    if (close) c.closePath();
    return true;
  }
  function world() {
    const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#060a10"); sky.addColorStop(1, "#131b26");
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = "#b9cbe0"; for (const [v, r] of STARS) { const p = put(v); if (p) c.fillRect(p[0], p[1], r, r); }
    c.strokeStyle = "rgba(255,106,31,.28)"; c.lineWidth = 1;
    for (const down of [4, 8, 14, 24, 40]) { path(Array.from({ length: 73 }, (_, i) => dirOf(i * 5, -down))); c.stroke(); }
    for (let a = 0; a < 360; a += 15) { path([0, 5, 12, 25, 45, 70].map(d => dirOf(a, -d))); c.stroke(); }
    for (const b of CITY) if (path([dirOf(b.a, 0), dirOf(b.a, b.h), dirOf(b.a + b.w, b.h), dirOf(b.a + b.w, 0)], true)) { c.fillStyle = "#0c131b"; c.fill(); c.strokeStyle = "#2f4152"; c.stroke(); }
    c.strokeStyle = "rgba(255,106,31,.8)"; c.lineWidth = 2; path(Array.from({ length: 121 }, (_, i) => dirOf(i * 3, 0))); c.stroke();
    c.font = "800 13px system-ui"; c.textAlign = "center"; c.fillStyle = "#8794a0";
    for (const [t, a] of SIGNS) { const p = put(dirOf(a, -2.5)); if (p) c.fillText(t, ...p); }
  }
  function drone(p, r, near, locked, t) {
    c.save(); c.translate(...p); c.rotate(Math.sin(t * 3) * .12);
    c.strokeStyle = c.fillStyle = locked ? "#ff6a1f" : near ? "#ff5a52" : "#49b6ff"; c.lineWidth = Math.max(1.5, r * .09); c.lineCap = "round";
    c.shadowColor = c.strokeStyle; c.shadowBlur = 12;
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(s * r * .3, 0); c.lineTo(s * r * .85, -r * .35); c.stroke();
      c.beginPath(); c.ellipse(s * r * .85, -r * .42, r * (.18 + .24 * Math.abs(Math.sin(t * 30))), r * .07, 0, 0, 7); c.stroke();
    }
    c.beginPath(); c.ellipse(0, 0, r * .42, r * .3, 0, 0, 7); c.fillStyle = "#0b1118"; c.fill(); c.stroke();
    c.beginPath(); c.arc(0, r * .04, r * .13, 0, 7); c.fillStyle = c.strokeStyle; c.fill();
    c.restore();
  }
  function radar(list, t) {
    const x = W - 58, y = H - 70, r = 40;
    c.fillStyle = "rgba(7,10,13,.75)"; c.strokeStyle = "#2b3540"; c.lineWidth = 1.5;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
    c.fillStyle = "rgba(255,106,31,.22)"; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, -Math.PI / 2 - .35, -Math.PI / 2 + .35); c.fill();
    const face = yawOf(cam.ahead);
    for (const d of list) { const s = droneAt(d, t), a = (s.yaw - face) * Math.PI / 180, q = 6 + s.far * (r - 10); c.fillStyle = s.far < .35 ? "#ff5a52" : "#49b6ff"; c.beginPath(); c.arc(x + Math.sin(a) * q, y - Math.cos(a) * q, 4, 0, 7); c.fill(); }
  }
  function frame() {
    if (!active()) { raf = 0; document.body.classList.remove("arena"); return; }
    raf = requestAnimationFrame(frame);
    const { game: g, phase, count, t } = state(), k = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(el.clientWidth * k) || cv.height !== Math.round(el.clientHeight * k)) { cv.width = Math.round(el.clientWidth * k); cv.height = Math.round(el.clientHeight * k); }
    W = el.clientWidth; H = el.clientHeight; F = .6 * Math.max(W, H); c.setTransform(k, 0, 0, k, 0, 0);
    aim(); world();
    const live = phase === "live", list = live ? g.drones : [];
    if (live && !liveSince) liveSince = performance.now(); if (!live) liveSince = 0;
    el.querySelector("#amsg").textContent = phase === "countdown" ? String(count || "GO!") : phase === "setup" ? "Get ready" : phase === "ending" ? "Hunt over" : "";
    el.querySelector("#ahint").textContent = sensor ? (live && performance.now() - liveSince > 5000 ? "" : "Turn all the way around. The dots show where they are") : "No motion sensor yet: drag to look around";
    const p0 = g.players[0]; el.querySelector("#ahud").innerHTML = `<span>⏱ ${clock(Math.max(0, g.secs - Math.floor(t)))}</span><span>${p0.score} pts</span><span class="${g.combo > 1 ? "hot" : ""}">${g.combo}× streak</span><span>${"♥".repeat(Math.max(0, g.shield))}</span>`;
    let lock = false;
    for (const d of [...list].sort((a, b) => droneAt(b, t).far - droneAt(a, t).far)) {
      const s = droneAt(d, t), v = dirOf(s.yaw, s.pitch), p = put(v), on = g.aimed(t) === d; lock ||= on;
      if (p) drone(p, F * Math.tan(hitSize(s.far) * Math.PI / 180), s.far < .35, on, t);
    }
    for (const b of g.booms.filter(b => b.id > (seen[g.runId ?? 0] ?? 0))) { blasts.push({ v: dirOf(b.yaw, b.pitch), size: b.size, at: performance.now() }); seen[g.runId ?? 0] = b.id; beep(1200, 130); }
    blasts = blasts.filter(b => performance.now() - b.at < 500);
    for (const b of blasts) { const p = put(b.v), q = (performance.now() - b.at) / 500; if (!p) continue; c.globalAlpha = 1 - q; c.fillStyle = "#ffb067"; c.strokeStyle = "#ff6a1f"; c.lineWidth = 4;
      const r = F * Math.tan(b.size * Math.PI / 180) * (.5 + q * 1.6); c.beginPath(); c.arc(...p, r * .5, 0, 7); c.fill(); c.beginPath(); c.arc(...p, r, 0, 7); c.stroke(); c.globalAlpha = 1; }
    c.strokeStyle = lock ? "#ff6a1f" : "#dfe8ee"; c.lineWidth = 2; c.beginPath(); c.arc(W / 2, H / 2, 20, 0, 7);
    for (const [x, y] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { c.moveTo(W / 2 + x * 12, H / 2 + y * 12); c.lineTo(W / 2 + x * 28, H / 2 + y * 28); } c.stroke();
    if (live) radar(list, t);
    if (live && t - g.hurtAt < .5) { c.fillStyle = `rgba(255,60,50,${.45 * (1 - (t - g.hurtAt) / .5)})`; c.fillRect(0, 0, W, H); }
  }
  return {
    askMotion, aim: () => { if (cam) aim(); },
    begin() { base = null; blasts = []; seen = {}; drag = { yaw: 0, pitch: 4 }; },
    sync() { const on = active(); document.body.classList.toggle("arena", on); if (on) { build(); if (!raf) raf = requestAnimationFrame(frame); } },
  };
}
