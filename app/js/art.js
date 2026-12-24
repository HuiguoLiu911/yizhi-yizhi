// 画面引擎：从正上方看一张花艺师的台面。所有画面都画在 1080 宽的舞台上；挑花、回放、导出视频用的是同一套函数。
import { FLOWERS } from './flowers.js';
import { WRAP } from './geo.js';

export const W = 1080;
export const INK = '#24261f';
export const SOFT = 'rgba(36,38,31,.7)';
export const FONT = { ui: 'Neo,"PingFang SC","Microsoft YaHei UI",sans-serif', hand: '"Long Cang",Neo,"KaiTi",serif' };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOut = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const seg = (t, a, b) => clamp((t - a) / (b - a));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const load = async name => { const i = new Image(); i.src = new URL(`../img/${name}.webp`, import.meta.url).href; await i.decode(); return i; };
/** 大图在后台线程解码，画第一下时不卡 */
const loadFast = async name => { try { return await createImageBitmap(await (await fetch(new URL(`../img/${name}.webp`, import.meta.url))).blob()); } catch { return load(name); } };
const FAR = 9000, SH = '46,38,52'; // 阴影的颜色

/* ---------- 素材 ---------- */
const A = FLOWERS.map(() => ({ small: null, other: null, otherP: null, big: null, bigP: null }));
/** 每种花平放时朝哪边。小图备了两版：朝左朝右受的光不一样，光永远从左上来 */
const PM = i => FLOWERS[i].g[0].cx > FLOWERS[i].g[0].ax;
export const loadSide = (i, m) => (!!m === PM(i) ? null : (A[i].otherP ??= load(FLOWERS[i].id + '-m').then(v => { A[i].other = v; }).catch(() => { A[i].otherP = null; })));
let weave = null, FOLD = {}, cardImg = null;
export async function loadFlowers(list = FLOWERS.map((_, i) => i), onStep = () => {}) {
  let done = 0; const all = [...new Set(list)], tick = () => onStep(++done / (all.length + 1));
  await Promise.all([...all.map(async i => { A[i].small ??= await load(FLOWERS[i].id); tick(); }), (async () => { [weave, FOLD.l, FOLD.p, rope] = await Promise.all(['weave', 'linen-l', 'linen-p', 'wrap/twine'].map(load)); tick(); })()]);
}
/** 单看一枝时用的大图，用到再取；最多留 cap 张，免得手机内存不够 */
const bigs = []; let cap = 11;
export const keepBig = n => (cap = Math.max(11, n));
export function loadBig(i) {
  if (!A[i]) return null; const k = bigs.indexOf(i); if (k >= 0) bigs.splice(k, 1); bigs.push(i);
  while (bigs.length > cap) { const o = bigs.shift(); A[o].big = A[o].bigP = null; for (const key of BIGI.keys()) if (key.startsWith(o + '|')) BIGI.delete(key); }
  return (A[i].bigP ??= loadFast('big/' + FLOWERS[i].id).then(m => { if (bigs.includes(i)) A[i].big = m; }).catch(() => { A[i].bigP = null; }));
}

const INST = new Map(), BIGI = new Map(); // 拼好长度的花，留着反复用
/** 把一枝花拼到想要的长度：花和叶 + 若干段循环的茎 + 斜切口。len 是花头中心到切口的距离，以花头半径为 1 */
function inst(i, len, big, m = PM(i)) {
  big = big && !!A[i].big; let side = !big && !!m !== PM(i); if (side && !A[i].other) { loadSide(i, m); side = false; } len = Math.round(len * 40) / 40; const pool = big ? BIGI : INST;
  const key = `${i}|${len}|${+side}`; let v = pool.get(key);
  if (v) { pool.delete(key); pool.set(key, v); return v; }
  const img = big ? A[i].big : side ? A[i].other : A[i].small; if (!img) return null;
  const g = FLOWERS[i].g[big ? 1 : 0], cap = g.h - g.y1, T = g.y1 - g.y0, body = Math.round(Math.max(g.cy + g.r * .3, g.cy + len * g.r - cap)), cv = mk(g.w, body + cap), c = cv.getContext('2d');
  const put = (sy, h, y) => c.drawImage(img, 0, sy, g.w, h, 0, y, g.w, h);
  if (body <= g.y0) put(0, body, 0);
  else { put(0, g.y0, 0); let y = g.y0; const rem = (body - g.y0) % T; if (rem > 0) { put(g.y1 - rem, rem, y); y += rem; } for (; y < body - .5; y += T) put(g.y0, T, y); }
  put(g.y1, cap, body);
  v = { cv, g }; pool.set(key, v); if (pool.size > (big ? 9 : 64)) pool.delete(pool.keys().next().value); return v;
}
/** 模糊的剪影：用投影来做，各个浏览器都一样。blur 以花头半径为 1 */
function soft(cv, g, blur, k = Math.min(1, 90 / g.r)) {
  const b = blur * g.r * k * 2, pad = Math.ceil(b * 1.6) + 2, w = cv.width, h = cv.height, o = mk(w * k + pad * 2, h * k + pad * 2), c = o.getContext('2d');
  c.shadowColor = `rgb(${SH})`; c.shadowBlur = b; c.shadowOffsetX = FAR; c.drawImage(cv, pad - FAR, pad, w * k, h * k); return { cv: o, k, pad };
}
const tint = (s, rgb) => { const o = mk(s.cv.width, s.cv.height), c = o.getContext('2d'); c.drawImage(s.cv, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = `rgb(${rgb})`; c.fillRect(0, 0, o.width, o.height); return { ...s, cv: o }; };

/* ---------- 台面：一块熨过又摊开的亚麻布。织纹来自扫描的实物，皱褶是布料模拟出来的，颜色跟着挑花的时间走 ---------- */
export const MOODS = {
  morning: { cn: '早上', base: ['#d9dfe0', '#c0cacf'], shade: '186,199,214' },
  day: { cn: '白天', base: ['#e6e1d6', '#d3ccbf'], shade: '196,194,204' },
  dusk: { cn: '傍晚', base: ['#e8cdb6', '#d1a98e'], shade: '207,184,187' },
  night: { cn: '夜里', base: ['#c3bdc8', '#a19aab'], shade: '168,167,190' },
};
export const moodAt = ts => { const h = new Date(ts).getHours(); return h >= 5 && h < 9 ? 'morning' : h >= 9 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'dusk' : 'night'; };
const GR = new Map();
function ground(w, h, moodId) {
  const key = `${w}|${h}|${moodId}`; if (GR.has(key)) return GR.get(key);
  const m = MOODS[moodId], cv = mk(w, h), c = cv.getContext('2d'), g = c.createRadialGradient(w * .22, h * .12, 0, w * .22, h * .12, Math.hypot(w, h));
  g.addColorStop(0, m.base[0]); g.addColorStop(.35, m.base[0]); g.addColorStop(1, m.base[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (weave) { // 两张图都以中灰为“不变”，用强光叠上去：比中灰暗的压暗，亮的提亮
    const f = w > h ? FOLD.l : FOLD.p, k = Math.max(w / f.width, h / f.height), s = Math.max(.42, Math.min(w, h * .62) / 1480), n = Math.round(weave.width * s), tile = mk(n, n), q = tile.getContext('2d'); c.imageSmoothingQuality = q.imageSmoothingQuality = 'high'; q.drawImage(weave, 0, 0, n, n);
    c.globalCompositeOperation = 'hard-light'; c.drawImage(f, (w - f.width * k) / 2, (h - f.height * k) / 2, f.width * k, f.height * k); c.fillStyle = c.createPattern(tile, 'repeat'); c.fillRect(0, 0, w, h);
  }
  if (weave) GR.set(key, cv); if (GR.size > 3) GR.delete(GR.keys().next().value); return cv;
}
export function drawTable(c, moodId) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(ground(c.canvas.width, c.canvas.height, moodId), 0, 0); c.restore(); }

let light = null;
const LEAF = [['euca', .44, -.10, 1.75, .8, .80, 2.75], ['silver', 1.02, -.04, 1.5, 1.3, .62, 3.55], ['euca', -.10, .40, 1.45, .3, .5, 1.95]]; // 哪种叶子、从哪里伸进来、多长、晃动的相位、多深、朝哪边
/** 窗外的光：最后盖在花、纸、字上面，所有东西吃同一份光。叶影是真叶子的剪影 */
export function drawLight(c, H, t, moodId, { x0 = 0, x1 = W, a = 1 } = {}) {
  const m = MOODS[moodId], wS = x1 - x0, k = 420 / Math.max(W, Math.min(wS, 2400)), w = Math.round(wS * k), h = Math.round(H * k); if (!light || light.width !== w || light.height !== h) light = mk(w, h);
  const g = light.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.shadowColor = 'transparent'; g.fillStyle = `rgb(${m.shade})`; g.fillRect(0, 0, w, h);
  const D = Math.hypot(w, h), drift = Math.sin(t * .045) * .012 * D; g.shadowOffsetX = FAR; g.shadowBlur = D * .028; g.shadowColor = '#fff'; g.fillStyle = '#fff'; // 斜着进来的三道窗光
  for (const [p, q] of [[-.62, .20], [.235, .56], [.595, 1.02]]) { const x = p * w * 1.35 + drift - FAR, y = q * w * 1.35 + drift - FAR; g.beginPath(); g.moveTo(x + h * .42, -h * .1); g.lineTo(y + h * .42, -h * .1); g.lineTo(y - h * .32, h * 1.1); g.lineTo(x - h * .32, h * 1.1); g.closePath(); g.fill(); }
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0;
  LEAF.forEach(([id, fx, fy, len, sd, al, rot], n) => {
    const i = FLOWERS.findIndex(f => f.id === id), v = A[i].small && inst(i, 3, false); if (!v) return;
    if (v.goboM !== moodId) { v.gobo = tint(soft(v.cv, v.g, .042, 60 / v.g.r), m.shade); v.goboM = moodId; }
    const s = h * .11 * len / (v.g.r * v.gobo.k); g.save(); g.globalAlpha = al; g.translate(w * fx, h * fy); g.rotate(rot + Math.sin(t * (.32 + n * .11) + sd * 5) * .028 + Math.sin(t * .9 + sd) * .006); g.scale(s, s); g.drawImage(v.gobo.cv, -v.g.ax * v.gobo.k - v.gobo.pad, -v.gobo.cv.height); g.restore();
  });
  c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = a; c.imageSmoothingQuality = 'high'; c.drawImage(light, x0, 0, wS, H); c.restore();
}

/* ---------- 一枝花 ---------- */
const G0 = f => f.g[0];
/** 花头中心到这枝花最高点的距离 */
export const topOf = f => G0(f).cy / G0(f).r * f.size;
/** 花头偏离花茎轴线多少 */
const lean = (f, m, r = f.size) => (G0(f).cx - G0(f).ax) / G0(f).r * r * (m ? -1 : 1);
/** 花头落在离扎口 reach 远、角度 a 的地方时，整枝该转多少，花茎才正好穿过扎口 */
export const turnFor = (f, m, a, reach, r = f.size) => a - Math.asin(clamp(lean(f, m, r) / Math.max(1, reach), -.95, .95));

/** 以花头中心为锚点画一枝。r 花头半径，len 花头中心到切口的长度（像素），rot 花茎偏离竖直的角度 */
export function drawStem(c, i, x, y, rot, { r = FLOWERS[i].size, len = 700, m = false, alpha = 1, big = false, shadow = 0, dim = 0, flip = 1 } = {}) {
  if (alpha <= .003) return; const v = inst(i, len / r, big, m); if (!v) return;
  const { g, cv } = v, s = r / g.r, fx = (m ? -s : s) * flip; c.save(); c.translate(x, y); c.rotate(rot); c.scale(fx, s);
  if (shadow > 0) { // 落在下面那些花上的影子
    const cs = Math.cos(rot), sn = Math.sin(rot), cast = (S, ox, oy, a) => { const dx = (ox * cs + oy * sn) / s * (m ? -1 : 1), dy = (oy * cs - ox * sn) / s; c.save(); c.globalAlpha *= alpha * shadow * a; c.drawImage(S.cv, -g.cx - S.pad / S.k + dx, -g.cy - S.pad / S.k + dy, S.cv.width / S.k, S.cv.height / S.k); c.restore(); };
    c.save(); c.globalCompositeOperation = 'source-atop'; cast((v.sh2 ??= soft(cv, g, .26, Math.min(1, 30 / g.r))), 24, 34, .85); cast((v.sh ??= soft(cv, g, .045)), 8, 13, 1); c.restore(); // 远处一层散的，贴近处一层实的
  }
  c.globalAlpha *= alpha; c.drawImage(cv, -g.cx, -g.cy);
  if (dim > 0) {
    v.dim ??= (() => { const o = mk(cv.width, cv.height), d = o.getContext('2d'); d.drawImage(cv, 0, 0); d.globalCompositeOperation = 'source-atop'; d.fillStyle = `rgba(${SH},.55)`; d.fillRect(0, 0, o.width, o.height); return o; })();
    c.globalAlpha *= dim; c.drawImage(v.dim, -g.cx, -g.cy);
  }
  c.restore();
}
/** 躺在台面上的一枝：贴着纸的地方影子紧，花头离纸远、影子也远。up 是被拿起来的高度（0 到 1） */
export function drawLying(c, i, x, y, rot, { r, len, m = false, alpha = 1, big = true, up = 0, flip = 1 } = {}) {
  if (alpha <= .003) return; const v = inst(i, len / r, big, m); if (!v) return;
  const { g } = v, s = r / g.r, cs = Math.cos(rot), sn = Math.sin(rot), z = r / 300;
  v.s1 ??= soft(v.cv, g, .028, Math.min(1, 130 / g.r)); v.s2 ??= soft(v.cv, g, .13, Math.min(1, 46 / g.r)); v.s3 ??= soft(v.cv, g, .34, Math.min(1, 24 / g.r));
  const lay = (S, a, near, far) => { // 影子在切口端偏得少，在花头端偏得多：一个斜切变换
    const loc = ([p, q]) => [p * cs + q * sn, q * cs - p * sn], n = loc(near.map(v => v * (1 + up * 3))), h = loc(far.map(v => v * (1 + up * 1.6)));
    c.save(); c.globalAlpha *= a * alpha; c.translate(x, y); c.rotate(rot); c.transform(1, 0, (n[0] - h[0]) / len, 1 + (n[1] - h[1]) / len, h[0], h[1]); c.scale((m ? -s : s) * flip, s);
    c.drawImage(S.cv, -g.cx - S.pad / S.k, -g.cy - S.pad / S.k, S.cv.width / S.k, S.cv.height / S.k); c.restore();
  };
  lay(v.s3, .30 * (1 - up * .3), [16, 22], [74 * z + 20, 104 * z + 26]); lay(v.s2, .34 * (1 - up * .5), [7, 11], [40 * z + 6, 58 * z + 8]); lay(v.s1, .42 * (1 - up), [3, 5], [13 * z, 20 * z]);
  drawStem(c, i, x, y, rot, { r, len, m, alpha, big, flip });
}

/** 单看一枝时它躺在哪里、多大。top、bottom 是台面上留给它的上下边 */
export function plate(i, top, bottom, { cx = W / 2, width = 960 } = {}) {
  const f = FLOWERS[i], g = G0(f), tot = bottom - top, m = g.cx > g.ax, rot = -(.085 + ((i * 37) % 7) * .009);
  const r = Math.min(f.role === 'main' ? 322 : 1e4, width / (g.w / g.r) * .94, tot * .80 / ((g.y0 - (g.y0 - g.cy) * .16) / g.r)), k = r / g.r, len = Math.max(tot - g.cy * k, r * 1.5) / Math.cos(rot);
  const lo = (m ? g.cx - g.w : -g.cx) * k, hi = (m ? g.cx : g.w - g.cx) * k, end = -Math.sin(rot) * len;
  return { x: cx - (Math.min(lo, end) + Math.max(hi, end)) / 2, y: top + g.cy * k, rot, r, len, m };
}

/* ---------- 花束 ---------- */
export const REACH = [250, 640];
export const TAIL = 168;
/** 花头相对扎口的位置（右为正、上为正） */
export const headAt = s => [Math.sin(s.a) * s.R, Math.cos(s.a) * s.R];
/** 链接里存的是长度系数 r，画面里用像素 R */
export const toR = r => r * 100;
const WS = 1.2; // 包装纸的大小
/** 前面那两片纸的上沿有多高 */
export const rimAt = q => { const x = Math.abs(q / WS); return lerp(190, 352, clamp(x / 285)) * WS; };
/** 包起来以后花头的位置：往中间收一点，再往上提，让每一朵都露在纸外面。返回 [右, 上] */
export function placed(s, w = 0) {
  const [x, y] = headAt(s); if (w <= 0) return [x, y];
  const x1 = clamp(x * .92, -370, 370), y1 = Math.max(y * .88 + 92, rimAt(x1) + FLOWERS[s.f].size * .52), q = ease(w); return [lerp(x, x1, q), lerp(y, y1, q)];
}
/** 整束花往上、往下各占多少地方，用来取景 */
export function extent(stems, wrapped) { let up = wrapped ? 838 : 420, side = wrapped ? 508 : 200; for (const s of stems) { const [x, y] = placed(s, wrapped ? 1 : 0), f = FLOWERS[s.f]; up = Math.max(up, y + topOf(f) * .96); side = Math.max(side, Math.abs(x) + f.size * (f.role === "main" ? .9 : 1)); } return { up, side, down: wrapped ? 575 : 200 }; }
/** 把整束花放进 top 到 bottom 之间：返回扎口的位置和大小 */
export function fit(stems, wrapped, top, bottom, { max = 1, x = W / 2 } = {}) { const e = extent(stems, wrapped), z = Math.min(max, (bottom - top) / (e.up + e.down), 508 / e.side); return { x, y: top + e.up * z + (bottom - top - (e.up + e.down) * z) / 2, z }; }
export const mixPose = (p, q, t) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), z: lerp(p.z, q.z, t) });
const jit = s => ((s.s * 29 + s.f * 7) % 23 - 11) * 1.1, tailOf = s => TAIL + ((s.s * 53 + s.f * 13) % 46) - 23;
/** 一枝花在花束里的姿势（相对扎口，y 朝下） */
export function poseIn(s, wrap = 0, k = 1) {
  const f = FLOWERS[s.f], [x, y] = placed(s, wrap), dx = x - jit(s), reach = Math.hypot(dx, y);
  return { x, y: -y, rot: turnFor(f, s.m, Math.atan2(dx, y), reach), r: f.size * lerp(1, k, wrap), len: s.R + tailOf(s) };
}
/** 从上面看，花头该往哪边歪：花茎右边的花头往右歪 */
export const mirrorFor = (f, a) => (a > 0) !== (FLOWERS[f].g[0].cx > FLOWERS[f].g[0].ax);
export const depthOf = s => s.R * (1 - .1 * Math.abs(s.a));
/** 飞在半路的一枝：from 是出发时在台面上的姿势 {x,y,rot,r,len,m}，P 是花束的位置 */
function between(s, q, P) {
  const e = easeInOut(s.p), to = { x: P.x + q.x * P.z, y: P.y + q.y * P.z, r: q.r * P.z }, F = s.from, r = lerp(F.r, to.r, e), turn = F.m !== undefined && F.m !== s.m, ratio = Math.round(lerp(F.len / F.r, q.len / q.r, e) * 8) / 8;
  return { x: lerp(F.x, to.x, e), y: lerp(F.y, to.y, e) - Math.sin(e * Math.PI) * 60, rot: lerp(F.rot, q.rot, e), r, len: ratio * r, m: turn && e < .5 ? F.m : s.m, flip: turn ? Math.max(.1, Math.abs(Math.cos(e * Math.PI))) : 1, e };
}
/** stems: [{f,a,R,m,s,p,from}]。p 是放进来的进度（0 到 1） */
function drawStems(c, P, stems, { t = 0, sway = 0, lift = null, wrap = 0, big = false }) {
  const order = stems.map((s, n) => ({ s, n })).sort((x, y) => depthOf(y.s) - depthOf(x.s) || x.n - y.n), [lo, hi] = REACH, air = [], plump = lerp(1.2, 1, clamp((stems.length - 6) / 8));
  if (wrap > 0) { const e = wrap, q = (a, b) => lerp(a, b, e); c.beginPath(); [[-900, -1100], [-900, q(300, -460)], [q(-900, -250), q(300, -235)], [q(-600, -46), q(300, -8)], [q(600, 46), q(300, -8)], [q(900, 250), q(300, -235)], [900, q(300, -460)], [900, -1100]].forEach(p => c.lineTo(...p)); c.closePath(); c.save(); c.clip(); } // 扎口附近的叶子收进纸里
  for (const { s, n } of order) {
    const back = clamp((s.R - lo - 90) / (hi - lo)) * .42, q = poseIn(s, wrap, plump), w = sway * Math.sin(t * .8 + n * 1.7) * .006; q.rot += w; q.x += w * s.R;
    if ((s.p ?? 1) < 1) { // 还在半路：先画在最上面，快到时淡进它该在的那一层
      if (!s.from || s.p <= 0) continue; const b = between(s, q, P), a = ease(seg(s.p, .66, .9)); air.push({ s, b, a: 1 - ease(seg(s.p, .78, 1)) }); if (a <= 0) continue;
      drawStem(c, s.f, (b.x - P.x) / P.z, (b.y - P.y) / P.z, b.rot, { r: b.r / P.z, len: b.len / P.z, m: b.m, flip: b.flip, alpha: a, shadow: .42 * a, dim: back * a, big }); continue;
    }
    const raise = lift && lift.s === s.s ? lift.q : 0, k = 1 + raise * .12;
    drawStem(c, s.f, q.x, q.y, q.rot, { r: q.r * k, len: q.len * k, m: s.m, shadow: .46 + raise * .1, dim: back * (1 - raise), big });
  }
  if (wrap > 0) c.restore(); return air;
}

/* ---------- 包装：每种颜色的纸和丝带都单独渲染过，几层叠起来，花在中间 ---------- */
export const PAPER_SET = {
  milk: { cn: '米白', en: 'Off-white', c: '#e6dfd0', mat: '欧雅纸' }, pink: { cn: '灰粉', en: 'Dusty pink', c: '#d5a9a1', mat: '欧雅纸' }, sage: { cn: '灰绿', en: 'Sage green', c: '#9ba78c', mat: '欧雅纸' },
  blue: { cn: '灰蓝', en: 'Dusty blue', c: '#94a8ba', mat: '欧雅纸' }, kraft: { cn: '本色', en: 'Kraft', c: '#b08a5c', mat: '牛皮纸' },
};
export const RIBBON_SET = { ivory: { cn: '象牙白', en: 'Ivory', c: '#eee4d1' }, rose: { cn: '玫瑰粉', en: 'Rose pink', c: '#cf858d' }, wine: { cn: '酒红', en: 'Wine red', c: '#7a1a2d' }, green: { cn: '墨绿', en: 'Bottle green', c: '#2f5142' } };
const PIECE = {}, WAIT = {};
const loadPieces = (id, parts) => (WAIT[id] ??= Promise.all(parts.map(async p => { const img = await load(`wrap/${id}-${p}`), box = WRAP[p], g = { r: 100 / (box[2] / img.width) }; PIECE[`${id}-${p}`] = { img, box, sh: soft(img, g, .16, Math.min(1, 34 / g.r)) }; })).catch(e => { WAIT[id] = null; throw e; }));
export const loadPaper = id => loadPieces(id, ['back', 'left', 'right', 'skirt']);
export const loadRibbon = id => loadPieces(id, ['tail', 'loop']);
export const loadWraps = (paperId, ribbonId) => Promise.all([loadPaper(paperId), loadRibbon(ribbonId)]);
function piece(c, key, { rot = 0, sx = 1, sy = 1, alpha = 1, scale = WS, sh = 0, at = [0, 0] } = {}) {
  const P = PIECE[key]; if (!P || alpha <= 0) return;
  const [x, y, w, h] = P.box, k = w / P.img.width; c.save(); c.translate(...at); c.rotate(rot); c.scale(scale * sx, scale * sy);
  if (sh > 0) { const { cv, k: q, pad } = P.sh; c.save(); c.globalCompositeOperation = 'source-atop'; c.globalAlpha *= sh * alpha; c.drawImage(cv, x - pad * k / q + 7, y - pad * k / q + 10, cv.width * k / q, cv.height * k / q); c.restore(); }
  c.globalAlpha *= alpha; c.drawImage(P.img, x, y, w, h); c.restore();
}
function wrapBack(c, p, id) { const q = easeOut(p); piece(c, `${id}-back`, { sx: lerp(.55, 1, q), sy: lerp(.45, 1, q), alpha: clamp(p * 5) }); }
function wrapFront(c, p, id) {
  if (p <= 0) return; const l = easeOut(seg(p, 0, .7)), r = easeOut(seg(p, .3, 1));
  piece(c, `${id}-skirt`, { sx: lerp(.35, 1, l), sy: lerp(.25, 1, l), alpha: clamp(p * 5), sh: .3 });
  piece(c, `${id}-left`, { rot: lerp(-1.05, 0, l), sx: lerp(.8, 1, l), alpha: clamp(p * 6), sh: .5 });
  piece(c, `${id}-right`, { rot: lerp(1.05, 0, r), sx: lerp(.8, 1, r), alpha: clamp((p - .3) * 6), sh: .55 });
}
function drawRibbon(c, p, id) {
  if (p <= 0) return; const q = easeOut(seg(p, 0, .55)), d = easeInOut(seg(p, .15, 1)), s = 1.02, at = [2, 4];
  piece(c, `${id}-tail`, { at, scale: s, sx: lerp(.45, 1, d), sy: lerp(.08, 1, d), rot: (1 - d) * -.10, alpha: clamp(p * 5), sh: .5 }); // 从结里舒展开，往下垂
  piece(c, `${id}-loop`, { at, scale: s, sx: lerp(.3, 1, q), sy: lerp(.4, 1, q), alpha: clamp(p * 6), sh: .5 });
}
let rope = null; // 还没包的时候，用麻绳扎着
function twine(g, a = 1) { if (rope) { g.save(); g.globalAlpha *= a; g.drawImage(rope, -62, -44, 124, 104); g.restore(); } }

let layer = null, sil = null, sil2 = null; const M = 220, WL = W + M * 2, UP = 1010, T = UP + 600; // 花束单独一层，比舞台宽一圈，伸出去的叶子不会被切
/** 整束花（含纸和丝带）。P {x,y,z} 是扎口在台面上的位置和大小；q 是屏幕像素和舞台像素的比 */
export function drawBouquet(c, P, stems, { t = 0, sway = 0, wrap = 0, ribbon = 0, paper = 'milk', band = 'wine', alpha = 1, lift = null, q = 1, cast = 1, big = false } = {}) {
  if ((!stems.length && wrap <= 0) || alpha <= 0) return;
  const z = clamp(P.z, .3, 1.15) * q, w = Math.round(WL * z), h = Math.round(T * z), lw0 = Math.ceil(WL * 1.16 * q), lh0 = Math.ceil(T * 1.16 * q); // 按最后显示的大小来画，小的时候省力气
  if (!layer || layer.width < w || layer.height < h) layer = mk(Math.max(lw0, w), Math.max(lh0, h));
  const g = layer.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w + 2, h + 2); g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.setTransform(z, 0, 0, z, z * WL / 2, z * UP);
  if (wrap > 0) wrapBack(g, seg(wrap, 0, .7), paper);
  const air = drawStems(g, P, stems, { t, sway, lift, wrap: ease(seg(wrap, 0, .7)), big });
  if (wrap < .3 && stems.filter(s => (s.p ?? 1) > .9).length > 1) twine(g);
  if (wrap > 0) wrapFront(g, seg(wrap, .3, 1), paper);
  drawRibbon(g, ribbon, band);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; const l = g.createLinearGradient(w * .2, h * .08, w * .85, h * .9); l.addColorStop(0, 'rgba(255,250,236,.10)'); l.addColorStop(.4, 'rgba(255,250,236,0)'); l.addColorStop(1, `rgba(${SH},.20)`); g.fillStyle = l; g.fillRect(0, 0, w, h); g.restore();
  c.save(); c.globalAlpha *= alpha; const X = P.x - WL / 2 * P.z, Y = P.y - UP * P.z, DW = WL * P.z, DH = T * P.z;
  if (cast > 0) { // 台面上的影子：一层紧的、一层散的
    const k = 1 / 5, lw = Math.round(WL * k), lh = Math.round(T * k), pad = 24; if (!sil) { sil = mk(lw + pad * 2, lh + pad * 2); sil2 = mk(lw + pad * 2, lh + pad * 2); }
    const blur = (cv, r) => { const s = cv.getContext('2d'); s.shadowColor = 'transparent'; s.clearRect(0, 0, cv.width, cv.height); s.shadowColor = `rgb(${SH})`; s.shadowBlur = r; s.shadowOffsetX = FAR; s.drawImage(layer, 0, 0, w, h, pad - FAR, pad, lw, lh); }; blur(sil, 4.5); blur(sil2, 22);
    const lay = (cv, a, n, f) => { const S = 760; c.save(); c.globalAlpha *= a * cast; c.translate(P.x, P.y); c.transform(1, 0, (n[0] - f[0]) / S, 1 + (n[1] - f[1]) / S, n[0] * P.z, n[1] * P.z); c.drawImage(cv, X - P.x - pad / k * P.z, Y - P.y - pad / k * P.z, DW + pad * 2 / k * P.z, DH + pad * 2 / k * P.z); c.restore(); };
    lay(sil2, .36, [26, 34], [78, 104]); lay(sil, .40, [9, 13], [34, 48]);
  }
  c.imageSmoothingQuality = 'high'; c.drawImage(layer, 0, 0, w, h, X, Y, DW, DH);
  for (const { s, b, a } of air) drawLying(c, s.f, b.x, b.y, b.rot, { r: b.r, len: b.len, m: b.m, flip: b.flip, alpha: a, up: .25 + Math.sin(b.e * Math.PI) * .6, big: b.e < .7 });
  c.restore();
}

/* ---------- 台面上的一排花，和铺开的一整桌 ---------- */
export const GAP = 830;
/** 一排花的正中在哪里；宽屏时字在左边，看过的花多往左让一段，不压着字 */
export const ROW = { cx: W / 2, left: 1 };
const offOf = d => ROW.cx + d * GAP * (d < 0 ? ROW.left : 1);
/** 第 i 种花在一排里的姿势 */
export function rowPose(i, pos, top, bottom) { return plate(i, top, bottom, { cx: offOf(i - pos), width: 810 }); }
const tiny = mk(1, 1).getContext('2d');
/** 空闲时先把一枝拼好、影子算好，铺开时就不顿 */
export function warm(i, top, bottom) { const p = rowPose(i, i, top, bottom); drawLying(tiny, i, p.x, p.y, p.rot, { ...p, big: false }); }
/** 铺开的一整桌：每一行放几枝 */
export function gridCell(i, x0, x1, top, bottom) {
  const wide = (x1 - x0) / (bottom - top) > 1.1, rows = wide ? [9, 9, 8] : [5, 5, 5, 5, 6]; let r = 0, n = i; while (n >= rows[r]) n -= rows[r++];
  const mw = Math.min(x1 - x0, (bottom - top) * 2) - 40, h = (bottom - top) / rows.length, w = mw / rows[r]; return { x: (x0 + x1) / 2 - mw / 2 + w * (n + .5), y: top + h * (r + .5), w: mw / Math.max(...rows), h };
}
/** grid 从 0 到 1：一排花散开，铺成一整桌 */
export function drawRow(c, pos, top, bottom, { x0 = 0, x1 = W, dy = 0, grid = 0, gridBox = null, skip = -1, raise = null, tilt = 0, big = true } = {}) {
  const e = easeInOut(grid), cy = (top + bottom) / 2;
  FLOWERS.forEach((f, i) => {
    const off = offOf(i - pos); if (i === skip || (grid <= 0 && (off < x0 - 560 || off > x1 + 560))) return; const p = rowPose(i, pos, top, bottom); p.rot += tilt; let up = 0;
    if (e > 0) { const g = gridCell(i, ...gridBox), s = Math.min(g.w * .96 / 810, g.h * .94 / (bottom - top)), k = lerp(1, s, e); p.x = lerp(p.x, g.x + (p.x - off) * s, e); p.y = lerp(p.y, g.y + (p.y - cy) * s, e); p.r *= k; p.len *= k; }
    if (raise && raise.f === i) { up = raise.up; p.y -= up * 110; p.r *= 1 + up * .05; p.len *= 1 + up * .05; }
    drawLying(c, i, p.x, p.y + dy, p.rot, { ...p, up, big: big && e < .5 });
  });
}

/* ---------- 名字：两个“一”是两枝躺着的真花 ---------- */
export const LOGO = { w: 920, h: 640 };
export function drawLogo(c, x, y, s, { t = 0, alpha = 1, color = INK } = {}) {
  if (alpha <= 0) return; c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.scale(s, s);
  [['ranunculus', 0, .035, 92, false], ['anemone', 330, -.03, 92, true]].forEach(([id, dy, tilt, r, m], n) => {
    const i = FLOWERS.findIndex(f => f.id === id); c.fillStyle = color; c.font = `300px ${FONT.ui}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('枝', 620, 262 + dy);
    drawLying(c, i, 470, 158 + dy, Math.PI / 2 + tilt + Math.sin(t * .5 + n * 2) * .003, { r, len: 470, m });
  });
  c.restore();
}

/* ---------- 文字 ---------- */
const CLOSE = '，。、！？；：）”’…》', words = globalThis.Intl?.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
/** 切成折行的最小单位：词不拆开，标点跟着前一个词走 */
function tokens(s) {
  const raw = words ? [...words.segment(s)].map(x => x.segment) : s.match(/[A-Za-z0-9'’.,\-]+\s*|\n|[\s\S]/gu) || [], out = [];
  for (const w of raw) if (out.length && CLOSE.includes(w) && out[out.length - 1] !== '\n') out[out.length - 1] += w; else out.push(w); return out;
}
export function wrapText(c, text, max) {
  const out = []; let line = '';
  for (let tok of tokens(text.replace(/\r/g, ''))) {
    if (tok === '\n') { out.push(line); line = ''; continue; }
    if (line && c.measureText(line + tok).width > max) { out.push(line); line = ''; tok = tok.trimStart(); }
    if (c.measureText(tok).width > max) for (const ch of tok) { if (line && c.measureText(line + ch).width > max && !CLOSE.includes(ch)) { out.push(line); line = ''; } line += ch; } else line += tok;
  }
  if (line) out.push(line); return out;
}
function balance(c, s, max) { // 短句折两行时，优先在标点处断开，不留一两个字的尾巴
  const L = wrapText(c, s, max); if (L.length !== 2 || s.includes('\n')) return L; const all = c.measureText(s).width, T = tokens(s); let best = null, left = '';
  for (let i = 0; i < T.length - 1; i++) { left += T[i]; const w = c.measureText(left).width; if (w > max || all - w > max || [...left].length < 2) continue; const cost = Math.abs(w / all - .5) - (CLOSE.includes(left.at(-1)) ? .3 : 0); if (!best || cost < best.cost) best = { cost, l: [left, T.slice(i + 1).join('').trimStart()] }; }
  return best ? best.l : L;
}
/** chars：只写前面这么多个字（卡片上一个一个写出来时用），排版按整段算，写的时候不会跳 */
export function text(c, s, x, y, { size = 48, font = FONT.ui, color = INK, alpha = 1, align = 'left', max = 860, lh = 1.5, ls = 0, valign = 'top', weight = '', measure = false, even = false, chars = Infinity } = {}) {
  if (!s || (alpha <= 0 && !measure)) return 0; c.save(); c.font = `${weight} ${size}px ${font}`.trim(); c.fillStyle = color; c.globalAlpha *= alpha; c.textAlign = align; c.textBaseline = 'alphabetic'; if ('letterSpacing' in c) c.letterSpacing = `${ls}px`;
  const lines = align === 'center' || even ? balance(c, s, max) : wrapText(c, s, max), h = lines.length * size * lh; let yy = valign === 'middle' ? y - h / 2 : valign === 'bottom' ? y - h : y;
  if (!measure) for (const l of lines) { if (chars <= 0) break; const g = [...l]; c.fillText(chars < g.length ? g.slice(0, chars).join('') : l, x, yy + size * (lh * .5 + .36)); chars -= g.length; yy += size * lh; } c.restore(); return h;
}
export const loadCard = async () => (cardImg ??= await load('card'));
/** 一张真的卡片：棉纸、直边、薄薄的厚度和影子。inner 里的原点在卡片中心 */
export function drawCard(c, x, y, w, h, rot, inner, { alpha = 1 } = {}) {
  if (alpha <= 0) return; c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.rotate(rot); const z = Math.hypot(c.getTransform().a, c.getTransform().b);
  for (const [b, o, a] of [[90, 40, .26], [30, 14, .24], [5, 3, .30]]) { c.save(); c.shadowColor = `rgba(${SH},${a})`; c.shadowBlur = b * z; c.shadowOffsetX = o * .6 * z; c.shadowOffsetY = o * z; c.fillStyle = '#f7f3ea'; c.fillRect(-w / 2, -h / 2, w, h); c.restore(); }
  if (cardImg) { const k = Math.max(w / cardImg.width, h / cardImg.height); c.drawImage(cardImg, 0, 0, w / k, h / k, -w / 2, -h / 2, w, h); }
  c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(-w / 2, -h / 2, w, 1.4); inner(c); c.restore();
}
export async function loadFonts(...strings) { const s = [...new Set(strings.join('') + '一枝0123456789月日年分秒，。《》、：')].join(''); await Promise.all([document.fonts.load('40px Neo', s), document.fonts.load('40px "Long Cang"', s)]).catch(() => {}); }
