// Saved settings: everything a player chose, with undo, reset and copy/load. Scores and test results are saved too, but none of these touch them.
import { cleanPower, HANDICAPS } from "./powers.js?v=45";
import { PHONE_SOUNDS, MOMENTS } from "./blaster.js?v=45";

const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
// Checks a saved value, returning a safe copy or undefined. Loaded text can come from anywhere, so nothing is trusted.
export function clean(k, v) {
  if (k === "volume") return int(v, 0, 31) ? v : undefined;
  if (k === "labsecs") return int(v, 5, 20) ? v : undefined;
  if (k === "sound") return typeof v === "boolean" ? v : undefined;
  if (k === "powerups") return Array.isArray(v) ? v.map(cleanPower).filter(Boolean) : undefined;
  if (!isObj(v)) return undefined;
  if (k === "moments") return Object.fromEntries(Object.entries(v).filter(([m, i]) => Object.hasOwn(MOMENTS, m) && int(i, 0, 40)));
  if (k === "soundnotes") return Object.fromEntries(Object.entries(v).filter(([i, t]) => /^\d{1,3}$/.test(i) && typeof t === "string").map(([i, t]) => [i, t.slice(0, 60)]));
  if (/^set:\w+$/.test(k)) return Object.fromEntries(Object.entries(v).filter(([n, x]) => /^\w+$/.test(n) && int(x, 0, 100)));
  if (/^b:.+/.test(k)) return {
    ...(typeof v.name === "string" && v.name ? { name: v.name.slice(0, 16) } : {}), ...(int(v.team, 0, 3) ? { team: v.team } : {}),
    power: int(v.power, 0, HANDICAPS.length - 1) ? v.power : 0,
    sound: /^\d+$/.test(v.sound) && +v.sound <= 40 ? String(v.sound) : "", phone: Object.hasOwn(PHONE_SOUNDS, v.phone) ? v.phone : "", ...(int(v.gap, 40, 1500) ? { gap: v.gap } : {}),
    ...(/^\d+$/.test(v.sound2) && +v.sound2 <= 40 ? { sound2: String(v.sound2) } : {}), ...((typeof v.rep === "boolean" ? v.rep : int(v.gap, 40, 1500)) ? { rep: true } : typeof v.rep === "boolean" && v.gap ? { rep: false } : {}),   // before there was a Repeat choice, a cut length meant repeating
  };
}
const tracked = k => /^(volume|labsecs|sound|powerups|soundnotes|moments|set:\w+|b:.+)$/.test(k);
const what = k => k === "powerups" ? "power-ups" : k === "volume" ? "volume" : k === "moments" ? "game sounds" : k === "sound" ? "sound on/off" : k === "labsecs" ? "power-up seconds" : k === "soundnotes" ? "sound names" : k.startsWith("set:") ? "mission settings" : "blaster setup";

export function makeStore(ls, clock = Date.now) {
  const P = "nerf:";
  const raw = k => { try { return ls.getItem(P + k); } catch { return null; } };
  const write = (k, s) => { try { s == null ? ls.removeItem(P + k) : ls.setItem(P + k, s); } catch {} };
  const get = (k, d) => { try { return JSON.parse(raw(k)) ?? d; } catch { return d; } };
  const keys = () => Array.from({ length: ls.length }, (_, i) => ls.key(i)).filter(k => k?.startsWith(P)).map(k => k.slice(P.length)).filter(tracked);
  function remember(k, label) {   // changes made together (a shuffle, a reset) undo together
    const list = get("undo", []), last = list.at(-1), now = clock();
    if (last && now - last.t < 50) { if (!last.c.some(c => c.k === k)) last.c.push({ k, old: raw(k) }); }
    else list.push({ t: now, what: label ?? what(k), c: [{ k, old: raw(k) }] });
    write("undo", JSON.stringify(list.slice(-20)));
  }
  function set(k, v, label) {
    const s = JSON.stringify(v);
    if (s === raw(k)) return;
    if (tracked(k)) remember(k, label);
    write(k, s);
  }
  return {
    get, set,
    get undoable() { return get("undo", []).at(-1)?.what ?? null; },
    undo() {
      const list = get("undo", []), last = list.pop();
      if (!last) return null;
      for (const c of last.c) write(c.k, c.old);
      write("undo", JSON.stringify(list));
      return last.what;
    },
    reset() {   // back to defaults. Names, teams and power-ups you made are kept
      for (const k of keys()) {
        if (k === "powerups" || k === "soundnotes") continue;
        if (k.startsWith("b:")) { const { name, team } = get(k, {}); set(k, clean(k, { name, team }), "reset to defaults"); }
        else { remember(k, "reset to defaults"); write(k, null); }
      }
    },
    copy: () => JSON.stringify({ app: "AlphaPoint", v: 1, settings: Object.fromEntries(keys().sort().map(k => [k, get(k)])) }),
    load(text) {   // returns how many settings were loaded
      let d; try { d = JSON.parse(text); } catch {}
      if (d?.app !== "AlphaPoint" || !isObj(d.settings)) throw new Error("That isn't a full copy of AlphaPoint settings.");
      let n = 0;
      for (const [k, v] of Object.entries(d.settings)) {
        let c = tracked(k) ? clean(k, v) : undefined;
        if (c === undefined) continue;
        if (k === "powerups") c = [...get(k, []).filter(x => !c.some(y => y.id === x.id)), ...c];   // add to the ones already here
        set(k, c, "loaded settings"); n++;
      }
      return n;
    },
  };
}
