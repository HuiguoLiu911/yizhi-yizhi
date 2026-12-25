// 花茎像一根杆，扎口那头固定，花头有重量。被碰到会让一让、轻轻晃一下就停：花和花互相蹭着，不会像弹簧那样来回弹。
import { FLOWERS } from './flowers.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), DT = 1 / 120;
/** 每秒晃几下、多快停：越长越慢，花头越重越慢；叶子和小花轻，抖得快 */
export const nature = s => { const f = FLOWERS[s.f], heavy = f.role === 'main' ? f.size / 116 : .72; return { w: Math.PI * 2 * 1.75 * Math.sqrt(430 / Math.max(260, s.R)) / Math.sqrt(heavy), z: f.role === 'main' ? .56 : .52, m: heavy }; };
/** 风：慢慢的，每一枝不一样 */
export const breeze = (t, n, R) => (Math.sin(t * .8 + n * 1.7) * .6 + Math.sin(t * 1.33 + n * 2.9) * .4) * .0058 * R;

const NOD = .0046, LEAN = .15, SOFT = .56; // 点头：跟着动多少、最多歪多少（弧度）、多快停
/** 点头：花头重、花茎软，被带着走的时候头总是慢半拍。x、y 是这一小步里速度变了多少，写进 s.nd（往哪边歪、歪多少） */
export function nod(s, x, y, dt) {
  s.nd ??= [0, 0]; s.nw ??= [0, 0]; const w = 15.5 / Math.sqrt(s.k?.m ?? 1), n = Math.max(1, Math.ceil(dt / DT)), h = dt / n; s.nw[0] -= x * NOD; s.nw[1] += y * NOD;
  for (let i = 0; i < n; i++) for (const c of [0, 1]) { s.nw[c] += (-w * w * s.nd[c] - 2 * SOFT * w * s.nw[c]) * h; s.nd[c] += s.nw[c] * h; }
  const m = Math.hypot(...s.nd); if (m > LEAN) { s.nd[0] *= LEAN / m; s.nd[1] *= LEAN / m; }
}
/** 碰一下：力气在 PUSH 秒里慢慢给完。一下子给满的话，停着的花第一帧就猛地一动，影子跟着抽一下，看着像闪 */
const PUSH = .18, kick = (s, x, y, z = 0) => { (s.kicks ??= []).push([x, y, z, 0]); };
/** 实时的：算每个花头现在偏离它该在的地方多少，写进 s.d（右、上为正）。s.hz 是它离自己的位置还有多高 */
export class Flex {
  constructor() { this.acc = 0; }
  /** at(s) 花头该在哪；push 是花束自己被晃动的加速度；hand 是手指或手里那枝花 {x,y,r} */
  step(dt, stems, at, { t = 0, push = [0, 0], hand = null, shove = null } = {}) {
    const L = stems.filter(s => (s.p ?? 1) >= 1 && !s.gone && !s.out), A = L.map(at); for (const s of stems) if (!L.includes(s)) { s.h = s.d = s.nd = s.nw = s.fix = s.kicks = null; s.hz = s.vz = 0; }
    L.forEach((s, i) => { if (!s.h) { const o = s.drop; s.k = nature(s); s.hz = o ? o.z : 0; s.vz = 0; if (o) { s.h = [...o.h]; s.v = o.v.map(v => clamp(v, -700, 700)); s.nd = o.nd; s.nw = o.nw; s.fix = o.pose; s.fall = true; s.drop = null; } else { s.h = [...A[i]]; s.v = [0, 0]; if (s.from) this.land(s, A[i], L, A); } } if (s.k0 !== s.R) { s.k = nature(s); s.k0 = s.R; } });
    this.acc = Math.min(this.acc + dt, .06); let n = 0; const v0 = L.map(s => [...s.v]);
    while (this.acc >= DT) {
      this.acc -= DT; n++;
      for (const s of L) if (s.kicks?.length) { for (const q of s.kicks) { const f = (1 - Math.cos(Math.PI * 2 * (q[3] + DT / 2) / PUSH)) / PUSH * DT; s.v[0] += q[0] * f; s.v[1] += q[1] * f; if (q[2]) s.vz += q[2] * f; q[3] += DT; } s.kicks = s.kicks.filter(q => q[3] < PUSH - DT / 2); }
      for (const s of L) if (s.hz || s.vz) { s.vz += (-92 * s.hz - 17.5 * s.vz) * DT; s.hz += s.vz * DT; if (s.fall && s.hz < 16) { s.fall = false; this.land(s, A[L.indexOf(s)], L, A, .6); } if (Math.abs(s.hz) < .05 && Math.abs(s.vz) < .5) s.hz = s.vz = 0; } // 松手以后稳稳落下去，不弹
      L.forEach((s, i) => { const { w, z } = s.k, [ax, ay] = A[i], R = Math.max(1, Math.hypot(ax, ay)), nx = -ay / R, ny = ax / R, b = -breeze(t, s.s, R); // 沿着花茎的方向硬，横着软
        let fx = ax + nx * b - s.h[0], fy = ay + ny * b - s.h[1]; const al = (fx * ax + fy * ay) / R; fx += ax / R * al * 2.5; fy += ay / R * al * 2.5;
        s.v[0] += (w * w * fx - 2 * z * w * s.v[0] - push[0]) * DT; s.v[1] += (w * w * fy - 2 * z * w * s.v[1] - push[1]) * DT; if (shove) { const q = shove(ax, ay); s.v[0] += q[0] * DT; s.v[1] += q[1] * DT; } });
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { // 靠得比原来还近，就互相顶
        const p = L[i], q = L[j], c = (FLOWERS[p.f].size + FLOWERS[q.f].size) * .82, d0 = Math.min(c, Math.hypot(A[i][0] - A[j][0], A[i][1] - A[j][1])), x = q.h[0] - p.h[0], y = q.h[1] - p.h[1], d = Math.hypot(x, y) || 1; if (d >= d0) continue;
        const f = (d0 - d) * 70 * DT / d, mp = 1 / p.k.m, mq = 1 / q.k.m; p.v[0] -= x * f * mp; p.v[1] -= y * f * mp; q.v[0] += x * f * mq; q.v[1] += y * f * mq;
      }
      if (hand) L.forEach(s => { const x = s.h[0] - hand.x, y = s.h[1] - hand.y, d = Math.hypot(x, y) || 1, r = hand.r + FLOWERS[s.f].size * .62; if (d < r) { const f = (r - d) * 620 * DT / d / s.k.m; s.v[0] += x * f; s.v[1] += y * f; } });
      for (const s of L) { s.h[0] += s.v[0] * DT; s.h[1] += s.v[1] * DT; }
    }
    if (n) L.forEach((s, i) => nod(s, s.v[0] - v0[i][0], s.v[1] - v0[i][1], n * DT));
    L.forEach((s, i) => { const x = s.h[0] - A[i][0], y = s.h[1] - A[i][1], m = Math.hypot(x, y), k = m > 130 ? 130 / m : 1; if (k < 1) { s.h[0] = A[i][0] + x * k; s.h[1] = A[i][1] + y * k; s.v[0] *= .7; s.v[1] *= .7; } s.d = [x * k, y * k]; });
  }
  /** 新的一枝落进来：自己颤一下，把旁边的挤开 */
  land(s, [x, y], L, A, k0 = 1) { const R = Math.hypot(x, y) || 1, f = FLOWERS[s.f], a = (-x / R * 60 + (s.s % 2 ? 1 : -1) * 90) * k0, b = -y / R * 120 * k0; kick(s, a, b); L.forEach((o, i) => { if (o === s || !o.v) return; const X = A[i][0] - x, Y = A[i][1] - y, d = Math.hypot(X, Y) || 1, r = (f.size + FLOWERS[o.f].size) * 1.15; if (d < r) { const k = (1 - d / r) * 100 * k0 / o.k.m; o.vz ??= 0; o.hz ??= 0; kick(o, X / d * k, Y / d * k, -k * .55); } }); }
  poke(s, x, y) { if (s?.v) kick(s, x, y); }
}

/** 影片用的：同一个时刻永远是同一个样子。hits 是撞它一下的时刻 [{t, x, y}] */
export function ringing(t, hits, k) { let x = 0, y = 0; for (const h of hits) { const u = t - h.t; if (u <= 0 || u > 3.5) continue; const e = Math.min(1, u / PUSH), a = Math.exp(-k.z * k.w * u) * Math.sin(k.w * u) / k.w * e * e * (3 - 2 * e); x += h.x * a; y += h.y * a; } return [x, y]; }
/** 影片里的点头：被撞一下，花头慢半拍地跟着歪 */
export function tip(t, hits, k) { const [x, y] = ringing(t, hits, { w: 15.5 / Math.sqrt(k.m), z: SOFT }), m = Math.hypot(x, y) * NOD, q = m > 1e-6 ? NOD * LEAN * Math.tanh(m / LEAN) / m : 0; return [-x * q, y * q]; }
/** 影片里这枝花此刻偏离多少：被撞的余颤，加上一点风 */
export function drift(t, s, [ax, ay], hits, k = nature(s)) { const R = Math.hypot(ax, ay) || 1, b = breeze(t, s.s, R), [x, y] = ringing(t, hits, k); return [x + ay / R * b, y - ax / R * b]; }
