// 每种花一个音，挑花的先后就是旋律。声音全部现场合成，没有用任何现成音乐。
import { atOnce, quiet, slowly } from './idle.js';
const SCALE = [57, 59, 62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86]; // D 大调五声
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
export const tune = m => SCALE.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));

const ROOM = {}; // 屋子的回声算一遍就留着：每放一次影片都重算的话，画面会顿一下
function* echo(n) { if (ROOM[n]) return ROOM[n]; const D = []; for (const ch of [0, 1]) { const d = new Float32Array(n); let lp = 0, seed = 7 + ch * 91; for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; const x = seed / 1073741824 - 1, u = i / n; lp += (x - lp) * (.5 - .38 * u); d[i] = lp * Math.pow(1 - u, 3.2); if (i % 2048 === 0) yield; } D.push(d); } return (ROOM[n] ??= D); }
/** 趁空闲先算好：第一下点下去就要出声，不能让那一下顿住 */
export const readyRoom = async (...rates) => { for (const r of rates) { await slowly(echo(Math.floor(r * 3.2))); for (const d of [.75, .4, 1.5, .9, .35, .8, .5]) { await quiet(); creased(new OfflineAudioContext(1, 1, r), d); } } };
function room(ctx, sec = 3.2) {
  const n = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, n, ctx.sampleRate), D = atOnce(echo(n)); D.forEach((d, ch) => buf.getChannelData(ch).set(d));
  const c = ctx.createConvolver(); c.buffer = buf; return c;
}
export function makeBus(ctx, out = ctx.destination) {
  const dry = ctx.createGain(), wet = ctx.createGain(), rv = room(ctx), lim = ctx.createDynamicsCompressor(), master = ctx.createGain();
  dry.gain.value = .8; wet.gain.value = .55; lim.threshold.value = -18; lim.ratio.value = 10; lim.attack.value = .002; lim.release.value = .22; master.gain.value = .95;
  dry.connect(lim); dry.connect(rv); rv.connect(wet); wet.connect(lim); lim.connect(master); master.connect(out); return dry;
}
function noise(ctx, dur) { const b = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate), d = b.getChannelData(0); let s = 1234; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741824 - 1; } const n = ctx.createBufferSource(); n.buffer = b; return n; }

/* 琴音：Salamander Grand Piano 的采样，削掉高频做成蒙毛毡的声音。没取到就用下面合成的顶上 */
const KEYS = [45, 51, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87], RAW = {}, BUF = {};
const load = m => (RAW[m] ??= (async () => { for (let i = 0; i < 3; i++) { try { const r = await fetch(new URL(`../snd/${m}.mp3`, import.meta.url)); if (r.ok) return await r.arrayBuffer(); } catch {} await new Promise(r => setTimeout(r, 300 + i * 900)); } delete RAW[m]; return null; })()); // 网站偶尔会回一次“忙”，多试两回
export const fetchKeys = () => Promise.all(KEYS.map(load));
export async function readyKeys(ctx) { await Promise.all(KEYS.map(async m => { if (BUF[m]) return; const a = await load(m); if (a) try { BUF[m] = await ctx.decodeAudioData(a.slice(0)); } catch {} })); }
const wob = t => { const x = Math.sin(t * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }; // 每个音轻重快慢都差一点，同一时刻永远一样
export function key(ctx, bus, t, midi, vel = .5, pan = 0) {
  const m = KEYS.reduce((a, b) => (BUF[b] && (!BUF[a] || Math.abs(b - midi) < Math.abs(a - midi)) ? b : a)), b = BUF[m]; if (!b) return synth(ctx, bus, t, midi, vel, pan);
  const o = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), v = vel * (.84 + .32 * wob(midi + vel)); o.buffer = b; o.playbackRate.value = Math.pow(2, (midi - m) / 12);
  lp.type = 'lowpass'; lp.Q.value = .2; lp.frequency.value = 1300 + v * 4200; g.gain.value = v * 2.3; p.pan.value = pan; o.connect(lp); lp.connect(g); g.connect(p); p.connect(bus); o.start(t);
}
function synth(ctx, bus, t, midi, vel = .5, pan = 0) {
  const f = hz(midi), g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), dur = 3.4 - (midi - 57) * .045;
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(900 + vel * 2600 + f, t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.6), t + 1.1); p.pan.value = pan;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * .34, t + .006); g.gain.exponentialRampToValueAtTime(vel * .11, t + .42); g.gain.exponentialRampToValueAtTime(.0004, t + dur);
  [[1, 1, -2], [1.0007, .7, 3], [2.001, .34, 0], [3.005, .13, 0], [4.012, .06, 0]].forEach(([r, a, det]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = f * r; o.detune.value = det; og.gain.setValueAtTime(a, t); og.gain.exponentialRampToValueAtTime(a * (r > 1.5 ? .05 : .8), t + 1.2); o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + .05); });
  const n = noise(ctx, .05), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); nf.type = 'lowpass'; nf.frequency.value = 420; ng.gain.setValueAtTime(vel * .3, t); ng.gain.exponentialRampToValueAtTime(.001, t + .05); n.connect(nf); nf.connect(ng); ng.connect(p); n.start(t);
  lp.connect(g); g.connect(p); p.connect(bus);
}
function pad(ctx, bus, t, notes, dur, vel) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = .3;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + dur * .42); g.gain.linearRampToValueAtTime(0, t + dur * 1.25);
  notes.forEach((m, i) => [-5, 5].forEach(det => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = det + i; const og = ctx.createGain(); og.gain.value = .16; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur * 1.3); })); lp.connect(g); g.connect(bus);
}
const CREASE = new Map();
/** 包花纸：一粒一粒的折痕声，中间密两头稀。同样长的只算一次 */
function creased(ctx, dur) {
  const sr = ctx.sampleRate, n = Math.floor(sr * dur), id = `${sr}|${n}`; if (CREASE.has(id)) return CREASE.get(id); const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let s = 4099 + Math.floor(dur * 991); const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 64; i++) { const u = (R() + R()) / 2, at = Math.floor(u * (n - 900)), len = 30 + Math.floor(R() * R() * 620), a = Math.pow(R(), 2.2) * (.35 + Math.sin(Math.PI * u)), f = .25 + R() * .6; let lp = 0, w = 0; for (let k = 0; k < len; k++) { lp += (R() * 2 - 1 - lp) * f; w = lp * a * Math.exp(-k / len * 4.5); d[at + k] += w; } }
  let hush = 0; for (let i = 0; i < n; i++) { hush += (R() * 2 - 1 - hush) * .22; d[i] += hush * .02 * Math.sin(Math.PI * i / n); }
  CREASE.set(id, b); return b;
}
export function rustle(ctx, bus, t, dur = .8, vel = .1) {
  const o = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); o.buffer = creased(ctx, dur); hp.type = 'highpass'; hp.frequency.value = 700; g.gain.value = vel * 4.2; o.connect(hp); hp.connect(g); g.connect(bus); o.start(t);
}
const CH = [[50, 57, 66, 69], [47, 54, 62, 69], [43, 50, 59, 66], [45, 52, 59, 64]]; // D – Bm7 – Gmaj7 – A6

/** score: { dur, notes:[{t,m,v,p}], pad:[from,to], rustle:[t..] } 排成一张按时间先后的表 */
function plan(sc) {
  const L = []; let i = 0; for (let t = sc.pad[0]; t < sc.pad[1]; t += 5, i++) { const n = i % 4, d = Math.min(5, sc.pad[1] - t + 1); L.push([t, (c, b, at) => pad(c, b, at, CH[n], d, .1)]); if (t + 3 < sc.pad[1]) { L.push([t + .02, (c, b, at) => key(c, b, at, CH[n][0], .3, -.25)]); L.push([t + 1.7, (c, b, at) => key(c, b, at, CH[n][1], .17, -.1)]); if (t > (sc.calm ?? 1e9)) L.push([t + 3.1, (c, b, at) => key(c, b, at, CH[n][2], .2, .1)]); } }
  sc.rustle.forEach(t => L.push([t, rustle])); sc.notes.forEach(n => L.push([n.t, (c, b, at) => key(c, b, at, tune(n.m), n.v, n.p || 0)])); return L.sort((a, b) => a[0] - b[0]);
}
/** 边放边弹：每一帧叫一次 pump(影片时间)，把后面一秒半的声音排上。按下就能响，不用等整段算完 */
export function player(ctx, sc) {
  const out = ctx.createGain(), bus = makeBus(ctx, out), L = plan(sc); out.gain.value = 1.35; out.connect(ctx.destination); let i = 0;
  return { ctx, pump(T) { const now = ctx.currentTime; for (; i < L.length && L[i][0] < T + 1.5; i++) if (L[i][0] > T - .08) L[i][1](ctx, bus, Math.max(now + .005, now + L[i][0] - T)); }, stop() { try { out.gain.setTargetAtTime(0, ctx.currentTime, .06); setTimeout(() => out.disconnect(), 500); } catch {} } };
}
/** 导出视频用：整段一次算好 */
export async function renderScore(sc, rate = 48000) {
  await readyKeys(new OfflineAudioContext(1, 1, rate)); const ctx = new OfflineAudioContext(2, Math.ceil(sc.dur * rate), rate), out = ctx.createGain(), bus = makeBus(ctx, out); out.gain.value = 1.35; out.connect(ctx.destination); plan(sc).forEach(([t, f]) => f(ctx, bus, Math.max(0, t))); return ctx.startRendering();
}
