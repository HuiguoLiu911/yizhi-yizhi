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
/** 纸边往外翻的一卷：沿着纸面上的一条直线 p—q，线外面的纸绕着一根粗细渐变的轴卷过去。p、q 是 [占整张的比例, 半径]，rho 是两头卷得多松，out 是往哪一面卷 */
function rollers(o, S) {
  return (o.rolls || []).map(({ p, q, rho, out = 1 }) => { const at = ([t, r]) => [r * Math.sin(t * S), r * Math.cos(t * S)], a = at(p), b = at(q), l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let m = [-u[1], u[0]]; if (m[0] * a[0] + m[1] * a[1] < 0) m = [-m[0], -m[1]]; return { a, u, m, l, rho, out }; });
}
/** 平纸上的一点，从哪里开始离开原来的面：[第几列, 半径, 离那条线多远, 卷的半径（带正负）, 卷的方向在放射线和切线上各占多少] */
export function foot(sh, i, r) {
  const s = sh.s[i], x = r * Math.sin(s), y = r * Math.cos(s); let best = null; for (const R of sh.rolls) { const d = (x - R.a[0]) * R.m[0] + (y - R.a[1]) * R.m[1]; if (d > 0 && (!best || d > best.d)) best = { d, R }; }
  if (!best) return [i, r, 0, 1, 1, 0]; const { d, R } = best, X = x - d * R.m[0], Y = y - d * R.m[1], a = clamp(Math.atan2(X, Y), 0, sh.S), k = clamp(((X - R.a[0]) * R.u[0] + (Y - R.a[1]) * R.u[1]) / R.l, -.3, 1.3);
  return [a / sh.S * sh.n, Math.hypot(X, Y), d, Math.max(.05, lerp(R.rho[0], R.rho[1], k)) * R.out, R.m[0] * Math.sin(a) + R.m[1] * Math.cos(a), R.m[0] * Math.cos(a) - R.m[1] * Math.sin(a)];
}
/** 卷起来的那一截是绷着的，褶子到这里就平了 */
export const calm = d => 1 - .62 * sm(d, 0, .35);
/** 离纸边最近有多远 */
export function rimOf(sh, i, r) { const s = sh.s[i], x = r * Math.sin(s), y = r * Math.cos(s); let e = Math.min(r * Math.sin(Math.min(1.57, s)), r * Math.sin(Math.min(1.57, sh.S - s))); if (!sh.poly) return Math.min(e, sh.R[i] - r); const P = sh.poly.map(([t, q]) => [q * Math.sin(t * sh.S), q * Math.cos(t * sh.S)]); for (let k = 0; k + 1 < P.length; k++) { const [a, b] = [P[k], P[k + 1]], u = b[0] - a[0], v = b[1] - a[1], t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1)); e = Math.min(e, Math.hypot(x - a[0] - u * t, y - a[1] - v * t)); } return e; }
/** 下摆：裁成一道差不多齐平的边，褶子叠着的地方高低错一点 */
function hemline(o, D) { if (!o.hemAt) return null; const [L, tilt, k] = o.hemAt, q = rng(o.seed + 9), p = q() * 6; let R = Float32Array.from(D, d => (L + tilt * d[0] + .05 * Math.sin(d[0] * 9 + p)) * (1 / Math.max(.6, d[1])) ** k); const n = R.length, w = Math.round(n / 18); for (let t = 0; t < 2; t++) R = R.map((_, i) => { let a = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { a += R[j]; c++; } return a / c; }); return R; } // 摊开的时候也是一条顺的边
/** 雪梨纸的边：手一拢就皱，不是一刀直边 */
function ruffled(o, R, s) { if (!o.wavy) return R; const q = rng(o.seed + 40), F = [5, 9, 17, 31, 53].map((f, i) => [f * (.8 + q() * .4), q() * 6, o.wavy / (1 + i * .75)]); return R.map((r, i) => r + F.reduce((a, [f, p, h]) => a + h * (1 - Math.abs(Math.sin(s[i] * f + p)) * 2), 0) * .55); }
/** 一张纸 */
function sheet(o) {
  const n = o.n || N, D3 = o.dirs || o.curve.map(([x, z]) => unit([x, 1, z])), L = [0]; for (let i = 1; i < D3.length; i++) L.push(L[i - 1] + Math.acos(clamp(dot(D3[i - 1], D3[i]), -1, 1))); const S = L.at(-1);
  if (typeof o.poly === 'function') o.poly = o.poly(S);
  // 等距取点，纸的四个角正好落在点上
  const sAt = o.dirs && (k => { const A = o.dirs.at_; let a = 0, b = A.length - 1; while (b - a > 1) { const c = a + b >> 1; A[c] <= k ? a = c : b = c; } return lerp(L[a], L[b], (k - A[a]) / (A[b] - A[a] || 1)); }), E = o.rim && edge(o.rim, sAt), s = E ? spread(E.corners, S, n, L, D3) : Float32Array.from({ length: n + 1 }, (_, i) => S * i / n), D = []; let k = 0;
  for (const x of s) { while (k < L.length - 2 && L[k + 1] < x) k++; const t = clamp((x - L[k]) / (L[k + 1] - L[k] || 1)); D.push(unit([0, 1, 2].map(j => lerp(D3[k][j], D3[k + 1][j], t)))); }
  const h = new Float32Array(n + 1), kap = new Float32Array(n + 1); for (let i = 0; i < n; i++) h[i] = Math.acos(clamp(dot(D[i], D[i + 1]), -1, 1));
  const tan = (a, b) => { const d = dot(a, b); return unit([b[0] - a[0] * d, b[1] - a[1] * d, b[2] - a[2] * d]); };
  for (let i = 1; i < n; i++) { const b = tan(D[i], D[i + 1]), q = tan(D[i], D[i - 1]), a = [-q[0], -q[1], -q[2]]; kap[i] = Math.atan2(dot(cross(a, b), D[i]), dot(a, b)); }
  if (o.lip) { const X = o.lip.map(q => sAt(q[0])), f = through(X, o.lip.map(q => q[1])); o.lipAt = x => f(clamp(x, X[0], X.at(-1))); } if (o.pinAt !== undefined) { const p = sAt(o.pinAt); let i = 0; while (i < n && s[i] < p) i++; o.pin = i / n; } if (o.turnAt !== undefined) { const p = sAt(o.turnAt); let i = 0; while (i < n && s[i] < p) i++; o.turn = i / n; }
  const hem = hemline(o, D); if (hem) o.poly = undefined; const m = o.pin === undefined ? n >> 1 : Math.round(o.pin * n); // 从哪一点往两边摊开
  return { ...o, n, s, S, R: hem ? hem : E ? s.map(x => E.at(x)) : ruffled(o, rims(o.poly, s, S), s), D0: D, h, kap, m, T: tan(D[Math.min(m, n - 1)], D[Math.min(m, n - 1) + 1]), a: o.a ?? .62, sgn: o.sgn ?? 1, z0: o.z0 ?? 0, dent: dents(o, S), rolls: rollers(o, S) };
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
  const put = (i, d, t) => { const nn = cross(d, t), k = i * 3; out.D[k] = d[0]; out.D[k + 1] = d[1]; out.D[k + 2] = d[2]; out.N[k] = nn[0]; out.N[k + 1] = nn[1]; out.N[k + 2] = nn[2]; };
  const go = (d, t, x) => { const c = Math.cos(x), s = Math.sin(x); return [[d[0] * c + t[0] * s, d[1] * c + t[1] * s, d[2] * c + t[2] * s], [t[0] * c - d[0] * s, t[1] * c - d[1] * s, t[2] * c - d[2] * s]]; };
  const turn = (d, t, a) => { const c = Math.cos(a), s = Math.sin(a), b = cross(d, t); return [t[0] * c + b[0] * s, t[1] * c + b[1] * s, t[2] * c + b[2] * s]; };
  let a = d, b = t; put(m, a, b); for (let i = m; i < n; i++) { [a, b] = go(a, b, h[i]); if (i + 1 < n) { const g = K(i + 1); put(i + 1, a, turn(a, b, g * .5)); b = turn(a, b, g); } else put(i + 1, a, b); }
  a = d; b = t; for (let i = m; i > 0; i--) { b = turn(a, b, -K(i)); [a, b] = go(a, b, -h[i - 1]); put(i - 1, a, b); }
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
  for (let i = 0; i < (o.creases ?? 0); i++) { const s = q() * S, r = 1.2 + q() * 4.6; C.push({ x: r * Math.sin(s - S / 2), y: r * Math.cos(s - S / 2), a: q() * Math.PI, l: .5 + q() * 1.6, h: (.012 + q() * .03) * (q() < .5 ? -1 : 1), w: .16 + q() * .35 }); }
  const lx = o.curl ?? 0, wv = [0, 1, 2].map(() => [1.5 + q() * 3.5, q() * 6, .4 + q() * .6]);
  return (s, r, R) => {
    let d = 0; const near = .25 + .75 * sm(r, .5, 1.05); for (const f of F) { const x = (s - f.s) / f.w + f.k * r, e = Math.exp(-(((r - .5) / f.l) ** 2)); if (Math.abs(x) < 3) d += g * f.h * e * near * (1 - Math.sqrt(x * x + .02)) * Math.exp(-x * x * .35); }
    const X = r * Math.sin(s - S / 2), Y = r * Math.cos(s - S / 2);
    for (const c of C) { const u = (X - c.x) * Math.cos(c.a) + (Y - c.y) * Math.sin(c.a), v = -(X - c.x) * Math.sin(c.a) + (Y - c.y) * Math.cos(c.a), e = Math.exp(-((v / c.l) ** 4)) * sm(r, .7, 1.6); if (e > .01) d += c.h * (o.crisp ?? 1) * e * Math.exp(-Math.abs(u) / c.w); }
    const v = r / R; if (lx) d += lx * sm(v, .62, 1) ** 2 * (1 + .35 * wv.reduce((t, [w, p, a]) => t + a * Math.sin(s * w + p), 0)); // 纸边往外翻一点
    if (o.lipAt) d -= o.lipAt(s) * sm(v, .45, 1) ** 2;
    if (o.soft) d += o.soft * sm(r, 1, 3) * wv.reduce((t, [w, p, a], i) => t + a * Math.sin(X * w * .55 + Y * (i - 1) * .7 + p), 0);
    if (o.frill) d += o.frill * v ** 5 * (Math.sin(s * 23 + wv[0][1]) + .6 * Math.sin(s * 41 + wv[1][1]) + .5 * Math.sin(s * 9 + wv[2][1]));
    return d;
  };
}

/** 方纸的一个直角：角在第 t 成的方向、离扎口 r，歪 tilt；两条直边一直裁到纸的两侧 */
const peak = (t, r, tilt = 0) => S => { const a = t * S, side = (g, end) => { const e = a + Math.PI + tilt + g * Math.PI / 4, x = Math.sin(e), y = Math.cos(e), cx = r * Math.sin(a), cy = r * Math.cos(a), ex = Math.sin(end), ey = Math.cos(end), k = (cy * ex - cx * ey) / (x * ey - y * ex); return Math.max(2.4, (cx + x * k) * ex + (cy + y * k) * ey); }; return [[0, side(1, 0)], [t, r], [1, side(-1, S)]]; };
/* ---------- 两种包法。face：1 正面色朝外，2 反面色朝外，0 雪梨纸 ---------- */
// 四张纸一张套一张：在花后面和在花前面各离开多少写死，免得哪张从哪张里穿出来
const flapL = (wx, back, front) => hug(-.10, -3.74, wx, (front - back) / 2, (front + back) / 2, .012, 7), flapR = (wx, back, front) => hug(.10, 3.62, wx, (front - back) / 2, (front + back) / 2, .012, 9);
export function build(style, n = N) {
  const S = {}, add = o => S[o.name] = sheet({ n, flip: o.flap === 'R' ? 1 : -1, ...o });
  if (style === 'layer') {
    // 后面五张：深一张浅一张，方纸斜着放，尖角朝上，一张错开一张；靠外的边往里卷一点
    add({ name: 'b0', kind: 'back', face: 2, curve: bent([[-.74, -.24], [-.40, -.265, .2], [.02, -.275, .3], [.42, -.265, .2], [.72, -.24]]), poly: peak(.47, 7.75, -.04), z0: -.16, rolls: [{ p: [.26, 5.9], q: [.70, 5.9], rho: [2.6, 2.2], out: -1 }], seed: 3, creases: 5, crisp: .6, soft: .05 });
    add({ name: 'b3', kind: 'back', face: 2, curve: bent([[-1.04, -.135], [-.80, -.185, .2], [-.50, -.215, .2], [-.12, -.23, .2], [.36, -.235]]), poly: peak(.36, 7.5, .02), z0: -.14, seed: 21, creases: 5, crisp: .6, soft: .05 });
    add({ name: 'b4', kind: 'back', face: 2, curve: bent([[-.34, -.215], [.10, -.205, .2], [.48, -.18, .2], [.80, -.145, .2], [1.05, -.10]]), poly: peak(.56, 7.72, -.05), z0: -.12, seed: 22, creases: 5, crisp: .6, soft: .05 });
    add({ name: 'b1', kind: 'back', face: 1, curve: bent([[-1.18, -.02], [-.94, -.09, .2], [-.60, -.13, .2], [-.24, -.155, .2], [.26, -.165]]), poly: peak(.34, 7.05, .10), rolls: [{ p: [.0, 4.55], q: [.28, 6.85], rho: [1.3, .8], out: -1 }], z0: -.08, seed: 1, creases: 6, crisp: .6, soft: .05 });
    add({ name: 'b2', kind: 'back', face: 1, curve: bent([[-.22, -.145], [.24, -.135, .2], [.64, -.105, .2], [.95, -.06, .2], [1.20, .0]]), poly: peak(.55, 7.4, -.14), rolls: [{ p: [1, 4.5], q: [.66, 6.9], rho: [1.3, .8], out: -1 }], z0: -.02, seed: 2, creases: 6, crisp: .6, soft: .05 });
    add({ name: 'tb', kind: 'tissue', face: 0, curve: hug(-1.22, 1.22, .705, .2475, .1925, .02, 21), poly: [[0, 3.5], [.10, 5.1], [.24, 5.9], [.38, 6.7], [.52, 6.35], [.66, 6.75], [.86, 5.6], [1, 3.4]], z0: .0, wavy: .14, seed: 4, creases: 34, crisp: 2.0, frill: .09, soft: .07});
    // 前面：左一张、右一张，领口往外翻卷；里面各衬一张雪梨纸，露出一圈皱边
    add({ name: 'tl', kind: 'tissue', face: 0, flap: 'L', curve: flapL(.725, -.015, .38), pin: 0, poly: [[0, 4.4], [.20, 5.2], [.40, 5.45], [.52, 4.5], [.66, 3.45], [.84, 2.3], [1, 1.1]], wavy: .16, seed: 51, creases: 40, crisp: 2.2, frill: .10, soft: .07});
    add({ name: 'tr', kind: 'tissue', face: 0, flap: 'R', curve: flapR(.765, .01, .47), pin: 0, poly: [[0, 4.4], [.20, 5.3], [.40, 5.6], [.54, 4.5], [.68, 3.3], [.82, 1.9], [.92, .9], [1, .3]], wavy: .16, seed: 60, creases: 40, crisp: 2.2, frill: .10, soft: .07});
    add({ name: 'fl', kind: 'flap', face: 1, flap: 'L', curve: flapL(.74, -.11, .53), pin: 0, poly: [[0, 5.2], [.50, 6.15], [1, 1.62]], rolls: [{ p: [.39, 5.0], q: [.97, 1.5], rho: [.56, .14] }], seed: 8, creases: 6, crisp: .7, folds: 9, gather: .055, soft: .03 });
    add({ name: 'fr', kind: 'flap', face: 1, flap: 'R', curve: flapR(.80, -.085, .66), pin: 0, poly: [[0, 5.4], [.51, 6.45], [1, 1.55]], rolls: [{ p: [.40, 5.25], q: [.97, 1.42], rho: [.60, .14] }], seed: 10, creases: 6, crisp: .7, folds: 10, gather: .085, soft: .03 });
    // 扎口下面：收着往下走，几道长折，纸边是裁出来的直边
    add({ name: 'k0', kind: 'skirt', face: 2, sgn: -1, a: .50, curve: bent([[-.43, .06], [-.36, -.08, .03], [-.14, -.13, .04], [.12, -.11, .04], [.34, -.09, .03], [.45, .05]]), poly: [[0, 3.9], [.30, 4.7], [.72, 4.5], [1, 3.9]], z0: -.22, hemAt: [4.75, -.20, .8], seed: 13, creases: 4, crisp: .7, soft: .03 });
    add({ name: 'k1', kind: 'flap', face: 1, flap: 'L', pin: 0, sgn: -1, a: .50, curve: bent([[.05, -.09], [-.31, -.10, .05], [-.41, .04, .04], [-.26, .19, .022], [-.165, .085, .016], [-.04, .235, .022], [.05, .11, .016], [.18, .235, .022], [.27, .10, .016], [.355, .14, .03], [.42, .03]]), poly: [[0, 3.6], [.36, 4.1], [.60, 4.45], [.84, 4.2], [1, 3.7]], z0: .02, curl: .10, hemAt: [4.32, .16, .8], seed: 12, creases: 5, crisp: .8, folds: 9, gather: .08, soft: .025 });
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
export function solid(sh, q = () => 1, lay = 0, rows = NV, free = 0, plain = false, curl = 1) {
  if (sh.rolls.length) return rolled(sh, q, lay, rows, free, plain, curl); const o = unroll(sh, q, { D: new Float32Array((sh.n + 1) * 3), N: new Float32Array((sh.n + 1) * 3) }, lay), P = new Float32Array((rows + 1) * (sh.n + 1) * 3), r0 = sh.a * .72;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= sh.n; i++) { const r = lerp(r0, sh.R[i], (j / rows) ** 1.05), d = plain ? 0 : sh.dent(sh.s[i], r, sh.R[i]) * (sh.flip ?? 1), k = (j * (sh.n + 1) + i) * 3, e = i * 3; P[k] = o.D[e] * r + o.N[e] * d; P[k + 1] = (o.D[e + 1] * r + o.N[e + 1] * d - sh.a) * sh.sgn; const z = o.D[e + 2] * r + o.N[e + 2] * d + sh.z0; P[k + 2] = free ? z : rest(z); }
  return P;
}
/** 有卷边的那几张：和着色器里算的是同一回事 */
function rolled(sh, q, lay, rows, free, plain, curl) {
  const o = unroll(sh, q, { D: new Float32Array((sh.n + 1) * 3), N: new Float32Array((sh.n + 1) * 3) }, lay), P = new Float32Array((rows + 1) * (sh.n + 1) * 3), r0 = sh.a * .72, get = (V, x) => { const i = Math.min(sh.n - 1, x | 0), f = x - i, k = i * 3; return unit([0, 1, 2].map(c => lerp(V[k + c], V[k + 3 + c], f))); };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= sh.n; i++) {
    const r = lerp(r0, sh.R[i], (j / rows) ** 1.05), [x, rf, d, rho, mr, mt] = foot(sh, i, r), h = plain ? 0 : sh.dent(sh.s[i], r, sh.R[i]) * calm(d), A = get(o.D, x), n = get(o.N, x).map(v => v * (sh.flip ?? 1)), T = cross(n, A).map(v => v * (sh.flip ?? 1)), m = A.map((v, c) => v * mr + T[c] * mt), th = d / Math.abs(rho) * curl, sg = Math.sign(rho), a = th > 1e-4 ? d * Math.sin(th) / th : d, b = th > 1e-4 ? sg * d * (1 - Math.cos(th)) / th : 0, c = Math.cos(th), e = -sg * Math.sin(th), k = (j * (sh.n + 1) + i) * 3, X = [0, 1, 2].map(w => A[w] * rf + m[w] * a + n[w] * b + (n[w] * c + m[w] * e) * h);
    P[k] = X[0]; P[k + 1] = (X[1] - sh.a) * sh.sgn; const z = X[2] + sh.z0; P[k + 2] = free ? z : rest(z);
  }
  return P;
}
