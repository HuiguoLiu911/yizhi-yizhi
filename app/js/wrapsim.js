// 丝带：一条有宽度的软布，用位置约束来算（长度几乎不变、能弯、能扭、会打褶），落在纸和台面上有摩擦。
import { T0 } from './wrapgeo.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, sm = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const RW = .62, C = 4, TOP = .62; // 带宽、横向几个点、结的高度
/** 高度场：纸和花束的上表面，丝带搭在上面 */
export class Field {
  constructor() { this.c = .1; this.x0 = -6; this.y0 = -8.5; this.w = 121; this.h = 121; this.z = new Float32Array(this.w * this.h).fill(T0); }
  clear() { this.z.fill(T0); }
  /** 把一张网格刻进来 */
  add(P, cols, k = 1) { const { c, x0, y0, w, h, z } = this, n = P.length / 3; for (let i = 0; i < n; i++) { if ((i + 1) % cols === 0) continue; for (const t of [0, .5]) { const j = i + 1, a = Math.round((lerp(P[i * 3], P[j * 3], t) * k - x0) / c), b = Math.round((lerp(P[i * 3 + 1], P[j * 3 + 1], t) * k - y0) / c); if (a < 0 || b < 0 || a >= w || b >= h) continue; const q = b * w + a, v = lerp(P[i * 3 + 2], P[j * 3 + 2], t) * k; if (v > z[q]) z[q] = v; } } }
  /** 补洞，再磨平 */
  smooth(n = 2) { const { w, h } = this; let a = this.z, b = new Float32Array(a.length); for (let k = 0; k < n + 1; k++) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = k ? 0 : -9, c = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = a[Y * w + X]; if (k) { m += q; c++; } else m = Math.max(m, q); } b[y * w + x] = k ? m / c : m; } [a, b] = [b, a]; } this.z = a; }
  at(x, y) { const { w, h, z } = this, a = clamp((x - this.x0) / this.c, 0, w - 1.001), b = clamp((y - this.y0) / this.c, 0, h - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, q = j * w + i; return (z[q] * (1 - u) + z[q + 1] * u) * (1 - v) + (z[q + w] * (1 - u) + z[q + w + 1] * u) * v; }
}
/** 一段丝带：n 行，每行 C 个点 */
class Strip {
  constructor({ n, len, line, wide, gather, loop = false, cut = 0, seed = 1 }) {
    this.n = n; this.len = len; this.loop = loop; this.cut = cut; this.gather = gather; this.seed = seed; const m = n * C; this.p = new Float32Array(m * 3); this.q = new Float32Array(m * 3); this.im = new Float32Array(m).fill(1); this.h = len / (n - 1);
    for (let i = 0; i < n; i++) { const t = i / (n - 1), c = line(t), w = wide(t), g = gather(t * len, len); for (let j = 0; j < C; j++) { const e = (j / (C - 1) - .5) * RW * g, k = (i * C + j) * 3; for (let a = 0; a < 3; a++) this.p[k + a] = this.q[k + a] = c[a] + w[a] * e; } }
    this.fix = []; this.shape = this.p.slice(); this.links();
  }
  pin(i) { for (let j = 0; j < C; j++) { const k = i * C + j; this.im[k] = 0; this.fix.push([k, this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]]); } }
  links() {
    const { n, len } = this, L = [], id = (i, j) => i * C + j, w = i => RW * this.gather(i / (n - 1) * len, len) / (C - 1), add = (a, b, along, across, k, min) => L.push([a, b, along, across, k, min]); // k 柔度，min 只防压不防拉
    for (let i = 0; i < n; i++) for (let j = 0; j < C; j++) {
      const wi = w(i); if (i + 1 < n) add(id(i, j), id(i + 1, j), this.h, 0, 0); if (j + 1 < C) add(id(i, j), id(i, j + 1), 0, wi, 2e-6);
      if (i + 1 < n && j + 1 < C) { const d = (wi + w(i + 1)) / 2; add(id(i, j), id(i + 1, j + 1), this.h, d, 8e-6); add(id(i, j + 1), id(i + 1, j), this.h, d, 8e-6); }
      if (i + 2 < n) add(id(i, j), id(i + 2, j), this.h * 2, 0, this.loop ? 2.6e-4 : 2.2e-4, 1); if (i + 4 < n) add(id(i, j), id(i + 4, j), this.h * (this.loop ? 3.86 : 3.93), 0, 1.2e-3, 1);
    }
    for (let i = 0; i < n; i++) add(id(i, 0), id(i, C - 1), 0, w(i) * (C - 1), 3e-4, 1);
    if (!this.loop) for (const l of L) if (!l[5] && l[2]) { const P = this.shape, a = l[0] * 3, b = l[1] * 3, d = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), n = Math.hypot(l[2], l[3]), k = clamp(d / n, .80, 1.22) * n; l[2] = Math.sqrt(Math.max(k * k - l[3] * l[3], (l[2] * .7) ** 2)); } // 真丝斜着能让一点：弯过去的时候，里外两条边长短可以不一样，不会皱成锯齿
    this.La = Int32Array.from(L, l => l[0]); this.Lb = Int32Array.from(L, l => l[1]); this.Lu = Float32Array.from(L, l => l[2]); this.Lv = Float32Array.from(L, l => l[3]); this.Ld = Float32Array.from(L, l => Math.hypot(l[2], l[3])); this.Lk = Float32Array.from(L, l => l[4]); this.Lm = Uint8Array.from(L, l => l[5] ? 1 : 0); this.long = 1;
  }
  /** 放长或收短：k 是现在有多长 */
  feed(k) { if (Math.abs(k - this.long) < 1e-4) return; this.long = k; const { Lu, Lv, Ld } = this; for (let i = 0; i < Ld.length; i++) Ld[i] = Math.sqrt(Lu[i] * Lu[i] * k * k + Lv[i] * Lv[i]); }
  /** 没人碰了：布里的摩擦让它慢慢定住，k 是这一步还剩几成 */
  calm(k) { const { p, q } = this; for (let i = 0; i < p.length; i++) p[i] = q[i] + (p[i] - q[i]) * k; }
  /** 动得多不多 */
  get heat() { const { p, q } = this; let m = 0; for (let i = 0; i < p.length; i += 3) m = Math.max(m, Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])); return m; }
  step(dt, field, { g = 42, drag = 2.2, mu = 1.1, move = [0, 0], grab = null, thick = .035, hold = 0 }) {
    const { p, q, im, La, Lb, Ld, Lk, Lm } = this, m = p.length / 3, d2 = dt * dt, k = Math.exp(-drag * dt);
    for (let i = 0; i < m; i++) { if (!im[i]) continue; const a = i * 3; for (let c = 0; c < 3; c++) { const v = (p[a + c] - q[a + c]) * k; q[a + c] = p[a + c]; p[a + c] += clamp(v, -.12, .12) + (c === 2 ? -g * d2 : -move[c] * d2); } }
    if (grab) { const r = (grab.i / C | 0) * C; for (let j = 0; j < C; j++) { const i = (r + j) * 3, e = j - (C - 1) / 2; p[i] += (grab.x + (grab.wx || 0) * e - p[i]) * .5; p[i + 1] += (grab.y + (grab.wy || 0) * e - p[i + 1]) * .5; p[i + 2] += ((grab.z ?? field.at(p[i], p[i + 1]) + .5) + (grab.wz || 0) * e - p[i + 2]) * .4; } }
    if (hold > 0) { const S = this.shape, k = this.long, cx = (S[0] + S[(C - 1) * 3]) / 2, cy = (S[1] + S[(C - 1) * 3 + 1]) / 2; for (let i = 0; i < m; i++) if (im[i]) { const a = i * 3; p[a] += (cx + (S[a] - cx) * k - p[a]) * hold; p[a + 1] += (cy + (S[a + 1] - cy) * k - p[a + 1]) * hold; if (this.loop) p[a + 2] += (TOP + (S[a + 2] - TOP) * k - p[a + 2]) * hold; } }
    for (let it = 0; it < 6; it++) {
      for (let l = 0, N = La.length; l < N; l++) { const z = (it & 1) ? N - 1 - l : l, i = La[z], j = Lb[z], wi = im[i], wj = im[j], W = wi + wj; if (!W) continue; const a = i * 3, b = j * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], w = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + w * w) || 1e-6, r = Ld[z]; if (Lm[z] && d >= r) continue; const s = (d - r) / (W + Lk[z] / d2) / d; p[a] += x * s * wi; p[a + 1] += y * s * wi; p[a + 2] += w * s * wi; p[b] -= x * s * wj; p[b + 1] -= y * s * wj; p[b + 2] -= w * s * wj; }
      if (this.loop) this.apart();
      for (let i = 0; i < m; i++) { if (!im[i]) continue; const a = i * 3, f = field.at(p[a], p[a + 1]) + thick; if (p[a + 2] < f) { p[a + 2] = f; const vx = p[a] - q[a], vy = p[a + 1] - q[a + 1], v = Math.hypot(vx, vy), hold = mu * g * d2 * 3 + 2e-5, s = v < hold ? 1 : hold / v * .8; p[a] -= vx * s / 3; p[a + 1] -= vy * s / 3; } }
    }
  }
  /** 环的上下两层不穿过去，中间留着空 */
  apart() { const { n, p, im } = this; for (let i = 1; i < n / 2 - 1; i++) { const t = i / (n / 2), gap = this.long * (.05 + .50 * Math.sin(Math.PI * clamp(t * 1.02)) ** .8 * .8); for (let j = 0; j < C; j++) { const a = (i * C + j) * 3, b = ((n - 1 - i) * C + j) * 3, d = p[b + 2] - p[a + 2]; if (d < gap) { const s = (gap - d) * .25; if (im[a / 3]) p[a + 2] -= s; if (im[b / 3]) p[b + 2] += s; } } } }
}
const rot = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
export const curve = pts => t => { const m = pts.length - 1, x = clamp(t) * m, i = Math.min(m - 1, x | 0), f = x - i, P = k => pts[clamp(k, 0, m)]; return [0, 1, 2].map(c => { const a = P(i - 1)[c], b = P(i)[c], d = P(i + 1)[c], e = P(i + 2)[c]; return .5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f); }); };
export const even = (fn, n = 400) => { const P = Array.from({ length: n + 1 }, (_, i) => fn(i / n)), L = [0]; for (let i = 1; i <= n; i++) L.push(L[i - 1] + Math.hypot(...P[i].map((v, c) => v - P[i - 1][c]))); return { len: L[n], at: t => { const x = t * L[n]; let a = 0, b = n; while (b - a > 1) { const m = a + b >> 1; L[m] <= x ? a = m : b = m; } const f = (x - L[a]) / (L[b] - L[a] || 1); return P[a].map((v, c) => lerp(v, P[b][c], f)); } }; };
/** 不动的一小段：结中间那一圈、扎口那一圈 */
function wound(pts, wd, w, n, seed) { const e = even(curve(pts)), p = new Float32Array(n * C * 3); for (let i = 0; i < n; i++) { const c = e.at(i / (n - 1)); for (let j = 0; j < C; j++) { const x = j / (C - 1) - .5, k = (i * C + j) * 3; p[k] = c[0] + wd[0] * x * w; p[k + 1] = c[1] + wd[1] * x * w; p[k + 2] = c[2] + .10 * w * (1 - 4 * x * x); } } return { n, len: e.len, p, seed, tight: 1, still: 1, step() {} }; }
/** 蝴蝶结：两个环、两条尾巴。环是立着的，看得见里面；尾巴松松地弯下来，半路翻一个面。左右大小、高低都不一样，是手打的 */
export function bow() {
  const mk = (ang, L, roll, open, seed) => { // 环：从结里出去（在下、靠上边），翻过来（在上、靠下边），回到结里
    const e = even(curve([[.10, .02, 0], [.50, open * .42, .04], [L * .50, open * .92, .05], [L * .82, open, .12], [L, open * .42, .30], [L * .93, -open * .22, .50], [L * .62, -open * .44, .58], [.62, -open * .20, .46], [.08, 0, .16]]));
    const s = new Strip({ n: 30, len: e.len, loop: true, seed, line: t => { const [x, y, z] = e.at(t), v = rot([x, y, 0], ang); return [v[0], v[1], TOP - .10 + z]; }, wide: t => { const k = Math.sin(Math.PI * t), a = roll * k * Math.sign(ang > 1.6 ? 1 : 1), v = rot([0, Math.cos(a), 0], ang); return [v[0], v[1], Math.sin(a)]; }, gather: (x, l) => lerp(.24, 1, sm(Math.min(x, l - x), .05, .95)) }); s.pin(0); s.pin(1); s.pin(28); s.pin(29); return s; };
  const tail = (pts, cut, seed, tw) => { const e = even(curve(pts)); const s = new Strip({ n: 42, len: e.len, cut, seed, line: e.at, wide: t => { const a = e.at(Math.max(0, t - .01)), b = e.at(Math.min(1, t + .01)), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ph = tw(t); return [-(b[1] - a[1]) / d * Math.cos(ph), (b[0] - a[0]) / d * Math.cos(ph), Math.sin(ph)]; }, gather: x => lerp(.24, 1, sm(x, .05, .9)) }); s.rest = .075; s.pin(0); s.pin(1); return s; };
  const arc = (a0, a1, f, m = 12) => Array.from({ length: m + 1 }, (_, i) => f(lerp(a0, a1, i / m)));
  return {
    w: wound(arc(-.35, Math.PI + .35, x => [.60 * Math.cos(x), .03 * Math.sin(3 * x), -.02 + .50 * Math.max(-.4, Math.sin(x))]), [0, 1], .30, 26, 5), k: wound(arc(-.6, Math.PI + .6, x => [.02 + .02 * Math.cos(x), .20 * Math.cos(x), TOP - .06 + .36 * Math.sin(x)]), [1, .10], .33, 14, 7),
    l: mk(Math.PI * .965, 2.18, .50, -.50, 3), r: mk(-Math.PI * .080, 1.98, .56, .52, 4),
    a: tail([[-.06, -.10, TOP], [-.26, -.66, TOP + .1], [-.66, -1.42, TOP + .2], [-1.02, -2.26, TOP + .25], [-1.16, -3.10, TOP + .2], [-1.10, -3.94, TOP + .1], [-1.12, -4.74, .3], [-1.42, -5.46, .1]], .22, 1, t => .35 * Math.sin(t * 7)),
    b: tail([[.08, -.10, TOP + .03], [.29, -.62, TOP + .1], [.66, -1.30, TOP + .2], [1.00, -2.02, TOP + .25], [1.27, -2.76, TOP + .2], [1.46, -3.50, .5], [1.62, -4.20, .34], [1.86, -4.84, .16]], -.22, 2, t => .26 * Math.sin(t * 4.2 + 2.4)),
  };
}
