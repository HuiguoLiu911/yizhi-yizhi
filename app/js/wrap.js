// 包一束花：纸从底下铺进来，左边折过来，右边折过来，下面围住花茎，丝带拉开、往下一拽、打成结。
// 纸是有惯性的弹簧，纸角比纸根慢半拍；丝带是真的在算的软布。手能折纸、能拽丝带，也能自己演完一遍。
import { N, T0, solid } from './wrapgeo.js';
import { C, TOP, Field, bow } from './wrapsim.js';
import { WrapGL, lin } from './wrapgl.js';
import { REST } from './wraprest.js';
import * as curl from './curl.js';
import { pixels } from './pull.js';
import { hurry, quiet, slowly } from './idle.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t); return t * t * (3 - 2 * t); }, seg = (t, a, b) => clamp((t - a) / (b - a)), out = t => 1 - (1 - clamp(t)) ** 3;
const DT = 1 / 120, WS = 1.2;
export const LONG = 4.6; // 从铺纸到丝带落定，一共几秒
const TL = [.88, .80]; // 丝带两头留多长：一长一短
export const TIE = 2.0; // 第几秒开始系丝带

/* ---------- 画的那一头：只有一份 ---------- */
let gl = null, dead = false, lost = 0, lostAt = 0; const FILE = {}, FIELD = {}, READY = {};
const image = u => pixels(new URL(`../img/wrap/${u}.webp`, import.meta.url).href);
let CELLS = null;
export function engine() { if (gl || dead) return gl; try { gl = new WrapGL(); gl.cv.addEventListener('webglcontextlost', () => { const had = Object.keys(FILE); gl = null; lost = Date.now() - lostAt < 6e4 ? lost + 1 : 1; lostAt = Date.now(); dead = lost > 3; for (const k of had) { delete FILE[k]; delete READY[k]; } if (!dead) setTimeout(() => had.forEach(k => load(k).catch(() => {})), 300); }); /* 手机切到后台，显卡可能把东西收走：回来重新备一份 */ } catch (e) { console.warn('没有 WebGL2，用备用的图', e.message); dead = true; } return gl; }
/** 这种包法现在能不能画；不能的话，是一直不能还是还在备 */
export const ready = style => !!(gl && READY[style] && !gl.gl.isContextLost()), never = () => dead;
/** 备好一种包法要用的东西。easy：还没人等着用，趁空闲慢慢备 */
export const load = (style, easy = false) => (easy ? make(style) : hurry(() => make(style)));
const make = style => (FILE[style] ??= (async () => {
  const g = engine(); if (!g) return false; await g.compiled(); const jobs = [image('fold').then(i => (g.fold ??= g.tex(i, true)))]; g.light ??= {};
  if (style !== 'bare') { CELLS ??= (await import('./wrapcells.js')).CELLS; jobs.push(image(`light-${style}`).then(i => (g.light[style] ??= g.tex(i)))); if (style === 'curl') jobs.push(g.whiten(), image('grain-crinkle').then(i => (g.crinkle ??= g.tex(i, true)))); await g.soon(style); }
  await Promise.all(jobs); await slowly(field(style, g)); if (g !== gl) return load(style); READY[style] = true; await rehearse(style, g); return true;
})().catch(e => { FILE[style] = null; if (gl?.gl.isContextLost?.() || !/着色器/.test(e.message)) throw e; console.warn(e.message); gl = null; dead = true; return false; }));
/** 先在角落里悄悄画一遍，画布也先开到这块屏幕要的大小。显卡第一次画要顿一下，别让它顿在纸正铺进来的时候 */
async function rehearse(style, g) {
  await quiet(); const w = new Wrapping(style).finish(), c = lin('#cccccc'), o = { w: 64, h: 64, z: .05, ox: 32, oy: 40, paper: { a: c, b: c, tis: c, grain: 0 }, ribbon: c };
  const d = Math.min(3, globalThis.devicePixelRatio || 1); g.room(Math.min(1536, innerWidth * d * 1.2), Math.min(2304, innerHeight * d * 1.02));
  for (const [pass, take] of [[0], [1], [0, true], [1, true]]) { await quiet(); if (g !== gl) return; w.take = take; w.draw(pass, o); }
}
/** 包好以后表面有多高，丝带搭在上面 */
function* field(style, g) {
  if (FIELD[style]) return; const F = new Field();
  if (style === 'bare') { for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) { const X = x * F.c + F.x0, Y = y * F.c + F.y0, w = .34 + .20 * Math.max(0, -Y - .3) + .4 * Math.max(0, Y), h = Math.max(T0, lerp(.30, -.22, clamp(-Y / 2.4))); if (Math.abs(X) < w) F.z[y * F.w + x] = Math.max(T0, h * Math.sqrt(1 - (X / w) ** 2) + T0 * (1 - Math.sqrt(1 - (X / w) ** 2))); } yield* F.smooth(1); }
  else { for (const s of g.style(style).list) { yield; yield* F.add(solid(s, () => 1, 0, 22, 0, true), N + 1, WS); } yield* F.smooth(2); }
  FIELD[style] = F;
}
const groupOf = s => s.name === 'k1' ? 'K' : s.kind === 'back' ? 'B' : s.kind === 'skirt' ? 'S' : s.name === 'tb' ? 'B' : s.flap;
const GO = [0, .035, .08, .17, .28, .39, .52, .65, .77, .89, 1], went = u => { const i = Math.min(9, u * 10 | 0); return lerp(GO[i], GO[i + 1], u * 10 - i); }, bentAt = f => { let i = 0; while (i < 9 && GO[i + 1] < f) i++; return clamp((i + (f - GO[i]) / (GO[i + 1] - GO[i])) / 10); }; // 弯了几成 ↔ 纸角走了多远：纸角要跟着手指
const SPRING = [[17, .55], [11.5, .38], [7.6, .25]]; // 纸根、纸中间、纸角：越往外越慢、越晃

/** 卷边那张纸自带白绳，别的都是缎带。会动的那几条，按固定的先后 */
const corded = style => style === 'curl', LOOSE = { cord: ['a', 'b', 'c', 'd'], bow: ['a', 'b', 'l', 'r'] }, loose = b => (b.c ? LOOSE.cord : LOOSE.bow);

let ids = 0;
/** 系好的绳结算一次就留着，要用的时候照样子复制一份：现算的话，正要系上的那一下会顿 */
const KNOT = {}, twin = s => { if (s.still) return s; const o = Object.assign(Object.create(Object.getPrototypeOf(s)), s); for (const k in o) if (ArrayBuffer.isView(o[k])) o[k] = o[k].slice(); return o; }, tied = style => Object.fromEntries(Object.entries((KNOT[corded(style)] ??= corded(style) ? curl.cord() : bow())).map(([k, s]) => [k, twin(s)]));

export class Wrapping {
  constructor(style = 'layer') { this.id = ++ids; this.near = [0, 0]; this.on = () => {}; this.byHand = false; this.idle = 0; this.wait = 3.4; this.off = 0; this.g = {}; for (const k of 'LRKBS') this.g[k] = { x: 0, a: 0, b: 0, t: 1, d: 1, s: [0, 0, 0], v: [0, 0, 0] }; this.slide = 0; this.tau = -1; this.sig = -1; this.acc = 0; this.rev = 0; this.hot = 9; this.still = 0; this.grab = null; this.tail = [...TL]; this.loops = [1, 1]; this.setStyle(style); }
  setStyle(style) { this.style = style; this.rev++; this.hot = 1; }
  /* ---- 一步一步演 ---- */
  goal(k, b, d = .8) { const g = this.g[k]; if (g.b === b) return; g.a = g.x; g.b = b; g.t = 0; g.d = d; this.hot = 1; if (b && k !== 'B' && k !== 'S') this.on(k); }
  kick(k, v) { const g = this.g[k], h = this.sig >= 0 ? [0, .10, .42] : [.3, .7, 1.2]; for (let i = 0; i < 3; i++) g.v[i] += v * h[i]; this.hot = 1; } // 丝带系着，纸只颤一颤，张不开
  /** 丝带被轻轻弹一下 */
  flick() { if (!this.bow || corded(this.style)) return; for (const [k, x] of [['a', -.05], ['b', .06], ['l', -.02], ['r', .02]]) { const s = this.bow[k]; for (let i = 0; i < s.p.length / 3; i++) if (s.im[i]) { const u = i / (s.p.length / 3); s.q[i * 3] -= x * u; s.q[i * 3 + 2] -= .05 * u; } } this.still = 0; this.hot = 1; }
  /** 从头来：纸还没进来 */
  start() { for (const k in this.g) Object.assign(this.g[k], { x: 0, a: 0, b: 0, t: 1, s: [0, 0, 0], v: [0, 0, 0] }); this.slide = 0; this.tau = 0; this.sig = -1; this.bow = null; this.hot = 1; this.done = false; this.tail = [...TL]; this.loops = [1, 1]; this.off = 0; this.idle = 0; this.wait = 3.4; this.rev++; return this; }
  /** 拆开收走 */
  undo() { if (this.slide <= 0 && this.sig < 0) return; this.off = Math.max(this.off, DT); this.grab = this.pull = null; this.hot = 1; } // 先松丝带，再开纸
  /** 不等手了，自己包完 */
  hurry() { this.wait = 0; this.idle = 9; this.hot = 1; }
  get busy() { return this.tau >= 0 && !this.done; }
  /** 该折哪一边了 */
  get next() { return !this.byHand || this.style === 'bare' || this.sig >= 0 || this.slide < .98 ? '' : this.g.L.b < 1 ? 'L' : this.g.R.b < 1 ? 'R' : ''; }
  /** 直接是包好的样子 */
  finish() { for (const k in this.g) Object.assign(this.g[k], { x: 1, a: 1, b: 1, t: 1, s: [1, 1, 1], v: [0, 0, 0] }); this.slide = 1; this.tau = LONG; this.sig = 9; this.still = 1; this.off = 0; this.done = true; this.bow = tied(this.style); this.tail = [...TL]; this.loops = [1, 1]; const R = rest(this.style); if (R) this.unpack(R, 0); this.rev++; this.hot = 1; return this; }
  get folded() { return this.style === 'bare' ? 0 : clamp((this.g.L.s[1] + this.g.R.s[1]) / 2); }
  /** 叶子和花茎收进纸里多少：[扎口上面靠左的, 靠右的, 扎口下面的]。哪边的纸盖上了，哪边才收 */
  get tucked() { const { L, R, K } = this.g, h = v => ease((v - .45) / .42); if (corded(this.style)) { const [a, b] = curl.tucked(this.g), m = (a + b) / 2; return this.off ? [m, m, m] : [a, a, b]; } const l = h(L.s[1]), r = h(R.s[1]), k = h(K.s[1]), m = (l + r + k) / 3; return this.off ? [m, m, m] : [l, r, k]; }
  /** 纸显出来多少：铺进来、收走的时候整张一起淡 */
  get fade() { return this.style === 'bare' ? 1 : ease(this.slide * 1.5); }
  /** 自己演：第几秒该做什么 */
  cue(t) { if (this.style === 'bare') { this.slide = 1; for (const k in this.g) this.g[k].x = this.g[k].b = 1; return; } this.slide = ease(seg(t, 0, .7)); if (t >= .56) this.goal('L', 1, .85); if (t >= .98) this.goal('R', 1, .85); if (t >= 1.5) this.goal('K', 1, .72); }
  tie() { if (this.sig < 0) { this.on('tie'); this.sig = 0; this.still = this.rest = 0; this.bow = tied(this.style); const b = this.bow; if (b.c) { for (const k of loose(b)) { const s = b[k], x = curl.PULL[k][0] < 0 ? -1 : 1; for (let i = 2; i < s.n; i++) { const q = i * 3, t = i / (s.n - 1); s.p[q] = s.q[q] = x * (.1 + t * .5); s.p[q + 1] = s.q[q + 1] = t * .05; s.p[q + 2] = s.q[q + 2] = TOP + .1 + t * .3; } s.feed(.08); } return; } for (const [k, sx] of [['a', -1], ['b', 1]]) { const s = b[k]; for (let i = 0; i < s.n; i++) for (let j = 0; j < C; j++) { const q = (i * C + j) * 3, e = j / (C - 1) - .5, t = i / (s.n - 1); if (i < 2) continue; s.p[q] = s.q[q] = sx * (.1 + t * .5); s.p[q + 1] = s.q[q + 1] = e * .3 + t * .05; s.p[q + 2] = s.q[q + 2] = TOP + .1 + t * .3; } s.feed(.08); } for (const k of ['l', 'r']) { const s = b[k], c = k === 'l' ? -.3 : .3; for (let i = 2; i < s.n - 2; i++) for (let j = 0; j < C; j++) { const q = (i * C + j) * 3; s.p[q] = s.q[q] = c * .35 + s.p[q] * .06; s.p[q + 1] = s.q[q + 1] = s.p[q + 1] * .3; s.p[q + 2] = s.q[q + 2] = lerp(TOP, s.p[q + 2], .3); } s.feed(.10); } } }
  /** 手来折：没人动就等一会儿，然后自己折 */
  lead(t) {
    this.slide = this.style === 'bare' ? 1 : ease(seg(t, 0, .85)); const { L, R, K } = this.g; if (this.style === 'bare') { for (const k in this.g) this.g[k].x = this.g[k].b = 1; if (t > .25) this.tie(); return; }
    if (this.pull) this.idle = 0; else this.idle += DT; if (t > .95 && this.idle > this.wait) { if (L.b < 1) this.goal('L', 1, .85); else if (R.b < 1) this.goal('R', 1, .85); this.idle = 0; this.wait = Math.min(this.wait, .48); }
    const n = this.next; for (const k of 'LR') { const g = this.g[k]; if (g.b < 1 && g.t >= 1 && this.pull?.k !== k) g.x = n === k ? .035 + .03 * Math.sin(t * 2.6) : 0; } // 该折的那张，纸角自己翘一翘
    if (L.b === 1 && R.b === 1 && !this.pull && Math.min(L.s[1], R.s[1]) > .62) this.goal('K', 1, .72); if (K.b === 1 && K.s[1] > .5) this.tie(); if (this.sig > 2.6) this.done = true;
  }
  /** 系白绳：四根绳尾往两边拉开，再往下一带 */
  pulls(t) {
    const b = this.bow, L = out(seg(t, 0, .55)), D = ease(seg(t, .42, 1.12)), H = {}; if (t <= 1.16 || b.a.long < TL[0]) { b.a.feed(lerp(.08, TL[0], L)); b.b.feed(lerp(.08, TL[1], L)); } b.c.feed(lerp(.08, 1, L)); b.d.feed(lerp(.08, 1, L)); if (t > 1.16) return H;
    for (const [k, [x, y, far]] of Object.entries(curl.PULL)) { const s = b[k], left = x < 0, a0 = left ? Math.PI * .985 : Math.PI * .015, a1 = Math.atan2(y, x) + (left ? Math.PI * 2 : 0), a = lerp(a0, a1, D), r = s.len * (k === 'a' ? TL[0] : k === 'b' ? TL[1] : 1) * far * .92, R = lerp(.5, lerp(5.6, r, D), L); H[k] = { i: s.n - 1, x: Math.cos(a) * R, y: Math.sin(a) * R, z: 1.3 - .7 * D }; } return H;
  }
  hands(t) { // 系的过程：两头往两边拉开，再往下一拽，环跟着鼓起来
    const b = this.bow, L = out(seg(t, 0, .55)), D = ease(seg(t, .42, 1.12)); b.a.feed(lerp(.08, TL[0], L)); b.b.feed(lerp(.08, TL[1], L)); const pop = seg(t, .40, 1.05), o = 1 + .10 * Math.sin(pop * Math.PI) * pop, k = lerp(.10, 1, out(pop)) * o; b.l.feed(k); b.r.feed(lerp(.10, 1, out(seg(t, .48, 1.14))) * o);
    if (t > 1.16) return [null, null]; const path = (sx, x, y, r, tw) => { const a0 = sx < 0 ? Math.PI * .985 : Math.PI * .015, a1 = Math.atan2(y, x) + (sx < 0 ? Math.PI * 2 : 0), a = lerp(a0, a1, D), R = lerp(.5, lerp(5.6, r, D), L); return { i: 0, x: Math.cos(a) * R, y: Math.sin(a) * R, z: 1.3 - .7 * D, wx: Math.sin(a) * -.26 * Math.cos(tw * D), wy: Math.cos(a) * .26 * Math.cos(tw * D), wz: .26 * Math.sin(tw * D) }; }; // 往下拽的时候手腕带一点拧
    const S = this.style === 'layer' ? [.895, .885, .9, -1] : this.style === 'roll' ? [.80, .72, 1.5, -1.7] : [.77, .75, 1.6, -1.3]; // 落在平桌上的松一点，才有弧度
    const A = path(-1, -2.2, -5.4, b.a.len * TL[0] * S[0], S[2]), B = path(1, 2.9, -4.5, b.b.len * TL[1] * S[1], S[3]); A.i = (b.a.n - 1) * C; B.i = (b.b.n - 1) * C; return [A, B];
  }
  /* ---- 时间往前走 ---- */
  step(dt, move = [0, 0]) {
    if (Math.abs(move[0]) + Math.abs(move[1]) > .5) this.hot = 1; if (this.busy || this.off || this.grab || this.pull) this.hot = 1; if (this.hot <= 0) return false;
    this.acc = Math.min(this.acc + dt, .05); let n = 0; while (this.acc >= DT) { this.acc -= DT; this.tick(move); n++; } if (n) this.rev++; return true;
  }
  tick(move = [0, 0]) {
    let heat = 0; if (this.off > 0) { this.off += DT; heat = 1; if (this.sig < 0 || this.off > .13) for (const k of 'LRK') this.goal(k, 0, .42); this.slide = Math.min(this.slide, 1 - ease(seg(this.off, .40, .92))); if (this.off > .92) { this.off = 0; this.slide = 0; this.sig = this.tau = -1; this.bow = null; this.done = false; this.on('gone'); return; } }
    else if (this.tau >= 0 && !this.done) { const t = this.tau += DT; heat = 1; if (this.byHand) this.lead(t); else { this.cue(t); if (t >= (this.style === 'bare' ? .1 : TIE)) this.tie(); if (t >= LONG) this.done = true; } }
    const g = this.g; if (this.style !== 'bare') {
      g.B.b = g.B.x = .12 + .88 * (g.L.s[1] + g.R.s[1]) / 2; g.S.b = g.S.x = .1 + .9 * g.K.s[1];
      for (const k in g) { const o = g[k]; if (k !== 'B' && k !== 'S') { if (o.t < 1) { o.t = Math.min(1, o.t + DT / o.d); o.x = lerp(o.a, o.b, ease(o.t)); heat = 1; } if (this.pull?.k === k) o.x = this.pull.u; } const push = (k === 'L' ? -1 : k === 'R' ? 1 : 0) * move[0] * .010 + (k === 'K' ? move[1] * .008 : 0); for (let i = 0; i < 3; i++) { let [w, z] = SPRING[i]; if (this.pull?.k === k) { w *= 1.9; z = .7; } o.v[i] += (w * w * (o.x - o.s[i]) - 2 * z * w * o.v[i] + push * w * w * .1 * (1 + i)) * DT; o.s[i] += o.v[i] * DT; heat = Math.max(heat, Math.abs(o.v[i]) * 6, Math.abs(o.x - o.s[i]) * 20); } }
      this.near = [g.L.v[1], g.R.v[1]];
    }
    if (this.sig >= 0 && !FIELD[this.style]) { this.sig += DT; if (this.sig < 1) heat = 1; } // 没有显卡可用：丝带是一张图，不用算
    else if (this.sig >= 0 && this.bow?.c) {
      const b = this.bow, F = FIELD[this.style]; this.sig += DT; const H = this.sig < 1.3 ? this.pulls(this.sig) : {}, soft = ease(seg(this.sig, .95, 1.9));
      for (const k of LOOSE.cord) { const s = b[k], tug = this.grab?.s === s; s.step(DT, F, { move, grab: tug ? this.grab : H[k] || null, g: this.sig < 1.2 ? 26 : 42, drag: this.sig < 1.2 ? 3.2 : 2.2 + this.still * 5, hold: tug ? 0 : s.rest * soft }); if (this.rest > 0) s.calm(1 - this.rest * this.rest); heat = Math.max(heat, s.heat / DT * .35); }
      if (this.sig < 2.6) heat = 1; this.still = this.grab || Math.abs(move[0]) + Math.abs(move[1]) > .5 ? 0 : Math.min(1, this.still + DT * .5); this.rest = this.still >= 1 && this.sig > 3.1 ? Math.min(1, (this.rest || 0) + DT * .9) : 0; // 没人碰了：绳子里的摩擦让它慢慢定住，不会一直抖
    } else if (this.sig >= 0) { const b = this.bow, F = FIELD[this.style]; this.sig += DT; const H = this.sig < 1.3 ? this.hands(this.sig) : [null, null]; let k = 0; for (const id of ['a', 'b', 'l', 'r']) { const s = b[id], hand = id === 'a' ? H[0] : id === 'b' ? H[1] : null; s.step(DT, F, { move, grab: this.grab?.s === s ? this.grab : hand, g: this.sig < 1.2 ? 26 : 42, drag: this.sig < 1.2 ? 3.2 : 2.2 + this.still * 5, hold: s.loop && this.sig < 1.5 ? .22 * (1 - ease(seg(this.sig, 1.05, 1.5))) : 0 }); heat = Math.max(heat, s.heat / DT * .35); k++; } if (this.sig < 2.6) heat = 1; this.still = this.grab || Math.abs(move[0]) + Math.abs(move[1]) > .5 ? 0 : Math.min(1, this.still + DT * .5); }
    this.hot = heat > .06 ? 1 : this.hot - DT * 2.5; if (this.hot <= 0) this.near = [0, 0];
  }
  /* ---- 手 ----（坐标：离扎口多远，右、上为正，1 = 100 像素） */
  touch(x, y) {
    this.still = 0; if (this.sig > 1.2 && this.bow && ready(this.style)) { let best = null; for (const k of loose(this.bow)) { const s = this.bow[k]; for (let i = 0; i < s.p.length / 3; i++) { if (!s.im[i]) continue; const d = Math.hypot(s.p[i * 3] - x, s.p[i * 3 + 1] - y); if (d < .62 && (!best || d < best.d)) best = { d, s, i, k }; } } if (best) { this.grab = { ...best, x, y }; return 'ribbon'; } }
    if (this.style !== 'bare' && this.slide > .9 && this.sig < 0) { const k = x < 0 ? 'L' : 'R'; if (this.g[k].b < 1 && y > -2.6) { this.pull = { k, x0: x, u: this.g[k].x, u0: this.g[k].x }; return 'fold'; } } return null;
  }
  drag(x, y) { if (this.grab) { const G = this.grab; G.x = x; G.y = y; this.hot = 1; const far = Math.hypot(x, y), s = G.s; if (!this.bow.c && (G.k === 'a' || G.k === 'b')) { const i = G.k === 'a' ? 0 : 1, at = (G.i / C | 0) * s.h * s.long; if (far > at * .985 && this.loops[i] > .62) { this.loops[i] = Math.max(.62, this.loops[i] - .006); this.tail[i] = Math.min(1.1, this.tail[i] + .0045); this.bow[i ? 'r' : 'l'].feed(this.loops[i]); s.feed(this.tail[i]); } } } else if (this.pull) { const P = this.pull; P.u = bentAt(clamp(went(P.u0) + (P.k === 'L' ? x - P.x0 : P.x0 - x) / 3.0)); this.hot = 1; } }
  drop() { const P = this.pull; this.grab = this.pull = null; this.idle = 0; if (!P) return null; const u = this.g[P.k]; u.x = P.u; u.t = 1; u.b = -1; const tap = Math.abs(P.u - P.u0) < .02, go = tap || P.u > .42; this.goal(P.k, go ? 1 : 0, go ? .3 + .55 * (1 - P.u) : .5); this.hot = 1; return go ? P.k : null; }

  /* ---- 存、取一个瞬间 ---- */
  pack() { const o = []; for (const k of 'LRKBS') o.push(...this.g[k].s); o.push(this.slide, this.bow ? 1 : 0); if (this.bow) for (const k of loose(this.bow)) o.push(this.bow[k].long, ...this.bow[k].p); return Float32Array.from(o); }
  unpack(A, i = 0, B = null, f = 0) { const get = () => { const v = B ? lerp(A[i], B[i], f) : A[i]; i++; return v; }; for (const k of 'LRKBS') for (let j = 0; j < 3; j++) this.g[k].s[j] = get(); this.slide = get(); const has = A[i] && (!B || B[i]); i++; if (!has) { this.bow = A[i - 1] ? this.bow : null; if (!A[i - 1]) return; B = null; } this.bow ??= tied(this.style); for (const k of loose(this.bow)) { const s = this.bow[k]; s.long = get(); for (let j = 0; j < s.p.length; j++) s.p[j] = get(); s.q.set(s.p); s.feed(s.long + 1e-3); } }

  /* ---- 画 ---- */
  /** pass 0 花后面，1 花前面。z、ox、oy：1 舞台像素画成几个点、扎口在画布哪里 */
  draw(pass, { w, h, z, ox, oy, paper, ribbon }) {
    const g = engine(); if (!g || !READY[this.style]) return null; const st = this.style === 'bare' ? null : g.style(this.style);
    if (g.own !== this || g.ownRev !== this.rev) { g.own = this; g.ownRev = this.rev; // 变了才重算
      if (st) { this.set = {}; if (corded(this.style)) curl.wrapUp(g, st, this.g, this.set); else for (const s of st.list) {
        const [a, b, c] = this.g[groupOf(s)].s, k = 1 / s.n; if (s.at?.[0] !== a || s.at[1] !== b || s.at[2] !== c) { s.at = [a, b, c]; g.bend(st, s, i => { const t = i * k; return a * (1 - t) * (1 - 2 * t) + b * 4 * t * (1 - t) + c * t * (2 * t - 1); }, clamp(1 - b)); } this.set[s.name] = clamp(1.4 - 5 * Math.max(1 - a, 1 - b, (1 - c) * .6)); // 折到位以后的那几下晃动不算，不然明暗会跟着闪
        } }
      this.R = !this.bow || this.sig < 0 ? [] : this.bow.c ? curl.PILE.filter(k => !(k[0] === 'w' && this.sig < (+k[1] || 0) * .07)).map(k => curl.strand(g, 'cord' + k, this.bow[k])) : ['w', 'a', 'b', 'l', 'r', 'k'].map(k => g.ribbon(k, this.bow[k])); this.o = { shadow: true, white: corded(this.style) }; }
    return g.draw(pass, Object.assign(this.o, { w, h, z, ox, oy: oy + (1 - this.slide) * (corded(this.style) ? 460 : 1250) * z, ry: oy, st, ws: WS, mat: paper, ribCol: ribbon, ribs: this.R, atlas: g.light?.[this.style], cells: CELLS?.[this.style], set: this.set, fine: this.take || this.hot <= 0, fade: 1, tieFade: clamp(this.sig * 9) * (this.off ? 1 - ease(seg(this.off, 0, .2)) : 1) }));
  }
}

/* ---------- 影片用的：先演一遍录下来，之后任何一刻都能取 ---------- */
const TAKES = {}, RESTS = {};
function rest(style) { const R = corded(style) ? curl.REST : REST[style]; if (!R || RESTS[style]) return RESTS[style]; const b = atob(R), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const q = new Int16Array(u.buffer); return (RESTS[style] = Float32Array.from(q, v => v / 2500)); }
export const packRest = w => { const a = Int16Array.from(w.pack(), v => Math.round(v * 2500)), u = new Uint8Array(a.buffer); let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
export class Take {
  static of(style) { return (TAKES[style] ??= new Take(style)); }
  constructor(style) { this.style = style; this.w = new Wrapping(style).finish(); this.w.take = true; this.end = this.w.pack(); this.f = null; this.last = -1; }
  /** 趁空闲一小段一小段算；now：马上要用了，算快一点 */
  prepare(now = false) { this.now ||= now; const idle = window.requestIdleCallback ? r => requestIdleCallback(r, { timeout: 120 }) : r => setTimeout(r, 24); return (this.job ??= (async () => { await load(this.style); const w = new Wrapping(this.style), f = []; w.start(); let t0 = performance.now(); for (let i = 0; i <= LONG * 120; i++) { if (i % 2 === 0) f.push(w.pack()); w.tick(); if (performance.now() - t0 > (this.now ? 24 : 5)) { await new Promise(this.now ? r => setTimeout(r) : idle); t0 = performance.now(); } } const n = f.length, E = this.end; for (let k = Math.max(0, n - 40); k < n; k++) { const e = ease((k - (n - 40)) / 39), a = f[k]; if (a.length === E.length) for (let i = 0; i < a.length; i++) a[i] = lerp(a[i], E[i], e); } this.f = f; this.last = -1; })()); }
  /** 第 t 秒的样子 */
  at(t) { const w = this.w, n = this.f?.length; t = clamp(t, 0, LONG); if (!n || t >= LONG) t = LONG; if (t === this.last) return w; this.last = t; w.rev++; if (t >= LONG) { w.unpack(this.end, 0); w.sig = 9; return w; } const x = Math.min(n - 1.001, t * 60), i = x | 0; w.unpack(this.f[i], 0, this.f[i + 1], x - i); w.sig = t - (this.style === 'bare' ? .1 : TIE); return w; }
}
export const colour = lin;
