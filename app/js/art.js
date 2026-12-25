// 画面引擎：从正上方看一张花艺师的台面。所有画面都画在 1080 宽的舞台上；挑花、回放、导出视频用的是同一套函数。
import { FLOWERS } from './flowers.js';
import { image } from './pull.js';
import * as wrap from './wrap.js';
import { breeze } from './flex.js';
import * as bloom from './bloom.js';
import { HEAD, LEAF as FOLIAGE } from './leaves.js';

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
/** 反复用的画布：不够大才加，整块整块地加。每帧重开一次的话，手机上会一闪一闪 */
const grow = (c, w, h) => { c ??= mk(1, 1); const up = v => Math.ceil(v / 256) * 256; if (c.width < w) c.width = up(w); if (c.height < h) c.height = up(h); return c; };
/** 用不着的画布马上还给手机，不等浏览器自己来收：网页能用的画布内存有上限，超了会整块变空白。留半秒，免得这一帧还在用 */
const BIN = [], toss = (...L) => { const t = performance.now(); for (const c of L) if (c) BIN.push([t, c]); }, sweep = () => { const t = performance.now() - 500; while (BIN.length && BIN[0][0] < t) { const c = BIN.shift()[1]; c.width = c.height = 0; } }, tossInst = v => v && toss(v.cv, v.dim, ...['sh', 'sh2', 's1', 's2', 's3'].map(k => v[k]?.cv));
const load = name => image(new URL(`../img/${name}.webp`, import.meta.url).href);
/** 大图在后台线程解码，画第一下时不卡 */
const loadFast = async name => { try { return await createImageBitmap(await (await fetch(new URL(`../img/${name}.webp`, import.meta.url))).blob()); } catch { return load(name); } };
const FAR = 9000, SH = '46,38,52'; // 阴影的颜色

/* ---------- 素材 ---------- */
const A = FLOWERS.map(() => ({ small: null, other: null, otherP: null, big: null, bigP: null, z: null, zP: null }));
/** 每种花平放时朝哪边。小图备了两版：朝左朝右受的光不一样，光永远从左上来 */
const PM = i => FLOWERS[i].g[0].cx > FLOWERS[i].g[0].ax;
export const loadSide = (i, m) => (!!m === PM(i) ? null : (A[i].otherP ??= load(FLOWERS[i].id + '-m').then(v => { A[i].other = v; }).catch(() => { A[i].otherP = null; })));
let weave = null, FOLD = {}, cardImg = null; const LEAFY = {};
export async function loadFlowers(list = FLOWERS.map((_, i) => i), onStep = () => {}) {
  let done = 0; const all = [...new Set(list)], tick = () => onStep(++done / (all.length + 1));
  await Promise.all([relief(all), ...all.map(async i => { A[i].small ??= await load(FLOWERS[i].id); tick(); }), (async () => { if (!weave) [LEAFY.euca, LEAFY.silver, FOLD.l, FOLD.p, rope, weave] = await Promise.all(['shade-euca', 'shade-silver', 'linen-l', 'linen-p', 'wrap/twine', 'weave'].map(load)); tick(); })()]);
}
/** 每种花的高低起伏，和按高低来画的那一套（bloom.js）。哪样没备好，就用老办法画，不挡路 */
const relief = list => Promise.all([bloom.start(), ...list.map(i => (A[i].zP ??= load('z/' + FLOWERS[i].id).then(v => { A[i].z = v; }).catch(() => { A[i].zP = null; })))]);
/** 这枝花的贴图叫什么；还没备好就返回 0 */
function skin(i, m) { const a = A[i], side = !!m !== PM(i); if (side && !a.other) loadSide(i, m); const o = side && a.other, key = i + (o ? 'o' : 's'); if (!a.small || !a.z) return 0; if (!bloom.has(i + 'z')) bloom.give(i + 'z', a.z, true); if (!bloom.has(key)) bloom.give(key, o || a.small); return key; }
/** 单看一枝时用的大图，用到再取；最多留 cap 张，免得手机内存不够 */
const bigs = []; let cap = 11;
export const keepBig = n => (cap = Math.max(11, n));
export function loadBig(i) {
  if (!A[i]) return null; const k = bigs.indexOf(i); if (k >= 0) bigs.splice(k, 1); bigs.push(i);
  while (bigs.length > cap) { const o = bigs.shift(); A[o].big = A[o].bigP = null; for (const [key, v] of BIGI) if (key.startsWith(o + '|')) { BIGI.delete(key); tossInst(v); } }
  return (A[i].bigP ??= loadFast('big/' + FLOWERS[i].id).then(m => { if (bigs.includes(i)) A[i].big = m; }).catch(() => { A[i].bigP = null; }));
}

/** 至少留 least 份、最多留 most 份，中间看占了多少内存（MB）：先丢最久没用的 */
function trim(pool, least, most, mb) { let n = 0; for (const v of pool.values()) n += v.cv.width * v.cv.height * (v.dim ? 8 : 4) / 1048576; for (const [k, v] of pool) { if (pool.size <= least || (pool.size <= most && n <= mb)) break; n -= v.cv.width * v.cv.height * (v.dim ? 8 : 4) / 1048576; pool.delete(k); tossInst(v); } }
const INST = new Map(), BIGI = new Map(); // 拼好长度的花，留着反复用
/** 把一枝花拼到想要的长度：花和叶 + 若干段循环的茎 + 斜切口。len 是花头中心到切口的距离，以花头半径为 1 */
function inst(i, len, big, m = PM(i)) {
  big = big && !!A[i].big; let side = !big && !!m !== PM(i); if (side && !A[i].other) { loadSide(i, m); side = false; } len = Math.round(len * 40) / 40; const pool = big ? BIGI : INST;
  const key = `${i}|${len}|${+side}`; let v = pool.get(key);
  if (v) { pool.delete(key); pool.set(key, v); return v; }
  const img = big ? A[i].big : side ? A[i].other : A[i].small; if (!img) return null;
  const g = FLOWERS[i].g[big ? 1 : 0], cap = g.h - g.y1, T = g.y1 - g.y0, body = Math.round(Math.max(g.cy + g.r * .3, g.cy + len * g.r - cap)), cv = mk(g.w, body + cap), c = cv.getContext('2d');
  let from = null; for (const [k, o] of pool) if (k.startsWith(i + '|') && k.endsWith('|' + +side) && o.body >= Math.min(body, g.y0 + T)) from = o; // 手上有长短不一样的同一枝，就从它身上拼：结果一个像素不差，又不用把原图重新解码（那要顿一下）
  const shift = from ? from.body - g.y1 : 0, put = (sy, h, y) => c.drawImage(from ? from.cv : img, 0, sy >= g.y0 ? sy + shift : sy, g.w, h, 0, y, g.w, h);
  if (body <= g.y0) put(0, body, 0);
  else { put(0, g.y0, 0); let y = g.y0; const rem = (body - g.y0) % T; if (rem > 0) { put(g.y1 - rem, rem, y); y += rem; } for (; y < body - .5; y += T) put(g.y0, T, y); }
  put(g.y1, cap, body);
  cv.addEventListener('contextlost', () => pool.delete(key)); v = { cv, g, body }; pool.set(key, v); trim(pool, ...(big ? [4, 9, 44] : [30, 64, 60])); return v;
}
/** 模糊的剪影：用投影来做，各个浏览器都一样。blur 以花头半径为 1 */
function soft(cv, g, blur, k = Math.min(1, 90 / g.r)) {
  const b = blur * g.r * k * 2, pad = Math.ceil(b * 1.6) + 2, w = cv.width, h = cv.height, o = mk(w * k + pad * 2, h * k + pad * 2), c = o.getContext('2d');
  c.shadowColor = `rgb(${SH})`; c.shadowBlur = b; c.shadowOffsetX = FAR; c.drawImage(cv, pad - FAR, pad, w * k, h * k); return { cv: o, k, pad };
}
const tint = (s, rgb) => { const o = mk(s.cv.width, s.cv.height), c = o.getContext('2d'); c.drawImage(s.cv, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = `rgb(${rgb})`; c.fillRect(0, 0, o.width, o.height); return { ...s, cv: o }; };

/* ---------- 台面：一块熨过又摊开的亚麻布。织纹来自扫描的实物，皱褶是布料模拟出来的 ---------- */
/** 只有这一种淡紫，用户定的，窗影也不动。跟着时间变、影子晃，都试过，看着像在闪。底色在 style.css 和 index.html 里还各有一份，要一起改 */
const CLOTH = ['#c3bdc8', '#a19aab'], SHADE = '168,167,190';
const GR = new Map();
function ground(w, h) {
  const key = `${w}|${h}`; if (GR.has(key)) return GR.get(key);
  for (const [o, v] of GR) if (v.width > w && Math.abs(v.width / v.height - w / h) < .02) { const s = mk(w, h), q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(v, 0, 0, w, h); GR.set(key, s); if (GR.size > 3) { toss(GR.get(o)); GR.delete(o); } return s; } // 画面降一档精细度、或者影片那张小的：缩小现成的，不重做
  const cv = mk(w, h), c = cv.getContext('2d'), g = c.createRadialGradient(w * .22, h * .12, 0, w * .22, h * .12, Math.hypot(w, h));
  g.addColorStop(0, CLOTH[0]); g.addColorStop(.35, CLOTH[0]); g.addColorStop(1, CLOTH[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (weave) { // 两张图都以中灰为“不变”，用强光叠上去：比中灰暗的压暗，亮的提亮
    const f = w > h ? FOLD.l : FOLD.p, k = Math.max(w / f.width, h / f.height), s = Math.max(.42, Math.min(w, h * .62) / 1480), n = Math.round(weave.width * s), tile = mk(n, n), q = tile.getContext('2d'); c.imageSmoothingQuality = q.imageSmoothingQuality = 'high'; q.drawImage(weave, 0, 0, n, n);
    c.globalCompositeOperation = 'hard-light'; c.drawImage(f, (w - f.width * k) / 2, (h - f.height * k) / 2, f.width * k, f.height * k); c.fillStyle = c.createPattern(tile, 'repeat'); c.fillRect(0, 0, w, h); toss(tile);
  }
  if (weave) GR.set(key, cv); else toss(cv); if (GR.size > 3) { const k = GR.keys().next().value; toss(GR.get(k)); GR.delete(k); } return cv;
}
export function drawTable(c) { sweep(); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(ground(c.canvas.width, c.canvas.height), 0, 0); c.restore(); }

const LIGHT = new Map(); // 光和影子画好一次就一直用这张：页面、影片大小不一样，各存一张
const LEAF = [['euca', .44, -.10, 1.75, .80, 2.75], ['silver', 1.02, -.04, 1.5, .62, 3.55], ['euca', -.10, .40, 1.45, .5, 1.95]], ROOT = { euca: 30.66, silver: 38 }; // 哪种叶子、从哪里伸进来、多长、多深、朝哪边。叶影是真叶子的剪影，糊好存成小图，和布一起先到；ROOT 是叶柄在图里的横坐标，花头半径都是 60
function lightOf(w, h) {
  const key = `${w}|${h}`; if (LIGHT.has(key)) return LIGHT.get(key); const cv = mk(w, h), g = cv.getContext('2d'); g.fillStyle = `rgb(${SHADE})`; g.fillRect(0, 0, w, h);
  g.shadowOffsetX = FAR; g.shadowBlur = Math.hypot(w, h) * .03; g.shadowColor = g.fillStyle = '#fff'; // 斜着进来的三道窗光
  for (const [p, q] of [[-.62, .20], [.235, .56], [.595, 1.02]]) { const x = p * w * 1.35 - FAR, y = q * w * 1.35 - FAR; g.beginPath(); g.moveTo(x + h * .42, -h * .1); g.lineTo(y + h * .42, -h * .1); g.lineTo(y - h * .32, h * 1.1); g.lineTo(x - h * .32, h * 1.1); g.closePath(); g.fill(); }
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0;
  for (const [id, fx, fy, len, al, rot] of LEAF) {
    const b = LEAFY[id] && tint({ cv: LEAFY[id] }, SHADE).cv, s = h * .11 * len / 60; if (!b) continue; g.save(); g.globalAlpha = al; g.translate(w * fx, h * fy); g.rotate(rot); g.scale(s, s); g.drawImage(b, -ROOT[id], -b.height); g.restore();
  }
  if (weave) { LIGHT.set(key, cv); if (LIGHT.size > 3) { const k = LIGHT.keys().next().value; toss(LIGHT.get(k)); LIGHT.delete(k); } } else toss(cv); return cv;
}
/** 窗外的光：最后盖在花、纸、字上面，所有东西吃同一份光。叶影是真叶子的剪影 */
export function drawLight(c, H, { x0 = 0, x1 = W } = {}) {
  const wS = x1 - x0, k = 420 / Math.max(W, Math.min(wS, 2400)); c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = 1; c.imageSmoothingQuality = 'high'; c.drawImage(lightOf(Math.round(wS * k), Math.round(H * k)), x0, 0, wS, H); c.restore();
}

/* ---------- 一枝花 ---------- */
const G0 = f => f.g[0];
/** 花头中心到这枝花最高点的距离 */
export const topOf = f => G0(f).cy / G0(f).r * f.size;
/** 花头偏离花茎轴线多少 */
const lean = (f, m, r = f.size) => (G0(f).cx - G0(f).ax) / G0(f).r * r * (m ? -1 : 1);
/** 花头落在离扎口 reach 远、角度 a 的地方时，整枝该转多少，花茎才正好穿过扎口 */
export const turnFor = (f, m, a, reach, r = f.size) => a - Math.asin(clamp(lean(f, m, r) / Math.max(1, reach), -.95, .95));

/** 把一枝花切成几段来画，弯的是花茎，花头是整的。off(y) 返回离花头 y 远处横着偏多少、斜率多少 */
function sliced(c, img, g, s, fx, off) {
  const H = img.height, top = Math.min(H, g.cy + g.r * .62), n = 9, cut = [0, top]; for (let k = 1; k <= n; k++) cut.push(top + (H - top) * k / n);
  for (let k = cut.length - 2; k >= 0; k--) {
    const a = cut[k], b = Math.min(H, cut[k + 1] + (k ? 2.5 : 0)), m = k ? (a + cut[k + 1]) / 2 : g.cy, [e, d] = off((m - g.cy) * s); if (b - a < .5) continue;
    c.save(); c.translate(e, (m - g.cy) * s); c.rotate(-Math.atan(d)); c.scale(fx, s); c.drawImage(img, 0, a, g.w, b - a, -g.cx, a - m, g.w, b - a); c.restore();
  }
}
/** 花头被推开 d 像素、扎口在 R 远处固定：像一头夹住的杆 */
const headBend = (d, R) => y => { const s = clamp(1 - y / R); return [d * (3 * s * s - s * s * s) / 2, s <= 0 ? 0 : -d / R * (3 * s - 1.5 * s * s)]; };
/** 手捏着花头，另一头甩出去 d 像素 */
const tailBend = (d, L) => y => { const s = Math.max(0, y / L); return [d * s * s, 2 * d * s / L]; };
/** 以花头中心为锚点画一枝。r 花头半径，len 花头中心到切口的长度（像素），rot 花茎偏离竖直的角度，bend 弯成什么样（只偏一点点就整枝转，偏多了才真的弯） */
export function drawStem(c, i, x, y, rot, { r = FLOWERS[i].size, len = 700, m = false, alpha = 1, big = false, shadow = 0, dim = 0, flip = 1, bend = null } = {}) {
  if (alpha <= .003) return; const v = inst(i, len / r, big, m); if (!v) return;
  const { g, cv } = v, s = r / g.r, fx = (m ? -s : s) * flip, off = bend && Math.abs(bend.d) > 5 ? (bend.R ? headBend(bend.d, bend.R) : tailBend(bend.d, len)) : null, [e0, d0] = off ? off(0) : bend?.R ? [bend.d, -bend.d / bend.R] : [0, 0]; c.save(); c.translate(x, y); c.rotate(rot); c.save(); if (e0 || d0) { c.translate(e0, 0); c.rotate(-Math.atan(d0)); } c.scale(fx, s);
  if (shadow > 0) { // 落在下面那些花上的影子
    const cs = Math.cos(rot), sn = Math.sin(rot), cast = (S, ox, oy, a) => { const dx = (ox * cs + oy * sn) / s * (m ? -1 : 1), dy = (oy * cs - ox * sn) / s; c.save(); c.globalAlpha *= alpha * shadow * a; c.drawImage(S.cv, -g.cx - S.pad / S.k + dx, -g.cy - S.pad / S.k + dy, S.cv.width / S.k, S.cv.height / S.k); c.restore(); };
    c.save(); c.globalCompositeOperation = 'source-atop'; cast((v.sh2 ??= soft(cv, g, .26, Math.min(1, 30 / g.r))), 24, 34, .85); cast((v.sh ??= soft(cv, g, .045)), 8, 13, 1); c.restore(); // 远处一层散的，贴近处一层实的
  }
  const put = img => (off ? (c.save(), c.scale(1 / fx, 1 / s), c.rotate(Math.atan(d0)), c.translate(-e0, 0), sliced(c, img, g, s, fx, off), c.restore()) : c.drawImage(img, -g.cx, -g.cy));
  c.globalAlpha *= alpha; put(cv);
  if (dim > 0) {
    v.dim ??= (() => { const o = mk(cv.width, cv.height), d = o.getContext('2d'); d.drawImage(cv, 0, 0); d.globalCompositeOperation = 'multiply'; d.fillStyle = 'rgb(126,114,138)'; d.fillRect(0, 0, o.width, o.height); d.globalCompositeOperation = 'destination-in'; d.drawImage(cv, 0, 0); return o; })();
    c.globalAlpha *= dim; put(v.dim);
  }
  c.restore(); c.restore();
}
/** 躺在台面上的一枝：贴着纸的地方影子紧，花头离纸远、影子也远。up 是被拿起来的高度（0 到 1） */
export function drawLying(c, i, x, y, rot, { r, len, m = false, alpha = 1, big = true, up = 0, flip = 1, bend = null, body = true, sh = 1 } = {}) {
  if (alpha <= .003) return; const L = body ? len / r : Math.round(len / r * 8) / 8, st = len / r / L, v = inst(i, L, big, m); if (!v) return; // 只画影子时，长短差一点就把现成的拉一拉，不用每一帧重做一份，也不会一跳一跳
  const { g } = v, s = r / g.r, cs = Math.cos(rot), sn = Math.sin(rot), z = r / 300;
  v.s1 ??= soft(v.cv, g, .028, Math.min(1, 130 / g.r)); v.s2 ??= soft(v.cv, g, .13, Math.min(1, 46 / g.r)); v.s3 ??= soft(v.cv, g, .34, Math.min(1, 24 / g.r));
  const lay = (S, a, near, far) => { // 影子在切口端偏得少，在花头端偏得多：一个斜切变换
    const loc = ([p, q]) => [p * cs + q * sn, q * cs - p * sn], n = loc(near.map(v => v * (1 + up * 3))), h = loc(far.map(v => v * (1 + up * 1.6)));
    c.save(); c.globalAlpha *= a * alpha * sh; c.translate(x, y); c.rotate(rot); c.transform(1, 0, (n[0] - h[0] + (bend ? bend.d * .8 : 0)) / len, 1 + (n[1] - h[1]) / len, h[0], h[1]); c.scale((m ? -s : s) * flip, s * st);
    c.drawImage(S.cv, -g.cx - S.pad / S.k, -g.cy - S.pad / S.k, S.cv.width / S.k, S.cv.height / S.k); c.restore();
  };
  lay(v.s3, .30 * (1 - up * .3), [16, 22], [74 * z + 20, 104 * z + 26]); lay(v.s2, .34 * (1 - up * .5), [7, 11], [40 * z + 6, 58 * z + 8]); lay(v.s1, .42 * (1 - up), [3, 5], [13 * z, 20 * z]);
  if (body) drawStem(c, i, x, y, rot, { r, len, m, alpha, big, flip, bend });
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
export const TAIL = 292;
/** 花头相对扎口的位置（右为正、上为正） */
export const headAt = s => [Math.sin(s.a) * s.R + (s.o ? s.o[0] : 0), Math.cos(s.a) * s.R + (s.o ? s.o[1] : 0)];
/** 花和花互相让一让：两朵大花靠得太近，就各退开一点。只看有哪些花、摆在哪，所以手里摆的、影片里放的、花店单上印的是同一束。
 *  每枝到场几成写在 w 里（没写就看 p）；dt 是给手摆的时候用的：慢慢滑开，再远也不会一下子跳过去 */
export function settle(L, dt) {
  const w = L.map(s => s.w ?? ((s.p ?? 1) >= 1 ? 1 : ease(clamp((s.p - .55) / .45)))), H = L.map(s => [Math.sin(s.a) * s.R, Math.cos(s.a) * s.R]), D = L.map(() => [0, 0]), big = L.map(s => FLOWERS[s.f].role === 'main'), n = big.reduce((q, b, i) => q + (b ? w[i] : 0), 0), near = lerp(.80, .60, clamp((n - 4) / 12));
  for (let it = 0; it < 10; it++) for (let i = 0; i < L.length; i++) if (big[i]) for (let j = i + 1; j < L.length; j++) if (big[j]) {
    const x = H[j][0] + D[j][0] - H[i][0] - D[i][0], y = H[j][1] + D[j][1] - H[i][1] - D[i][1], d = Math.hypot(x, y), m = (FLOWERS[L[i].f].size + FLOWERS[L[j].f].size) * near * Math.min(w[i], w[j]); if (d >= m) continue;
    const f = (m - d) * .28, ux = d > 1 ? x / d : (L[j].a >= L[i].a ? 1 : -1), uy = d > 1 ? y / d : 0; D[i][0] -= ux * f; D[i][1] -= uy * f; D[j][0] += ux * f; D[j][1] += uy * f; }
  L.forEach((s, i) => { const m = Math.hypot(...D[i]), k = m > 1 ? 96 * Math.tanh(m / 96) / m : 1, to = [D[i][0] * k, D[i][1] * k]; if (dt === undefined || (!s.o && !s.from && !s.drop)) { s.o = to; return; } s.o ??= [0, 0]; const x = to[0] - s.o[0], y = to[1] - s.o[1], d = Math.hypot(x, y); if (d < .01) return; const go = Math.min(1 - Math.exp(-dt * 8), 190 * dt / d); s.o = [s.o[0] + x * go, s.o[1] + y * go]; }); return L;
}
/** 链接里存的是长度系数 r，画面里用像素 R */
export const toR = r => r * 100;
const WS = 1.2; // 包装纸的大小
/** 每种包法怎么收花：[横着收多少, 竖着收多少, 往右挪, 往上抬]，花画多大，整束占多大地方 [上, 左右, 下] */
const HOLD = { at: [.92, .88, 0, 92], k: 1, box: [846, 500, 590], foot: [.40, 400] }, CURL = { at: [.88, .74, -72, 84], k: .86, box: [800, 530, 560], foot: [.48, 180] }; // foot：花茎在下摆里能张多开、露到多低
const holdOf = paper => (PAPER_SET[paper]?.style === 'curl' ? CURL : HOLD);
/** 前面那片纸的上沿有多高 */
export const rimAt = (q, paper = 'milk') => { if (holdOf(paper) === CURL) return q < 280 ? 108 + Math.max(0, q + 140) * .16 : 175 + (q - 280) * 1.1; const x = Math.abs(q / WS); return lerp(190, 352, clamp(x / 285)) * WS; };
/** 这种包法把花收拢多少：不包纸就不收 */
export const snug = paper => (paper === 'bare' ? 0 : 1);
/** 包起来以后花头的位置：往中间收一点，再往上提，让每一朵都露在纸外面。返回 [右, 上] */
export function placed(s, w = 0, paper = 'milk') {
  const [x, y] = headAt(s); if (w <= 0) return [x, y];
  const h = holdOf(paper), [kx, ky, dx, up] = h.at, x1 = clamp(x * kx + dx, -370, 370), y1 = Math.max(y * ky + up, rimAt(x1, paper) + FLOWERS[s.f].size * .52 * h.k), q = ease(w); return [lerp(x, x1, q), lerp(y, y1, q)];
}
/** 整束花往上、往下各占多少地方，用来取景。paper 是用的哪种纸，还没包就是 false */
export function extent(stems, paper) { const wr = paper && paper !== 'bare', h = holdOf(paper); let up = wr ? h.box[0] : 420, side = wr ? h.box[1] : 200; for (const s of stems) { const [x, y] = placed(s, wr ? 1 : 0, paper || undefined), f = FLOWERS[s.f], k = wr ? h.k : 1; up = Math.max(up, y + topOf(f) * .96 * k); side = Math.max(side, Math.abs(x) + f.size * k * (f.role === "main" ? .9 : 1)); } return { up, side, down: paper ? h.box[2] : TAIL + 28 }; }
/** 把整束花放进 top 到 bottom 之间：返回扎口的位置和大小 */
export function fit(stems, paper, top, bottom, { max = 1, x = W / 2 } = {}) { const e = extent(stems, paper), z = Math.min(max, (bottom - top) / (e.up + e.down), 508 / e.side); return { x, y: top + e.up * z + (bottom - top - (e.up + e.down) * z) / 2, z }; }
export const mixPose = (p, q, t) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), z: lerp(p.z, q.z, t) });
const jit = s => ((s.s * 29 + s.f * 7) % 23 - 11) * 1.1, tailOf = s => TAIL + ((s.s * 53 + s.f * 13) % 46) - 23;
/** 一枝花在花束里的姿势（相对扎口，y 朝下） */
export function poseIn(s, wrap = 0, k = 1, paper = 'milk') {
  const f = FLOWERS[s.f], [x, y] = placed(s, wrap, paper), dx = x - jit(s), reach = Math.hypot(dx, y);
  return { x, y: -y, rot: turnFor(f, s.m, Math.atan2(dx, y), reach), r: f.size * lerp(1, k, wrap), len: s.R + tailOf(s) };
}
/** 从上面看，花头该往哪边歪：花茎右边的花头往右歪 */
export const mirrorFor = (f, a) => (a > 0) !== (FLOWERS[f].g[0].cx > FLOWERS[f].g[0].ax);
export const depthOf = s => s.R * (1 - .1 * Math.abs(s.a));
/** 飞在半路的一枝：from 是出发时在台面上的姿势 {x,y,rot,r,len,m}，P 是花束的位置 */
function between(s, q, P) {
  const e = easeInOut(s.p), to = { x: P.x + q.x * P.z, y: P.y + q.y * P.z, r: q.r * P.z }, F = s.from, r = lerp(F.r, to.r, e), turn = F.m !== undefined && F.m !== s.m, full = lerp(F.len / F.r, q.len / q.r, F.far ? 1 : e), ratio = Math.round(full * 8) / 8; // far：从屏幕外面来、往屏幕外面去的，看不见另一头，茎就一直用最后那么长
 
  return { x: lerp(F.x, to.x, e), y: lerp(F.y, to.y, e) - Math.sin(e * Math.PI) * 60, rot: lerp(F.rot, q.rot, e), r, len: ratio * r, full: full * r, m: turn && e < .5 ? F.m : s.m, flip: turn ? Math.max(.1, Math.abs(Math.cos(e * Math.PI))) : 1, e, sh: F.far ? .12 + .88 * ease(seg(s.p, .74, .98)) : 1 }; // sh：从远处飞来、往远处飞走的，举得高、动得快，影子淡；不然一片片黑影扫过去，看着像在闪
}
/** 同一种花也没有两枝一样的：转一点、歪一点、大小差一点。k 是第几个随机数，返回 -1 到 1 */
const own = (s, k) => { const x = Math.sin(s.s * 12.9898 + s.f * 78.233 + k * 37.719) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
/** 每种花从最低到最高有多厚，以花头半径为 1 */
const TALL = { ranunculus: .70, poppy: .48, rosecream: .72, peony: .76, tulip: .60, anemone: .42, hydpurple: .68, rosered: .66, lisianthus: .66, calla: .62, rosepink: .70, sunflower: .44, hydgreen: .68, dahlia: .64, peonyw: .74, roseyellow: .66, hydantique: .66, gerbera: .38, dahliared: .56, carnation: .30, delph: .20, stock: .16 };
/** 花是一朵挨一朵叠上去的：前面那朵整朵压着后面的，不互相戳穿。配花、配叶往后让一点，不挡主花的脸。这里算出每一枝的底垫多高，影子照着它落 */
function stack(L) {
  for (const v of L) v.k = v.o - (FLOWERS[v.i].role === 'main' ? 0 : 50); L.sort((a, b) => a.k - b.k || a.n - b.n); for (let i = 0; i < L.length; i++) { const p = L[i]; p.z = p.o; for (let j = 0; j < i; j++) { const q = L[j], h = TALL[FLOWERS[q.i].id]; if (!h) continue; const d = Math.hypot(p.x - q.x, p.y - q.y), k = clamp((1 - d / ((p.r * p.fat + q.r) * .95)) * 1.9) * h * 1.22 * q.r * q.w * p.w * p.fat; if (k > 0) p.z = Math.max(p.z, q.z + k); } }
}
const LACY = new Set(['gyps', 'lavender'].map(id => FLOWERS.findIndex(f => f.id === id)));
/** stems: [{f,a,R,m,s,p,from}]。p 是放进来的进度（0 到 1） */
const plumpOf = (stems, paper) => lerp(1.2, 1, clamp((stems.reduce((n, s) => n + (s.w ?? clamp(s.p ?? 1)), 0) - 6) / 8)) * holdOf(paper).k; // 花少的时候每朵画大一点
function collar(paper) { const st = PAPER_SET[paper]?.style, out = st === 'roll', [fk, fy] = out ? [1, 420] : holdOf(paper).foot, lay = st === 'layer'; return { lay, fk, fy, wx: lay ? 350 : 250, wy: lay ? -374 : -235, ex: lay ? 430 : 900, ey: lay ? -200 : -460, nk: out ? 50 : 20, ny: out ? -8 : 4 }; } // 扎口附近的叶子收进纸里；花茎在扎口最细，往下只在下摆罩得住的地方张开，不从两张纸的缝里穿出来
const shape = (g, L) => { g.beginPath(); for (const p of L) g.lineTo(...p); g.closePath(); }, tucks = (g, paper) => { const { fk, fy, wx, wy, ex, ey, nk, ny } = collar(paper); shape(g, [[-900, -1100], [-900, ey], [-ex, ey], [-wx, wy], [-50, -8], [-nk, ny], [-fk * fy, fy], [fk * fy, fy], [nk, ny], [50, -8], [wx, wy], [ex, ey], [900, ey], [900, -1100]]); };
/** 收进纸里的那条线，交给 bloom.js 一枝一枝地收。卷边的左边是敞开的，花茎自己会走到前面那片纸后头去，只收扎口边上的一点 */
const rimOf = paper => { const { wx, wy, ex, ey } = collar(paper); return holdOf(paper) === CURL ? [119, -60, 900, -60] : [wx, wy, ex, ey]; };
const folds = (paper, hid) => { const { fk, fy, nk, ny } = collar(paper); return { hid, rim: rimOf(paper), foot: [nk, ny, fk * fy, fy], wide: nk + Math.max(.72, fk + .1) * 420 }; };
let ghost = null;
/** 这一枝包好以后，走到前面那片纸后头的不再从纸的外沿露出来。花头伸过纸尖的整朵留着；叶子横在纸尖上的整组收起来，不留一道齐齐的切口。
 *  按包好的样子算，包的过程里不会一会儿有一会儿没有。返回 { hr 花头多大范围不收, lf 每组叶子在图上的范围和收起来多少 } */
function strip(s, paper, plump, hid) {
  const f = FLOWERS[s.f], { lay, nk, ny } = collar(paper), [wx, wy, ex, ey] = rimOf(paper), q = poseIn(s, 1, plump, paper), c = Math.cos(q.rot) * q.r, n = Math.sin(q.rot) * q.r, fx = s.m ? -1 : 1, lf = []; let hr = HEAD[f.id] ?? 0;
  if (lay && hr) { const dx = wx - 50, dy = wy + 8, len = Math.hypot(dx, dy), u = Math.abs(q.x) - 50, v = q.y + 8, off = (u * -dy + v * dx) / len, R = hr * q.r; if (off < -R || (u * dx + v * dy) / len + Math.sqrt(Math.max(0, R * R - off * off)) < len - 6) hr = 0; }
  const low = x => (x < 50 ? lerp(ny, -8, clamp((x - nk) / Math.max(1, 50 - nk))) : x < wx ? lerp(-8, wy, (x - 50) / (wx - 50)) : lerp(wy, ey, clamp((x - wx) / (ex - wx))));
  for (const [side, y0, y1, xa, xb, P] of FOLIAGE[f.id]?.l ?? []) { let k = 0; P.forEach((p, i) => { const o = P[(i + 1) % P.length]; for (let e = 0; e < 1; e += .2) { const u = lerp(p[0], o[0], e), v = lerp(p[1], o[1], e), x = q.x + u * fx * c - v * n, y = q.y + u * fx * n + v * c, a = Math.abs(x); if (y > low(a) && (!lay || a > wx - 5)) k = Math.max(k, hid[x < 0 ? 0 : 1]); } }); lf.push([y0, y1, xa, xb, side, k]); } return { hr, lf };
}
const TOP = 120; // 拎在花束上面的那枝，离下面的花有多高
/** 从悬着（0）到站好（1）：先在原位悄悄站实，再把盖在最上面的那份慢慢化掉；被选中的（raise）花头一直留在上面。整朵一起沉进去，不会一片片戳出来，影子也一直连着 */
const settleIn = (f, u, raise = 0, low = ease(seg(u, 0, .35)), free = false) => { const a = ease(seg(u, .35, 1)); return { over: u < 1 || (free && raise > 0), /* 没包纸时，被选中的一直算“在上面”。落定那一帧才改的话，它在台面上的影子会突然深一档 */ sink: u, low, air: Math.max(1 - a, ease(raise)), capm: a, cap: HEAD[FLOWERS[f].id] ?? 2 }; }, high = z => 1 - seg(z, 4, 64), under = z => 1 - ease(seg(z, 43, 116)); // under：抬高的一路上，原位那份慢慢让出来，影子不挤在一两帧里换
/** 刚松手的这一枝：手里是从花头拎着的（花茎直），站好是从扎口立着的（花茎弯）。朝向、长短、弯度都慢慢过渡过去，不在松手那一帧错一下 */
function settling(s, v, t) {
  const f = s.fix; if (!f) return v; f.t ??= t; const k = 1 - ease(seg(t - f.t, 0, .4)); if (k <= 0) { s.fix = null; return v; } const d = v.bend.d * k, x = v.x + d * Math.cos(v.rot), y = v.y + d * Math.sin(v.rot);
  f.dr ??= Math.asin(clamp((x - f.x) / f.len + Math.sin(f.rot), -1, 1)) - v.rot; f.dl ??= f.len - v.len; return { ...v, x, y, rot: v.rot + f.dr * k, len: v.len + f.dl * k, bend: { ...v.bend, d: v.bend.d - d } };
}
/** 按高低来画的那一套要的清单：每一枝在哪、多高、朝哪边歪。备不齐就返回 null，用老办法画 */
function plan(P, stems, held, { t, sway, lift, wrap, paper, hid }) {
  if (!bloom.ready()) { bloom.start(); return null; } const free = !wrap && !hid, all = held ? [...stems, held] : stems, keys = all.map(s => skin(s.f, s.m)); if (!keys.every(Boolean)) return null;
  const [lo, hi] = REACH, plump = plumpOf(stems, paper), L = [], air = [], base = s => ({ o: -(depthOf(s) - 330) * .32, dim: clamp((s.R - lo - 90) / (hi - lo)) * .126, fat: FLOWERS[s.f].role === 'main' ? 1 : .4, lacy: LACY.has(s.f) });
  const up = s => (!lift ? 0 : lift.get ? lift.get(s.s) ?? 0 : lift.s === s.s ? lift.q : 0), rested = (s, x, y) => [x / 640 * .24 + own(s, 2) * .05, y / 640 * .10 + .05 + own(s, 3) * .05];
  stems.forEach((s, n) => {
    const raise = up(s), q = poseIn(s, wrap, plump, paper), b = { i: s.f, c: keys[n], n, m: s.m, ...base(s) }, nod = s.nd ?? [0, 0], rest = rested(s, q.x, q.y), r1 = 1 + own(s, 1) * .045, spin = own(s, 4) * .10, bend = bendOf(q, s, t, sway);
    if ((s.p ?? 1) < 1) { if (!s.from || s.p <= 0) return; const e = between(s, q, P), a = ease(seg(s.p, .56, .70)), w = ease(seg(s.p, .60, 1)), fly = 1 - ease(seg(s.p, .70, .82)); air.push({ s, b: e, a: fly }); if (a > 0) L.push({ ...b, x: (e.x - P.x) / P.z, y: (e.y - P.y) / P.z, rot: e.rot, r: e.r / P.z * lerp(1, r1 * (1 + raise * .12), w), len: e.full / P.z * lerp(1, 1 + raise * .12, w), m: e.m, dim: b.dim * (1 - raise * w), flip: e.flip, alpha: a, bend: s.d ? bend : null, w, thin: e.sh, up: (1 - w) * TOP + raise * w * 70, ...settleIn(s.f, seg(s.p, .74, .99), raise, undefined, free), shade: a * (1 - fly) * e.sh, tilt: rest.map((v, i) => v * w + nod[i]), spin: spin * w }); return; }
    const hz = s.hz ?? 0, k = (1 + raise * .12) * (1 + hz / 1500), w = 1 - clamp(hz / TOP), pose = settling(s, { x: q.x, y: q.y, rot: q.rot, len: q.len * k, bend }, t);
    L.push({ ...b, ...(hid ? strip(s, paper, plump, hid) : null), ...pose, r: q.r * k * r1, w, up: raise * 70 + hz, dim: b.dim * (1 - raise), ...(hz > 4 || raise > 0 ? settleIn(s.f, high(hz), raise, under(hz), free) : null), tilt: [rest[0] + nod[0], rest[1] + nod[1]], spin });
  });
  if (held) { const w = 1 - clamp(held.hz / TOP), raise = up(held), v = held.vary ?? 0, rest = rested(held, held.x, held.y), k = 1 + raise * .12; L.push({ i: held.f, c: keys.at(-1), n: 99, m: held.m, ...base(held), x: held.x, y: held.y, rot: held.rot, r: held.r * k * (1 + own(held, 1) * .045 * v), len: held.len * k, alpha: held.alpha, bend: held.bend, w, up: held.hz + raise * 70, ...settleIn(held.f, Math.min(.999, high(held.hz)), raise, under(held.hz)), tilt: rest.map((a, i) => a * v + (held.nd?.[i] ?? 0)), spin: own(held, 4) * .10 * v }); } // 拎着、放下是同一枝，大小和歪法都接得上
  stack(L); const top = L.reduce((h, v) => (v.w > .98 ? Math.max(h, v.z + (TALL[FLOWERS[v.i].id] ?? .2) * v.r) : h), 0); for (const v of L) { v.rest = v.z; if (v.over && v.w < 1) { v.z = lerp(v.z, Math.max(v.z, top) + v.r * .12, 1 - v.w); } if (v.w < 1) v.weigh = lerp(.55, 1, v.w) * (v.thin ?? 1); v.z += v.up; } return { L, air }; // 悬着的时候整枝都在别的花上面，落下来才一点点陷进去
}
/** 横着的推力把花茎推弯，顺着的只让它缩一点。返回弯多少，顺手把花头挪过去 */
function bendOf(q, s, t, sway) { const [px, py] = [q.x, -q.y], R = Math.hypot(px, py) || 1, [dx, dy] = s.d ?? [0, 0], b = s.d ? 0 : sway * breeze(t, s.s, R) * 1.6, lat = (dx * py - dy * px) / R + b, al = (dx * px + dy * py) / R; q.x += px / R * al; q.y -= py / R * al; return { d: lat, R }; }
function drawStems(c, P, stems, { t = 0, sway = 0, lift = null, wrap = 0, big = false, paper = 'milk' }) {
  const order = stems.map((s, n) => ({ s, n })).sort((x, y) => depthOf(y.s) - depthOf(x.s) || x.n - y.n), [lo, hi] = REACH, air = [], plump = plumpOf(stems, paper);
  for (const { s, n } of order) {
    const back = clamp((s.R - lo - 90) / (hi - lo)) * .42, q = poseIn(s, wrap, plump, paper), bend = bendOf(q, s, t, sway);
    if ((s.p ?? 1) < 1) { // 还在半路：先画在最上面，快到时淡进它该在的那一层
      if (!s.from || s.p <= 0) continue; const b = between(s, q, P), a = ease(seg(s.p, .66, .9)); air.push({ s, b, a: 1 - ease(seg(s.p, .78, 1)) }); if (a <= 0) continue;
      drawStem(c, s.f, (b.x - P.x) / P.z, (b.y - P.y) / P.z, b.rot, { r: b.r / P.z, len: b.len / P.z, m: b.m, flip: b.flip, alpha: a, shadow: .42 * a, dim: back * a, big, bend: s.d ? bend : null }); continue;
    }
    const raise = !lift ? 0 : lift.get ? lift.get(s.s) ?? 0 : lift.s === s.s ? lift.q : 0, k = 1 + raise * .12;
    drawStem(c, s.f, q.x, q.y, q.rot, { r: q.r * k, len: q.len * k, m: s.m, shadow: .46 + raise * .1, dim: back * (1 - raise), big, bend });
  }
  return air;
}

/* ---------- 包装：纸和丝带是真的几何和布料，由 wrap.js 演；没有 WebGL2 的浏览器用备用的图 ---------- */
const P3 = (a, b, tis) => ({ a: wrap.colour(a), b: wrap.colour(b), tis: wrap.colour(tis) });
export const PAPER_SET = {
  milk: { cn: '米白', en: 'Off-white', style: 'layer', mat: '欧雅纸', tone: { ...P3('#efe8da', '#cdbfa8', '#fbf9f4'), grain: 0 } }, pink: { cn: '灰粉', en: 'Dusty pink', style: 'layer', mat: '欧雅纸', tone: { ...P3('#dcb2aa', '#f1e4d8', '#fcf6f2'), grain: 0 } },
  sage: { cn: '灰绿', en: 'Sage green', style: 'layer', mat: '欧雅纸', tone: { ...P3('#a7b196', '#d8c4ab', '#f7f5ef'), grain: 0 } }, blue: { cn: '灰蓝', en: 'Dusty blue', style: 'layer', mat: '欧雅纸', tone: { ...P3('#9fb1c1', '#e6e2d8', '#f8f8f5'), grain: 0 } },
  curl: { cn: '纯白', en: 'White', style: 'curl', mat: '压纹纸', tone: { ...P3('#f4f2ef', '#f4f2ef', '#fbf9f4'), grain: 0 } }, bare: { cn: '不包纸', en: 'No paper', style: 'bare', mat: '', tone: { ...P3('#ffffff', '#ffffff', '#ffffff'), grain: 0 } },
  kraft: { cn: '本色', en: 'Kraft', style: 'roll', mat: '牛皮纸', old: true, tone: { ...P3('#bd976a', '#c9a77c', '#fbf8f1'), grain: 1 } }, // 不再给人挑；以前发出去的花束还照原样画
};
export const RIBBON_SET = { ivory: { cn: '象牙白', en: 'Ivory', c: '#efe5d2' }, rose: { cn: '玫瑰粉', en: 'Rose pink', c: '#cf858d' }, wine: { cn: '酒红', en: 'Wine red', c: '#7a1a2d' }, green: { cn: '墨绿', en: 'Bottle green', c: '#2f5142' } };
for (const r of Object.values(RIBBON_SET)) r.tone = wrap.colour(r.c);
const FLAT = {}, flat = id => (FLAT[id] ??= load(`wrap/${id}`).then(i => (FLAT[id] = i)).catch(() => { delete FLAT[id]; }));
export const loadWraps = async (paper, ribbon, easy) => { if (await wrap.load(PAPER_SET[paper].style, easy)) return; await Promise.all([...(paper === 'bare' ? [] : [flat(`flat-${paper}-0`), flat(`flat-${paper}-1`)]), flat(`flat-${tieOf(paper, ribbon)}`)]); };
/** 卷边那张纸自带白绳，别的纸用挑的那条丝带 */
export const tieOf = (paper, ribbon) => (PAPER_SET[paper].style === 'curl' ? 'cord' : ribbon);
/** 纸和丝带的一面画到 g 上（坐标系是花束那一层的像素）。pass 0 在花后面，1 在花前面 */
const KEEP = [null, null], kpt = ['', '']; let keepKey = '', kept = 0, veil = null;
function wrapLayer(g, pass, wr, { w, h, z, ox, oy, tone, rib, paper, band }) {
  let im = null; const key = `${wr.id}|${wr.rev}|${w}|${h}|${ox.toFixed(1)}|${oy.toFixed(1)}|${z.toFixed(4)}|${tone.a}|${rib}`; if (pass === 0) { if (!wrap.ready(wr.style)) kept = Math.min(kept, 1); else if (key === keepKey) kept++; else { keepKey = key; kept = 0; } }
  if (wrap.never()) { const bare = wr.style === 'bare' || paper === 'bare', F = pass ? [bare ? 0 : flat(`flat-${paper}-1`), flat(`flat-${tieOf(paper, band)}`)] : [bare ? 0 : flat(`flat-${paper}-0`)]; F.forEach((f, i) => { if (!f?.width) return; g.save(); g.globalAlpha *= i ? clamp(wr.sig * 3) : pass ? ease(wr.folded) : ease(wr.slide); g.drawImage(f, ox - 760 * z, oy - UP * z, WL * z, (UP + LOW) * z); g.restore(); }); return; }
  if (!wrap.ready(wr.style)) { if (kpt[pass] !== key) return; g.drawImage(KEEP[pass], 0, 0, w, h, 0, 0, w, h); return; } // 还在备料，或者显卡刚把东西收走：先用上次留的那份
  if (kept >= 2) { // 不动了：留一份，不用每帧重画
    if (kept === 2) { kpt[pass] = key; const k = (KEEP[pass] ??= mk(1, 1)); if (k.width !== w || k.height !== h) { k.width = w; k.height = h; } else k.getContext('2d').clearRect(0, 0, w, h); const s = wr.draw(pass, { w, h, z, ox, oy, paper: tone, ribbon: rib }); if (s) k.getContext('2d').drawImage(s, 0, 0, w, h, 0, 0, w, h); } im = KEEP[pass];
  } else im = wr.draw(pass, { w, h, z, ox, oy, paper: tone, ribbon: rib });
  if (!im) return; g.save(); if (wr.fade < 1) g.globalAlpha *= wr.fade; if (pass) { // 前面的纸和丝带落在花上的影子
    const k = 1 / 6, a = Math.ceil(w * k), b = Math.ceil(h * k); veil = grow(veil, a + 40, b + 40); const v = veil.getContext('2d'); v.shadowColor = 'transparent'; v.clearRect(0, 0, veil.width, veil.height); v.shadowColor = `rgb(${SH})`; v.shadowBlur = Math.max(2, 16 * z * k * 2); v.shadowOffsetX = FAR; v.drawImage(im, 0, 0, w, h, 20 - FAR, 20, a, b);
    g.save(); g.globalCompositeOperation = 'source-atop'; g.globalAlpha *= .42; g.imageSmoothingQuality = 'high'; g.drawImage(veil, 0, 0, a + 40, b + 40, (-20 / k + 11 * z), (-20 / k + 15 * z), (a + 40) / k, (b + 40) / k); g.restore();
  }
  g.drawImage(im, 0, 0, w, h, 0, 0, w, h); g.restore();
}
let rope = null; // 还没包的时候，用麻绳扎着
function twine(g, a = 1) { if (rope) { g.save(); g.globalAlpha *= a; g.drawImage(rope, -62, -44, 124, 104); g.restore(); } }

let layer = null, sil = null, sil2 = null; const M = 220, WL = W + M * 2, UP = 1010, LOW = 680; // 花束单独一层，比舞台宽一圈，伸出去的叶子不会被切
let last = null, spot = null, iced = 0; const wid = wr => (wr ? `${wr.id}|${wr.style}` : '');
/** 切出去再回来、内存紧张时，手机会把显卡里的东西收走，重新备要一会儿：这一会儿先摆着上一次画好的花束，花和纸都不会闪没了 */
function hold(c, P, pl, wr, stems, held, alpha, cast) {
  const now = performance.now(), out = (!pl && bloom.again()) || (wr && !wrap.ready(wr.style) && !wrap.never()); if (!out || !last || held || last.n !== stems.length || last.id !== wid(wr) || stems.some(s => (s.p ?? 1) < 1)) { iced = 0; return false; }
  iced ||= now; if (now - iced > 4000) return false; const { w, h, z, ox, oy, cx, cy, sw, sh } = last, S = P.z / z, X = P.x - ox * S, Y = P.y - oy * S, u = 5 * P.z; c.save(); c.globalAlpha *= alpha; c.imageSmoothingQuality = 'high';
  if (cast > 0) for (const [cv, a, n, f] of [[sil2, .36, [26, 34], [78, 104]], [sil, .40, [9, 13], [34, 48]]]) { c.save(); c.globalAlpha *= a * cast; c.translate(P.x, P.y); c.transform(1, 0, (n[0] - f[0]) / 760, 1 + (n[1] - f[1]) / 760, n[0] * P.z, n[1] * P.z); c.drawImage(cv, 0, 0, sw, sh, -cx * u, -cy * u, sw * u, sh * u); c.restore(); }
  c.drawImage(layer, 0, 0, w, h, X, Y, w * S, h * S); c.restore(); return true;
}
/** 整束花（含纸和丝带）。P {x,y,z} 是扎口在台面上的位置和大小；wr 是包装现在的样子；q 是屏幕像素和舞台像素的比 */
export function drawBouquet(c, P, stems, { t = 0, sway = 0, wr = null, paper = 'milk', band = 'wine', tone = PAPER_SET[paper].tone, rib = RIBBON_SET[band].tone, alpha = 1, lift = null, q = 1, cast = 1, big = false, view = null, held = null } = {}) {
  if (wr && wr.slide <= 0 && wr.sig < 0) wr = null; if ((!stems.length && !wr && !held) || alpha <= 0) return false;
  const fold = wr ? clamp(wr.folded) * snug(paper) : 0, hid = wr ? wr.tucked.map(v => clamp(v) * snug(paper)) : null, inn = hid?.some(v => v > .01), pl = plan(P, stems, held, { t, sway, lift, wrap: fold, paper, hid: inn && hid }); if (hold(c, P, pl, wr, stems, held, alpha, cast)) return !!pl;
  const T = UP + (wr && wr.slide < 1 ? LOW + 1150 : LOW), z = pl ? Math.min(P.z * q, 1.5) : clamp(P.z, .3, 1.15) * Math.min(1, q), S = P.z / z; // 按最后显示的大小来画，小的时候省力气
  let a0 = 0, b0 = 0, w = Math.round(WL * z), h = Math.round(T * z); if (view) { const m = 120 * z, X = P.x - WL / 2 * P.z, Y = P.y - UP * P.z; a0 = Math.max(0, Math.floor((view[0] - X) / S - m)); b0 = Math.max(0, Math.floor((view[1] - Y) / S - m)); w = Math.min(w, Math.ceil((view[2] - X) / S + m)) - a0; h = Math.min(h, Math.ceil((view[3] - Y) / S + m)) - b0; if (w < 2 || h < 2) return !!pl; } // 屏幕外面的不画
  layer = grow(layer, w, h);
  const g = layer.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w + 2, h + 2); g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const o = { w, h, z, ox: z * WL / 2 - a0, oy: z * UP - b0, tone, rib, paper, band }, home = () => g.setTransform(z, 0, 0, z, o.ox, o.oy); if (wr) wrapLayer(g, 0, wr, o); home(); const cut = !pl && inn && hid[0] > .5, gx = u => u * WL * z - a0, gy = v => v * (UP + LOW) * z - b0, sun = [gx(.2), gy(.08), gx(.85), gy(.9)], hov = pl ? pl.L.filter(v => v.over) : [];
  if (cut) { g.save(); tucks(g, paper); g.clip(); }
  const thin = cast > 0 && wr && wr.slide > 0 && wr.fade < 1 ? wr.fade : 0; if (thin) { const a = Math.round(w / z / 5), b = Math.round(h / z / 5); ghost = grow(ghost, a, b); const k = ghost.getContext('2d'); k.globalCompositeOperation = 'copy'; k.drawImage(layer, 0, 0, w, h, 0, 0, a, b); } // 纸还没显全：先记下只有纸的样子
  const top = pl && bloom.paint(g, pl.L, { glow: sun, cast: fold > .01 ? { z: -110, a: fold * .9 } : 0, lim: [w, h], tuck: inn ? folds(paper, hid) : null }), air = pl ? pl.air : drawStems(g, P, stems, { t, sway, lift, wrap: fold, big, paper }); if (cut) g.restore(); home();
  const two = stems.reduce(([m, n], s) => { const p = s.p ?? 1; return p > m ? [p, m] : [m, Math.max(n, p)]; }, [0, 0])[1], loose = wr?.sig > .25 ? seg(wr.off || 0, .30, .44) : 1, tie = loose > 0 && (holdOf(paper) !== CURL || !hid || hid[0] < .98) ? ease(seg(two, .84, .98)) * (holdOf(paper) === CURL ? 1 : 1 - seg(fold, .2, .4)) * loose : 0; if (tie > 0) twine(g, tie); // 第二枝快落下时麻绳慢慢出来；拆纸时也是
  if (wr) { g.setTransform(1, 0, 0, 1, 0, 0); wrapLayer(g, 1, wr, o); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; const l = g.createLinearGradient(...sun); l.addColorStop(0, 'rgba(255,250,236,.10)'); l.addColorStop(.4, 'rgba(255,250,236,0)'); l.addColorStop(1, `rgba(${SH},.20)`); g.fillStyle = l; g.fillRect(0, 0, w, h); g.restore();
  c.save(); c.globalAlpha *= alpha; const X = P.x - o.ox * S, Y = P.y - o.oy * S, DW = w * S, DH = h * S;
  if (cast > 0) { // 台面上的影子：一层紧的、一层散的
    const k = 1 / 5, pad = 24, e = k / z, bx = o.ox * e, by = o.oy * e, cx = Math.ceil(bx) + pad, cy = Math.ceil(by) + pad, sw = Math.ceil(cx - bx + w * e) + pad, sh = Math.ceil(cy - by + h * e) + pad; sil = grow(sil, sw, sh); sil2 = grow(sil2, sw, sh); spot = { cx, cy, sw, sh }; // 小图的格子钉在扎口上：花摆、镜头推，都不会换一套格子重算，影子就不抖
    const blur = (cv, r) => { const s = cv.getContext('2d'); s.shadowColor = 'transparent'; s.clearRect(0, 0, cv.width, cv.height); s.shadowColor = `rgb(${SH})`; s.shadowBlur = r; s.shadowOffsetX = FAR; s.drawImage(layer, 0, 0, w, h, cx - bx - FAR, cy - by, w * e, h * e); };
    blur(sil, 4.5); blur(sil2, 22); // 纸还没显全的那几帧，影子不从纸底下透上来，不然会暗一下
    const punch = (cv, n, f) => { const s = cv.getContext('2d'), S = 760, I = new DOMMatrix([1, 0, (n[0] - f[0]) / S, 1 + (n[1] - f[1]) / S, n[0] * k, n[1] * k]).inverse(); s.save(); s.translate(cx, cy); s.transform(I.a, I.b, I.c, I.d, I.e, I.f); s.shadowColor = 'transparent'; s.globalCompositeOperation = 'destination-out'; s.globalAlpha = 1 - thin ** 3; for (let i = Math.min(6, Math.ceil(1 / thin)); i > 0; i--) s.drawImage(ghost, 0, 0, Math.round(w * e), Math.round(h * e), -bx, -by, w * e, h * e); s.restore(); }; if (thin) { punch(sil2, [26, 34], [78, 104]); punch(sil, [9, 13], [34, 48]); }
    const lay = (cv, a, n, f) => { const S = 760; c.save(); c.globalAlpha *= a * cast; c.translate(P.x, P.y); c.transform(1, 0, (n[0] - f[0]) / S, 1 + (n[1] - f[1]) / S, n[0] * P.z, n[1] * P.z); const u = P.z / k; c.drawImage(cv, 0, 0, sw, sh, -cx * u, -cy * u, sw * u, sh * u); c.restore(); };
    lay(sil2, .36, [26, 34], [78, 104]); lay(sil, .40, [9, 13], [34, 48]);
    for (const v of hov) if (v.low < 1) drawLying(c, v.i, P.x + v.x * P.z, P.y + v.y * P.z, v.rot, { r: v.r * P.z, len: v.len * P.z, m: v.m, flip: v.flip ?? 1, alpha: (v.shade ?? v.alpha ?? 1) * (1 - v.low), up: v.up / TOP * .6, big: false, bend: v.bend?.R ? null : v.bend, body: false });
  }
  c.imageSmoothingQuality = 'high'; c.drawImage(layer, 0, 0, w, h, X, Y, DW, DH); top?.(c, X, Y, S);
  for (const { s, b, a } of air) drawLying(c, s.f, b.x, b.y, b.rot, { r: b.r, len: b.len, m: b.m, flip: b.flip, alpha: a, up: .25 * (s.from.far ? 1 : ease(seg(s.p, 0, .2))) + Math.sin(b.e * Math.PI) * .6, big: b.e < .7, sh: b.sh });
  c.restore(); last = cast > 0 ? { w, h, z, ox: o.ox, oy: o.oy, ...spot, n: stems.length, id: wid(wr) } : null; return !!pl;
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
/** 影片里要用到的一枝，先在看不见的地方画一次：原图解码要顿一下，别顿在它飞着的时候 */
export function touch(i, m = PM(i)) { if (A[i].small) drawLying(tiny, i, 60, 60, 0, { r: 60, len: 276, m, big: false }); }
export function warm(i, top, bottom) { const p = rowPose(i, i, top, bottom); drawLying(tiny, i, p.x, p.y, p.rot, { ...p, big: false }); }
export const ample = bloom.ample;
let handyIs = -1;
/** 停在哪枝花前面，就先把它的图交给显卡，拎起来的那一下不顿。看过又没挑的收回来，不占地方 */
export function handy(i, m, kept) { if (handyIs === i || !bloom.ready() || !A[i].small || !A[i].z) return; if (handyIs >= 0 && !kept(handyIs)) for (const k of 'zso') bloom.drop(handyIs + k); handyIs = i; skin(i, m()); }
/** 先画一束看不见的：画布开到要用的大小，显卡第一次画要顿一下，别等到花正飞过来 */
export function rehearse(P, stems, o) { const l = last; drawBouquet(tiny, P, stems, o); last = l; }
/** 铺开的一整桌：每一行放几枝 */
export function gridCell(i, x0, x1, top, bottom) {
  const wide = (x1 - x0) / (bottom - top) > 1.1, rows = wide ? [9, 9, 8] : [5, 5, 5, 5, 6]; let r = 0, n = i; while (n >= rows[r]) n -= rows[r++];
  const mw = Math.min(x1 - x0, (bottom - top) * 2) - 40, h = (bottom - top) / rows.length, w = mw / rows[r]; return { x: (x0 + x1) / 2 - mw / 2 + w * (n + .5), y: top + h * (r + .5), w: mw / Math.max(...rows), h };
}
/** grid 从 0 到 1：一排花散开，铺成一整桌 */
/** 从很远的一枝跳到另一枝：中间隔着的花不一枝枝掠过去（会闪），这一枝滑出去，那一枝滑进来。keep：两头各留几枝邻居 */
export function hopOf(from, b, keep = 0) {
  const a = Math.round(from), lo = Math.min(a, b) + keep, hi = Math.max(a, b) - keep, n = hi - lo - 1; if (n < 2) return null;
  const v = i => (i <= lo ? i : i - n), v0 = v(a) + from - a, at = q => lerp(v0, v(b), easeInOut(q)); return { b, q: 0, s: .46 + keep * .16, at, d: (i, q) => (i > lo && i < hi ? null : v(i) - at(q)) };
}
export function drawRow(c, pos, top, bottom, { x0 = 0, x1 = W, dy = 0, grid = 0, gridBox = null, skip = -1, raise = null, tilt = 0, big = true, hop = null } = {}) {
  const e = easeInOut(grid), cy = (top + bottom) / 2;
  FLOWERS.forEach((f, i) => {
    const d = hop ? hop.d(i, hop.q) : i - pos; if (d === null) return; const off = offOf(d); if (i === skip || (grid <= 0 && (off < x0 - 560 || off > x1 + 560))) return; const p = rowPose(i, i - d, top, bottom); p.rot += tilt; let up = 0;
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
export function text(c, s, x, y, { size = 48, font = FONT.ui, color = INK, alpha = 1, align = 'left', max = 860, lh = 1.5, ls = 0, valign = 'top', weight = '', measure = false, even = false, chars = Infinity, hang = 0, dy = 0 } = {}) { // dy：正在往下偏多少。浏览器画字只肯落在整像素上，慢慢挪的时候会一格一格地跳；歪一点点（看不出来）它就肯顺着走
  if (!s || (alpha <= 0 && !measure)) return 0; c.save(); c.font = `${weight} ${size}px ${font}`.trim(); c.fillStyle = color; c.globalAlpha *= alpha; c.textAlign = align; c.textBaseline = 'alphabetic'; if ('letterSpacing' in c) c.letterSpacing = `${ls}px`;
  const lines = align === 'center' || even ? balance(c, s, max) : wrapText(c, s, max), h = lines.length * size * lh; let yy = valign === 'middle' ? y - h / 2 : valign === 'bottom' ? y - h : y;
  if (!measure) for (const l of lines) { if (chars <= 0) break; const g = [...l]; let by = yy + size * (lh * .5 + .36); if (dy > .004) { const q = c.getTransform(); c.setTransform(q.a, 6e-4, q.c, q.d, q.e, q.f); by = (Math.round(by * q.d + q.f) - q.f - 6e-4 * (x + 420)) / q.d + dy; } c.fillText(chars < g.length ? g.slice(0, chars).join('') : l, l === lines[0] ? x : x + hang, by); chars -= g.length; yy += size * lh; } c.restore(); return h;
}
export const loadCard = async () => (cardImg ??= await load('card'));
/** 一张真的卡片：棉纸、直边、薄薄的厚度和影子。inner 里的原点在卡片中心 */
export function drawCard(c, x, y, w, h, rot, inner, { alpha = 1 } = {}) {
  if (alpha <= 0) return; c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.rotate(rot); const z = Math.hypot(c.getTransform().a, c.getTransform().b);
  for (const [b, o, a] of [[90, 40, .26], [30, 14, .24], [5, 3, .30]]) { c.save(); c.shadowColor = `rgba(${SH},${a})`; c.shadowBlur = b * z; c.shadowOffsetX = o * .6 * z; c.shadowOffsetY = o * z; c.fillStyle = '#f7f3ea'; c.fillRect(-w / 2, -h / 2, w, h); c.restore(); }
  if (cardImg) { const k = Math.max(w / cardImg.width, h / cardImg.height); c.drawImage(cardImg, 0, 0, w / k, h / k, -w / 2, -h / 2, w, h); }
  c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(-w / 2, -h / 2, w, 1.4); inner(c); c.restore();
}
/** ui 是印的字，hand 是手写的字。手写体一大包，用到哪几个字才取哪几块 */
export async function loadFonts(ui, hand = '') {
  const bag = s => [...new Set(s)].join(''), go = () => Promise.all([document.fonts.load('40px Neo', bag(ui + '一枝0123456789月日年分秒，。《》、：')), hand && document.fonts.load('40px "Long Cang"', bag(hand))]);
  try { await go(); } catch { await Promise.all(['neo', 'hand'].map(d => new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `fonts/${d}/font.css?again`; l.onload = l.onerror = ok; document.head.append(l); }))); await go().catch(() => {}); } // 有一块没取到：换个地址再要一遍
}
