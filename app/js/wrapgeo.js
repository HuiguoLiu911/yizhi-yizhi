// 包装纸的几何。一张纸从扎口放射出去，只会弯、不会被拉伸：截面是单位球面上的一条曲线，弯曲就是这条曲线的曲率。
// 曲率全是 0 就是一张摊平的纸；曲率回到 rest 就是包好的样子。1 单位 = 舞台 100 像素，扎口在原点，y 朝花头，z 朝镜头。
export const N = 160, NV = 30, T0 = -.40;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
export const sm = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function rng(seed) { let s = seed * 7919 + 13; return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** 截面折线 [x, z, 圆角]，折角处按圆角收圆 */
function bent(pts, step = .004) {
  const out = []; let prev = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], q = pts[i + 1], a = prev; if (!q) { out.push([a, p]); break; }
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(q[0] - p[0], q[1] - p[1]), r = Math.min(p[2] ?? .03, l1 * .48, l2 * .48);
    const s = [p[0] + (a[0] - p[0]) * r / l1, p[1] + (a[1] - p[1]) * r / l1], e = [p[0] + (q[0] - p[0]) * r / l2, p[1] + (q[1] - p[1]) * r / l2]; out.push([a, s]); out.push([s, p, e]); prev = e;
  }
  const C = [pts[0].slice(0, 2)];
  for (const g of out) { const L = g.length === 2 ? Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]) : Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]) * 2, n = Math.max(1, Math.ceil(L / step)); for (let k = 1; k <= n; k++) { const t = k / n; C.push(g.length === 2 ? [lerp(g[0][0], g[1][0], t), lerp(g[0][1], g[1][1], t)] : [0, 1].map(j => (1 - t) ** 2 * g[0][j] + 2 * t * (1 - t) * g[1][j] + t * t * g[2][j])); } }
  return C;
}
/** 刀褶：走到 x+w 再折回 x，再往前。dir=1 往右压，-1 往左压 */
const knife = (x, z, w, dir = 1, h = .05) => dir > 0 ? [[x + w, z + h, .006], [x, z + h * .12, .006]] : [[x, z + h, .006], [x - w, z + h * .12, .006]];
/** 绕着花束的椭圆弧，角度从正下方（花束背后）量起，往左为负 */
function hug(a0, a1, wx, wz, zc, rip = 0, seed = 1, n = 260) { const q = rng(seed), f = [3.1, 5.3, 7.9].map(k => [k, q() * 6, .4 + q() * .6]), C = []; for (let i = 0; i <= n; i++) { const th = lerp(a0, a1, i / n), k = 1 + rip * f.reduce((s, [w, p, a]) => s + a * Math.sin(th * w + p), 0); C.push([wx * Math.sin(th) * k, zc - wz * Math.cos(th) * k]); } return C; }

/** 在平纸上，从扎口往外量到纸边的距离：poly 是 [(占整张的比例, 半径)]，角和角之间是直边 */
/** 方向：f 是在画面里偏离竖直几度（右为正），p 是朝镜头抬起几度 */
const RAD = Math.PI / 180, dir = ([f, p]) => [Math.sin(f * RAD) * Math.cos(p * RAD), Math.cos(f * RAD) * Math.cos(p * RAD), Math.sin(p * RAD)];
/** 一笔带过去的截面：三次 B 样条，曲率处处连续，厚纸弯过去才没有棱。C.at[i] 是走到了第几个点 */
function stroke(pts, n = 1600) {
  const Q = pts.map(dir), P = [Q[0], Q[0], ...Q, Q.at(-1), Q.at(-1)], m = P.length - 3, C = []; C.at_ = [];
  for (let i = 0; i <= n; i++) { const x = i / n * m, k = Math.min(m - 1, x | 0), t = x - k, w = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3]; C.push(unit([0, 1, 2].map(j => w.reduce((s, v, q) => s + v * P[k + q][j], 0)))); C.at_.push(clamp(x - 1, 0, pts.length - 1)); }
  return C;
}
/** 过这些点的一条顺滑曲线，不会冲过头 */
function through(X, Y) { const n = X.length, d = [], m = new Array(n).fill(0); for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i] || 1e-9)); for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]); m[0] = n > 2 ? 1.5 * d[0] - .5 * m[1] : d[0]; m[n - 1] = n > 2 ? 1.5 * d[n - 2] - .5 * m[n - 2] : d[0]; return x => { let i = 0; while (i < n - 2 && x > X[i + 1]) i++; const h = X[i + 1] - X[i] || 1e-9, t = clamp((x - X[i]) / h); return Y[i] * (1 + 2 * t) * (1 - t) ** 2 + m[i] * h * t * (1 - t) ** 2 + Y[i + 1] * t * t * (3 - 2 * t) + m[i + 1] * h * t * t * (t - 1); }; }
/** 纸边：rim 是 [走到第几个点, 离扎口多远, 1 就是纸角]。两个纸角之间不给点，就是一刀裁出来的直边 */
function edge(rim, sAt) {
  const K = rim.map(([k, r, c]) => ({ s: sAt(k), r, c })), parts = []; let i = 0; while (i < K.length - 1) { let j = i + 1; while (j < K.length - 1 && !K[j].c) j++; const g = K.slice(i, j + 1); if (g.length === 2 && g[1].s - g[0].s < 2.6) { const [A, B] = g, w = B.s - A.s; parts.push([B.s, x => { const u = clamp(x - A.s, 0, w); return A.r * B.r * Math.sin(w) / (A.r * Math.sin(u) + B.r * Math.sin(w - u)); }]); } else parts.push([g.at(-1).s, through(g.map(q => q.s), g.map(q => q.r))]); i = j; }
  return { at: x => (parts.find(p => x <= p[0]) || parts.at(-1))[1](x), corners: K.filter(q => q.c).map(q => q.s) };
}

/** 在平纸上，从扎口往外量到纸边的距离：poly 是 [(占整张的比例, 半径)]，角和角之间是直边 */
function rims(poly, s, S) {
  const C = poly.map(([t, r]) => [t * S, r]), R = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) { let k = 0; while (k < C.length - 2 && s[i] > C[k + 1][0]) k++; const [a, ra] = C[k], [b, rb] = C[k + 1], x = clamp((s[i] - a) / (b - a)) * (b - a), g = b - a; R[i] = ra * rb * Math.sin(g) / (ra * Math.sin(x) + rb * Math.sin(g - x)); }
  return R;
}
/** 一张纸 */
function sheet(o) {
  const n = o.n || N, D3 = o.dirs || o.curve.map(([x, z]) => unit([x, 1, z])), L = [0]; for (let i = 1; i < D3.length; i++) L.push(L[i - 1] + Math.acos(clamp(dot(D3[i - 1], D3[i]), -1, 1))); const S = L.at(-1);
  // 等距取点，纸的四个角正好落在点上
  const sAt = o.dirs && (k => { const A = o.dirs.at_; let a = 0, b = A.length - 1; while (b - a > 1) { const c = a + b >> 1; A[c] <= k ? a = c : b = c; } return lerp(L[a], L[b], (k - A[a]) / (A[b] - A[a] || 1)); }), E = o.rim && edge(o.rim, sAt), s = E ? spread(E.corners, S, n, L, D3) : Float32Array.from({ length: n + 1 }, (_, i) => S * i / n), D = []; let k = 0;
  for (const x of s) { while (k < L.length - 2 && L[k + 1] < x) k++; const t = clamp((x - L[k]) / (L[k + 1] - L[k] || 1)); D.push(unit([0, 1, 2].map(j => lerp(D3[k][j], D3[k + 1][j], t)))); }
  const h = new Float32Array(n + 1), kap = new Float32Array(n + 1); for (let i = 0; i < n; i++) h[i] = Math.acos(clamp(dot(D[i], D[i + 1]), -1, 1));
  const tan = (a, b) => { const d = dot(a, b); return unit([b[0] - a[0] * d, b[1] - a[1] * d, b[2] - a[2] * d]); };
  for (let i = 1; i < n; i++) { const b = tan(D[i], D[i + 1]), q = tan(D[i], D[i - 1]), a = [-q[0], -q[1], -q[2]]; kap[i] = Math.atan2(dot(cross(a, b), D[i]), dot(a, b)); }
  if (o.lip) { const X = o.lip.map(q => sAt(q[0])), f = through(X, o.lip.map(q => q[1])); o.lipAt = x => f(clamp(x, X[0], X.at(-1))); } if (o.pinAt !== undefined) { const p = sAt(o.pinAt); let i = 0; while (i < n && s[i] < p) i++; o.pin = i / n; } if (o.turnAt !== undefined) { const p = sAt(o.turnAt); let i = 0; while (i < n && s[i] < p) i++; o.turn = i / n; }
  const m = o.pin === undefined ? n >> 1 : Math.round(o.pin * n); // 从哪一点往两边摊开
  return { ...o, n, s, S, R: E ? s.map(x => E.at(x)) : rims(o.poly, s, S), D0: D, h, kap, m, T: tan(D[Math.min(m, n - 1)], D[Math.min(m, n - 1) + 1]), a: o.a ?? .62, sgn: o.sgn ?? 1, z0: o.z0 ?? 0, dent: dents(o, S) };
}
/** 纸角要正好落在一列点上，弯得急的地方点密一些 */
function spread(corners, S, n, L, D3) {
  const m = L.length, W = new Float32Array(m), tilt = (a, b, c) => Math.acos(clamp(dot(unit(cross(a, b)), unit(cross(b, c))), -1, 1)); for (let i = 1; i < m; i++) { const j = clamp(i, 6, m - 7), e = L[j + 6] - L[j - 6] || 1e-6, k = tilt(D3[j - 6], D3[j], D3[j + 6]) / e * 2; W[i] = W[i - 1] + (L[i] - L[i - 1]) * (1 + .35 * Math.min(12, k)); }
  const at = (x, A, B) => { let a = 0, b = m - 1; while (b - a > 1) { const c = a + b >> 1; A[c] <= x ? a = c : b = c; } return lerp(B[a], B[b], (x - A[a]) / (A[b] - A[a] || 1)); };
  const base = 160, k = n / base, knots = [[0, 0]]; for (const s of corners) if (s > .02 && s < S - .02) knots.push([Math.round(at(s, L, W) / W[m - 1] * base) * k, s]);
  knots.sort((a, b) => a[0] - b[0]); knots.push([n, S]); const out = new Float32Array(n + 1); let q = 0;
  for (let i = 0; i <= n; i++) { while (q < knots.length - 2 && i > knots[q + 1][0]) q++; const [ia, sa] = knots[q], [ib, sb] = knots[q + 1], wa = at(sa, L, W), wb = at(sb, L, W); out[i] = i === ia ? sa : i === ib ? sb : at(lerp(wa, wb, (i - ia) / (ib - ia)), W, L); }
  return out;
}
/** 从曲率还原截面。q(i) 是这一点现在弯了几成；flat 是摊平时贴着台面的方向；more(i) 是另外再弯多少 */
export function unroll(sh, q, out, lay = 0, more = null) {
  const { n, kap, h, m } = sh, K = more ? i => kap[i] * q(i) + more(i) : i => kap[i] * q(i); let d = sh.D0[Math.min(m, n - 1)], t = sh.T;
  if (lay > 0) { const f = unit([d[0], d[1], lerp(d[2], -.055, lay)]); let u = [t[0], t[1], t[2] * (1 - lay)]; const w = dot(u, f); u = unit([u[0] - f[0] * w, u[1] - f[1] * w, u[2] - f[2] * w]); d = f; t = u; }
  const { D, N: Q } = out; let ax, ay, az, bx, by, bz; // 每一帧要还原十几张纸，用一个个数算，不现造数组
  const start = () => { [ax, ay, az] = d; [bx, by, bz] = t; };
  const put = (i, x, y, z) => { const k = i * 3; D[k] = ax; D[k + 1] = ay; D[k + 2] = az; Q[k] = ay * z - az * y; Q[k + 1] = az * x - ax * z; Q[k + 2] = ax * y - ay * x; };
  const go = r => { const c = Math.cos(r), s = Math.sin(r), x = ax, y = ay, z = az; ax = x * c + bx * s; ay = y * c + by * s; az = z * c + bz * s; bx = bx * c - x * s; by = by * c - y * s; bz = bz * c - z * s; };
  const turn = (r, i = -1) => { const c = Math.cos(r), s = Math.sin(r), x = bx * c + (ay * bz - az * by) * s, y = by * c + (az * bx - ax * bz) * s, z = bz * c + (ax * by - ay * bx) * s; if (i >= 0) put(i, x, y, z); else { bx = x; by = y; bz = z; } };
  start(); put(m, bx, by, bz); for (let i = m; i < n; i++) { go(h[i]); if (i + 1 < n) { const g = K(i + 1); turn(g * .5, i + 1); turn(g); } else put(i + 1, bx, by, bz); }
  start(); for (let i = m; i > 0; i--) { turn(-K(i)); go(-h[i - 1]); put(i - 1, bx, by, bz); }
  return out;
}
/** 同一张纸换一个姿势，每一点要弯多少。pts 是另一条截面，按同样的长短取点 */
export function posed(sh, pts) {
  const C = stroke(pts), L = [0]; for (let i = 1; i < C.length; i++) L.push(L[i - 1] + Math.acos(clamp(dot(C[i - 1], C[i]), -1, 1))); const D = [], K = new Float32Array(sh.n + 1); let k = 0;
  for (const x of sh.s) { while (k < L.length - 2 && L[k + 1] < x) k++; const t = clamp((x - L[k]) / (L[k + 1] - L[k] || 1)); D.push(unit([0, 1, 2].map(j => lerp(C[k][j], C[k + 1][j], t)))); }
  const tan = (a, b) => { const d = dot(a, b); return unit([b[0] - a[0] * d, b[1] - a[1] * d, b[2] - a[2] * d]); }; for (let i = 1; i < sh.n; i++) { const b = tan(D[i], D[i + 1]), q = tan(D[i], D[i - 1]), a = [-q[0], -q[1], -q[2]]; K[i] = Math.atan2(dot(cross(a, b), D[i]), dot(a, b)); } return K;
}
/** 纸面上的起伏：扎口上方勒出来的放射褶、压出来的折痕、纸边的外翻 */
function dents(o, S) {
  const q = rng(o.seed || 1), F = [], C = [], g = o.gather ?? 0;
  for (let i = 0; i < (o.folds ?? 0); i++) F.push({ s: S * (i + .2 + q() * .6) / o.folds, w: .035 + q() * .05, l: 1.1 + q() * 1.9, h: (.35 + q() * .65) * (q() < .5 ? -1 : 1), k: (q() - .5) * .10 });
  for (let i = 0; i < (o.creases ?? 0); i++) { const s = q() * S, r = 1.2 + q() * 4.6; const a = q() * Math.PI; C.push({ x: r * Math.sin(s - S / 2), y: r * Math.cos(s - S / 2), c: Math.cos(a), s: Math.sin(a), l: .5 + q() * 1.6, h: (.012 + q() * .03) * (q() < .5 ? -1 : 1), w: .16 + q() * .35 }); }
  const lx = o.curl ?? 0, wv = [0, 1, 2].map(() => [1.5 + q() * 3.5, q() * 6, .4 + q() * .6]);
  return (s, r, R) => {
    let d = 0; for (const f of F) { const x = (s - f.s) / f.w + f.k * r; if (Math.abs(x) < 3) d += g * f.h * Math.exp(-(((r - .5) / f.l) ** 2)) * (1 - Math.sqrt(x * x + .02)) * Math.exp(-x * x * .35); }
    const X = r * Math.sin(s - S / 2), Y = r * Math.cos(s - S / 2);
    const far = sm(r, .7, 1.6); if (far > .01) for (const c of C) { const v = -(X - c.x) * c.s + (Y - c.y) * c.c; if (Math.abs(v) > c.l * 1.48) continue; const u = (X - c.x) * c.c + (Y - c.y) * c.s, e = Math.exp(-((v / c.l) ** 4)) * far; if (e > .01) d += c.h * (o.crisp ?? 1) * e * Math.exp(-Math.abs(u) / c.w); }
    const v = r / R; if (lx) d += lx * sm(v, .62, 1) ** 2 * (1 + .35 * wv.reduce((t, [w, p, a]) => t + a * Math.sin(s * w + p), 0)); // 纸边往外翻一点
    if (o.lipAt) d -= o.lipAt(s) * sm(v, .45, 1) ** 2;
    if (o.soft) d += o.soft * sm(r, 1, 3) * wv.reduce((t, [w, p, a], i) => t + a * Math.sin(X * w * .55 + Y * (i - 1) * .7 + p), 0);
    if (o.frill) d += o.frill * v ** 5 * (Math.sin(s * 23 + wv[0][1]) + .6 * Math.sin(s * 41 + wv[1][1]) + .5 * Math.sin(s * 9 + wv[2][1]));
    return d;
  };
}

/* ---------- 两种包法。face：1 正面色朝外，2 反面色朝外，0 雪梨纸 ---------- */
const flapL = (n, k = 1, dz = 0) => hug(-.10, -3.74, .74 * k, .26 * k, .20 + dz, .012, 7), flapR = (n, k = 1, dz = 0) => hug(.10, 3.62, .77 * k, .30 * k, .225 + dz, .012, 9);
/** 一种包法有哪几张纸：[名字, 去算这一张]。分开算，备料的时候好歇口气 */
export function parts(style, n = N) {
  const S = [], add = o => S.push([o.name, () => sheet({ n, flip: o.flap === 'R' ? 1 : -1, ...o })]);
  if (style === 'layer') {
    // 后面三张：角错开，像扇子一样打开
    add({ name: 'b0', kind: 'back', face: 2, curve: bent([[-.70, -.02], [-.36, -.13], ...knife(-.20, -.14, .07, 1), [.10, -.15, .1], ...knife(.34, -.14, .07, -1), [.52, -.12], [.74, -.02]]), poly: [[0, 5.9], [.22, 7.15], [.50, 7.55], [.80, 7.05], [1, 5.6]], z0: -.26, seed: 3, creases: 9, curl: .05, soft: .02 });
    add({ name: 'b1', kind: 'back', face: 1, curve: bent([[-1.16, .16], [-.92, .02, .16], [-.66, -.06], ...knife(-.52, -.07, .075, 1), [-.30, -.09], ...knife(-.12, -.10, .07, 1), [.08, -.11], [.30, -.09]]), poly: [[0, 4.5], [.20, 6.25], [.56, 6.75], [.86, 6.45], [1, 5.2]], z0: -.16, seed: 1, creases: 10, curl: .10, soft: .025 });
    add({ name: 'b2', kind: 'back', face: 1, curve: bent([[-.32, -.07], [-.06, -.10], ...knife(.14, -.09, .07, -1), [.36, -.08], ...knife(.62, -.05, .075, -1), [.94, .03, .16], [1.18, .17]]), poly: [[0, 4.9], [.16, 6.2], [.44, 6.9], [.82, 6.1], [1, 4.4]], z0: -.09, seed: 2, creases: 10, curl: .10, soft: .025 });
    add({ name: 'tb', kind: 'tissue', face: 0, curve: bent([[-.98, .16], [-.80, .05], [-.62, .03, .02], [-.50, -.03, .02], [-.34, .02, .02], [-.20, -.05, .02], [-.02, .0, .02], [.14, -.05, .02], [.28, .01, .02], [.46, -.03, .02], [.62, .04, .02], [.80, .06], [1.0, .17]]), poly: [[0, 3.9], [.10, 5.3], [.27, 5.5], [.40, 6.05], [.55, 5.65], [.70, 6.1], [.88, 5.3], [1, 3.8]], z0: .0, seed: 4, creases: 34, crisp: 2.0, frill: .035, soft: .05 });
    // 前面：左一张、右一张，里面各衬一张雪梨纸
    add({ name: 'tl', kind: 'tissue', face: 0, flap: 'L', curve: flapL(0, .93, -.01), pin: 0, poly: [[0, 4.2], [.14, 5.0], [.34, 5.1], [.50, 4.55], [.68, 3.45], [.82, 2.75], [1, 2.1]], seed: 6, creases: 26, crisp: 1.7, frill: .03, soft: .035 });
    add({ name: 'tr', kind: 'tissue', face: 0, flap: 'R', curve: flapR(0, .93, -.01), pin: 0, poly: [[0, 4.2], [.15, 5.0], [.35, 5.25], [.52, 4.7], [.70, 3.55], [.84, 2.85], [1, 2.2]], seed: 16, creases: 26, crisp: 1.7, frill: .03, soft: .035 });
    add({ name: 'fl', kind: 'flap', face: 1, flap: 'L', curve: flapL(0), pin: 0, poly: [[0, 3.8], [.24, 5.35], [.36, 5.3], [.74, 2.55], [1, 1.9]], seed: 8, creases: 13, folds: 9, gather: .075, curl: .10, soft: .018, hem: .34 });
    add({ name: 'fr', kind: 'flap', face: 1, flap: 'R', curve: flapR(0), pin: 0, poly: [[0, 3.8], [.24, 5.55], [.36, 5.5], [.76, 2.75], [1, 2.0]], seed: 10, creases: 13, folds: 10, gather: .08, curl: .11, soft: .018, hem: .34 });
    // 扎口下面：像裙摆一样散开
    add({ name: 'k0', kind: 'skirt', face: 2, sgn: -1, a: .50, curve: bent([[-1.02, .04], [-.80, -.05], ...knife(-.58, -.06, .09, 1, .05), [-.30, -.07], ...knife(-.04, -.07, .09, -1, .05), [.26, -.07], ...knife(.52, -.06, .09, 1, .05), [.84, -.03], [1.10, .06]]), poly: [[0, 3.3], [.20, 4.35], [.48, 4.65], [.76, 4.45], [1, 3.4]], z0: -.12, seed: 13, creases: 9, curl: .08, soft: .03 });
    add({ name: 'k1', kind: 'flap', face: 1, flap: 'L', pin: 0, sgn: -1, a: .50, curve: bent([[.05, -.09], [-.80, -.08, .05], [-1.0, .06, .06], [-.80, .17, .06], [-.68, .06, .05], [-.56, .16, .05], [-.42, .03, .05], [-.28, .19, .05], [-.10, .06, .05], [.06, .21, .05], [.24, .05, .05], [.40, .18, .05], [.56, .04, .05], [.72, .15, .06], [.96, .10]]), poly: [[0, 3.0], [.33, 3.9], [.52, 3.75], [.84, 4.1], [1, 3.2]], z0: .02, seed: 12, creases: 8, folds: 8, gather: .05, curl: .10, soft: .02, hem: .30 });
  } else if (style === 'curl') { // 一整张压纹纸：右上角往后卷一道 S，再从右边绕到前面
    add({ name: 'b0', kind: 'one', face: 1, dirs: stroke([[-94, 40], [-74, 36], [-54, 25], [-32, 12], [-10, 7], [8, 12], [22, 21], [30, 25], [30, 16], [21, 3], [10, -9], [5, -21], [13, -32], [28, -31], [42, -17], [53, 3], [54, 27], [40, 46], [14, 55], [-16, 52], [-36, 42], [-42, 30]]), rim: [[0, .7, 1], [1.7, 5.9, 1], [3.6, 5.35], [5.4, 5.35], [6.6, 5.6], [7.6, 6.0], [9, 6.35], [10.2, 6.75], [11.2, 7.4], [13, 9.1, 1], [14.6, 6.0], [16, 4.6], [17.4, 3.3], [18.8, 2.5], [21, 1.9, 1]], lip: [[14, 0], [16, .32], [18, .24], [20, 0]], pinAt: 4, turnAt: 14.6, seed: 51, creases: 3, crisp: .4, folds: 9, gather: .05 });
    add({ name: 'k0', kind: 'skirt', face: 1, sgn: -1, a: .50, curve: bent([[-.70, .05], [-.51, -.11, .14], [-.26, -.15, .15], [.02, -.13, .15], [.30, -.15, .15], [.53, -.10, .14], [.72, .05]]), poly: [[0, 2.2], [.28, 2.7], [.58, 3.25], [.80, 2.75], [1, 2.2]], z0: -.10, seed: 53, creases: 3, soft: .012, top: .04 });
    add({ name: 'k1', kind: 'flap', face: 1, flap: 'L', pin: .56, door: 2.9, sgn: -1, a: .50, curve: bent([[.10, -.09], [-.49, -.09, .06], [-.66, .04, .07], [-.50, .19, .07], [-.33, .07, .07], [-.15, .25, .08], [.04, .09, .07], [.21, .25, .08], [.38, .09, .07], [.52, .19, .06], [.67, .06]]), poly: [[0, 2.2], [.34, 2.55], [.62, 2.85], [.84, 2.75], [1, 2.25]], z0: .02, seed: 52, creases: 3, folds: 6, gather: .05, soft: .010, top: .04 });
  } else { // 一整张牛皮纸斜着卷，硬折痕，花茎露在下面
    add({ name: 'b0', kind: 'back', face: 1, curve: bent([[-1.02, .12], [-.78, -.03, .02], [-.30, -.10], [.24, -.10], [.80, -.02, .02], [1.06, .13]]), poly: [[0, 4.6], [.30, 6.2], [.54, 7.5], [.80, 5.9], [1, 4.4]], z0: -.20, seed: 23, creases: 16, crisp: 1.25, soft: .012 });
    const L = bent([[.02, -.06], [-.70, -.04, .04], [-.80, .20, .05], [-.62, .44, .10], [.02, .50, .2], [.44, .47]]), R = bent([[-.02, -.07], [.74, -.05, .04], [.84, .21, .05], [.66, .47, .10], [.0, .545, .2], [-.56, .50]]);
    add({ name: 'fl', kind: 'flap', face: 1, flap: 'L', curve: L, pin: 0, poly: [[0, 4.6], [.30, 5.5], [.42, 5.35], [.66, 3.3], [1, 2.2]], seed: 28, creases: 15, crisp: 1.25, folds: 6, gather: .07, soft: .01 });
    add({ name: 'fr', kind: 'flap', face: 1, flap: 'R', curve: R, pin: 0, poly: [[0, 4.6], [.27, 5.7], [.39, 5.6], [.66, 3.45], [1, 1.85]], seed: 30, creases: 17, crisp: 1.25, folds: 7, gather: .07, curl: .05, soft: .01 });
    add({ name: 'k1', kind: 'flap', face: 1, flap: 'L', pin: 0, sgn: -1, a: .50, curve: bent([[.05, -.08], [-.76, -.06, .04], [-.92, .08, .04], [-.62, .06, .03], [-.40, .15, .02], [-.16, .04, .02], [.05, .17, .02], [.28, .03, .02], [.52, .14, .02], [.84, .06]]), poly: [[0, 1.3], [.34, 1.7], [.64, 1.55], [1, 1.75]], z0: .02, seed: 32, creases: 6, crisp: 1.1, folds: 7, gather: .05 });
  }
  return S;
}
/** 落到台面上就摊平，叠着的先后还在 */
const rest = z => z < T0 + .004 ? T0 + .004 + (z - T0 - .004) * .02 : z;
/** 包好以后的实际位置，给渲染用：rows × cols × 3 */
export function solid(sh, q = () => 1, lay = 0, rows = NV, free = 0, plain = false) {
  const o = unroll(sh, q, { D: new Float32Array((sh.n + 1) * 3), N: new Float32Array((sh.n + 1) * 3) }, lay), P = new Float32Array((rows + 1) * (sh.n + 1) * 3), r0 = sh.a * .72;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= sh.n; i++) { const r = lerp(r0, sh.R[i], (j / rows) ** 1.05), d = plain ? 0 : sh.dent(sh.s[i], r, sh.R[i]) * (sh.flip ?? 1), k = (j * (sh.n + 1) + i) * 3, e = i * 3; P[k] = o.D[e] * r + o.N[e] * d; P[k + 1] = (o.D[e + 1] * r + o.N[e + 1] * d - sh.a) * sh.sgn; const z = o.D[e + 2] * r + o.N[e + 2] * d + sh.z0; P[k + 2] = free ? z : rest(z); }
  return P;
}
