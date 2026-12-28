// Stand-ins for the blaster's built-in sounds, so they can be previewed without a blaster. Made here from their descriptions, not recordings.
const tone = (type, a, b, at, len, vol = .25) => ({ type, a, b, at, len, vol }), noise = (a, b, at, len, vol = .5) => tone("noise", a, b, at, len, vol);
const times = (n, gap, f) => Array.from({ length: n }, (_, i) => f(i * gap)).flat();
const pack = f => [tone("sawtooth", f, 140, 0, .26), noise(2500, 400, 0, .12, .25)];
const up = f => [tone("triangle", f, f * 1.5, 0, .14), tone("triangle", f * 1.5, f * 2.2, .15, .25)];
const SPOKEN = ["A", "B", "C", "D", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];   // sounds 1 to 15
export const recipe = i => ({
  0: [tone("square", 1000, 1000, 0, 1, .12)], 16: [tone("square", 1000, 1000, 0, 4, .12)], 19: [tone("square", 1400, 1400, 0, .06, .12)], 20: [tone("square", 1200, 1200, 0, .16, .12)],
  17: [tone("sawtooth", 520, 80, 0, .9), tone("square", 260, 60, .1, .8, .1)], 18: [tone("triangle", 900, 900, 0, .12), tone("triangle", 1350, 1350, .12, .4)],
  21: [tone("sawtooth", 150, 110, 0, .22, .3), tone("square", 95, 80, 0, .22, .15)], 22: [440, 660, 880].map((f, n) => tone("square", f, f, n * .2, n === 2 ? .5 : .16, .15)),
  23: [tone("sawtooth", 1900, 120, 0, .35), noise(6000, 900, 0, .3, .3)],
  24: pack(1400), 25: pack(1100), 26: pack(900), 27: pack(1800), 28: pack(700),
  29: [tone("triangle", 200, 1200, 0, .8)], 30: [tone("triangle", 260, 1500, 0, .7)],
  31: times(3, .13, t => [tone("sawtooth", 1500, 200, t, .12)]), 32: times(3, .11, t => [noise(3000, 500, t, .1)]), 33: times(3, .17, t => [noise(1500, 150, t, .17, .8), tone("sine", 140, 50, t, .16, .4)]),
  34: times(4, .075, t => [noise(2600, 500, t, .07, .7), tone("square", 170, 80, t, .06, .15)]), 35: times(4, .1, t => [tone("sawtooth", 900, 160, t, .09), noise(2000, 500, t, .08, .3)]),
  36: times(3, .36, t => [tone("square", 880, 880, t, .17, .13), tone("square", 620, 620, t + .18, .17, .13)]), 37: [tone("sawtooth", 140, 1500, 0, .6, .15), noise(1600, 100, .6, .5, .9), tone("sine", 150, 40, .6, .5, .5)],
  38: up(420), 39: up(420), 40: up(420),
})[i] ?? null;

export function makePhone(audio, speech = globalThis.speechSynthesis) {   // audio(): the page's sound output, started by a tap
  let now = null, timer = 0, end = 0;
  function cut() { if (now) { const g = now.g, t = now.c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .006); const old = now.all; setTimeout(() => old.forEach(o => { try { o.stop(); } catch {} }), 30); now = null; } }
  function one(i) {
    cut();
    if (i >= 1 && i <= 15) { speech?.cancel(); speech?.speak(new SpeechSynthesisUtterance(SPOKEN[i - 1])); return; }
    const c = audio(), list = recipe(i); if (!c || !list) return;
    const g = c.createGain(), t0 = c.currentTime + .005; g.connect(c.destination);
    now = { g, c, all: list.map(({ type, a, b, at, len, vol }) => {
      const e = c.createGain(), t = t0 + at; let o; e.connect(g);
      e.gain.setValueAtTime(0, t0); e.gain.setValueAtTime(vol, t); e.gain.setValueAtTime(vol, t + len * .6); e.gain.exponentialRampToValueAtTime(.001, t + len);
      if (type === "noise") {
        const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = buf.getChannelData(0), f = c.createBiquadFilter();
        for (let n = 0; n < d.length; n++) d[n] = Math.random() * 2 - 1;
        o = c.createBufferSource(); o.buffer = buf; f.type = "lowpass"; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + len); o.connect(f).connect(e);
      } else { o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); o.connect(e); }
      o.start(t); o.stop(t + len); return o;
    }) };
  }
  const stop = () => { clearTimeout(timer); cut(); };
  return { stop, play({ sound, sound2, gap, rep, last }, ms = 900) {   // same order a blaster would play them in. last: the runs-out sound
    stop();
    const list = [sound, sound2].filter(x => x != null && x !== "").map(Number); if (!list.length) return;
    end = Date.now() + ms; let i = 0;
    const next = () => {
      if (i && (rep ? Date.now() >= end : i >= list.length)) { if (last != null && last !== "") timer = setTimeout(() => one(+last), rep ? 0 : Math.max(0, end - Date.now())); return; }
      one(list[i++ % list.length]);
      timer = setTimeout(next, Math.max(40, gap || 110));
    };
    next();
  } };
}
